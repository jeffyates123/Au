# Trade

## Scope

Route `/Section/Trade` opens on the Trading tab. Auto-Trading, Baggage Trains, Merchant Ships, Trading Cities, and Transport Goods are the other tabs. Trading writes trade orders. Baggage trains use boarding for capacity. Transport Goods reads and writes TS01. Merchant Ships is a read-only list of the turn's merchant ships.

## Main files

- Controller/template: `App/tradeController.js`, `Templates/tradeTemplate.html`
- Boarding integration: `App/trade/tradeBoardingFactory.js`
- Transport Goods: `App/trade/tradeTransportGoodsFactory.js`
- Goods catalog: `App/trade/tradeGoodsFactory.js`
- Price formula: `App/trade/tradePriceFactory.js`
- Economy reader of the same orders: `App/economy/economyTradeFactory.js`

## Trading tab

The Trading tab starts with `Pick From`, a switch button, and `Pick To`. The switch button shows a swap icon and its accessible name is `Switch From and To`. Either pick button opens the same picker modal. The modal header first picks a sphere (Europe, Caribbean, India), then a type (Trade City, Warehouse, Barracks, Baggage Train, Merchant Ship). Clicking a row sets that side and closes the modal. Picked buttons switch to `From: ...` or `To: ...` and highlight as selected. Pressing either button again repicks that side. The switch button swaps the two picks and keeps the entered quantities. `Clear` resets both picks and all quantity inputs. `Clear Trade1` and `Clear Trade2` still clear only `TRADE` rows in their own section.

Once one side is set, the other side picker locks to that sphere and disables invalid types. Valid routes are: baggage train or merchant ship -> sphere warehouse, baggage train <-> trade city, baggage train <-> owned barracks, merchant ship <-> owned barracks, warehouse <-> owned city for that warehouse, national warehouse -> merchant ship or baggage train when that carrier is in an owned barracks in the same sphere, merchant ship <-> any coastal trade city in that sphere, baggage train <-> merchant ship, baggage train <-> baggage train, and merchant ship <-> merchant ship. An owned barracks is a barracks on the turn report, not a shipyard. Goods can be loaded from that barracks onto a baggage train or merchant ship, and from a baggage train or merchant ship onto that barracks. The barracks item number is From or To on the written order, and that side shows the goods currently held there. A national warehouse can load into a merchant ship or baggage train only when that ship or train is in an owned barracks in the same sphere. Owned city still means a barracks on that city coordinate. Coastal means at least one orthogonally adjacent sea terrain (`.`, `+`, `*`) in `turnReport.mapCoordinates`.

When both ends are selected, one warning is shown when TS17 cannot take that pair. A write message replaces that warning. Changing either pick clears the write message. `+Trade1` writes only when both items share a coordinate. A national warehouse and a trade city it owns are an exception and can always write TS17. A national warehouse can also write TS17 into a merchant ship or baggage train that is in an owned barracks in the same sphere. `+Trade2` still writes valid same-sphere routes. A load from the national warehouse into a merchant ship or baggage train is refused when that carrier is not in an owned barracks in the same sphere.

Picker lists always show stocks after replaying TS17 cargo onto turn-report stocks for that list row. Train and ship money still stays the report figure. A blank marker is included. Any other marker is ignored. Goods-table From/To stock checks still project TS17 and TS19 orders, including money.

The goods table lists goods whose From quantity is above zero. When To is a baggage train or merchant ship, it also lists each other goods type that To is already carrying, even when From has none of that good. A baggage train or merchant ship as From always lists Money, including when the turn report shows none. Buy and sell omit Money for a warehouse or trade city as From. Move mode shows Money for a warehouse when that warehouse is carrying some. Sell has `Qty`, `n`, and `Units` (`Qty` × `n`, with a blank `n` counted as 1). `Calculate Trade` is enabled only when one end is a trade city. The city as From is a buy. The city as To is a sell. Prices stay in `tradePriceFactory`. Sell pricing uses `Qty` repeated `n` times. When neither end is a city, the table shows projected stocks and quantities only. If From or To is a baggage train or merchant ship, the table shows its running Money on hand after replaying saved TS17 and TS19 rows.

A baggage train holds 1,500 tons and two goods types. A merchant ship holds the ship table loading capacity and two goods types. A ship type with no catalog capacity is refused. Condition does not change that capacity. Tons are `quantity / units per ton` from rules-catalog `unitWeightsRates`, with the trade-goods fallback. Money is goods id 10 and does not consume cargo-slot types or tonnage. A baggage train or merchant ship can write a money unload when the turn report shows no money. A write is refused when another From item lacks the quantity, or when the projected tons exceed the limit. A baggage train or merchant ship that would then hold more than two goods types still gets the order, and the message names those goods.

