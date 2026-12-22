import { prisma } from "@/lib/prisma";
import { normalizeDishName, similarityScore } from "@/lib/domain/matching";
import {
  McpJsonRpcResponseSchema,
  McpMenuItemSchema,
  McpRestaurantSchema,
  SWIGGY_MCP_FOOD_ENDPOINT,
  type McpAdapterResult,
  type McpMode,
  type NormalizedMcpMenuItem,
  type NormalizedMcpRestaurant,
  type SwiggyMcpToolName,
} from "./types";

function getConfiguredMode(): McpMode {
  const envMode = (process.env.SWIGGY_MCP_MODE || "simulation").toLowerCase();
  const hasToken = Boolean(process.env.SWIGGY_MCP_ACCESS_TOKEN?.trim());
  if (envMode === "live" && hasToken) return "LIVE_MCP";
  return "SIMULATION";
}

function getTimeoutMs(): number {
  const parsed = Number(process.env.SWIGGY_MCP_TIMEOUT_MS || "5000");
  return Number.isFinite(parsed) && parsed >= 500 ? parsed : 5000;
}

function sanitizeParams(params: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(params)) {
    if (["token", "authorization", "secret", "apikey", "password"].includes(k.toLowerCase())) {
      clean[k] = "[REDACTED]";
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

async function logMcpCall(entry: {
  toolName: SwiggyMcpToolName;
  mode: McpMode;
  params: Record<string, unknown>;
  responseStatus: "SUCCESS" | "ERROR" | "TIMEOUT" | "FALLBACK_SIMULATION";
  httpStatus: number | null;
  durationMs: number;
  outcomeSummary: string;
  errorMessage?: string;
  resultCount: number;
  dishId?: string;
  campusId?: string;
}) {
  try {
    await prisma.mcpExecutionRecord.create({
      data: {
        toolName: entry.toolName,
        endpoint: SWIGGY_MCP_FOOD_ENDPOINT,
        mode: entry.mode,
        sanitizedParamsJson: JSON.stringify(sanitizeParams(entry.params)),
        responseStatus: entry.responseStatus,
        httpStatus: entry.httpStatus,
        durationMs: entry.durationMs,
        outcomeSummary: entry.outcomeSummary,
        errorMessage: entry.errorMessage ?? null,
        resultCount: entry.resultCount,
        dishId: entry.dishId ?? null,
        campusId: entry.campusId ?? null,
      },
    });
  } catch {
    // Non-fatal logging failure during tests or transient DB contention
  }
}

async function callLiveSwiggyMcp(
  toolName: SwiggyMcpToolName,
  args: Record<string, unknown>
): Promise<{
  ok: boolean;
  httpStatus: number | null;
  durationMs: number;
  payload: unknown;
  errorStatus?: "ERROR" | "TIMEOUT";
  errorMessage?: string;
}> {
  const token = process.env.SWIGGY_MCP_ACCESS_TOKEN?.trim();
  if (!token) {
    return {
      ok: false,
      httpStatus: null,
      durationMs: 0,
      payload: null,
      errorStatus: "ERROR",
      errorMessage: "SWIGGY_MCP_ACCESS_TOKEN not configured (OAuth 2.1 + PKCE token required).",
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), getTimeoutMs());
  const start = Date.now();

  try {
    const res = await fetch(SWIGGY_MCP_FOOD_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: `unlisted-${Date.now()}`,
        method: "tools/call",
        params: {
          name: toolName,
          arguments: args,
        },
      }),
      signal: controller.signal,
    });
    const durationMs = Date.now() - start;

    if (!res.ok) {
      return {
        ok: false,
        httpStatus: res.status,
        durationMs,
        payload: null,
        errorStatus: "ERROR",
        errorMessage: `Swiggy MCP returned HTTP ${res.status}`,
      };
    }

    const rawJson = await res.json();
    const parsedRpc = McpJsonRpcResponseSchema.safeParse(rawJson);
    if (!parsedRpc.success) {
      return {
        ok: false,
        httpStatus: res.status,
        durationMs,
        payload: null,
        errorStatus: "ERROR",
        errorMessage: "Malformed JSON-RPC 2.0 response from Swiggy MCP.",
      };
    }

    if (parsedRpc.data.error) {
      return {
        ok: false,
        httpStatus: res.status,
        durationMs,
        payload: null,
        errorStatus: "ERROR",
        errorMessage: parsedRpc.data.error.message,
      };
    }

    const textBlock = parsedRpc.data.result?.content?.find((c) => c.type === "text" && c.text)?.text;
    const inner = textBlock ? JSON.parse(textBlock) : parsedRpc.data.result ?? {};

    return {
      ok: true,
      httpStatus: res.status,
      durationMs,
      payload: inner,
    };
  } catch (err) {
    const durationMs = Date.now() - start;
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      httpStatus: null,
      durationMs,
      payload: null,
      errorStatus: isAbort ? "TIMEOUT" : "ERROR",
      errorMessage: isAbort
        ? `Timed out waiting for Swiggy MCP after ${getTimeoutMs()}ms`
        : err instanceof Error
        ? err.message
        : "Unknown MCP transport error",
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function getSwiggyMcpRuntimeStatus() {
  const mode = getConfiguredMode();
  return {
    mode,
    endpoint: SWIGGY_MCP_FOOD_ENDPOINT,
    authProtocol: "OAuth 2.1 + PKCE (Bearer token)",
    hasAccessToken: Boolean(process.env.SWIGGY_MCP_ACCESS_TOKEN?.trim()),
    configuredEnvMode: process.env.SWIGGY_MCP_MODE || "simulation",
    supportedReadOnlyTools: ["search_restaurants", "search_menu", "get_restaurant_menu", "get_addresses"],
    customUnlistedCapabilities: [
      "Demand pooling & compatibility engine",
      "Dynamic batch quotation & profitability calculator",
      "Confirmed-order production gate",
      "Permanent menu graduation engine",
    ],
  };
}

/**
 * Adapter for `search_restaurants` (POST https://mcp.swiggy.com/food)
 */
export async function mcpSearchRestaurants(params: {
  campusId: string;
  latitude: number;
  longitude: number;
  query?: string;
  vegOnly?: boolean;
  maxDeliveryMinutes?: number;
  dishId?: string;
  skipLog?: boolean;
}): Promise<McpAdapterResult<NormalizedMcpRestaurant[]>> {
  const mode = getConfiguredMode();
  const rpcArgs: Record<string, unknown> = {
    latitude: params.latitude,
    longitude: params.longitude,
    ...(params.query ? { query: params.query } : {}),
    ...(params.vegOnly !== undefined ? { vegOnly: params.vegOnly } : {}),
    ...(params.maxDeliveryMinutes !== undefined
      ? { maxDeliveryMinutes: params.maxDeliveryMinutes }
      : {}),
  };

  if (mode === "LIVE_MCP") {
    const live = await callLiveSwiggyMcp("search_restaurants", rpcArgs);
    if (live.ok) {
      const obj = live.payload as { restaurants?: unknown[] };
      const rawList = Array.isArray(obj?.restaurants) ? obj.restaurants : [];
      const validated: NormalizedMcpRestaurant[] = [];
      for (const item of rawList) {
        const parsed = McpRestaurantSchema.safeParse(item);
        if (parsed.success) {
          validated.push({
            id: parsed.data.id,
            name: parsed.data.name,
            rating: parsed.data.rating ?? 4.0,
            avgDeliveryMinutes: parsed.data.sla?.deliveryTime ?? 30,
            costForTwo:
              typeof parsed.data.costForTwo === "number" ? parsed.data.costForTwo : 350,
            availabilityStatus: parsed.data.availabilityStatus ?? "OPEN",
          });
        }
      }
      const outcomeSummary = `Live MCP returned ${validated.length} restaurant(s).`;
      if (!params.skipLog) {
        await logMcpCall({
          toolName: "search_restaurants",
          mode: "LIVE_MCP",
          params: rpcArgs,
          responseStatus: "SUCCESS",
          httpStatus: live.httpStatus,
          durationMs: live.durationMs,
          outcomeSummary,
          resultCount: validated.length,
          dishId: params.dishId,
          campusId: params.campusId,
        });
      }
      return {
        data: validated,
        mode: "LIVE_MCP",
        toolName: "search_restaurants",
        endpoint: SWIGGY_MCP_FOOD_ENDPOINT,
        responseStatus: "SUCCESS",
        httpStatus: live.httpStatus,
        durationMs: live.durationMs,
        outcomeSummary,
      };
    }

    // Transparent fallback to simulation when live MCP errors/times out
    const fallback = await runSimulatedSearchRestaurants(params);
    const outcomeSummary = `Live MCP unavailable (${live.errorMessage}). Used deterministic simulation fallback (${fallback.length} restaurants).`;
    if (!params.skipLog) {
      await logMcpCall({
        toolName: "search_restaurants",
        mode: "SIMULATION",
        params: rpcArgs,
        responseStatus: live.errorStatus === "TIMEOUT" ? "TIMEOUT" : "FALLBACK_SIMULATION",
        httpStatus: live.httpStatus,
        durationMs: live.durationMs,
        outcomeSummary,
        errorMessage: live.errorMessage,
        resultCount: fallback.length,
        dishId: params.dishId,
        campusId: params.campusId,
      });
    }
    return {
      data: fallback,
      mode: "SIMULATION",
      toolName: "search_restaurants",
      endpoint: SWIGGY_MCP_FOOD_ENDPOINT,
      responseStatus: live.errorStatus === "TIMEOUT" ? "TIMEOUT" : "FALLBACK_SIMULATION",
      httpStatus: live.httpStatus,
      durationMs: live.durationMs,
      outcomeSummary,
      errorMessage: live.errorMessage,
    };
  }

  const start = Date.now();
  const simulated = await runSimulatedSearchRestaurants(params);
  const durationMs = Math.max(12, Date.now() - start);
  const outcomeSummary = `Simulated search_restaurants returned ${simulated.length} nearby kitchen(s) within campus radius.`;

  if (!params.skipLog) {
    await logMcpCall({
      toolName: "search_restaurants",
      mode: "SIMULATION",
      params: rpcArgs,
      responseStatus: "SUCCESS",
      httpStatus: null,
      durationMs,
      outcomeSummary,
      resultCount: simulated.length,
      dishId: params.dishId,
      campusId: params.campusId,
    });
  }

  return {
    data: simulated,
    mode: "SIMULATION",
    toolName: "search_restaurants",
    endpoint: SWIGGY_MCP_FOOD_ENDPOINT,
    responseStatus: "SUCCESS",
    httpStatus: null,
    durationMs,
    outcomeSummary,
  };
}

async function runSimulatedSearchRestaurants(params: {
  campusId: string;
  query?: string;
  vegOnly?: boolean;
  maxDeliveryMinutes?: number;
}): Promise<NormalizedMcpRestaurant[]> {
  const restaurants = await prisma.restaurant.findMany({
    where: {
      campusId: params.campusId,
      ...(params.vegOnly ? { vegOnly: true } : {}),
      ...(params.maxDeliveryMinutes
        ? { avgDeliveryMinutes: { lte: params.maxDeliveryMinutes } }
        : {}),
    },
    orderBy: { rating: "desc" },
  });

  const q = params.query ? params.query.toLowerCase().trim() : "";
  const filtered = q
    ? restaurants.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.cuisineSpecialties.toLowerCase().includes(q)
      )
    : restaurants;

  return (filtered.length > 0 ? filtered : q ? [] : restaurants).map((r) => ({
    id: r.id,
    name: r.name,
    rating: r.rating,
    avgDeliveryMinutes: r.avgDeliveryMinutes,
    costForTwo: r.costForTwo,
    availabilityStatus: "OPEN",
  }));
}

