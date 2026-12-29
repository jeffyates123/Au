# Intelligence map handoff

## Goal

Document the Turn Maps **Intelligence** display mode so its behaviour can be changed safely in a later chat.

The mode is a read-only map overlay. Checked filters highlight:

- spy reports, including a spy present with no report text, and spies boarded on ships
- newly owned coordinates, represented by a lowercase state code
- reported army and navy positions
- production sites outside their allowed population range
- production-site changes since the previous month
- epidemics

The mode does not create or save turn-sheet orders.

## Current behaviour

### Display and controls

- `Intelligence` is a selectable Turn Maps mode.
- It shows State, Population, and Production Site text in each coordinate by default.
- The order strip is replaced by Intelligence Filters: Spy Reports, Change of State, Army/Navy Positions, Production Population, Production Site Changes, and Epidemics. All start unchecked. Entering the mode resets them.
- The TS18 strip, movement picker, and all-orders modal stay closed. A click updates the coordinate details line and then stops. A double-click does nothing. Intelligence does not edit TS18.
- Sea coordinates retain the normal sea appearance and have no intelligence overlay.

### Coordinate highlighting

A highlight appears only when a filter is checked and the square matches it. An unmatched square stays white with dark text. A matched square uses a state-coloured background: the spy's state when the spy filter matches, otherwise the army or navy state when that filter matches, otherwise the coordinate's own state.

Rings are inset box-shadows, not CSS border classes:

- Spy Reports: black, 2px
- Army/Navy Positions: red, 2px
- Production Population: grey, 3px
- Production Site Changes: green, 2px
- Epidemics: purple, 2px
- Change of State colours the background and does not draw its own ring

When more than one checked filter matches, every ring grows by 2px for each extra match.

### Tooltip

The tooltip lists only the checked filters that match, joined with ` | `:

- `Min/Max for '...' not met` for an out-of-range production site
- `Prod site changed from '...' to '...'` for a previous-month site change
- `New owner is state : '...'` for a lowercase state code
- `Spy report: '...'`, or `Spy present (no report text)` when the spy has no report
- `Army found here, State: ... and Bats: ...`
- `Ship found here, State: ... and Fleet: ...` for each navy position
- `Epidemic reported, State: ...` for each epidemic row

`getIntelligenceChangedTooltip()` now feeds the live tooltip when Production Site Changes is enabled.

## Data flow

```text
Turn map coordinates + current full turn report
  -> Turn Maps controller initializes lookups
  -> Intelligence helpers calculate visual state and tooltip
  -> map template applies CSS classes and title

Previous-month map coordinates
  -> previousMapCoordinatesByKey
  -> production-site change comparison

All state reports for the current game/month
  -> spyCoordinateReportByKey
  -> spy report marker and tooltip
```

### Previous-turn comparison

- `turnMapsSpyLookupFactory.getPreviousTurnId()` derives the strict previous month using `turnHistoryFactory`.
- If the turn list is available, it only uses that previous turn when it exists in the list.
- `loadPreviousMapCoordinates()` loads its map coordinates into `previousMapCoordinatesByKey`.
- The selected state affects the comparison turn ID and map region. It also reloads the previous map and rebuilds spy reports.

### Spy reports and transports

- The current game/month's reports for all available states are loaded and cached by turn ID.
- Each non-empty `turnReport.spies[].report` is placed at its effective coordinate.
- For the selected state report, a TS20 boarding row takes precedence: the spy follows its assigned ship/fleet coordinate.
- Otherwise a reported `spy.boarded` ship/fleet coordinate is used; finally the spy's own X/Y is used.
- Multiple reports at one coordinate are joined with ` || `.
- Request IDs prevent a stale asynchronous spy-report request from overwriting a newer lookup.

### Army and epidemics

- `turnReport.armyPositions` is indexed by coordinate, retaining state and battalion count.
- `turnReport.epidemics` is indexed by coordinate, retaining state.
- Both are read from the current full turn report.

## Main files

### Mode selection and page lifecycle

- `App/turnMaps/turnMapsConfigFactory.js`
  - declares the `Intelligence` display option and its default visible fields.
- `App/turnMaps/turnMapsMapSelectionFactory.js`
  - `isIntelligenceMode()`
  - refreshes prior-map and spy-report lookups after a state change.
