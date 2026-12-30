# User settings

## Scope

Route `/UserSettings` manages browser-local user preferences, currently the Wide Screen / Laptop layout option.

## Main files

- `App/userSettingsController.js`
- `Templates/userSettingsTemplate.html`

## Rules

Settings are local browser preferences, not turn data and not server-persisted game state. Keep their storage keys backward-compatible or provide a migration/default. Wide Screen is stored as `austerlitz.userSettings.wideScreenEnabled`. If that key is unset, the layout defaults to Wide when the window is at least 1600px and Laptop otherwise. The User Settings switch still writes `1` or `0`. Laptop narrows the sidebar, fits Turn Maps cells, and uses the shrinkable Movement overlay unless the remaining map width still fits the chosen region at the cell floor. The last Turn Maps region is stored separately for Laptop and Wide.

## Verify

Change the preference, reload the page, and confirm the layout responds while the selected turn and its orders remain unchanged. On Laptop, sidebar labels such as Math Battles, Troops Stats, and Sea Battles stay on one line.
