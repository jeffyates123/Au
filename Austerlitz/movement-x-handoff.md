# Movement handoff

## Goal

Document Turn Maps Movement, which reuses Existing Army and Existing Navy as the movement picker (modal or right pane). Treat current code as source of truth.

Movement uses the shared map movement orders:

- TS18 movement orders
- movement route calculation and map highlighting
- MP calculation
- order navigation
- autosave

Supported selectable items: brigades, commanders, spies, baggage trains, warships, merchant ships, land federations, and fleets.

## Army modal on the map

On Turn Maps, the “army modal” is the Movement picker when it hosts `<existing-army>`:

- Narrow / non-panel layout: full-bleed overlay `existingArmyHostModal` in `Templates/turnMapsTemplate.html`
- Wide layout: same directive in the right-side `turnMapsMovementXPane`
- Always passes `modal-mode="movementXModalMode"` (true) and `movement-selection="true"`
- Title/subtitle say “Movement”; body can switch Army/Navy at a coastal shipyard

This is separate from Army > Existing Army, which always renders inline (no modal-mode checkbox). Movement still uses the same CSS shell and `modal-mode` on the directive.

## Current behavior

### Existing Army and Existing Navy reuse

- `existingArmy` owns Existing Army load, replay, state, and actions.
- `existingNavy` owns Existing Navy load, replay, state, and actions.
- Army > Existing Army and Navy > Existing Navy still work as standalone screens.
- Movement hosts both directives with movement-selection + modal mode.
- Modal mode:
  - hides Federation Summary / Fleet Summary
  - blocks rename
  - makes battalion lozenges inert (no training colors / menus)
  - hides H/C, Train, Repair, and trailing `...` menus
- Boarding remains available in Movement (brigade/commander boarding modal; spy boarding modal).
- Federation chip still opens Form Federation. Fleet chip still opens fleet assignment. After either save, Turn Maps refreshes via `on-form-federation-saved`.

### Movement picker

- The Mode menu is Terrain, State, Prod.Site, Inc. Pop. Density, Intelligence, and Movement. It defaults to Movement.
- The TS18 strip is shown in Terrain, State, and Movement. It is hidden in Prod.Site, Inc. Pop. Density, and Intelligence.
- Coordinate clicks open the picker only while Mode is Movement. Switching Mode closes the picker.
- Picker does not open initially. Item button or a coordinate click opens it.
- Item button clears the position filter, sets the sphere from the current map’s minimum X/Y, and does not show a yellow selection.
- Coordinate click:
  - any of your land units or ships at that X/Y → position filter only, sphere All, so the modal shows that square and no other
  - land unit presence includes brigades (`x_OrState` / `y_OrFleet`), not only `x` / `y`
  - a square whose map `units` list is non-empty still counts when those ids are missing from the army and ship collections. A naval movement item, or a sea square, opens Navy; otherwise Army
  - empty land → Army view of every land unit in that square’s sphere
  - empty sea → Navy view of every ship in that square’s sphere
  - sea with ships → Navy view
  - ships and no land units opens Navy, including a foreign coastal shipyard you do not own
  - Army/Navy toggle only on land next to sea: a barracks, or production site `&` or `$`. An inland `&` or `$` does not show it. Sea never shows it. A toggle square with only ships opens on Navy
  - no unit starts yellow-selected (`movementXPickerShowCurrentSelection` starts false)
- Display mode (`orderUi.movementPickerDisplayMode`):
  - `panel` when Mode is Movement and the remaining map width still fits the chosen region at the current cell floor
  - otherwise `modal` overlay. On Laptop the overlay is a shrinkable right-side panel so the map stays visible