- `App/turnMapsController.js`
  - initializes lookup state
  - loads map coordinates, current full turn data, TS20 boarding data, and reference data
  - watches turn list and boarding rows so intelligence lookups are refreshed.

### Intelligence calculation and map rendering

- `App/turnMaps/turnMapsProductionSitesFactory.js`
  - contains the Intelligence calculation helpers despite its broader name:
    - `getIntelligenceCriteria()`
    - `getIntelligenceVisualInfo()`
    - `getIntelligenceTooltip()`
    - production-site change and population-range helpers.
- `App/turnMaps/turnMapsSpyLookupFactory.js`
  - loads and indexes previous map, spy reports, army positions, and epidemics.
- `App/turnMaps/turnMapsSharedFactory.js`
  - `defineCoordClass()` uses `getIntelligenceClass()` for the Intelligence background and text classes.
- `Templates/turnMapsTemplate.html`
  - renders the mode selector, filter checkboxes, map grid, and tooltip. Rings come from `getIntelligenceCellStyle()`.
- `Content/Site.css`
  - still defines `intelStateBg_*` and `intelText_*`, which the live cells use. `intelSeverityBorder_*` and `intelBorder_*` remain in the stylesheet and are not applied by the current overlay.

### Related intelligence screen

- `/Section/Intelligence`: `App/intelligencePageController.js`, `Templates/intelligenceTemplate.html`, and [Intelligence](docs/handoffs/intelligence.md)
- Army Intelligence tab and TS20 spy boarding: `App/intelligenceController.js`, `App/intelligence/intelligenceBoardingFactory.js`

The map does not reuse those controllers. It reads the same report and TS20 data independently.

## Important integration points

- The mode requires `turnReportFactory.getTRFullTurnDetails()` data for spies, army positions, epidemics, and ship coordinates.
- Production-site labels and population ranges depend on `rulesCatalogFactory.getRefProductionSites()`.
- The reported current production site can be overridden in the visual comparison by a pending TS19 build/demolish order through `getCurrentProductionSiteSymbolForIntelligence()`.
- TS20 boarding rows are needed for correctly locating selected-state spies aboard ships.
- `stateColorFactory` supplies state backgrounds and readable text contrast.

## Known technical debt and risks

- Intelligence-specific functions live in `turnMapsProductionSitesFactory.js`; the name obscures that responsibility.
- The map controller owns several asynchronous lookup lifecycles and scope-level caches, so additions need to preserve request-order protection.
- Spy data aggregates reports from every state in the current game/month. This can require several full-turn-report requests and can show overlapping reports from different states at one coordinate.
- Previous-map comparison is unavailable when the strict prior-month turn is missing from `turnsList`; the affected coordinate simply has no production-site-change signal.
- The lowercase state-code convention is assumed to mean a new owner.
- Ring colours and widths are hard-coded in `getIntelligenceCriteria()`. A new condition needs an explicit filter, ring, and tooltip decision there.
- `intelligencePaletteByBucket` is currently unused. Backgrounds come from `stateColorFactory`; rings come from the criteria.
- Previous-turn production-site comparison depends on having the strict previous-month turn in `turnsList`; when missing, the filter simply finds no match.
- Each map-cell render calls several helpers that independently recompute `getIntelligenceVisualInfo()`. Keep this in mind before adding more data lookups or enabling wider map views.
- No automated UI tests exist for this mode.

## Recommended validation after changes

1. Select Intelligence mode and verify default State/Population/Production Site text, with all filters unchecked and no highlight.
2. Check a sea coordinate remains unhighlighted.
3. Check each filter on its own: spy report, lowercase state, army or navy position, out-of-range population, production-site change, and epidemic. Confirm Change of State colours the background and does not add a ring.
4. Check two filters on one square and confirm the rings thicken and the tooltip lists only the checked matches.
5. Click and double-click a square and confirm TS18 and the movement picker stay closed.
6. Change the selected state and confirm the map region, prior-turn comparison, and spy lookup refresh.
7. Board a spy in TS20, return to the map, and verify the report follows the assigned ship/fleet coordinate.
8. Run `node --check` on changed JavaScript files and `git diff --check`.

## Recommended next-chat prompt

> Read `@intelligence-map-handoff.md`, inspect the current git diff, and make the requested Intelligence Map Mode change. Preserve the existing data-source precedence and map-mode behaviour unless the change explicitly requires it. Do not modify unrelated turn-import work or untracked files in `Turns/`.
