# Turn maps and movement

## Scope

Route `/TurnMaps` renders regional maps and overlays for Terrain, State, Production Site, Inc. Pop. Density, Intelligence, and Movement. The Mode menu defaults to Movement. Movement edits TS18 orders.

The TS18 strip is shown in Terrain, State, and Movement, and hidden in Production Site, Inc. Pop. Density, and Intelligence. The Army/Navy picker opens only in Movement mode. Changing Mode closes it.

## Main files

- Host controller/template: `App/turnMapsController.js`, `Templates/turnMapsTemplate.html`
- Map factories: `App/turnMaps/*Factory.js`
- Movement data API: `Controllers/TurnReportApiController.cs`

## Rules

The map supports Europe, Caribbean, and India with coordinate/sphere-aware data. Selecting a movement item that already has a routed TS18 jumps to that row. Any other selection writes the TS18 row and autosaves immediately. Leaving an unrouted row clears it and autosaves the clear. A route consumes movement points and autosaves again. Double-clicking the selected item’s own square clears that route.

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