Money moved between a sphere warehouse (Europe 1, Caribbean 2, India 3) and a merchant ship or baggage train is that warehouse's money leaving or coming back. Economy reads those TS17 and TS19 rows. The net leaving that warehouse is the `Transfer to Ship/Baggage` line and is taken off that sphere's Funds Available, including the header. An unload counts only the money that carrier still holds after its turn-report balance and earlier orders. Money moved between two ships, two trains, or a ship and a train stays off the warehouse and does not change that line, but it does change a later unload.

Each section has 18 slots. If the new order does not fit in an empty slot, nothing is written. TS17 and TS19 grids are always visible and still show orders 1–6, 7–12, and 13–18 side by side. Each group of columns is Order, Gds, Qty, From, To, Del. A filled order has a small delete control in Del. An empty slot does not. That control clears only that order and saves the section. The goods cell shows the code and name, so a money unload reads `10 (Money)`, and the quantity is shown in full. A money order is refused when the requested quantity is above the running Money on hand for the From item. Other goods are still refused when From does not have the quantity. TS17 stores From and To. TS19 stores Source and Destination. Saved Trades and Saved Transfers are not shown on the Trading tab.

Baggage train and merchant ship rows, on their tabs and in the Trading picker, show both goods slots as `id (name)`, then the quantity. An empty slot, goods id `0`, shows `----`. A goods id with no catalog name stays as the number. Money stays a plain amount.

## Auto-Trading

Auto-Trading uses the same one From and one To as Trading, and the same TS17 and TS19 grids. Usage text sits on an (i) icon beside Pick From. After both sides are picked it lists goods the From item can sell, with GF, Good as name (id), Available, a Qty to sell, and Existing. Existing is the amount of that good already at the destination. Qty cannot be above Available. Money is not listed.

+Trade1 and +Trade2 on a row add that good and Qty, with the current From and To, to the list on the right. Nothing is written until Calculate Trade. The list can hold sales from different places to different trade cities. +Trade1 uses empty TS17 orders and is refused when that pair cannot use TS17. +Trade2 uses empty TS19 orders and is refused when the two items are in different spheres. If To is not a trade city, the button says you must be selling to a trade city. Available falls by quantities already listed from the same place. Clear beside Pick To clears only From and To. The other Clear removes the list as well. Del removes one listed sale. Edit Trade puts that sale back into From, To, and Qty and takes it off the list. Clear Trade1 and Clear Trade2 clear the written TRADE orders in TS17 and TS19. The list’s last column is the £ price of selling that quantity in one order at the destination city. A later sale of the same good to the same city on the same trade section is priced after the earlier quantity. After Calculate Trade, Undo Last Trade removes the orders just written and puts those sales back on the list. Undo stays available only while the queue is empty and those orders are still unchanged. Adding another sale, or deleting one of those orders, greys Undo out.

Calculate Trade sells every listed quantity in full. Sales that share a section share its empty orders. The search prices every way of sharing those orders when that number of ways is manageable, and otherwise gives the next order to the sale whose return rises the most, then swaps orders until the total stops rising. Order sizes are adjusted one unit at a time. A later sale of the same good to the same city starts from the stock left after the earlier sale. The highest total is written, and the list is cleared. Each sale needs its own empty order.

## Baggage trains

The Baggage Trains tab lists every baggage train on the turn report, ordered by item number. Columns are ItemNo, X, Y, FederationNo, MP, Condition, Goods1, Quantity1, Goods2, Quantity2, Money, Boarded, and Board. NewFederation appears only when at least one train has that value. A train without one shows `----`. Boarded shows the fleet number, or `----` when the train is not boarded. Board opens TS20 boarding. Trade refuses an over-capacity board. See the boarding handoff.

The Trading picker lists baggage trains in the selected sphere with ItemNo, X, Y, both goods slots, and Money. Goods use the same `id (name)` format.

## Merchant ships

The Merchant Ships tab lists every merchant ship on the turn report. Columns match the printed ship line: number, type, X/Y, fleet, MP, condition, age, both goods slots, and money. Fleet `0` is shown as `0`. Condition is shown with a percent sign. Rows are ordered by sphere (Europe, Caribbean, India), then fleet number, then X, then Y, then ship type, then ship number. The tab does not write orders.

