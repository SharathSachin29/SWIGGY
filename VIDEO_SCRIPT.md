# 3-Minute Video Walkthrough Script — Swiggy Unlisted

- **0:00 – 0:20 (The Problem):**
  *"Every year, millions of students move across India for college and lose access to the regional food they grew up eating. Existing delivery apps are great at helping you discover dishes restaurants already sell — but they have no way to tell a restaurant what dishes students want that aren't on the menu yet."*

- **0:20 – 0:45 (Personalised Onboarding & Gap Detection):**
  Open `/` as **Aditya Baruah** from Guwahati, studying in Chennai. Point out `"Good evening, Aditya. A taste of home, wherever you study."` Show `/onboarding` where regional suggestions are optional and explicitly selected (`Masor Tenga`, `Khar`, `Til Pitha`, budget ₹150). Return to `/` and highlight **Missing from your local menus**.

- **0:45 – 1:10 (Swiggy MCP Search & Aggregated Demand):**
  Search `Maasor Tenga` on `/search`. Show the alias normalization, search scope evidence, and expand the **Swiggy MCP Integration Inspector** (`POST https://mcp.swiggy.com/food`, read-only `search_restaurants`, `search_menu`, `get_restaurant_menu`, transparently running in Simulation Mode). Open the existing compatible **Masor Tenga** campus campaign showing separate counts: Predicted Interest vs Explicit Requests vs Confirmed Orders.

- **1:10 – 1:40 (Restaurant Quotation & Break-even Economics):**
  Switch to **Partner Kitchen** via Demo Mode and open `/restaurant`. Show the explainable matching score and interactive profitability calculator: Selling price ₹149, Variable cost ₹119, Contribution ₹30, Setup cost ₹600 → dynamic break-even **20 meals**. Note that quotes with zero/negative contribution are blocked automatically.

- **1:40 – 2:10 (Threshold Unlocks Production):**
  Show the campaign at **16 confirmed meals** (**−₹120 profit, Production Locked**). Use Demo Mode to simulate confirmations reaching **24 confirmed meals**: Gross food sales **₹3,576**, Variable cost **₹2,856**, Setup cost **₹600**, Illustrative batch profit **+₹120**. Production automatically unlocks.

- **2:10 – 2:35 (Fulfilment & Repeat Demand):**
  Click **Accept viable batch → Start preparing → Out for delivery → Mark fulfilled** (or simulate via Demo Mode). Show student tracking timeline and post-meal feedback + repeat-order intent capture.

- **2:35 – 3:00 (Swiggy Operations & Permanent Menu Graduation):**
  Open `/operations`. Show the **Demand-to-Supply Funnel**, campus demand clusters, incremental vs substitution framework, and clearly labelled **modelled expansion scenario** (`100 campuses × 4 batches/mo × 24 meals = 9,600 monthly orders, ₹14,30,400 gross food sales`). Close on **Permanent Menu Recommendations** — only unlocked after **3 completed batches**, positive cumulative profit, ≥90% fulfilment, and ≥25% repeat intent.