/**
 * Adapter for `search_menu` (POST https://mcp.swiggy.com/food)
 */
export async function mcpSearchMenu(params: {
  campusId: string;
  query: string;
  latitude: number;
  longitude: number;
  vegFilter?: 0 | 1;
  dishId?: string;
  restaurantIdOfAddedItem?: string;
  skipLog?: boolean;
}): Promise<McpAdapterResult<NormalizedMcpMenuItem[]>> {
  const mode = getConfiguredMode();
  const rpcArgs: Record<string, unknown> = {
    query: params.query,
    latitude: params.latitude,
    longitude: params.longitude,
    ...(params.vegFilter !== undefined ? { vegFilter: params.vegFilter } : {}),
    ...(params.restaurantIdOfAddedItem
      ? { restaurantIdOfAddedItem: params.restaurantIdOfAddedItem }
      : {}),
  };

  if (mode === "LIVE_MCP") {
    const live = await callLiveSwiggyMcp("search_menu", rpcArgs);
    if (live.ok) {
      const obj = live.payload as { items?: unknown[] };
      const rawItems = Array.isArray(obj?.items) ? obj.items : [];
      const validated: NormalizedMcpMenuItem[] = [];
      for (const item of rawItems) {
        const parsed = McpMenuItemSchema.safeParse(item);
        if (parsed.success) {
          validated.push({
            menuItemId: String(parsed.data.menu_item_id ?? parsed.data.id ?? ""),
            restaurantId: parsed.data.restaurantId ?? "",
            restaurantName: parsed.data.restaurantName ?? "Swiggy Restaurant",
            dishName: parsed.data.name,
            price: parsed.data.price ?? 0,
            inStock: parsed.data.inStock ?? true,
            category: parsed.data.category ?? "Mains",
          });
        }
      }
      const outcomeSummary = `Live MCP search_menu("${params.query}") found ${validated.length} item(s).`;
      if (!params.skipLog) {
        await logMcpCall({
          toolName: "search_menu",
          mode: "LIVE_MCP",
          params: rpcArgs,
          responseStatus: "SUCCESS",
          httpStatus: live.httpStatus,
          durationMs: live.durationMs,
          outcomeSummary,
          resultCount: validated.length,
          dishId: params.dishId,
          campusId: params.campusId,
        });
      }
      return {
        data: validated,
        mode: "LIVE_MCP",
        toolName: "search_menu",
        endpoint: SWIGGY_MCP_FOOD_ENDPOINT,
        responseStatus: "SUCCESS",
        httpStatus: live.httpStatus,
        durationMs: live.durationMs,
        outcomeSummary,
      };
    }

    const fallback = await runSimulatedSearchMenu(params);
    const outcomeSummary = `Live MCP unavailable (${live.errorMessage}). Fallback simulation returned ${fallback.length} item(s) for "${params.query}".`;
    if (!params.skipLog) {
      await logMcpCall({
        toolName: "search_menu",
        mode: "SIMULATION",
        params: rpcArgs,
        responseStatus: live.errorStatus === "TIMEOUT" ? "TIMEOUT" : "FALLBACK_SIMULATION",
        httpStatus: live.httpStatus,
        durationMs: live.durationMs,
        outcomeSummary,
        errorMessage: live.errorMessage,
        resultCount: fallback.length,
        dishId: params.dishId,
        campusId: params.campusId,
      });
    }
    return {
      data: fallback,
      mode: "SIMULATION",
      toolName: "search_menu",
      endpoint: SWIGGY_MCP_FOOD_ENDPOINT,
      responseStatus: live.errorStatus === "TIMEOUT" ? "TIMEOUT" : "FALLBACK_SIMULATION",
      httpStatus: live.httpStatus,
      durationMs: live.durationMs,
      outcomeSummary,
      errorMessage: live.errorMessage,
    };
  }

  const start = Date.now();
  const simulated = await runSimulatedSearchMenu(params);
  const durationMs = Math.max(14, Date.now() - start);
  const outcomeSummary =
    simulated.length > 0
      ? `Simulated search_menu("${params.query}") found ${simulated.length} nearby menu item(s).`
      : `Simulated search_menu("${params.query}") returned 0 matching items in campus radius.`;

  if (!params.skipLog) {
    await logMcpCall({
      toolName: "search_menu",
      mode: "SIMULATION",
      params: rpcArgs,
      responseStatus: "SUCCESS",
      httpStatus: null,
      durationMs,
      outcomeSummary,
      resultCount: simulated.length,
      dishId: params.dishId,
      campusId: params.campusId,
    });
  }

  return {
    data: simulated,
    mode: "SIMULATION",
    toolName: "search_menu",
    endpoint: SWIGGY_MCP_FOOD_ENDPOINT,
    responseStatus: "SUCCESS",
    httpStatus: null,
    durationMs,
    outcomeSummary,
  };
}

