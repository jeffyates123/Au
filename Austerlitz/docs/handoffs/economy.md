# Economy

## Scope

Route `/Section/Economy` shows warehouse, production-site, and build/maintain information for Europe, Caribbean, and India. Sphere tabs have Build & Maintain and Production modes. Tax Revenue is the first tab on `/Section/Intelligence`.

## Main files

- Controller/template: `App/economyController.js`, `Templates/economyTemplate.html`
- Tax Revenue tab: `App/intelligencePageController.js`, `Templates/intelligenceTemplate.html`, `App/intelligenceTaxRevenueController.js` (nested controller on the Intelligence Tax Revenue pane)
- Focused client modules: `App/economy/economyConfigFactory.js`, `economyParseUtilsFactory.js`, `economyResourceFactory.js`, `economySphereFactory.js`, `economyProductionFactory.js`, `economyTradeFactory.js`
- Report API: `Controllers/TurnReportApiController.EconomySummary.cs`
- Import parser: `Services/TurnReportImportService.Economy.cs`
- Data model: `Austerlitz.DAL/TR_Economy*.cs`
- Computed-summary migration: `database/2026-07-11-create-tr-economy-computed-summary.sql`
- Banner integration: `App/menuController.js`

## Rules

Warehouses 1–3 correspond to the regional spheres. Economy writes the computed report summary, not turnsheet orders. Build-fund changes notify the navigation banner through the `economyBuildFundsChanged` event.

`LD (Mny) in Barracks` stays on one line. It starts from the turn-report barracks money in that sphere. TS01 rows that move louisdore from one of those barracks to that sphere's warehouse are subtracted, and the same amount is added to Starting Revenue. That money stays in Funds Available because it is still in the sphere.

Inter-sphere money is `TO Europe` and `FROM Europe`, and the same pair for Caribbean and India. `TO` is editable money leaving this sphere's warehouse. `FROM` is money arriving. `Increase Headcount` is on every sphere. On Europe it uses the TS05 plan for brigades on Europe coordinates when that estimate is above zero: men added per battalion stop at 800, priced with the Europe recruit multiplier. Otherwise, and on Caribbean and India, the line is TS01 section 5 louis d'or in that sphere. It is taken off Funds Available.

`Transfer to Ship/Baggage` is the net louisdore leaving this sphere's warehouse for a merchant ship or baggage train (TS17 and TS19, goods 10, marker blank or `TRADE`). Money sent from the warehouse is the full quantity and is added to that carrier's running balance. Money coming back is limited to the money that carrier still holds, starting from its turn-report balance and replaying earlier carrier orders by order number, TS17 then TS19. Money moved between two ships, two trains, or a ship and a train does not change this line, but it does change what a later unload can return. Money sent out is taken off Funds Available. Money sent back is added. The header Available Funds (E/C/I) is that same Funds Available figure, saved when Economy loads. The finance total line is `Funds Available`.

Direct Selling and Direct Buying come only from `TRADE` rows on TS17 and TS19. With no such rows, both are zero. Do not estimate them from city stock. Trade money estimates call `App/trade/tradePriceFactory.js`. Trade goods ids and fallback factors come from `App/trade/tradeGoodsFactory.js`. Do not copy this trade catalog or price formula into Economy. Buys of a good at a city are priced together from that city's turn-report stock. Each sell of that good is then priced by TS17 order number, then TS19 order number, starting from the stock left after those buys and the earlier sells. Unequal quantities of the same good are priced one order at a time.

`economyTabs` is Europe, Caribbean, and India only. Computed-summary and warehouse refresh loops must use `sphereByTab` only.

Tax Revenue deep link: `/Section/Intelligence?tab=taxRevenue`. An old `/Section/Economy?tab=taxRevenue` link redirects there.

## Verify

Switch Europe, Caribbean, and India. Confirm both modes, production-site rows, computed totals, and the header Available Funds after reloading the selected turn. With no TRADE rows, Direct Selling and Direct Buying are zero. On Build & Maintain, confirm `LD (Mny) in Barracks` is one line, sphere transfers read `TO` and `FROM`, and `Increase Headcount` is present. Confirm `Transfer to Ship/Baggage` drops Funds Available by money sent from that warehouse onto a ship or baggage train, and that an unload larger than the carrier's money only returns the money on hand. Open Intelligence and confirm Tax Revenue is the first tab, with country columns and production matrices.

## Related handoffs

- [Turn report import](01-turn-report-import.md)
- [Database schema](database-schema.md)
