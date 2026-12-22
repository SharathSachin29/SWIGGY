export interface CompatibilityInput {
  requestDishId: string;
  requestCampusId: string;
  requestMaxPrice: number;
  requestDate: string;
  requestWindow: string;
  requestDietary: string;
  campaignDishId: string;
  campaignCampusId: string;
  campaignMinBudget: number;
  campaignMaxBudget: number;
  campaignDate: string;
  campaignWindowLabel: string;
  campaignDietary: string;
  quotedSellingPrice?: number | null;
}

export interface CompatibilityResult {
  compatible: boolean;
  reasons: string[];
  blockers: string[];
  effectivePriceCeiling: number;
}

export function isDietaryCompatible(requestDiet: string, campaignDiet: string): boolean {
  const req = requestDiet.toUpperCase();
  const camp = campaignDiet.toUpperCase();
  if (camp === "ANY") return true;
  if (req === camp) return true;
  // Veg campaign can satisfy non-veg/eggetarian request only if student didn't require meat;
  // strictly block VEG student from joining NON_VEG or EGGETARIAN dish campaign.
  if (req === "VEG" && (camp === "NON_VEG" || camp === "EGGETARIAN")) return false;
  if (req === "EGGETARIAN" && camp === "NON_VEG") return false;
  return true;
}

export function isWindowCompatible(reqWindow: string, campaignWindowLabel: string): boolean {
  const a = reqWindow.toLowerCase();
  const b = campaignWindowLabel.toLowerCase();
  const slots = ["breakfast", "lunch", "tiffin", "evening", "dinner"];
  for (const slot of slots) {
    if (a.includes(slot) && b.includes(slot)) return true;
  }
  return a === b;
}

/**
 * Checks whether a student request can safely be aggregated into an existing campaign.
 * Prevents combining incompatible budgets, delivery windows, campuses, dishes, or diets.
 */
export function checkRequestCampaignCompatibility(
  input: CompatibilityInput
): CompatibilityResult {
  const blockers: string[] = [];
  const reasons: string[] = [];

  if (input.requestDishId !== input.campaignDishId) {
    blockers.push("Different dish");
  }
  if (input.requestCampusId !== input.campaignCampusId) {
    blockers.push("Different campus catchment");
  }
  if (input.requestDate !== input.campaignDate) {
    blockers.push(`Delivery date mismatch (${input.requestDate} vs ${input.campaignDate})`);
  }
  if (!isWindowCompatible(input.requestWindow, input.campaignWindowLabel)) {
    blockers.push(`Delivery window mismatch (${input.requestWindow} vs ${input.campaignWindowLabel})`);
  }
  if (!isDietaryCompatible(input.requestDietary, input.campaignDietary)) {
    blockers.push(
      `Dietary conflict: ${input.requestDietary} student cannot join a ${input.campaignDietary} campaign`
    );
  }

  // Budget compatibility:
  // If a quote exists, request must afford the quoted selling price.
  // Otherwise, request max price must be within ₹40 of the campaign's affordable range so
  // incompatible price expectations aren't pooled blindly.
  if (input.quotedSellingPrice !== undefined && input.quotedSellingPrice !== null) {
    if (input.requestMaxPrice < input.quotedSellingPrice) {
      blockers.push(
        `Budget ₹${input.requestMaxPrice} is below the quoted offer price of ₹${input.quotedSellingPrice}`
      );
    } else {
      reasons.push(`Affordable at quoted price ₹${input.quotedSellingPrice}`);
    }
  } else {
    const minBand = input.campaignMinBudget - 30;
    const maxBand = input.campaignMaxBudget + 40;
    if (input.requestMaxPrice < minBand) {
      blockers.push(
        `Budget ₹${input.requestMaxPrice} is below compatible campaign price band (₹${input.campaignMinBudget}–₹${input.campaignMaxBudget})`
      );
    } else if (input.requestMaxPrice > maxBand) {
      reasons.push(
        `Higher budget ₹${input.requestMaxPrice} can share batch only if final offer ≤ ₹${input.campaignMaxBudget}`
      );
    } else {
      reasons.push(`Compatible budget band (₹${input.campaignMinBudget}–₹${input.campaignMaxBudget})`);
    }
  }

  const effectivePriceCeiling =
    input.quotedSellingPrice !== undefined && input.quotedSellingPrice !== null
      ? input.quotedSellingPrice
      : Math.min(input.requestMaxPrice, input.campaignMaxBudget);

  if (blockers.length === 0) {
    reasons.push("Same canonical dish, campus, delivery date, and dietary profile");
  }

  return {
    compatible: blockers.length === 0,
    reasons,
    blockers,
    effectivePriceCeiling,
  };
}

export interface MatchingScoreBreakdown {
  totalScore: number; // 0-100
  affordabilityScore: number; // 0-25
  demandConcentrationScore: number; // 0-25
  windowAlignmentScore: number; // 0-25
  restaurantSuitabilityScore: number; // 0-25
  explanation: string;
}

export function computeExplainableMatchScore(params: {
  explicitRequests: number;
  targetBreakEven: number;
  avgStudentBudget: number;
  estimatedOrQuotedPrice: number;
  windowMatchRatio: number; // 0-1
  restaurantCuisineFit: number; // 0-1
  restaurantRating: number; // 1-5
}): MatchingScoreBreakdown {
  const {
    explicitRequests,
    targetBreakEven,
    avgStudentBudget,
    estimatedOrQuotedPrice,
    windowMatchRatio,
    restaurantCuisineFit,
    restaurantRating,
  } = params;

  const affordabilityRatio =
    estimatedOrQuotedPrice > 0 ? avgStudentBudget / estimatedOrQuotedPrice : 1;
  const affordabilityScore = Math.round(
    Math.min(25, Math.max(0, (affordabilityRatio - 0.75) * 60))
  );

  const densityRatio = targetBreakEven > 0 ? explicitRequests / targetBreakEven : 0;
  const demandConcentrationScore = Math.round(Math.min(25, Math.max(0, densityRatio * 22)));

  const windowAlignmentScore = Math.round(
    Math.min(25, Math.max(0, windowMatchRatio * 25))
  );

  const normalizedRating = Math.min(1, Math.max(0, (restaurantRating - 3.0) / 2.0));
  const restaurantSuitabilityScore = Math.round(
    Math.min(25, (restaurantCuisineFit * 0.7 + normalizedRating * 0.3) * 25)
  );

  const totalScore =
    affordabilityScore +
    demandConcentrationScore +
    windowAlignmentScore +
    restaurantSuitabilityScore;

  const explanation =
    totalScore >= 80
      ? "Strong commercial fit: concentrated student requests, aligned price band, and capable partner kitchen."
      : totalScore >= 60
      ? "Promising pilot candidate: needs a few more compatible confirmations or tight cost engineering."
      : "Early signal: predicted interest exists, but explicit demand or price fit is not yet batch-ready.";

  return {
    totalScore,
    affordabilityScore,
    demandConcentrationScore,
    windowAlignmentScore,
    restaurantSuitabilityScore,
    explanation,
  };
}
