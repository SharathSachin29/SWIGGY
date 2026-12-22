# Swiggy Unlisted — Food for Thought 2.0 Prototype

**Swiggy Unlisted** turns unmet regional food searches into commercially viable restaurant batches — and graduates proven winners into permanent menu listings.

Instead of restaurants guessing which new dishes might sell, students explicitly select regional dishes they miss, the **Regional Food Intelligence Engine** checks local menu gaps via the **Swiggy MCP adapter**, compatible campus requests are pooled, partner kitchens submit break-even batch quotes, and production unlocks **only after confirmed orders cover setup cost**.

---

## Quick Start (Local)

```bash
# 1. Install dependencies
npm install

# 2. Copy env example (defaults to SQLite + Swiggy MCP Simulation Mode)
cp .env.example .env

# 3. Create SQLite database & seed the Masor Tenga Chennai campus scenario
npm run db:push
npm run db:seed

# 4. Run development server
npm run dev
```

Open `http://localhost:3000`.

### Optional: Production Build

```bash
npm run build
npm run start
```

### Automated Tests

```bash
# Unit & business-logic suite (Vitest)
npm test

# TypeScript check
npm run typecheck

# End-to-end Playwright suite (requires built app or running server)
npx playwright install chromium
npm run test:e2e
```

---

## Core Demonstration Scenario (3 Minutes)

1. Open **Discover (`/`)** as **Aditya Baruah** (from Guwahati, studying at the simulated Adyar Engineering & Tech Campus, Chennai, ₹150 meal budget).
2. Inspect **Missing from your local menus** (`Masor Tenga`, `Khar`, `Til Pitha`).
3. Click **Search** for `Masor Tenga` (or alias `Maasor Tenga`) to see multi-query menu gap verification and the collapsible **Swiggy MCP Integration Inspector**.
4. Open the **Masor Tenga** campaign (`/campaigns/...`). Initially **16 / 20 confirmed meals**, batch profit **−₹120**, **Production locked**.
5. Open **Demo Mode** (top-right button) → click **Reach 24 confirmed meals** (Gross sales **₹3,576**, Variable cost **₹2,856**, Setup cost **₹600**, Illustrative profit **+₹120**, Production unlocked).
6. Switch active account in Demo Mode to **East Coast Regional Kitchen** → visit **Restaurant (`/restaurant`)** → inspect the break-even curve and submit/accept/prepare/fulfil the batch.
7. Trigger **Generate repeat-purchase feedback** → view **Permanent Menu Recommendation** unlock after 3 completed batches.
8. Visit **Operations (`/operations`)** to inspect the demand-to-supply funnel, campus clusters, incremental vs substitution split, and clearly labelled modelled expansion scenario (`100 × 4 × 24 = 9,600 orders/month`).

---

## Swiggy MCP Integration

Verified against official Swiggy Builders Club MCP documentation (`https://mcp.swiggy.com/food`, Streamable HTTP JSON-RPC 2.0, OAuth 2.1 + PKCE).

- **Read-only discovery tools used:** `search_restaurants`, `search_menu`, `get_restaurant_menu` (and `get_addresses` documented as optional read-only).
- **Never called during prototype:** ordering, payment, cart mutation, or live menu editing tools.
- **Modes:**
  - `SIMULATION` (default): deterministic local fixtures logged transparently in `McpExecutionRecord`.
  - `LIVE_MCP`: activated only when `SWIGGY_MCP_MODE="live"` and a valid OAuth 2.1 Bearer token is supplied in `SWIGGY_MCP_ACCESS_TOKEN`. Falls back transparently to simulation on errors/timeouts.

See [ARCHITECTURE.md](./ARCHITECTURE.md) and [LIVE_VS_SIMULATED.md](./LIVE_VS_SIMULATED.md).

---

## Deployment

- **SQLite (local / container demo):** Works out of the box with `DATABASE_URL="file:./dev.db"`.
- **PostgreSQL (cloud deployment, e.g., Vercel + Neon/Supabase):** Change `provider = "postgresql"` in `prisma/schema.prisma`, set `DATABASE_URL`, run `prisma db push && npm run db:seed`.
- Never commit `.env` or expose `SWIGGY_MCP_ACCESS_TOKEN` to client components.
