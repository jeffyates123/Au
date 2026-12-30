# Turn maps and movement

## Scope

Route `/TurnMaps` renders regional maps and overlays for Terrain, State, Production Site, Inc. Pop. Density, Intelligence, and Movement. The Mode menu defaults to Movement. Movement edits TS18 orders.

The TS18 strip is shown in Terrain, State, and Movement, and hidden in Production Site, Inc. Pop. Density, and Intelligence. The Army/Navy picker opens only in Movement mode. Changing Mode closes it. Intelligence replaces the order strip with filter checkboxes and does not open the picker or edit TS18. Filter highlighting is in [Intelligence map](../../intelligence-map-handoff.md). The Movement pane and overlay keep the usage note on the header `(i)` icon.

Laptop layout fits map cell width to the current pane with an 18px floor, and fits row height to leftover viewport height so the Y and X sliders stay on screen, with a 15px floor. Wide layout keeps 24px by 12px cells. Laptop starts on the last Laptop map, or the regional map for the selected state when none is stored. Wide starts on the last Wide map, or Europe Full for Europe states. The last map is stored separately as `austerlitz.userSettings.lastMapLaptop` and `austerlitz.userSettings.lastMapWide`. The right-side Movement pane is 420px wide and opens only when the remaining map width still fits the chosen region at the current cell floor. Otherwise Movement uses a shrinkable overlay. On Laptop that overlay sits on the right so the map stays visible. On Laptop the Y and X sliders share one compact row under the map, with the current Y and X ranges shown beside them, and the selected coordinate details sit on that same row. Europe Full on Laptop pans sideways, and the X and Y coordinate labels stay stuck to the top and left of the map.

## Main files

- Host controller/template: `App/turnMapsController.js`, `Templates/turnMapsTemplate.html`
- Map factories: `App/turnMaps/*Factory.js`
- Movement data API: `Controllers/TurnReportApiController.cs`

## Rules

The map supports Europe, Caribbean, and India with coordinate/sphere-aware data. Selecting a movement item reuses its existing TS18 when one exists, and writes a new row only after a route or manual direction/distance is set. A unit or ship that already has a route shows that route. A new move, Move Fed, Move Fleet, Reset, or a click on the TS18 row shows the reachable zone. The next click inside that zone writes the route and does not select another unit there. A click outside the zone cancels the attempt, then acts as a normal map click. Reset keeps the previous route until a new destination is chosen, so a miss restores the prior route. A TS18-row zone opened on an existing route restores that route on a miss. A square that shows one of your units opens movement even when you do not own it. If that click is not choosing a destination, and the square has one unboarded unit, one fleet of all its ships, or one federation of all its unboarded land units, a mover that has not moved is selected for movement and the reachable zone is shown. A mover that already has a route is drawn on the map and is not selected for another move. That click closes the overlay so the route stays visible; the wide pane stays open. A row click on a federation, unit, or fleet that already has a route draws that route the same way. A loaded unit stays in the movement army list under its fleet or ship when that transport is in the current sphere or on the clicked square. A movement section with no rows for the current filter is omitted. Sea jump-off squares use a lighter blue so a black unit border stays visible. Leaving an unrouted row clears it and autosaves the clear. Pending autosaves are flushed on Turn Maps unload so the latest edit is posted before leaving the route. Double-clicking the selected item’s own square clears that route.

Movement Show adds a Trade tick box beside State, Population, Prod.Site, Owner, Terrain, and Bonus. Checking Trade clears those six. Checking one of them clears Trade. Trade outlines every trading port: rate 6 is a thick green border, rate 2 is a thick light blue border, and rates 3 to 5 use a thinner grey border. Hover text is `Trade rate N, State: name (code)` from the map coordinate's state. A black border is drawn only on squares that hold a baggage train or merchant ship. Other units lose the usual black unit border while Trade is on.

Movement embeds reusable Existing Army and Existing Navy views:

- Overlay host: `existingArmyHostModal` (when the pane does not fit). On Laptop it is a right-side overlay. It does not add a page scrollbar.
- Right pane host: `turnMapsMovementXPane` when remaining map width still fits the chosen region. Army and navy tables fit the pane width.
- Both pass `modal-mode` and `movement-selection`
- Navy `Move Fleet` / `Reset Fleet` stays in the Flt column and does not cover MP.

Selection, filtering, disabled-row highlighting, shipyard Army/Navy toggle, and provisional-selection rules are documented in [Movement](../../movement-x-handoff.md).

## Verify

Switch every overlay and region. For movement changes, select an item, route it, reload the turn, and check TS18. Test Movement in both the overlay and the pane picker, on Laptop and Wide layouts. On Laptop the overlay lists every replay warning, and battalion chips plus Move Fed stay fully visible. On Laptop at 1366 by 768, Europe West shows Y 1 to 40 at 15px row height with the Y and X sliders visible, including with the Movement pane open. Europe Full keeps the coordinate labels visible while the map pans. Reload Turn Maps and confirm the last Laptop or Wide map returns.

## Related handoffs

- [Movement](../../movement-x-handoff.md)
- [Intelligence map](../../intelligence-map-handoff.md)
- [Army](army.md)
- [Navy](navy.md)
- [Turnsheet API and sections](02-turnsheet-api-and-sections.md)
