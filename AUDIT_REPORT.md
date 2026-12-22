# Final Submission-Readiness Audit Report — Swiggy Unlisted

**Role:** Strict Swiggy Product Director, Senior QA Engineer & Hackathon Judge  
**Audit Date:** 2026-12-22  
**Verdict:** **DEMO-READY WITH HONEST DISCLOSURES** (All core software journeys, calculations, visual responsiveness, and E2E tests verified. Live authenticated Swiggy MCP tool execution requires a real user OAuth 2.1 + PKCE token.)

---

## 1. Visual & UX Audit Summary (Desktop `1280×800` & Mobile `390×844`)

Inspected live rendered screenshots from `next start` using Playwright + Google Chrome across all 7 route states (`/` home, `/onboarding`, `/search?q=Masor%20Tenga`, `/search?q=Luchi%20Alur%20Dom`, `/campaigns/[hero]`, `/restaurant`, `/operations`) plus the Judge Demo Mode drawer:

| Check | Result | Notes |
| :--- | :--- | :--- |
| Horizontal overflow (desktop `1280px`) | **PASS (0/7 pages)** | Exact `1280/1280` across all routes |
| Horizontal overflow (mobile `390px`) | **PASS (0/7 pages)** | Exact `390/390` across all routes |
| Runtime page errors | **PASS (0/14 captures)** | Zero uncaught exceptions |
| Broken `<img>` elements | **PASS (0/14 captures)** | Zero broken image tiles |
| Console errors (after fixes) | **PASS (fixed)** | Removed 404 requests for non-bundled regional dishes via `BUNDLED_DISH_IMAGES` allowlist; added `src/app/icon.svg` to eliminate `/favicon.ico` 404 |

### Issues Found & Fixed During Audit

