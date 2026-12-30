# Navy

## Scope

Route `/Section/Naval` has Set-Up Navy and Existing Navy tabs. It handles ship builds, repairs, fleet assignment, federation replay, transfers, and renames.

## Main files

- Host controller/template: `App/navalUnitsController.js`, `Templates/navalUnitsTemplate.html`
- Existing Navy directive: `App/navalUnits/existingNavyDirective.js`, `Templates/existingNavyTemplate.html`
- Navy factories: `App/navalUnits/*.js`
- Assignment replay: `App/turnAssignmentResolverFactory.js`

## Order ownership

- TS01: managed transfer/cost rows for builds and repairs.
- TS09: repairs. A fleet is always on one square. A fleet number from 11 to 59 repairs every damaged ship in that fleet when that square is a shipyard. A ship number repairs that ship. Both write one TS09 row. The cost is construction × (100 − condition) / 500 for wood, economic points, textiles, and money, plus marines up to the ship type's complement. The repair modal keeps that cost note on the header `(i)` icon.
- TS10: ship builds.
- TS14: fleets/federations.
- TS22: renames.

Playable fleet numbers for TS14 assignment and Movement are 11–30. Zero clears a fleet. TS09 repair accepts a fleet number from 11 to 59 and repairs every damaged ship in that fleet. Existing Navy is also used by Turn Maps Movement, so preserve its standalone and modal modes.

Warship and merchant rows show Load Cap for that ship. The value is the ship type's catalog load capacity, the same figure summed into Fleet Summary Loading Cap. It is shown on the Navy page and in the Movement navy picker.

Existing Navy and the Movement navy list use the same order: coordinate, then ships with no fleet, then whole fleets. Ship size is the catalog ship class, smaller first. A class 1 brig comes before a class 4 battleship. Ships in a fleet stay together. Fleets are ordered by those ship sizes, smaller first.

In Movement, the Flt cell holds the fleet chip and Move Fleet or Reset Fleet. That column is wide enough that the button does not cover MP. The Navy page has no Move Fleet button. In the Movement navy list, Condition, Goods, and Money stay hidden until a ship or fleet is selected.

On Laptop, Fleet Summary shows one fleet per row. Wide Screen keeps two fleets on each summary row.

## Verify

Create or replay a ship build/repair, check its TS01 companion rows, reload Existing Navy, and open the Movement picker if the directive changed. On Laptop, Existing Navy tables fit the page width, warship names wrap instead of clipping, Fleet Summary is one fleet per row, list headers stay visible while the page scrolls, and the fleet assignment modal stays inside the viewport. In Movement, confirm Condition, Goods, and Money appear only after a ship is selected.

## Related handoffs

- [Managed TS01 transfers](managed-ts01-transfers.md)
- [Federation assignment replay](federation-assignment-replay.md)
- [Existing Navy](../../existing-navy-handoff.md)
- [Movement](../../movement-x-handoff.md)
