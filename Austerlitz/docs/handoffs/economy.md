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

Inter-sphere money is `=> Europe`, `<= Europe`, and the same pair for Caribbean and India. `=>` is money leaving this sphere's warehouse. `<=` is money arriving. `Transfer to Ship/Baggage` is the net money moved this turn between this sphere's warehouse and a merchant ship or baggage train (TS17 and TS19, goods 10). Money sent out is taken off Funds Available. Money sent back is added. The header Available Funds (E/C/I) is that same Funds Available figure, saved when Economy loads. The finance total line is `Funds Available`.

Trade money estimates call `App/trade/tradePriceFactory.js`. Trade goods ids and fallback factors come from `App/trade/tradeGoodsFactory.js`. Do not copy this trade catalog or price formula into Economy.

`economyTabs` is Europe, Caribbean, and India only. Computed-summary and warehouse refresh loops must use `sphereByTab` only.

Tax Revenue deep link: `/Section/Intelligence?tab=taxRevenue`. An old `/Section/Economy?tab=taxRevenue` link redirects there.

## Verify

Switch Europe, Caribbean, and India. Confirm both modes, production-site rows, computed totals, and the header Available Funds after reloading the selected turn. On Build & Maintain, confirm `LD (Mny) in Barracks` is one line, sphere transfers read `=>` and `<=`, and `Transfer to Ship/Baggage` drops Funds Available by money sent from that warehouse onto a ship or baggage train. Open Intelligence and confirm Tax Revenue is the first tab, with country columns and production matrices.

## Related handoffs

- [Turn report import](01-turn-report-import.md)
- [Database schema](database-schema.md)
