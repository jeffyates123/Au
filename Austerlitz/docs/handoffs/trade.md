# Trade

## Scope

Route `/Section/Trade` opens on the Trading tab. Baggage Trains and Trading Cities are the other tabs. Trading writes trade orders. Baggage trains use boarding for capacity.

## Main files

- Controller/template: `App/tradeController.js`, `Templates/tradeTemplate.html`
- Boarding integration: `App/trade/tradeBoardingFactory.js`
- Goods catalog: `App/trade/tradeGoodsFactory.js`
- Price formula: `App/trade/tradePriceFactory.js`
- Economy reader of the same orders: `App/economy/economyTradeFactory.js`

## Trading tab

The Trading tab starts with two buttons: `Pick From` and `Pick To`. Either button opens the same picker modal. The modal header first picks a sphere (Europe, Caribbean, India), then a type (Trade City, Warehouse, Baggage Train, Merchant Ship). Clicking a row sets that side and closes the modal. Picked buttons switch to `From: ...` or `To: ...` and highlight as selected. Pressing either button again repicks that side. `Clear` resets both picks and all quantity inputs. `Clear Trade1` and `Clear Trade2` still clear only `TRADE` rows in their own section.

Once one side is set, the other side picker locks to that sphere and disables invalid types. Valid routes are: baggage train <-> sphere warehouse, baggage train <-> trade city, warehouse <-> owned city for that warehouse, warehouse <-> merchant ship in that sphere, merchant ship <-> owned coastal city, baggage train <-> merchant ship, baggage train <-> baggage train, and merchant ship <-> merchant ship. Owned city still means a barracks on that city coordinate. Coastal means at least one orthogonally adjacent sea terrain (`.`, `+`, `*`) in `turnReport.mapCoordinates`.

When both ends are selected, one warning is shown when TS17 cannot take that pair. A write message replaces that warning. Changing either pick clears the write message. `+Trade1` writes only when both items share a coordinate. A national warehouse and a trade city it owns are an exception and can always write TS17. A national warehouse and a merchant ship in its sphere can write TS17 when that ship is in a barracks, and can write TS19 for any merchant ship in that sphere. `+Trade2` still writes valid same-sphere routes.

Picker lists always show stocks after replaying TS17 cargo onto turn-report stocks for that list row. Train and ship money still stays the report figure. A blank marker is included. Any other marker is ignored. Goods-table From/To stock checks still project TS17 and TS19 orders, including money.

The goods table lists goods whose From quantity is above zero. When To is a baggage train or merchant ship, it also lists each other goods type that To is already carrying, even when From has none of that good. Buy and sell still omit Money. Move mode shows Money only when From is carrying some. Sell has `Qty` and `n`. `Calculate Trade` is enabled only when one end is a trade city. The city as From is a buy. The city as To is a sell. Prices stay in `tradePriceFactory`. Sell pricing uses `Qty` repeated `n` times. When neither end is a city, the table shows projected stocks and quantities only.

A baggage train holds 1,500 tons and two goods types. A merchant ship holds the ship table loading capacity and two goods types. A ship type with no catalog capacity is refused. Condition does not change that capacity. Tons are `quantity / units per ton` from rules-catalog `unitWeightsRates`, with the trade-goods fallback. Money is goods id 10 and does not consume cargo-slot types or tonnage. A write is refused when the From item lacks the quantity or when the projected tons exceed the limit. A baggage train or merchant ship that would then hold more than two goods types still gets the order, and the message names those goods.

Each section has 18 slots. If the new order does not fit in an empty slot, nothing is written. TS17 and TS19 grids are always visible and still show orders 1–6, 7–12, and 13–18 side by side. TS17 stores From and To. TS19 stores Source and Destination. Saved Trades and Saved Transfers are not shown on the Trading tab.

Baggage train and merchant ship rows show both goods slots as `id (name)`, the slot quantities, and money.

## Baggage trains

TS20 boarding. Trade refuses an over-capacity board. See the boarding handoff.

## Trading cities

Owned Trade Cities are the cities with a barracks on that coordinate. All Trading Cities lists every city on the turn.

## Verify

Open Trading and confirm only the two picker buttons are shown above the goods table. Pick `To` first, pick a sphere/type/row, and confirm the button highlights with its label. Open `Pick From` and confirm sphere is locked to the same sphere and invalid types are disabled. Pick a baggage train and then an unowned city, then repick the train side to warehouse and confirm the city clears. Pick a merchant ship and confirm only owned coastal cities are listed. Confirm goods table appears only when both sides are picked. Confirm `+Trade1` warns and does not write when the items are not on the same coordinate, and `+Trade2` still writes valid routes. Confirm `Clear` resets both picks and quantities. Confirm Saved Trades and Saved Transfers are absent. Confirm TS17 and TS19 grids are always visible and still show empty-state rows.

## Related handoffs

- [Boarding](boarding-ts20.md)
- [Economy](economy.md)
- [Turnsheet API and sections](02-turnsheet-api-and-sections.md)
