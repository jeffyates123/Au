# Turnsheet Excel

## Purpose

Save to Spreadsheet stores a full copy of the loaded turn, then writes that turn's orders into a workbook. Import of a numbered save file, or Rollback on Load/Import, puts that copy back. A spreadsheet that is not a numbered save still replaces TS01–TS23 from the sheet.

The sheet does not carry every order field. TS17 and TS19 `RowMarker`, and TS01 `TurnSheetSectionNo`, stay in the database and are why a saved sheet cannot be read back as a complete turn.

## Main files

- Savepoint copy and restore: `Austerlitz.Domain/TurnSavepointService.cs`
- Spreadsheet service: `Services/TurnsheetExcelService.cs`, `Services/TurnsheetExcelService.Read.cs`
- Spreadsheet API: `Controllers/TurnSheetApiController.Spreadsheet.cs`
- Save button: sidebar `Save to Spreadsheet` in `Views/Shared/_Layout.cshtml`, handled by `App/menuController.js`
- Import and Rollback: `Templates/homeTemplate.html`, `App/homeController.js`
- Client calls: `App/turnSheetFactory.js`
- Template: `Turns/Excel Turnsheet.xlsx`
- Saved workbook: `Turns/{turnId}_{n}.xlsx`
- Turn id width: `database/2026-12-13-widen-turnid-for-savepoints.sql`

## Save to Spreadsheet

A valid selected turn is required. Save first copies every database table that has a `TurnId` for that turn. The copy's id is the turn id plus `_1`, `_2`, and so on, for example `136HDec1808_2`. Savepoints are hidden from the turn list. The loaded turn is left as it is.

The workbook is then written to `Turns/{savepointId}.xlsx`, using the loaded turn's orders. The first file for that id is copied from the template. The browser is not given a download. If the workbook write fails, that savepoint and its file are removed.

Each section is written by order number into its fixed rows. An empty slot clears that cell. TS01 numeric zeros are written blank. A TS03 brigade name of `<Brigade Name>` is written blank. TS21 writes a ship number, or `X/Y` when both coordinates are set. `RowMarker` and `TurnSheetSectionNo` are not written.

Header cells are filled only when a value exists. A missing value leaves the cell already in the workbook:

| Cell | Value |
| --- | --- |
| C5 | State letter, from turn details, otherwise the 4th character of the turn id |
| C6 | Account number |
| G5 | Game number, from turn details, otherwise the first 3 characters of the turn id |
| G6 | Player name |
| G7 | Process date as day, ordinal suffix, and abbreviated month, for example `19th Nov`. The stored year is not written. |

If account, player name, or process date is missing on `TS_00TurnDetails`, save looks through `Turns/*.txt` for the same game, state, month, and year, stores any found values on the turn, then writes the header. Save writes the stored orders as they are. It does not re-run screen validation.

## Import Turnsheet Spreadsheet

Home requires a valid selected turn. A file whose name is `{turnId}_{n}.xlsx` restores that savepoint onto the selected turn and does not read the sheet. The file's turn id must be the selected turn. A missing savepoint is reported and the loaded turn is left as it is.

Any other `.xlsx` clears TS01–TS23 for the selected turn, then reads worksheet 1 with the template layout. Header cells are ignored. If column A on the row above a section starts with `TS_`, that text must equal the expected section key. A mismatch fails the whole import after the orders have already been cleared.

Each section of a sheet import is saved on its own through the section's existing post handler, including blank slots. A bad cell fails only that section. The response lists `failedSections` and must stay visible. A failed section stays empty because the clear already ran.

## Rollback

Load/Import lists savepoints for the selected turn, newest first. Rollback replaces that turn with the chosen savepoint: report rows and orders. It does not change other turns or other savepoints.

After a savepoint restore, the client reloads the turn and drops remembered managed TS01 order numbers so the next setup pass rediscovers them. See [Managed TS01 transfers](managed-ts01-transfers.md).

## Clear

Sidebar `Clear Turn Orders` deletes TS01–TS23 for the selected turn and drops that turn's remembered managed TS01 order numbers. It does not change savepoints, the workbook, or the turn report.

## Verify

Save a turn that has a TS17 `TRADE` row and a TS01 `TurnSheetSectionNo`. Confirm `Turns/{turnId}_{n}.xlsx` exists, the loaded turn is unchanged, and the new id is absent from the turn list. Change those orders, then import that file and confirm the marker and section number are back. Rollback to an older savepoint and confirm the same. Import an unnumbered sheet and confirm only TS01–TS23 change.

## Related handoffs

- [Turnsheet API and sections](02-turnsheet-api-and-sections.md)
- [Home and turnsheet viewer](home-and-turnsheet-viewer.md)
- [Turn report import](01-turn-report-import.md)
- [Database schema](database-schema.md)
