# Trade

## Scope

Route `/Section/Trade` opens on the Trading tab. Baggage Trains, Trading Cities, and Transport Goods are the other tabs. Trading writes trade orders. Baggage trains use boarding for capacity. Transport Goods reads and writes TS01.

## Main files

- Controller/template: `App/tradeController.js`, `Templates/tradeTemplate.html`
- Boarding integration: `App/trade/tradeBoardingFactory.js`
- Transport Goods: `App/trade/tradeTransportGoodsFactory.js`
- Goods catalog: `App/trade/tradeGoodsFactory.js`
- Price formula: `App/trade/tradePriceFactory.js`
- Economy reader of the same orders: `App/economy/economyTradeFactory.js`

## Trading tab

The Trading tab starts with `Pick From`, a switch button, and `Pick To`. The switch button shows a swap icon and its accessible name is `Switch From and To`. Either pick button opens the same picker modal. The modal header first picks a sphere (Europe, Caribbean, India), then a type (Trade City, Warehouse, Baggage Train, Merchant Ship). Clicking a row sets that side and closes the modal. Picked buttons switch to `From: ...` or `To: ...` and highlight as selected. Pressing either button again repicks that side. The switch button swaps the two picks and keeps the entered quantities. `Clear` resets both picks and all quantity inputs. `Clear Trade1` and `Clear Trade2` still clear only `TRADE` rows in their own section.

Once one side is set, the other side picker locks to that sphere and disables invalid types. Valid routes are: baggage train <-> sphere warehouse, baggage train <-> trade city, warehouse <-> owned city for that warehouse, warehouse <-> merchant ship in that sphere, merchant ship <-> any coastal trade city in that sphere, baggage train <-> merchant ship, baggage train <-> baggage train, and merchant ship <-> merchant ship. Owned city still means a barracks on that city coordinate. Coastal means at least one orthogonally adjacent sea terrain (`.`, `+`, `*`) in `turnReport.mapCoordinates`.

When both ends are selected, one warning is shown when TS17 cannot take that pair. A write message replaces that warning. Changing either pick clears the write message. `+Trade1` writes only when both items share a coordinate. A national warehouse and a trade city it owns are an exception and can always write TS17. A national warehouse and a merchant ship in its sphere can write TS17 when that ship is in a barracks, and can write TS19 for any merchant ship in that sphere. `+Trade2` still writes valid same-sphere routes.

Picker lists always show stocks after replaying TS17 cargo onto turn-report stocks for that list row. Train and ship money still stays the report figure. A blank marker is included. Any other marker is ignored. Goods-table From/To stock checks still project TS17 and TS19 orders, including money.

The goods table lists goods whose From quantity is above zero. When To is a baggage train or merchant ship, it also lists each other goods type that To is already carrying, even when From has none of that good. A baggage train or merchant ship as From always lists Money, including when the turn report shows none. Buy and sell omit Money for a warehouse or trade city as From. Move mode shows Money for a warehouse when that warehouse is carrying some. Sell has `Qty`, `n`, and `Units` (`Qty` × `n`, with a blank `n` counted as 1). `Calculate Trade` is enabled only when one end is a trade city. The city as From is a buy. The city as To is a sell. Prices stay in `tradePriceFactory`. Sell pricing uses `Qty` repeated `n` times. When neither end is a city, the table shows projected stocks and quantities only. If From or To is a baggage train or merchant ship, the table shows its running Money on hand after replaying saved TS17 and TS19 rows.

A baggage train holds 1,500 tons and two goods types. A merchant ship holds the ship table loading capacity and two goods types. A ship type with no catalog capacity is refused. Condition does not change that capacity. Tons are `quantity / units per ton` from rules-catalog `unitWeightsRates`, with the trade-goods fallback. Money is goods id 10 and does not consume cargo-slot types or tonnage. A baggage train or merchant ship can write a money unload when the turn report shows no money. A write is refused when another From item lacks the quantity, or when the projected tons exceed the limit. A baggage train or merchant ship that would then hold more than two goods types still gets the order, and the message names those goods.

