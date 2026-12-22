import { describe, expect, it } from "vitest";
import { calculateBatchEconomics, validateRestaurantQuote } from "@/lib/domain/economics";
import {
  classifyMenuAvailability,
  matchQueryToCanonicalDish,
  normalizeDishName,
} from "@/lib/domain/matching";
import {
  checkRequestCampaignCompatibility,
  computeExplainableMatchScore,
} from "@/lib/domain/aggregation";
import {
  assertValidTransition,
  canTransitionCampaign,
  validateBatchLaunch,
  validateOrderConfirmation,
} from "@/lib/domain/lifecycle";
import { evaluateMenuEligibility } from "@/lib/domain/menu-discovery";
import { McpJsonRpcResponseSchema } from "@/lib/mcp/types";

describe("Swiggy Unlisted — Batch Economics & Quote Validation", () => {
  it("computes Masor Tenga hero economics accurately at 16, 20, and 24 orders", () => {
    const at16 = calculateBatchEconomics({
      sellingPrice: 149,
      variableCost: 119,
      setupCost: 600,
      confirmedQuantity: 16,
    });
    expect(at16.contributionPerMeal).toBe(30);
    expect(at16.breakEvenQuantity).toBe(20);
    expect(at16.batchProfit).toBe(-120);
    expect(at16.isProductionUnlocked).toBe(false);

    const at20 = calculateBatchEconomics({
      sellingPrice: 149,
      variableCost: 119,
      setupCost: 600,
      confirmedQuantity: 20,
    });
    expect(at20.batchProfit).toBe(0);
    expect(at20.isProductionUnlocked).toBe(true);

    const at24 = calculateBatchEconomics({
      sellingPrice: 149,
      variableCost: 119,
      setupCost: 600,
      confirmedQuantity: 24,
    });
    expect(at24.grossFoodSales).toBe(3576);
    expect(at24.totalVariableCost).toBe(2856);
    expect(at24.batchProfit).toBe(120);
    expect(at24.isProductionUnlocked).toBe(true);
  });

  it("uses ceiling for non-integer break-even quantities", () => {
    const econ = calculateBatchEconomics({
      sellingPrice: 150,
      variableCost: 115,
      setupCost: 500,
      confirmedQuantity: 14,
    });
    expect(econ.contributionPerMeal).toBe(35);
    expect(econ.breakEvenQuantity).toBe(Math.ceil(500 / 35)); // 15
    expect(econ.isProductionUnlocked).toBe(false);
  });

  it("rejects quotes with zero or negative contribution per meal", () => {
    const futureExpiry = new Date(Date.now() + 86400_000).toISOString();
    const zero = validateRestaurantQuote({
      sellingPrice: 120,
      variableCost: 120,
      setupCost: 600,
      maxBatchCapacity: 30,
      prepTimeMinutes: 90,
      ingredients: [],
      allergenDeclaration: [],
      deliveryWindowLabel: "Sunday Lunch",
      deliveryDate: "2026-12-27",
      expiresAt: futureExpiry,
    });
    expect(zero.valid).toBe(false);

    const negative = validateRestaurantQuote({
      sellingPrice: 110,
      variableCost: 125,
      setupCost: 600,
      maxBatchCapacity: 30,
      prepTimeMinutes: 90,
      ingredients: [],
      allergenDeclaration: [],
      deliveryWindowLabel: "Sunday Lunch",
      deliveryDate: "2026-12-27",
      expiresAt: futureExpiry,
    });
    expect(negative.valid).toBe(false);
  });

  it("rejects quotes where minimum profitable batch exceeds capacity", () => {
    const futureExpiry = new Date(Date.now() + 86400_000).toISOString();
    const res = validateRestaurantQuote({
      sellingPrice: 130,
      variableCost: 110,
      setupCost: 1000, // BE = 50
      maxBatchCapacity: 30,
      prepTimeMinutes: 90,
      ingredients: [],
      allergenDeclaration: [],
      deliveryWindowLabel: "Sunday Lunch",
      deliveryDate: "2026-12-27",
      expiresAt: futureExpiry,
    });
    expect(res.valid).toBe(false);
  });

  it("warns when quoted selling price exceeds campaign max budget", () => {
    const futureExpiry = new Date(Date.now() + 86400_000).toISOString();
    const res = validateRestaurantQuote(
      {
        sellingPrice: 179,
        variableCost: 129,
        setupCost: 500,
        maxBatchCapacity: 30,
        prepTimeMinutes: 90,
        ingredients: [],
        allergenDeclaration: [],
        deliveryWindowLabel: "Sunday Lunch",
        deliveryDate: "2026-12-27",
        expiresAt: futureExpiry,
      },
      150
    );
    expect(res.valid).toBe(true);
    expect(res.warnings.length).toBeGreaterThan(0);
  });
});