async function runSimulatedSearchMenu(params: {
  campusId: string;
  query: string;
  vegFilter?: 0 | 1;
  restaurantIdOfAddedItem?: string;
}): Promise<NormalizedMcpMenuItem[]> {
  const items = await prisma.restaurantMenuItem.findMany({
    where: {
      restaurant: {
        campusId: params.campusId,
        ...(params.restaurantIdOfAddedItem
          ? { id: params.restaurantIdOfAddedItem }
          : {}),
      },
      ...(params.vegFilter === 1 ? { dietaryType: "VEG" } : {}),
    },
    include: { restaurant: true },
  });

  const normalizedQuery = normalizeDishName(params.query);
  if (!normalizedQuery) return [];

  const matched = items.filter((item) => {
    const score = similarityScore(params.query, item.dishName);
    return (
      score >= 0.56 ||
      item.normalizedName.includes(normalizedQuery) ||
      normalizedQuery.includes(item.normalizedName)
    );
  });

  return matched.map((item) => ({
    menuItemId: item.id,
    restaurantId: item.restaurantId,
    restaurantName: item.restaurant.name,
    dishName: item.dishName,
    price: item.price,
    inStock: item.inStock,
    category: item.category,
  }));
}

/**
 * Adapter for `get_restaurant_menu` (POST https://mcp.swiggy.com/food)
 */