- Intelligence mode forces the picker closed and does not show Movement hosts.
- Row click selects the individual unit (brigade / commander / spy / baggage train / ship). A unit already in a federation (61–90) moves only with that federation: the click shows the federation route, or starts a federation move when it has none. A ship already in a fleet (11–30) moves only with that fleet. Removing it from the federation or fleet makes the row move that unit or ship on its own again.
- `Move Fed` selects that federation for a new move and shows where it can move. The movement table stays filtered to the coordinate that was clicked. If that federation has no movement summary, the click does nothing.
- When that federation already has a route, the button is `Reset Fed`. Reset clears that route and autosaves the clear before showing where the federation can move. It keeps the coordinate filter and leaves the clicked unit selected (yellow on the unit, not the federation).
- Clicking an individual unit that already has its own route shows that route and selects its TS18. It does not open the reachable zone. If that unit is in a federation that already has a route, the click shows the federation route and selects the federation order instead.
- `Move Fleet` selects that fleet for a new move and shows where it can move. The movement table stays filtered to the coordinate that was clicked. The button is disabled when there is no fleet. A missing fleet summary still writes the fleet number as the order.
- When that fleet already has a route, the button is `Reset Fleet`. Reset clears that route and autosaves the clear before showing where the fleet can move. It keeps the coordinate filter and leaves the clicked ship selected.
- Clicking a ship that already has its own route shows that route and does not open the reachable zone. If that ship is in a fleet that already has a route, the click shows the fleet route and selects the fleet order instead.
- After a selection, the overlay closes. The wide pane stays open.
- A movement section is omitted when the current filter has no rows in it. That covers commanders, brigades, spies, baggage trains, warships, and merchant ships, including the loaded-units list under a ship square.
- Clicking the TS18 movement row (`beginMovementDestination`) shows the reachable zone for that row, including a row that already has a route.
- A coordinate click that is not choosing a destination acts when the square has only one mover. One mover means one unit, one fleet that contains every ship on the square, or one federation that contains every unboarded land unit on the square. Boarded units are ignored. Land and ships together are more than one mover. If that fed, fleet, or unit has not moved, the click selects it for movement and shows the reachable zone. If it already has a route, the click draws that route on the map and does not start another move. The overlay closes so the route stays visible. The wide pane stays open. Any other square opens the picker without a selection.
- A row click on a federation, unit, or fleet that already has a route draws that same route. Federation orders (61–90) and fleet orders (11–30) are drawn from the group’s map position even after the TS18 type column shows a unit abbreviation.
- A unit loaded on a ship stays in the movement army list. Its position shows the fleet (`Flt 15`) or the individual ship’s name, the same idea as the loaded turn sheet, rather than a map coordinate. It is included in the sphere list when that ship or fleet is in the current sphere. Clicking a square that shows those ships opens the navy list and, under it, every unit loaded on a ship or fleet at that square. The picker stays open so those units remain visible, unless that click drew an existing route or started a move. Then the overlay closes so the map stays visible, and the wide pane stays open.
- Current selection: yellow (`itemGridRowSelected`).
- Routed TS18 covering that unit/fed/fleet: light blue (`landUnitsMovementOrderExists`).
- Boarded brigades, commanders, and spies are grey (`landUnitsMovementDisabled`) and ignored unless TS20 loaded them this turn. A boarded unit whose own square is off the current map still appears at its transport’s coordinates. Navy rows are not disabled this way. `selectMovementOrderItem` returns immediately when `isSelectable` is false.

### Provisional TS18 selection

- Selecting a unit, federation, or fleet reuses its existing TS18 when one exists. Otherwise the selection fills the current empty or unrouted row, or the next empty row, in memory. It does not autosave until a route or manual direction/distance is set.
- A row click on a unit or ship that already has its own route shows that route. A unit in a federation that already has a route shows the federation route and order. A ship in a fleet that already has a route shows the fleet route and order. Those clicks do not open the reachable zone.
- A new move, `Move Fed`, `Move Fleet`, `Reset Fed`, `Reset Fleet`, and a click on the TS18 movement row show the reachable zone. The next map click, and only that click, uses the zone. A click on a reachable square writes that route, redraws it, and autosaves. It does not open the unit picker, even when another of your units is on that square and even when you do not own the square.
- A click outside the zone cancels the attempt, then behaves as a normal map click. A new unrouted order is cleared and autosaved. Reset keeps the old route until a new destination is chosen, so a miss restores that route. A zone opened from the TS18 row on an order that still has a route also restores those segments.
- If the item has no valid map coordinate, the zone is not shown and the coordinate details say it may be boarded. If nothing is reachable, the details say so and the destination attempt ends. That unrouted row is left in place.
- A normal map click on a square that shows one of your units opens the position-filtered picker. Square ownership is not required.
- A manual direction or distance edit cancels the pending zone, redraws the typed route, and autosaves.
- Double-clicking the selected item’s own square clears its route segments and autosaves. Double-click route layout still works in Terrain, State, and Movement.
- Navigating away from an unrouted row clears it and autosaves the clear.
- Pending autosaves are flushed on Turn Maps unload so the latest queued save is posted before leaving the route.
- Light-blue “moved” status requires direction/distance data, not selection alone.

### ID ranges used by Movement highlighting / fleet pick

- Land federation numbers: 61–90. Army moved highlighting treats only this range as federation orders.
- Fleet numbers: 11–30. `Move Fleet` rejects anything outside that range in `selectMovementXNavyShip()`, and navy moved highlighting uses the same range.
- Commander numbers 1–10 and four-digit brigade numbers are the usual item ids. Highlighting matches the unit id; it does not check those ranges.
- A fleet order must not light up an army row as moved. Army highlighting only treats 61–90 as a federation order.

## Main files

### Reusable views

- `App/landUnits/existingArmyDirective.js`
- `Templates/existingArmyTemplate.html`
- `App/navalUnits/existingNavyDirective.js`
- `Templates/existingNavyTemplate.html`

### Turn Maps host and movement