describe("Swiggy Unlisted — Alias Matching & Availability Classification", () => {
  const catalog = [
    {
      id: "masor",
      canonicalName: "Masor Tenga",
      aliases: ["Maasor Tenga", "Assamese Fish Curry", "Tenga Maas"],
    },
    {
      id: "puttu",
      canonicalName: "Puttu and Kadala Curry",
      aliases: ["Puttu Kadala", "Kerala Puttu"],
    },
  ];

  it("normalizes and matches spelling variants & aliases", () => {
    expect(normalizeDishName("Authentic Masor Tenga Curry")).toBe("masor tenga");
    expect(matchQueryToCanonicalDish("Maasor Tenga", catalog).dish?.id).toBe("masor");
    expect(matchQueryToCanonicalDish("Assamese fish curry", catalog).dish?.id).toBe("masor");
  });

  it("classifies exact available items accurately", () => {
    const res = classifyMenuAvailability({
      canonicalName: "Puttu and Kadala Curry",
      aliases: ["Puttu Kadala"],
      menuItems: [
        { restaurantId: "r1", restaurantName: "Malabar Tiffin", dishName: "Puttu and Kadala Curry", price: 125, inStock: true },
      ],
      queriesExecuted: 2,
      restaurantsChecked: 3,
    });
    expect(res.status).toBe("AVAILABLE");
  });

  it("returns UNCERTAIN instead of UNAVAILABLE when only 1 query or adapter error occurs", () => {
    const res = classifyMenuAvailability({
      canonicalName: "Masor Tenga",
      aliases: ["Maasor Tenga"],
      menuItems: [],
      queriesExecuted: 1,
      restaurantsChecked: 1,
      hadAdapterError: true,
    });
    expect(res.status).toBe("UNCERTAIN");
  });

  it("returns UNAVAILABLE only after thorough alias & menu coverage and ignores generic fish overlap", () => {
    const res = classifyMenuAvailability({
      canonicalName: "Masor Tenga",
      aliases: ["Maasor Tenga", "Assamese Fish Curry"],
      menuItems: [
        { restaurantId: "r1", restaurantName: "East Coast", dishName: "Chicken Biryani", price: 190, inStock: true },
        { restaurantId: "r2", restaurantName: "Malabar Tiffin", dishName: "Kerala Fish Curry Rice", price: 175, inStock: true },
      ],
      queriesExecuted: 3,
      restaurantsChecked: 4,
    });
    expect(res.status).toBe("UNAVAILABLE");
  });
});

describe("Swiggy Unlisted — Demand Aggregation & Compatibility", () => {
  const base = {
    requestDishId: "masor",
    requestCampusId: "chennai",
    requestMaxPrice: 150,
    requestDate: "2026-12-27",
    requestWindow: "Lunch (12:30 PM - 2:30 PM)",
    requestDietary: "NON_VEG",
    campaignDishId: "masor",
    campaignCampusId: "chennai",
    campaignMinBudget: 140,
    campaignMaxBudget: 165,
    campaignDate: "2026-12-27",
    campaignWindowLabel: "Sunday Lunch · 12:30 PM – 2:30 PM",
    campaignDietary: "NON_VEG",
    quotedSellingPrice: 149,
  };

  it("allows compatible requests", () => {
    expect(checkRequestCampaignCompatibility(base).compatible).toBe(true);
  });

  it("blocks incompatible budget below quoted price", () => {
    const res = checkRequestCampaignCompatibility({ ...base, requestMaxPrice: 120 });
    expect(res.compatible).toBe(false);
  });

  it("blocks incompatible delivery windows", () => {
    const res = checkRequestCampaignCompatibility({
      ...base,
      requestWindow: "Dinner (7:30 PM - 9:30 PM)",
    });
    expect(res.compatible).toBe(false);
  });

  it("blocks contradictory dietary requirements", () => {
    const res = checkRequestCampaignCompatibility({ ...base, requestDietary: "VEG" });
    expect(res.compatible).toBe(false);
  });

  it("produces bounded explainable matching score (0–100)", () => {
    const score = computeExplainableMatchScore({
      explicitRequests: 24,
      targetBreakEven: 20,
      avgStudentBudget: 155,
      estimatedOrQuotedPrice: 149,
      windowMatchRatio: 0.9,
      restaurantCuisineFit: 0.9,
      restaurantRating: 4.5,
    });
    expect(score.totalScore).toBeGreaterThanOrEqual(70);
    expect(score.totalScore).toBeLessThanOrEqual(100);
  });
});

