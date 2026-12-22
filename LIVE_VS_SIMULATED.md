# Live vs Simulated Disclosure — Swiggy Unlisted

Honesty and transparency are core design principles of this prototype.

| Component | Status | Disclosure |
| :--- | :--- | :--- |
| **Swiggy MCP Adapter Transport** | Real protocol implementation | Implements actual JSON-RPC 2.0 `tools/call` against `POST https://mcp.swiggy.com/food` with OAuth 2.1 Bearer header, timeout, and Zod schema validation. |
| **Swiggy MCP Calls in Default Demo** | **Simulated** | Because live OAuth 2.1 + PKCE user tokens are not bundled, default `.env` uses `SWIGGY_MCP_MODE="simulation"` with deterministic fixtures. Every call logs its mode in `McpExecutionRecord`. |
| **Live MCP Testing Status** | Not yet executed live | No live authenticated call to `mcp.swiggy.com/food` was made during offline build; we make zero claim of live integration until tested with a real user token. |
| **Campuses, Students & Requests** | **Simulated** | Adyar Engineering & Tech Campus (Chennai), Aditya Baruah, and 28 cohort students are seeded demonstration records. |
| **Batch Economics Calculations** | **Live server logic** | Real pure functions (`calculateBatchEconomics`), database persistence, transactional guards, and state machine transitions. |
| **Payments & Delivery Tracking** | **Simulated** | Zero real orders, payments, or delivery rider dispatches are triggered. |
| **Permanent Menu Recommendations** | **Simulated / Proposed** | Thresholds (`≥3 batches`, `>₹0 profit`, `≥90% fulfilment`, `≥25% repeat`) are configurable pilot proposals. No live Swiggy menus are ever modified. |
| **Expansion Scenario (9,600 orders/mo)** | **Modelled only** | Illustrative calculation (`100 × 4 × 24 × ₹149 = ₹14,30,400 gross food sales`), NOT measured results or Swiggy revenue. |
