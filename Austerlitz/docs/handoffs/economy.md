# Economy

## Scope

Route `/Section/Economy` shows warehouse, production-site, and build/maintain information for Europe, Caribbean, and India. Sphere tabs have Build & Maintain and Production modes. Tax Revenue is a tab on `/Section/Intelligence`.

## Main files

- Controller/template: `App/economyController.js`, `Templates/economyTemplate.html`
- Tax Revenue tab: see [Intelligence](intelligence.md)
- Focused client modules: `App/economy/economyConfigFactory.js`, `economyParseUtilsFactory.js`, `economyResourceFactory.js`, `economySphereFactory.js`, `economyProductionFactory.js`, `economyChainPlannerFactory.js`, `economyTradeFactory.js`
- Report API: `Controllers/TurnReportApiController.EconomySummary.cs`
- Import parser: `Services/TurnReportImportService.Economy.cs`
- Data model: `Austerlitz.DAL/TR_Economy*.cs`
- Computed-summary migration: `database/2026-07-11-create-tr-economy-computed-summary.sql`
- Banner integration: `App/menuController.js`

## Rules

Warehouses 1–3 correspond to the regional spheres. Economy writes the computed report summary, not turnsheet orders. Build-fund changes notify the navigation banner through the `economyBuildFundsChanged` event. Opening Economy reloads the turn report and turnsheet, and the screen refreshes if the menu later replaces the turn report.

Build & Maintain `Maint Citz` uses the midpoint of the rulebook attrition range: `CEILING(Work * Cits, 1)`. Cits per site is Factory 90, Weaving 37.5, Mint 7.5, Estate 30, Sheep/Horse/Vineyard 22.5, Lumber 60, Quarry/Mine 120, Barracks 0. Build citizens stay `Build * 1500`. Europe hides Zinc Mine, and Caribbean and India hide Mints and Prime Sheep/Horse farms, unless that row has work or a build.

Production uses rulebook 2.8.2 and 2.8.5. Random ranges use the midpoint. A site whose population density is outside its table limits still counts as Work and still pays maintenance, and it produces nothing. Prime estates, sheep, and horses add 20%, 40%, and 40%. Estate food is `75 * 1.5 * CF`, with CF from the climate table for the site y and the turn month. Vineyards produce only in September to December. Colonial mines use the colony yields. Weaving uses 2 wool per textile, including wool produced this month. Factories use 1 ore, 5 textiles, and 20 wood per 100 EcPts in Europe, and the same materials produce 75 EcPts in the colonies. Zinc is optional: 6 zinc per factory cuts that factory's ore use by 35%. Mints use 15 gold at 37,500 LD each when gold allows, and a mint needs at least 10 gold to run. Production order is raw materials, then weaving, then factories and mints.

Taxes use warehouse inhabitants. Europe is home inhabitants times the nation rate, plus foreigners times 4. Caribbean and India are inhabitants times 3. Production-site maintenance LD is still charged on the Europe Sphere Finances pane, matching the turn-report total.

Build & Maintain `Recc` is extra sites from the chain planner. Food need is 1 per 1,000 inhabitants, plus foreigners in Europe, plus 1 per 1,000 soldiers in that sphere. Estate Recc is the extra ordinary estates needed so warehouse food plus estate produce stays at or above zero for 12 months, using each month's climate factor. The factory chain is sized to current working factories: textiles, wool, wood, and ore, with zinc in the colonies when it cuts ore use. Warehouse stock of those goods covers a shortfall for up to 12 months before more sites are recommended. Wine Recc uses marine wine need, wine stock in all three warehouses, and vineyard produce in September to December. Prime estates and prime sheep are not recommended, because those tiles are limited. When maximum factory and mill output needs more weaving, sheep, lumber, or ore sites, that count is shown in brackets after Recc.

`LD (Mny) in Barracks` stays on one line. It starts from the turn-report barracks money in that sphere. TS01 rows that move louisdore from one of those barracks to that sphere's warehouse are subtracted, and the same amount is added to Starting Revenue. That money stays in Funds Available because it is still in the sphere.

Inter-sphere money is `TO Europe` and `FROM Europe`, and the same pair for Caribbean and India. `TO` is editable money leaving this sphere's warehouse. `FROM` is money arriving. `Increase Headcount` is on every sphere. On Europe it uses the TS05 plan for brigades on Europe coordinates when that estimate is above zero: men added per battalion stop at 800, priced with the Europe recruit multiplier. Otherwise, and on Caribbean and India, the line is TS01 section 5 louis d'or in that sphere. It is taken off Funds Available.

`Transfer to Ship/Baggage` is the net louisdore leaving this sphere's warehouse for a merchant ship or baggage train (TS17 and TS19, goods 10, marker blank or `TRADE`). Money sent from the warehouse is the full quantity and is added to that carrier's running balance. Money coming back is limited to the money that carrier still holds, starting from its turn-report balance and replaying earlier carrier orders by order number, TS17 then TS19. Money moved between two ships, two trains, or a ship and a train does not change this line, but it does change what a later unload can return. Money sent out is taken off Funds Available. Money sent back is added. The header Available Funds (E/C/I) is that same Funds Available figure, saved when Economy loads. The finance total line is `Funds Available`.

Direct Selling and Direct Buying come only from `TRADE` rows on TS17 and TS19. With no such rows, both are zero. Do not estimate them from city stock. Trade money estimates call `App/trade/tradePriceFactory.js`. Trade goods ids and fallback factors come from `App/trade/tradeGoodsFactory.js`. Do not copy this trade catalog or price formula into Economy. Buys of a good at a city are priced together from that city's turn-report stock. Each sell of that good is then priced by TS17 order number, then TS19 order number, starting from the stock left after those buys and the earlier sells. Unequal quantities of the same good are priced one order at a time.

`economyTabs` is Europe, Caribbean, and India only. Computed-summary and warehouse refresh loops must use `sphereByTab` only.

Tax Revenue deep link: `/Section/Intelligence?tab=taxRevenue`. An old `/Section/Economy?tab=taxRevenue` link redirects there.

## Verify

On Laptop, Economy tables fit the page width, production-site names wrap instead of clipping, and Production totals labels such as Balance Available stay fully visible. Switch Europe, Caribbean, and India. Confirm both modes, production-site rows, computed totals, and the header Available Funds after reloading the selected turn. On Build & Maintain, confirm `Recc` shows extra estates when the 12-month food stock would go negative, and extra chain sites when factories are short of wool, textiles, wood, ore, or zinc. With no TRADE rows, Direct Selling and Direct Buying are zero. On Build & Maintain, confirm `LD (Mny) in Barracks` is one line, sphere transfers read `TO` and `FROM`, and `Increase Headcount` is present. Confirm `Transfer to Ship/Baggage` drops Funds Available by money sent from that warehouse onto a ship or baggage train, and that an unload larger than the carrier's money only returns the money on hand. Open Intelligence and confirm Tax Revenue is the first tab, with country columns and production matrices.

## Related handoffs

- [Turn report import](01-turn-report-import.md)
- [Database schema](database-schema.md)