Money moved between a sphere warehouse (Europe 1, Caribbean 2, India 3) and a merchant ship or baggage train is that warehouse's money leaving or coming back. Economy reads those TS17 and TS19 rows. The net leaving that warehouse is the `Transfer to Ship/Baggage` line and is taken off that sphere's Funds Available, including the header. An unload counts only the money that carrier still holds after its turn-report balance and earlier orders. Money moved between two ships, two trains, or a ship and a train stays off the warehouse and does not change that line, but it does change a later unload.

Each section has 18 slots. If the new order does not fit in an empty slot, nothing is written. TS17 and TS19 grids are always visible and still show orders 1–6, 7–12, and 13–18 side by side. Each group of columns is Order, Gds, Qty, From, To, Del. A filled order has a small delete control in Del. An empty slot does not. That control clears only that order and saves the section. The goods cell shows the code and name, so a money unload reads `10 (Money)`, and the quantity is shown in full. A money order is refused when the requested quantity is above the running Money on hand for the From item. Other goods are still refused when From does not have the quantity. TS17 stores From and To. TS19 stores Source and Destination. Saved Trades and Saved Transfers are not shown on the Trading tab.

Baggage train and merchant ship rows show both goods slots as `id (name)`, the slot quantities, and money.

## Transport Goods

The tab lists every barracks and shipyard from the turn report. Quantities start from that report and replay every current TS01 row, so goods moved this turn show up as they are added or removed. Fortress size is display only.

TS01 stays at the bottom, all 10 orders. A blank order can be filled in and is saved. Rows with a turn-sheet section number, and economy warehouse-to-warehouse money transfers, are calculated by other entries this turn and cannot be edited or cleared. Clearing a manual row empties that order.

`Empty Initial Holdings to Warehouse` writes one new TS01 order from that location to its sphere warehouse (Europe 1, Caribbean 2, India 3). The quantities are the goods that were there at the start of the turn and have not already been transferred out: money, citizens, economic points, wood, horses, and textiles. Goods transferred in this turn stay. The button does nothing when those starting goods are already gone or TS01 has no empty order.

## Baggage trains

TS20 boarding. Trade refuses an over-capacity board. See the boarding handoff.

## Trading cities

Owned Trade Cities are the cities with a barracks on that coordinate. All Trading Cities lists every city on the turn.

## Verify

Open Trading and confirm `Pick From`, the switch button, and `Pick To` are shown above the goods table. Confirm the switch button swaps the two picks. Confirm a filled TS17 or TS19 order shows a delete control in the Del column and an empty slot does not. Pick `To` first, pick a sphere/type/row, and confirm the button highlights with its label. Open `Pick From` and confirm sphere is locked to the same sphere and invalid types are disabled. Pick a baggage train and then an unowned city, then repick the train side to warehouse and confirm the city clears. Pick a merchant ship and confirm every coastal trade city in that sphere is listed, owned or not. Confirm goods table appears only when both sides are picked. Confirm a carrier endpoint shows running Money on hand above the table. Try a money order above that amount and confirm it is refused. Confirm `+Trade1` warns and does not write when the items are not on the same coordinate, and `+Trade2` still writes valid routes. Confirm `Clear` resets both picks and quantities. Confirm Saved Trades and Saved Transfers are absent. Confirm TS17 and TS19 grids are always visible and still show empty-state rows. Open Transport Goods and confirm barracks quantities change when a TS01 row is added or cleared, calculated TS01 rows cannot be edited, and Empty Initial Holdings writes one TS01 order to the sphere warehouse.

## Related handoffs

- [Boarding](boarding-ts20.md)
- [Economy](economy.md)
- [Turnsheet API and sections](02-turnsheet-api-and-sections.md)