export async function mcpGetRestaurantMenu(params: {
  restaurantId: string;
  campusId: string;
  latitude: number;
  longitude: number;
  dishId?: string;
  skipLog?: boolean;
}): Promise<McpAdapterResult<NormalizedMcpMenuItem[]>> {
  const mode = getConfiguredMode();
  const rpcArgs = {
    restaurantId: params.restaurantId,
    latitude: params.latitude,
    longitude: params.longitude,
  };

  if (mode === "LIVE_MCP") {
    const live = await callLiveSwiggyMcp("get_restaurant_menu", rpcArgs);
    if (live.ok) {
      const obj = live.payload as { categories?: Array<{ items?: unknown[] }> };
      const validated: NormalizedMcpMenuItem[] = [];
      for (const cat of obj?.categories ?? []) {
        for (const item of cat.items ?? []) {
          const parsed = McpMenuItemSchema.safeParse(item);
          if (parsed.success) {
            validated.push({
              menuItemId: String(parsed.data.menu_item_id ?? parsed.data.id ?? ""),
              restaurantId: params.restaurantId,
              restaurantName: parsed.data.restaurantName ?? "Swiggy Restaurant",
              dishName: parsed.data.name,
              price: parsed.data.price ?? 0,
              inStock: parsed.data.inStock ?? true,
              category: parsed.data.category ?? "Mains",
            });
          }
        }
      }
      const outcomeSummary = `Live MCP get_restaurant_menu returned ${validated.length} item(s).`;
      if (!params.skipLog) {
        await logMcpCall({
          toolName: "get_restaurant_menu",
          mode: "LIVE_MCP",
          params: rpcArgs,
          responseStatus: "SUCCESS",
          httpStatus: live.httpStatus,
          durationMs: live.durationMs,
          outcomeSummary,
          resultCount: validated.length,
          dishId: params.dishId,
          campusId: params.campusId,
        });
      }
      return {
        data: validated,
        mode: "LIVE_MCP",
        toolName: "get_restaurant_menu",
        endpoint: SWIGGY_MCP_FOOD_ENDPOINT,
        responseStatus: "SUCCESS",
        httpStatus: live.httpStatus,
        durationMs: live.durationMs,
        outcomeSummary,
      };
    }
  }

  const start = Date.now();
  const items = await prisma.restaurantMenuItem.findMany({
    where: { restaurantId: params.restaurantId },
    include: { restaurant: true },
  });
  const mapped: NormalizedMcpMenuItem[] = items.map((item) => ({
    menuItemId: item.id,
    restaurantId: item.restaurantId,
    restaurantName: item.restaurant.name,
    dishName: item.dishName,
    price: item.price,
    inStock: item.inStock,
    category: item.category,
  }));
  const durationMs = Math.max(8, Date.now() - start);
  const outcomeSummary = `Simulated get_restaurant_menu returned ${mapped.length} item(s).`;

  if (!params.skipLog) {
    await logMcpCall({
      toolName: "get_restaurant_menu",
      mode: "SIMULATION",
      params: rpcArgs,
      responseStatus: "SUCCESS",
      httpStatus: null,
      durationMs,
      outcomeSummary,
      resultCount: mapped.length,
      dishId: params.dishId,
      campusId: params.campusId,
    });
  }

  return {
    data: mapped,
    mode: "SIMULATION",
    toolName: "get_restaurant_menu",
    endpoint: SWIGGY_MCP_FOOD_ENDPOINT,
    responseStatus: "SUCCESS",
    httpStatus: null,
    durationMs,
    outcomeSummary,
  };
}