The Trading picker adds Fleet and Load. Load is the ship type's catalog load capacity. Condition does not change it. Picker rows are ordered by sphere, then fleet, then X, then Y, then load capacity, then ship number. Goods use the same `id (name)` format.

## Trading cities

The Trading Cities tab has two lists, both ordered by item number. Owned Trade Cities are the cities with a barracks on that coordinate. All Trading Cities lists every city on the turn. Columns on both lists are ItemNo, X, Y, Name, Rate, EctPts, Food, Stone, Wood, Ore, Zinc, Horses, Textiles, Wool, Gold, and Wine. The tab does not write orders.

The Trading picker city list uses those columns plus Owned (`Yes` or `No`).

## Transport Goods

The tab lists every barracks and shipyard from the turn report. Quantities start from that report and replay every current TS01 row, so goods moved this turn show up as they are added or removed. Fortress size is display only.

TS01 stays at the bottom, all 10 orders. A blank order can be filled in and is saved. Rows with a turn-sheet section number, and economy warehouse-to-warehouse money transfers, are calculated by other entries this turn and cannot be edited or cleared. Clearing a manual row empties that order.

`Empty Initial Holdings to Warehouse` writes one new TS01 order from that location to its sphere warehouse (Europe 1, Caribbean 2, India 3). The quantities are the goods that were there at the start of the turn and have not already been transferred out: money, citizens, economic points, wood, horses, and textiles. Goods transferred in this turn stay. The button does nothing when those starting goods are already gone or TS01 has no empty order.

## Verify

Open Auto-Trading, pick a From and a trade city as To, and confirm the goods table shows GF and Good as name (id). Enter a Qty and confirm +Trade1 or +Trade2 adds Good, Amount, From, To, and a £ price to the list without writing an order. The £ figure is that quantity sold in one order. Add sales from more than one route, then confirm Calculate Trade sells every listed amount and reports the Louis d'or return. After that, confirm Undo Last Trade is available, then add another sale or delete one written order and confirm Undo is grey. Removing that added sale leaves Undo available when the written orders are unchanged. Confirm Calculate Trade says you must be selling to a trade city when To is not a trade city. Open Baggage Trains and confirm goods read `id (name)`, an empty slot reads `----`, and Board still opens boarding. Open Merchant Ships and confirm every merchant ship is listed with fleet, MP, condition, age, both goods types and quantities, and money, ordered by sphere, fleet, X/Y, then type. Open Trading, pick a merchant ship, and confirm Fleet and Load are shown and the list is ordered by fleet, X/Y, then load. Confirm a baggage train or merchant ship in that picker shows goods as `id (name)`. Open Trading Cities and confirm Owned Trade Cities are the barracks cities and All Trading Cities lists every city with its rate and stocks. Open Trading and confirm `Pick From`, the switch button, and `Pick To` are shown above the goods table. Confirm the switch button swaps the two picks. Confirm a filled TS17 or TS19 order shows a delete control in the Del column and an empty slot does not. Pick `To` first, pick a sphere/type/row, and confirm the button highlights with its label. Open `Pick From` and confirm sphere is locked to the same sphere and invalid types are disabled. Pick a baggage train and then an unowned city, then repick the train side to warehouse and confirm the city clears. Pick a merchant ship and confirm every coastal trade city in that sphere is listed, owned or not. Pick an owned barracks as From and as To and confirm goods load either way with a baggage train or merchant ship. Pick the national warehouse as From and confirm it can load into a merchant ship or baggage train that is in an owned barracks in that sphere, and that the same load is refused when the ship or train is not in an owned barracks in that sphere. Confirm goods table appears only when both sides are picked. Confirm a carrier endpoint shows running Money on hand above the table. Try a money order above that amount and confirm it is refused. Confirm `+Trade1` warns and does not write when the items are not on the same coordinate, and `+Trade2` still writes valid routes. Confirm `Clear` resets both picks and quantities. Confirm Saved Trades and Saved Transfers are absent. Confirm TS17 and TS19 grids are always visible and still show empty-state rows. Open Transport Goods and confirm barracks quantities change when a TS01 row is added or cleared, calculated TS01 rows cannot be edited, and Empty Initial Holdings writes one TS01 order to the sphere warehouse.

## Related handoffs

- [Boarding](boarding-ts20.md)
- [Economy](economy.md)
- [Turnsheet API and sections](02-turnsheet-api-and-sections.md)