describe("Swiggy Unlisted — Lifecycle Guards & Menu Graduation", () => {
  it("blocks duplicate confirmations, overbooking, expired quotes, and negative qty", () => {
    const validInput = {
      campaignStatus: "CONFIRMATION_OPEN" as const,
      quoteStatus: "ACTIVE",
      quoteExpiresAt: new Date(Date.now() + 3600_000),
      quantity: 1,
      existingUserConfirmation: false,
      currentConfirmedQty: 16,
      maxBatchCapacity: 32,
      studentMaxBudget: 150,
      quotedSellingPrice: 149,
    };
    expect(validateOrderConfirmation(validInput).allowed).toBe(true);
    expect(validateOrderConfirmation({ ...validInput, existingUserConfirmation: true }).allowed).toBe(false);
    expect(validateOrderConfirmation({ ...validInput, currentConfirmedQty: 32 }).allowed).toBe(false);
    expect(validateOrderConfirmation({ ...validInput, quoteExpiresAt: new Date(Date.now() - 1000) }).allowed).toBe(false);
    expect(validateOrderConfirmation({ ...validInput, quantity: -1 }).allowed).toBe(false);
    expect(validateOrderConfirmation({ ...validInput, studentMaxBudget: 130 }).allowed).toBe(false);
  });

  it("locks production below break-even and blocks invalid transitions", () => {
    expect(
      validateBatchLaunch({ confirmedQuantity: 16, minOrderQuantity: 20, contributionPerMeal: 30 }).allowed
    ).toBe(false);
    expect(
      validateBatchLaunch({ confirmedQuantity: 20, minOrderQuantity: 20, contributionPerMeal: 30 }).allowed
    ).toBe(true);
    expect(canTransitionCampaign("REQUESTED", "FULFILLED")).toBe(false);
    expect(() => assertValidTransition("CONFIRMATION_OPEN", "PREPARING")).toThrow();
  });

  it("refuses permanent menu listing after only 1 or 2 profitable batches", () => {
    const twoBatches = evaluateMenuEligibility({
      completedBatches: 2,
      totalBatchesAttempted: 2,
      totalConfirmedOrders: 46,
      totalRequests: 56,
      cumulativeProfit: 180,
      avgContributionPerMeal: 30,
      avgRating: 4.8,
      fulfilmentRate: 1.0,
      repeatPurchaseRate: 0.3,
      priceAcceptanceRate: 1.0,
    });
    expect(twoBatches.meetsAllThresholds).toBe(false);
    expect(twoBatches.recommendedStatus).toBe("NOT_READY");

    const threeBatches = evaluateMenuEligibility({
      completedBatches: 3,
      totalBatchesAttempted: 3,
      totalConfirmedOrders: 70,
      totalRequests: 84,
      cumulativeProfit: 300,
      avgContributionPerMeal: 30,
      avgRating: 4.7,
      fulfilmentRate: 1.0,
      repeatPurchaseRate: 0.32,
      priceAcceptanceRate: 0.96,
    });
    expect(threeBatches.meetsAllThresholds).toBe(true);
    expect(threeBatches.recommendedStatus).toBe("PENDING_REVIEW");
  });

  it("validates Swiggy MCP JSON-RPC 2.0 response schema", () => {
    const good = McpJsonRpcResponseSchema.safeParse({
      jsonrpc: "2.0",
      id: "1",
      result: { content: [{ type: "text", text: "{}" }] },
    });
    expect(good.success).toBe(true);

    const bad = McpJsonRpcResponseSchema.safeParse({ ok: true });
    expect(bad.success).toBe(false);
  });
});
