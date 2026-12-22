import { z } from "zod";

/**
 * Verified read-only Swiggy Builders Club Food MCP tools:
 * Endpoint: POST https://mcp.swiggy.com/food (Streamable HTTP JSON-RPC 2.0)
 * Auth: OAuth 2.1 + PKCE Bearer token (no static API keys)
 *
 * We intentionally expose ONLY read-only discovery tools here.
 * Order placement, payments, and menu mutations are NOT called during prototype demo.
 */
export const SWIGGY_MCP_FOOD_ENDPOINT =
  process.env.SWIGGY_MCP_FOOD_ENDPOINT || "https://mcp.swiggy.com/food";

export const SUPPORTED_READ_ONLY_TOOLS = [
  "search_restaurants",
  "search_menu",
  "get_restaurant_menu",
  "get_addresses",
] as const;

export type SwiggyMcpToolName = (typeof SUPPORTED_READ_ONLY_TOOLS)[number];
export type McpMode = "LIVE_MCP" | "SIMULATION";

export const McpRestaurantSchema = z.object({
  id: z.string(),
  name: z.string(),
  rating: z.number().optional(),
  costForTwo: z.union([z.number(), z.string()]).optional(),
  availabilityStatus: z.string().optional(),
  sla: z
    .object({
      deliveryTime: z.number().optional(),
      lastMileTravelString: z.string().optional(),
    })
    .passthrough()
    .optional(),
});

export const McpMenuItemSchema = z.object({
  menu_item_id: z.union([z.string(), z.number()]).optional(),
  id: z.union([z.string(), z.number()]).optional(),
  name: z.string(),
  price: z.number().optional(),
  inStock: z.boolean().optional(),
  isVeg: z.union([z.boolean(), z.number()]).optional(),
  restaurantId: z.string().optional(),
  restaurantName: z.string().optional(),
  category: z.string().optional(),
});

export const McpJsonRpcResponseSchema = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number()]).optional(),
  result: z
    .object({
      content: z
        .array(
          z.object({
            type: z.string(),
            text: z.string().optional(),
          })
        )
        .optional(),
      isError: z.boolean().optional(),
    })
    .passthrough()
    .optional(),
  error: z
    .object({
      code: z.number(),
      message: z.string(),
    })
    .optional(),
});

export interface McpAdapterResult<T> {
  data: T;
  mode: McpMode;
  toolName: SwiggyMcpToolName;
  endpoint: string;
  responseStatus: "SUCCESS" | "ERROR" | "TIMEOUT" | "FALLBACK_SIMULATION";
  httpStatus: number | null;
  durationMs: number;
  outcomeSummary: string;
  errorMessage?: string;
}

export interface NormalizedMcpMenuItem {
  menuItemId: string;
  restaurantId: string;
  restaurantName: string;
  dishName: string;
  price: number;
  inStock: boolean;
  category: string;
}

export interface NormalizedMcpRestaurant {
  id: string;
  name: string;
  rating: number;
  avgDeliveryMinutes: number;
  costForTwo: number;
  availabilityStatus: string;
}