1. **Non-bundled dish image 404s & fallback clipping:** Replaced runtime `onError`-only handling in [StatusBadge.tsx](file:///c:/Users/SHARATH%20SACHIN%20S/Desktop/SWIGGY/src/components/StatusBadge.tsx) with an explicit `BUNDLED_DISH_IMAGES` allowlist and adaptive `compact` monogram rendering for square thumbnails (`Kothu Parotta` → `KP`), plus honest `"Photo pending pilot shoot"` label on large cards (`Luchi and Alur Dom`).
2. **Chart reference-label clipping:** Increased top margin and adjusted `Break-even: 20` / `Now: 16` label placement in [ProfitabilityCalculator.tsx](file:///c:/Users/SHARATH%20SACHIN%20S/Desktop/SWIGGY/src/components/ProfitabilityCalculator.tsx) so neither label clips at desktop or mobile widths.
3. **Orphan desktop grid card:** Updated `/` missing-dishes grid to a balanced `xl:grid-cols-4` when 4 dishes are displayed so no orphan card sits alone on row 2.
4. **Menu recommendation badge semantics:** Updated `/restaurant` permanent menu recommendation pills from generic campaign states (`Batch viable` / `Requested`) to accurate states (`Menu ready`, `2/3 batches`, `Approved`, `Declined`).
5. **Operations page density & cumulative clarity:** Collapsed the MCP inspector panel by default on `/operations`, widened funnel Y-axis (`width={136}`) so `"Confirmed Orders"` fits cleanly on one line, and added explicit footnote distinguishing current-table batch totals from multi-batch historical cumulative menu metrics.
6. **Live demo UX bug in `simulate_confirmations`:** Found during independent QA that sorting student accounts alphabetically caused `aditya@demo.unlisted.in` to be auto-confirmed before `@sim.unlisted.in` cohort users, stealing Aditya's personal confirm action. Fixed in [demo/route.ts](file:///c:/Users/SHARATH%20SACHIN%20S/Desktop/SWIGGY/src/app/api/demo/route.ts) to select only `@sim.unlisted.in` cohort accounts.
7. **Mobile home text wrapping:** Prevented `"24 req · 16 conf"` from wrapping awkwardly on `390px` viewports and stacked campus/hometown metadata cleanly on mobile.
8. **Favicon 404:** Added [icon.svg](file:///c:/Users/SHARATH%20SACHIN%20S/Desktop/SWIGGY/src/app/icon.svg) (`U` mark in `#FC5A1C`).

---

## 2. Swiggy MCP Official Documentation & Live Probe Verification

Verified directly against live official Swiggy MCP infrastructure (read-only metadata endpoints — zero credentials fabricated):

| Endpoint | Verified Response |
| :--- | :--- |
| `GET https://mcp.swiggy.com/.well-known/oauth-authorization-server` | **`HTTP 200`** — `issuer: "https://mcp.swiggy.com/auth"`, `authorization_endpoint: ".../auth/authorize"`, `token_endpoint: ".../auth/token"`, `code_challenge_methods_supported: ["S256"]`, `scopes_supported: ["mcp:tools", "mcp:resources", "mcp:prompts"]` |
| `GET https://mcp.swiggy.com/.well-known/oauth-protected-resource` | **`HTTP 200`** — `resource: "https://mcp.swiggy.com"`, `bearer_methods_supported: ["header"]`, `resource_signing_alg_values_supported: ["RS256"]` |
| `POST https://mcp.swiggy.com/food` (unauthenticated) | **`HTTP 401`** — `{"error": "invalid_token", "error_description": "Authentication required"}` |

### Remaining Limitation (Honest Disclosure)
- `.env` is configured with `SWIGGY_MCP_MODE="simulation"` and **no `SWIGGY_MCP_ACCESS_TOKEN`**. Because Swiggy MCP requires an interactive **phone + OTP OAuth 2.1 + PKCE** user session to mint a Bearer JWT, **no authenticated live `search_menu` / `get_restaurant_menu` call was executed** in this audit.
- The app transparently displays `SIMULATION MODE` / `SIMULATED FIXTURES` in the UI and MCP Inspector panel and logs every call in `McpExecutionRecord`.

---

## 3. Independent Economics, Lifecycle & Test Verification

| Suite | Result | Details |
| :--- | :--- | :--- |
| **Vitest unit tests (`npm test`)** | **18 / 18 PASS** | Dynamic break-even (`⌈Setup / Contrib⌉`), negative/zero contribution rejection, capacity check, alias matching, generic `"fish"` collision guard, compatibility checks, duplicate/overbooking/expiry guards, state transitions, multi-batch menu graduation, JSON-RPC schema validation. |
| **Independent live QA script (`scripts/qa-independent.ts`)** | **34 / 34 PASS** | Verified exact hero math (`16/20` → `−₹120` locked; `20th` → `THRESHOLD_REACHED`; cancel → re-locked; `24` → `₹3,576` gross, `₹2,856` var., `₹600` setup, `+₹120` profit), role checks (`403`), zero/negative quotes (`400`), quote-above-budget flagging, expired duck campaign block (`409`), direct lifecycle skip block (`409`), full `ACCEPT → PREPARING → OUT_FOR_DELIVERY → FULFILLED`, 3-batch menu eligibility, and modelled expansion numbers (`9,600/mo`, `₹14,30,400/mo`). |
| **Playwright E2E (`npm run test:e2e`, Google Chrome)** | **2 / 2 PASS** | Desktop (`1280×800`, `6.0s`) & Mobile (`390×844`, `5.0s`): full connected flow across `/`, `/search`, `/campaigns/[id]`, `/restaurant`, and `/operations`. |
| **Production build (`npm run build`)** | **PASS** | All 17 routes compiled cleanly with zero lint/type errors. |

---

## 4. Simulation vs Real Activity Audit

- Every seeded campus (`Adyar Engineering & Tech Campus (Simulated)`), student cohort (`28` `@sim.unlisted.in` accounts), demand campaign, batch event, payment confirmation, and feedback entry is explicitly tagged with `isSimulated` / `"Simulated demonstration data"` / `"Simulated demo batch"`.
- Three demand levels are strictly separated on every campaign screen and in Operations: **Predicted Interest** (41 — never unlocks production) vs **Explicit Requests** (24) vs **Confirmed Purchase Commitments** (16 / 20 min).
- Modelled expansion scenario (`100 × 4 × 24 = 9,600 orders/mo`, `₹14,30,400 gross food sales`) displays a prominent **`NOT MEASURED`** badge and disclaimer that it is not measured pilot data or Swiggy revenue.
- **No single-batch menu promotion:** Masor Tenga starts at `2/3 batches` with **Approve listing** disabled; it unlocks only after the 3rd fulfilled batch passes all 5 thresholds (`≥3 batches`, `>₹0 profit`, `≥90% fulfilment`, `≥25% repeat rate`, `≥4.0 rating`).

---

## 5. Evaluation Against Official Judging Criteria

| Criterion | Assessment | Evidence |
| :--- | :--- | :--- |
| **1. Problem–Solution Fit** | **Strong** | Clear shift from *existing menu discovery* to *unmet demand-to-supply creation*, grounded in Aditya's regional food gap (`Masor Tenga`, `Khar`, `Til Pitha` in Chennai). |
| **2. Core User Journey** | **Strong** | All 6 pages share persistent SQLite state with working buttons, guards, failure handling (`Assamese Duck Curry` insufficient demand), fulfilment tracking, feedback, and menu recommendations. |
| **3. Swiggy MCP Usage** | **Credible / Transparent** | Live OAuth 2.1 + PKCE metadata endpoints verified (`HTTP 200`, `401` on unauth `/food`). Adapter uses only verified read-only discovery tools with clean simulation fallback; live token-gated test remains a documented prerequisite. |
| **4. Practical Feasibility** | **Strong** | Real break-even unit economics, conservative availability matching, role-gated mutations, multi-batch menu graduation, incremental vs substitution framework, and zero real orders/payments during pilot prototype. |

---

## 6. Exact 3-Minute Demonstration Steps

1. **Start app:** `npm.cmd run dev` (or `npm.cmd run start` after `npm.cmd run build`), open `http://localhost:3000`.
2. **Reset if needed:** Click **Demo Mode** (top-right) → **Reset Complete Demonstration**.
3. **0:00–0:30 — Student Home (`/`):** Show `"Good afternoon, Aditya."`, `"A taste of home, wherever you study."`, budget `₹150/meal`, and **Missing from your local menus** (`Masor Tenga` ₹149 quoted, `Khar`, `Til Pitha`, `Luchi and Alur Dom` uncertain).
4. **0:30–1:00 — Regional Search & Swiggy MCP (`/search`):** Search `Maasor Tenga` → show alias normalization, 4 checked menus, `"Can't find Masor Tenga nearby?"`, and expand **Swiggy MCP Integration Inspector** (`SIMULATION MODE`).
5. **1:00–1:40 — Campaign & Production Lock (`/campaigns/[id]`):** Click **Open campaign**. Point out separated counts (`41` predicted vs `24` requested vs `16/20` confirmed), `−₹120` profit, and **Production locked**.
6. **1:40–2:10 — Break-even & Unlock:** Open **Demo Mode** → **Reach 24 confirmed meals**. Observe live transition to **Batch viable / Production unlocked**, Gross `₹3,576`, Variable `₹2,856`, Setup `₹600`, Profit **`+₹120`**.
7. **2:10–2:35 — Partner Desk & Fulfilment (`/restaurant`):** Switch role to **Partner Kitchen**, view match score (`87/100`), unclipped break-even curve, and click **Demo Mode → Simulate batch fulfilment** + **Generate repeat-purchase feedback**. Scroll to **Permanent menu recommendations** (`Masor Tenga` now **3/3 batches — Menu ready**).
8. **2:35–3:00 — Swiggy Operations (`/operations`):** Show demand-to-supply funnel, demand clusters, partner profit table, incremental split, `NOT MEASURED` modelled expansion (`9,600 orders/mo`), and multi-batch permanent menu pipeline.

**Continuous silent browser recording:** generated via `npx.cmd tsx scripts/record-demo.ts` at `demo-output/swiggy-unlisted-walkthrough.webm` (pair with [VIDEO_SCRIPT.md](file:///c:/Users/SHARATH%20SACHIN%20S/Desktop/SWIGGY/VIDEO_SCRIPT.md) for spoken narration).

---

## 7. Remaining Limitations

1. **No authenticated live Swiggy MCP token:** Requires interactive phone + OTP OAuth 2.1 + PKCE login by a Swiggy account holder to populate `SWIGGY_MCP_ACCESS_TOKEN` and switch `SWIGGY_MCP_MODE="live"`.
2. **Partial dish photography:** 5 regional dishes have bundled AI-generated editorial photography (`masor-tenga.jpg`, `khar.jpg`, `til-pitha.jpg`, `duck-curry.jpg`, `litti-chokha.jpg`); remaining dishes show clean typography cards (`"Photo pending pilot shoot"`) due to image-generation rate limits during build.
3. **Silent automated demo recording:** `scripts/record-demo.ts` captures a real continuous `.webm` browser walkthrough with no voiceover audio; narration must be recorded using [VIDEO_SCRIPT.md](file:///c:/Users/SHARATH%20SACHIN%20S/Desktop/SWIGGY/VIDEO_SCRIPT.md).
4. **Simulated student demand & economics:** All pilot counts, repeat rates, and `68%` incremental order split are illustrative demonstration data requiring a real campus holdout pilot to validate.
