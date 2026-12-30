# Army

## Scope

Route `/Military/Brigades` has Set-Up Brigades, Existing Army, and Intelligence tabs. The Army Intelligence tab is the spy list and TS20 boarding. Tax Revenue, Spy Reports, and Production Needs live on `/Section/Intelligence`. Army combines report data with editable brigade, federation, training, and boarding orders.

Set-Up Brigades lists each TS01 row caused by an army order (section 3 set up, 4 additional battalions, 5 headcount, 6 training). One saved row per transfer. It does not sum those rows by barracks, and it does not list trade, economy, or navy TS01 rows. Opening the tab reloads the army orders and rewrites those cost rows, so a saved headcount order shows its transfer there.

Existing Army headcount and training save TS05 or TS06, then the setup cost pipeline rewrites the matching TS01 rows once, including when the order is cleared. There is no second TS01 writer on that tab. TS05 `increaseAmount` is men added to each battalion, not a new total. The battalion stops at 800, so 720 raised by 100 costs 80 men and finishes at 800. Louis d'or for those rows uses the Europe location rate already shown on the brigade: home 1×, political sphere 1.5×, outside the sphere 3×. Citizens, economic points, and horses stay at 1×. Headcount economic points are additional men ÷ 25 × the army-table rate, summed and rounded once. They are not raised to the next 25 men.

Existing Army sections, top to bottom: Federation Summary (starts collapsed), Commanders (first 10, starts collapsed), Brigades, Spies, Baggage Trains. Baggage trains are report rows on this tab. They are selectable in Movement, and they have no boarding or federation actions here.

Set-Up Brigades troop list shows the cost of building one 800-man battalion for the selected nation. £ Cost is 800 × the army-list money rate. Ecp Cost is 32 × EcPts per 25 men. Both are the 1× rate. Location multipliers still apply only when the transfer rows are written.

Board Brigade shows one Load figure for the whole brigade. It is the sum of each occupied battalion (men × weight per man), divided by 1000 and rounded once. Weights match Federation Summary Load Cap: infantry 200, cavalry 400, artillery (army-list item 40 and above) 600. A missing troop type counts as infantry.

## Main files

- Host controller/template: `App/landUnitsController.js`, `Templates/landUnitsTemplate.html`
- Existing Army directive: `App/landUnits/existingArmyDirective.js`, `Templates/existingArmyTemplate.html`
- Army factories: `App/landUnits/*.js`
- Spy boarding on Existing Army: `App/intelligence/intelligenceBoardingFactory.js`
- Intelligence tab: `App/intelligenceController.js`

## Order ownership

- TS02: demolish battalions (Existing Army).
- TS03: set up brigades (Set-Up Brigades tab).
- TS04: add battalions to an existing brigade (Existing Army).
- TS05/TS06: headcount and experience.
- TS07/TS08: exchange and merge battalions.
- TS14: federations. Form Federation keeps the 0 and 61–90 note on the modal `(i)` icon.
- TS20: boarding for brigades, commanders, and spies. Spy boarding uses its own modal. On Existing Army and Movement, Board lists every brigade at the selected coordinate so each can be boarded or unloaded on its own. Each brigade row shows that brigade's total load capacity. A brigade may board past available fleet capacity; the modal warns and still saves.
- TS22: renames.

The brigade `...` menu is not the order surface. Only Form Federation in that menu is wired. The other labels alert that they are not implemented. Live actions are the row controls and the battalion lozenge menu.

Existing Army is reusable. Preserve these hosts:

- Army tab inline view (`master-data` only)
- Turn Maps Movement modal/pane with `modal-mode` and `movement-selection="true"` (the map “army modal”)

Do not add screen-only assumptions to the directive. Map Movement behavior lives in [Movement](../../movement-x-handoff.md).

## Verify

Create an order in each changed action, reload the turn, and confirm replay on Existing Army. For directive changes, also open Turn Maps Movement in both overlay and pane layouts. Confirm Federation Summary **Load Cap** is non-zero for federations with brigades once the army list has loaded. Weights come from `armyListByShortName`. A missing troop type still counts as infantry weight. On Laptop, Existing Army tables fit the page width, brigade and commander names wrap instead of clipping, the spies Boarded column stays readable, list headers stay visible while the page scrolls, Board Brigade / Form Federation stay inside the viewport, and Set-Up Brigades order names such as Increase Brigade XP (Train) stay fully visible. In the Movement pane and overlay, replay warnings list every order that could not be replayed, battalion chips stay readable, and Move Fed stays fully visible.

## Related handoffs

- [Boarding](boarding-ts20.md)
- [Managed TS01 transfers](managed-ts01-transfers.md)
- [Federation assignment replay](federation-assignment-replay.md)
- [Movement](../../movement-x-handoff.md)
- [Turn maps](turn-maps.md)
