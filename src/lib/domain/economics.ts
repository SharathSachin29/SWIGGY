import { z } from "zod";

export const QuotationInputSchema = z.object({
  sellingPrice: z.number().finite().positive("Selling price must be greater than zero"),
  variableCost: z.number().finite().nonnegative("Variable cost cannot be negative"),
  setupCost: z.number().finite().nonnegative("Batch setup cost cannot be negative"),
  maxBatchCapacity: z
    .number()
    .int("Batch capacity must be a whole number")
    .positive("Batch capacity must be at least 1"),
  minOrderQuantityOverride: z.number().int().positive().optional(),
  prepTimeMinutes: z.number().int().min(15).max(360),
  ingredients: z.array(z.string().min(1)).default([]),
  allergenDeclaration: z.array(z.string().min(1)).default([]),
  deliveryWindowLabel: z.string().min(3),
  deliveryDate: z.string().min(4),
  expiresAt: z.string().min(4),
});

export type QuotationInput = z.infer<typeof QuotationInputSchema>;

export interface BatchEconomics {
  sellingPrice: number;
  variableCost: number;
  setupCost: number;
  contributionPerMeal: number;
  breakEvenQuantity: number;
  minOrderQuantity: number;
  confirmedQuantity: number;
  grossFoodSales: number;
  totalVariableCost: number;
  batchProfit: number;
  marginPercent: number;
  isViableQuote: boolean;
  isProductionUnlocked: boolean;
  mealsToBreakEven: number;
}

/**
 * Pure dynamic batch economics calculator.
 * - Contribution per meal = Selling price - Variable cost
 * - Break-even quantity = ceil(Setup cost / Contribution per meal)
 * - Batch profit = (Confirmed quantity * Contribution per meal) - Setup cost
 */
export function calculateBatchEconomics(params: {
  sellingPrice: number;
  variableCost: number;
  setupCost: number;
  confirmedQuantity: number;
  minOrderQuantityOverride?: number;
}): BatchEconomics {
  const { sellingPrice, variableCost, setupCost, confirmedQuantity, minOrderQuantityOverride } = params;

  const safeQty = Math.max(0, Math.floor(confirmedQuantity));
  const contributionPerMeal = sellingPrice - variableCost;
  const isViableQuote = sellingPrice > 0 && variableCost >= 0 && setupCost >= 0 && contributionPerMeal > 0;

  const breakEvenQuantity = isViableQuote
    ? setupCost === 0
      ? 1
      : Math.ceil(setupCost / contributionPerMeal)
    : Number.POSITIVE_INFINITY;

  const minOrderQuantity = isViableQuote
    ? Math.max(breakEvenQuantity, minOrderQuantityOverride ?? breakEvenQuantity)
    : Number.POSITIVE_INFINITY;

  const grossFoodSales = safeQty * sellingPrice;
  const totalVariableCost = safeQty * variableCost;
  const batchProfit = safeQty * contributionPerMeal - setupCost;
  const marginPercent = sellingPrice > 0 ? (contributionPerMeal / sellingPrice) * 100 : 0;

  const isProductionUnlocked = isViableQuote && safeQty >= minOrderQuantity;
  const mealsToBreakEven = isViableQuote ? Math.max(0, minOrderQuantity - safeQty) : Number.POSITIVE_INFINITY;

  return {
    sellingPrice,
    variableCost,
    setupCost,
    contributionPerMeal,
    breakEvenQuantity,
    minOrderQuantity,
    confirmedQuantity: safeQty,
    grossFoodSales,
    totalVariableCost,
    batchProfit,
    marginPercent,
    isViableQuote,
    isProductionUnlocked,
    mealsToBreakEven,
  };
}

export interface QuoteValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  economics: BatchEconomics | null;
}

export function validateRestaurantQuote(
  input: QuotationInput,
  campaignMaxBudget?: number
): QuoteValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const parsed = QuotationInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
      warnings: [],
      economics: null,
    };
  }

  const data = parsed.data;
  const economics = calculateBatchEconomics({
    sellingPrice: data.sellingPrice,
    variableCost: data.variableCost,
    setupCost: data.setupCost,
    confirmedQuantity: 0,
    minOrderQuantityOverride: data.minOrderQuantityOverride,
  });

  if (economics.contributionPerMeal <= 0) {
    errors.push(
      `Invalid quote: Contribution per meal is ₹${economics.contributionPerMeal} (selling price ₹${data.sellingPrice} must exceed variable cost ₹${data.variableCost}).`
    );
  } else {
    if (economics.minOrderQuantity > data.maxBatchCapacity) {
      errors.push(
        `Unviable capacity: Minimum profitable batch size (${economics.minOrderQuantity} meals) exceeds maximum kitchen capacity (${data.maxBatchCapacity} meals).`
      );
    }
    if (data.minOrderQuantityOverride && data.minOrderQuantityOverride < economics.breakEvenQuantity) {
      errors.push(
        `Minimum order quantity (${data.minOrderQuantityOverride}) cannot be below dynamic break-even (${economics.breakEvenQuantity} meals).`
      );
    }
  }

  const expiryTime = new Date(data.expiresAt).getTime();
  if (Number.isNaN(expiryTime) || expiryTime <= Date.now()) {
    errors.push("Quote expiry must be in the future.");
  }

  if (campaignMaxBudget !== undefined && data.sellingPrice > campaignMaxBudget) {
    warnings.push(
      `Quoted price (₹${data.sellingPrice}) exceeds the campaign's maximum student budget (₹${campaignMaxBudget}). Students will be notified and campaign marked Quote Above Budget.`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    economics: economics.isViableQuote ? economics : null,
  };
}
