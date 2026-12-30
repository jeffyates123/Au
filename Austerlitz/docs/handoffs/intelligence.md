# Intelligence

## Scope

Route `/Section/Intelligence` has Tax Revenue, Spy Reports, and Production Needs.

## Main files

- Page tabs: `App/intelligencePageController.js`, `Templates/intelligenceTemplate.html`
- Tax Revenue: `App/intelligenceTaxRevenueController.js`
- Spy Reports: `App/intelligenceSpyReportsController.js`
- Production Needs: `App/intelligenceProductionNeedsController.js`, `App/intelligence/intelligenceProductionNeedsFactory.js`
- Army Intelligence tab and spy boarding stay on `App/intelligenceController.js` and `App/intelligence/intelligenceBoardingFactory.js`

## Rules

Spy Reports lists every spy on the selected month of the current game and state. The month dropdown uses that state's imported turns. For the currently loaded turn, Spy Reports reads the live turn report so a re-import is not hidden by an older cached copy. The grid has every nation on both axes. A cell is that row nation's relationship toward the column nation. War is red, colonial war is yellow, trade is white `3`, and alliance is green. Unknown is grey `3`. The player's state row and column are highlighted. Only a nation against itself is empty. The player's own row comes from the page 1 line `War to`, `Neutral to`, `Trade to`, and `Alliance to`. Other rows come from spy relationship lines. Those lines are imported only after a turn report is loaded with the parser that reads them immediately after spies.

Tax Revenue also compares the previous imported month. Country columns are state letters, ordered A to W, so the tables fit the page. Hover a letter for the country name. Working sites are those inside the site population limits. A site below its minimum or above its maximum is listed under UNDERPOPULATED. Destroyed sites had a production site last month and have none now. Coordinates gained are squares whose map state letter is lowercase, counted for that owner in Europe, Caribbean, and India. Population raised counts squares whose density is exactly one higher than last month. Population reduced counts squares whose density is one or more lower.

Production Needs uses map production sites and population. It does not use other countries' warehouses, because those stocks are not on the turn sheet. Each Needs cell is a short summary of low food, factory support from mills, wool, textiles, wood, and ore, and sites outside their population limits. Each shortage includes a ballpark monthly gap at average output. Working sites are those inside the site population limits. Estate food uses the same climate midpoint as Economy.

Tax Revenue deep link: `/Section/Intelligence?tab=taxRevenue`. Spy Reports and Production Needs also accept `?tab=spyReports` and `?tab=productionNeeds`.

## Verify

On Laptop, Intelligence tables fit the page width. Open Intelligence for a loaded turn. Tax Revenue still shows country columns, plus destroyed sites and coordinates gained against the previous month. Confirm a site above its maximum population is listed under UNDERPOPULATED. Spy Reports shows the current month's spies, the diplomacy grid, and an earlier month from the dropdown. On Laptop the diplomacy grid uses the leftover page width. Production Needs shows one short row per country with territory.

## Related handoffs

- [Economy](economy.md)
- [Turn report import](01-turn-report-import.md)
- [Intelligence map](../../intelligence-map-handoff.md)
