# Architecture Overview — Swiggy Unlisted

```
┌─────────────────────────────────────────────────────────────────────┐
│                     Next.js 15 App Router UI                        │
│   Student (/ , /onboarding, /search, /campaigns/[id])               │
│   Restaurant Partner (/restaurant)  ·  Operations (/operations)     │
│   Shared AppShell + Role Switcher & Judge Demo Controls             │
└───────────────────────────────┬─────────────────────────────────────┘
                                │ REST JSON API (Zod-validated + role checks)
┌───────────────────────────────▼─────────────────────────────────────┐
│                     Server Domain & Service Layer                   │
│  • matching.ts        — Normalization, Levenshtein, alias matching  │
│  • aggregation.ts     — Budget/window/diet compatibility & score    │
│  • economics.ts       — Contribution, ⌈Setup/Contrib⌉, batch profit │
│  • lifecycle.ts       — State machine, duplicate/capacity/expiry    │
│  • menu-discovery.ts  — Multi-batch permanent menu threshold engine │
│  • mcp/adapter.ts     — Swiggy Food MCP (Live JSON-RPC / Simulated) │
└───────────────────────────────┬─────────────────────────────────────┘
                                │
        ┌───────────────────────┴───────────────────────┐
        ▼                                               ▼
┌──────────────────────┐                     ┌────────────────────────┐
│  Prisma ORM (SQLite) │                     │  Swiggy Builders Club  │
│  20 relational models│                     │  Food MCP (read-only)  │
│  Unique constraints  │                     │  mcp.swiggy.com/food   │
└──────────────────────┘                     └────────────────────────┘
```

## Key Safeguards

1. **Three-tier demand separation:** `predictedInterestCount` (from food profiles) never counts toward `explicitRequestCount` or `confirmedOrderCount`. Only `confirmedOrderCount` unlocks kitchen production.
2. **Database-level duplicate prevention:** `@@unique([campaignId, userId])` on `OrderConfirmation`, `@@unique([batchId, userId])` on `CustomerFeedback`, `@@unique([studentProfileId, dishId])` on `FoodPreference`.
3. **Atomic transactions:** Confirmations, cancellations, quote replacements, and batch status transitions execute inside `prisma.$transaction`.
4. **Role-gated mutations:** Submitting quotes, advancing batch production, and approving permanent menu recommendations require `RESTAURANT` or `OPERATIONS` session role (HMAC-signed HTTP-only cookie).
5. **Conservative unavailability classification:** `classifyMenuAvailability()` returns `UNCERTAIN` on single-query searches, out-of-stock matches, fuzzy partial matches (0.56–0.79), or MCP adapter errors.
