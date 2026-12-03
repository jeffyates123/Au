# Turn maps and movement

## Scope

Route `/TurnMaps` renders regional maps and overlays for Terrain, State, Production Site, Inc. Pop. Density, Intelligence, and Movement. The Mode menu defaults to Movement. Movement edits TS18 orders.

The TS18 strip is shown in Terrain, State, and Movement, and hidden in Production Site, Inc. Pop. Density, and Intelligence. The Army/Navy picker opens only in Movement mode. Changing Mode closes it.

## Main files

- Host controller/template: `App/turnMapsController.js`, `Templates/turnMapsTemplate.html`
- Map factories: `App/turnMaps/*Factory.js`
- Movement data API: `Controllers/TurnReportApiController.cs`

## Rules

The map supports Europe, Caribbean, and India with coordinate/sphere-aware data. Selecting a movement item reuses its existing TS18 when one exists, shows the reachable zone, and autosaves a new row only when none exists. The next click inside that zone writes the route and does not select another unit there. A click outside the zone cancels the attempt, then acts as a normal map click. A square that shows one of your units opens movement even when you do not own it. Leaving an unrouted row clears it and autosaves the clear. Double-clicking the selected item’s own square clears that route.

Movement embeds reusable Existing Army and Existing Navy views:

- Overlay host: `existingArmyHostModal` (narrow / non-panel)
- Right pane host: `turnMapsMovementXPane` (wide screen)
- Both pass `modal-mode` and `movement-selection`

Selection, filtering, disabled-row highlighting, shipyard Army/Navy toggle, and provisional-selection rules are documented in [Movement](../../movement-x-handoff.md).

## Verify

Switch every overlay and region. For movement changes, select an item, route it, reload the turn, and check TS18. Test Movement in both the modal and the wide-pane picker.

## Related handoffs

- [Movement](../../movement-x-handoff.md)
- [Army](army.md)
- [Navy](navy.md)
- [Turnsheet API and sections](02-turnsheet-api-and-sections.md)
