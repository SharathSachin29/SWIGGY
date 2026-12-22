import type { AvailabilityStatus } from "./constants";

export function normalizeDishName(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(
      /\b(style|authentic|traditional|homemade|homestyle|special|curry|dish|combo|meal|bowl|plate|with|and|rice|bhaat)\b/g,
      " "
    )
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const GENERIC_FOOD_WORDS = new Set([
  "fish",
  "chicken",
  "mutton",
  "duck",
  "egg",
  "paneer",
  "veg",
  "vegetable",
  "dal",
  "roti",
  "parotta",
  "dosa",
  "pitha",
  "stew",
]);

export function tokenize(input: string): string[] {
  return normalizeDishName(input)
    .split(" ")
    .filter((t) => t.length >= 2);
}

export function levenshteinDistance(a: string, b: string): number {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  if (s === t) return 0;
  if (s.length === 0) return t.length;
  if (t.length === 0) return s.length;

  const matrix: number[][] = Array.from({ length: s.length + 1 }, () =>
    Array(t.length + 1).fill(0)
  );

  for (let i = 0; i <= s.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= t.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= s.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[s.length][t.length];
}

export function similarityScore(a: string, b: string): number {
  const na = normalizeDishName(a);
  const nb = normalizeDishName(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) {
    const shorter = Math.min(na.length, nb.length);
    const longer = Math.max(na.length, nb.length);
    return Math.min(0.96, 0.78 + (shorter / longer) * 0.18);
  }

  const maxLen = Math.max(na.length, nb.length);
  const levSim = 1 - levenshteinDistance(na, nb) / maxLen;

  const ta = new Set(tokenize(a));
  const tb = new Set(tokenize(b));
  let overlap = 0;
  let distinctiveOverlap = 0;
  for (const token of ta) {
    if (tb.has(token)) {
      overlap++;
      if (!GENERIC_FOOD_WORDS.has(token)) distinctiveOverlap++;
    }
  }
  // Single generic food noun overlap (e.g., "fish" between Assamese & Kerala fish curry)
  // must NOT trigger a false fuzzy match between distinct regional dishes.
  const tokenSim =
    ta.size + tb.size > 0
      ? distinctiveOverlap > 0
        ? (2 * overlap) / (ta.size + tb.size)
        : (2 * overlap) / (ta.size + tb.size) * 0.45
      : 0;

  return Number(Math.max(levSim, tokenSim * 0.92).toFixed(3));
}

export interface DishCandidate {
  id: string;
  canonicalName: string;
  aliases: string[];
}

export function matchQueryToCanonicalDish(
  query: string,
  catalog: DishCandidate[]
): { dish: DishCandidate | null; confidence: number; matchedTerm: string | null } {
  let bestDish: DishCandidate | null = null;
  let bestScore = 0;
  let bestTerm: string | null = null;

  for (const dish of catalog) {
    const terms = [dish.canonicalName, ...dish.aliases];
    for (const term of terms) {
      const score = similarityScore(query, term);
      if (score > bestScore) {
        bestScore = score;
        bestDish = dish;
        bestTerm = term;
      }
    }
  }

  if (bestScore < 0.62) {
    return { dish: null, confidence: bestScore, matchedTerm: null };
  }
  return { dish: bestDish, confidence: bestScore, matchedTerm: bestTerm };
}

export interface MenuCandidateItem {
  restaurantId: string;
  restaurantName: string;
  dishName: string;
  price: number;
  inStock: boolean;
}

export interface AvailabilityClassification {
  status: AvailabilityStatus;
  confidenceScore: number;
  matchedItem: MenuCandidateItem | null;
  partialMatches: Array<MenuCandidateItem & { score: number }>;
  reason: string;
}

/**
 * Classifies dish availability using canonical name + aliases + fuzzy matching.
 * Never claims UNAVAILABLE from a single empty raw query alone; accounts for
 * alias searches, partial matches (UNCERTAIN), and search scope coverage.
 */
export function classifyMenuAvailability(params: {
  canonicalName: string;
  aliases: string[];
  menuItems: MenuCandidateItem[];
  queriesExecuted: number;
  restaurantsChecked: number;
  hadAdapterError?: boolean;
}): AvailabilityClassification {
  const {
    canonicalName,
    aliases,
    menuItems,
    queriesExecuted,
    restaurantsChecked,
    hadAdapterError = false,
  } = params;

  const targetTerms = [canonicalName, ...aliases];
  const scored: Array<MenuCandidateItem & { score: number }> = [];

  for (const item of menuItems) {
    let bestForItem = 0;
    for (const term of targetTerms) {
      const score = similarityScore(term, item.dishName);
      if (score > bestForItem) bestForItem = score;
    }
    if (bestForItem >= 0.48) {
      scored.push({ ...item, score: bestForItem });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0] ?? null;

  if (top && top.score >= 0.8 && top.inStock) {
    return {
      status: "AVAILABLE",
      confidenceScore: top.score,
      matchedItem: top,
      partialMatches: scored.slice(0, 5),
      reason: `Exact/alias match found ("${top.dishName}" at ${top.restaurantName}, ₹${top.price}).`,
    };
  }

  if (top && top.score >= 0.8 && !top.inStock) {
    return {
      status: "UNCERTAIN",
      confidenceScore: top.score,
      matchedItem: top,
      partialMatches: scored.slice(0, 5),
      reason: `Listed at ${top.restaurantName} ("${top.dishName}") but currently out of stock.`,
    };
  }

  if (top && top.score >= 0.62) {
    return {
      status: "UNCERTAIN",
      confidenceScore: top.score,
      matchedItem: null,
      partialMatches: scored.slice(0, 5),
      reason: `Possible fuzzy match found ("${top.dishName}" at ${top.restaurantName}, similarity ${Math.round(top.score * 100)}%). Needs human/menu verification.`,
    };
  }

  if (hadAdapterError || queriesExecuted < 2 || restaurantsChecked < 2) {
    return {
      status: "UNCERTAIN",
      confidenceScore: 0.25,
      matchedItem: null,
      partialMatches: scored.slice(0, 5),
      reason: `Insufficient search evidence (${queriesExecuted} query, ${restaurantsChecked} menus checked${hadAdapterError ? ", adapter error" : ""}). Cannot confirm unavailability yet.`,
    };
  }

  return {
    status: "UNAVAILABLE",
    confidenceScore: 0.91,
    matchedItem: null,
    partialMatches: scored.slice(0, 5),
    reason: `No match across ${queriesExecuted} normalized/alias queries and ${restaurantsChecked} checked restaurant menus inside the selected campus radius.`,
  };
}