- `Templates/turnMapsTemplate.html` — modal + pane hosts for Movement
- `App/turnMapsController.js` — `selectMovementXArmyUnit`, `selectMovementXNavyShip`, disabled-row helper, display-mode flags
- `App/turnMaps/turnMapsMapSelectionFactory.js` — coordinate click → picker view / filters / shipyard toggle, zone click
- `App/turnMaps/turnMapsMovementFactory.js` — reachable zone and `beginMovementDestination`
- `App/turnMaps/turnMapsOrderNavigationFactory.js` — `selectMovementOrderItem`, open/close picker
- `App/turnMaps/turnMapsMovementPickerFactory.js`
- `App/turnMaps/turnMapsMovementItemFactory.js`
- `App/turnMaps/turnMapsConfigFactory.js` — wide-screen min width
- `App/turnAssignmentResolverFactory.js` — effective federation/fleet for movement
- `Content/Site.css` — `.existingArmyHostModal`, movement-selection row colors, navy Flt/MP column widths

### Standalone Army host (not map)

- `Templates/landUnitsTemplate.html` — inline Existing Army tab (no modal host)

## Important integration points

- Movement shares `tsMovementList`; no separate persistence API.
- `selectMovementXArmyUnit(unit, 'item'|'fed'|'resetFed')` adapts Existing Army rows to `selectMovementOrderItem()`. A routed unit or federation uses `showExistingMovementOrder()` instead.
- `selectMovementXNavyShip(ship, 'item'|'fleet'|'resetFleet')` adapts Existing Navy rows to `selectMovementOrderItem()`. A routed ship or fleet uses `showExistingMovementOrder()` instead.
- Bindings on both map hosts:
  - `on-movement-select`
  - `is-movement-unit-moved`
  - `picker-position-filter` / `picker-sphere-filter`
  - `selected-movement-item-no` / `selected-movement-type`
  - `on-form-federation-saved`
- Army hosts also bind `is-movement-federation-moved` and `is-movement-unit-disabled`. Navy hosts bind `is-movement-fleet-moved` and do not bind the disabled check.

## Movement picker hosts

```html
<existing-army movement-selection="true" modal-mode="movementXModalMode" ...></existing-army>
<existing-navy movement-selection="true" modal-mode="movementXModalMode" ...></existing-navy>
```

- Full Existing Army/Navy layouts, filtered by map coordinate or sphere.
- Army: row click → item; `Move Fed` → fed TS18 `itemNo`.
- Navy: row click → item; `Move Fleet` → fleet TS18 `itemNo`. Movement rows and Existing Navy use the same order: coordinate, then ships with no fleet, then whole fleets. Size is catalog ship class, smaller first. Ships in a fleet stay together, and fleets are ordered by those ship sizes, smaller first.
- The Flt cell holds the fleet chip and `Move Fleet` / `Reset Fleet`. That column stays wide enough that the button does not cover MP. MP stays in its own column.
- The old flat Movement picker is gone. `filteredMovementItemsForMap` is still built for Movement selection and disabled-row checks.

## TS18 order creation path

```text
Movement row / Move Fed / Move Fleet
  -> selectMovementOrderItem(...)
  -> current unrouted row, or next empty tsMovementList row
  -> itemNo, type, MP, X/Y written; route state armed
  -> route selection or manual direction/distance
  -> queueAutoSaveTsGrid('Movement')
  -> unload flush posts any queued save
```

Key source:

- `App/turnMaps/turnMapsOrderNavigationFactory.js` — `selectMovementOrderItem()`
- `App/turnMapsController.js` — `selectMovementXArmyUnit()`, `selectMovementXNavyShip()`

## Known technical debt / risks

- Existing Army/Navy factories attach many methods directly to scope.
- Movement selection uses a separate one-row-per-commander table (duplicated commander markup).
- Movement tables use a fixed layout at the host width. The overlay is inset so it does not add a page scrollbar. The wide pane does not force a minimum table width. Navy movement column widths other than Flt and MP use nth-child, so adding a column means updating those rules. Movement navy Condition, Goods, and Money columns stay in the table and hide until a ship or fleet is selected, so those nth-child widths stay stable.
- Movement replay warnings collapse to one line in the picker. The full warning list is on the Movement header `(i)`.
- Existing Army directive and Turn Maps both touch shared `masterData.turnReport`; watchers handle load races.
- Nested boarding, form-federation, and fleet-assignment modals stack above the Movement host; z-index and close behavior must stay consistent when changing the shell.
- Full .NET build may be unavailable locally if `Microsoft.WebApplication.targets` is missing from the installed SDK path.

## Validation

- Prefer `node --check` on edited JS and `git diff --check`.
- No automated UI tests for this screen; verify in the browser: open Movement picker as modal and as wide pane, select unit/fed, route, reload, confirm TS18 and highlighting.

## Related handoffs

- [Turn maps](docs/handoffs/turn-maps.md)
- [Army](docs/handoffs/army.md)
- [Navy](docs/handoffs/navy.md)
- [Existing Navy history](existing-navy-handoff.md)

## Recommended next-chat prompt

> Read `@movement-x-handoff.md` (and `@docs/handoffs/army.md` if touching the directive). Treat code as source of truth. Make the requested small fixes to the Movement army modal/pane on Turn Maps without restructuring unrelated Army or Navy behavior.
