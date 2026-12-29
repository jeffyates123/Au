# Managed TS01 transfers

## Purpose

Some feature actions automatically create TS01 Transfer Goods rows to represent their costs. These rows are managed companions, not arbitrary user-created transfers.

## Main files

- Pipeline: `App/setUpTransferPipelineFactory.js`
- Shared setup helpers: `App/setUpBrigadesSharedFactory.js`
- Utilities: `App/ts01TransferGoodsUtilsFactory.js`
- Army setup caller: `App/landUnits/landUnitsSetUpBrigadesFactory.js`
- Turn Maps TS01 builder: `App/turnMaps/turnMapsTsTransferBuilderFactory.js`
- Navy callers: `App/navalUnits/navalUnitsSetUpFactory.js`, `App/navalUnits/navalUnitsRepairFactory.js`

## Rules

Army managed rows track ownership/order numbers in localStorage so updates replace the correct companion cost row. Navy rebuilds its TS09 and TS10 cost rows from the current orders and `TurnSheetSectionNo`, without that Army localStorage key. A feature may edit only its own managed rows; it must not clear or overwrite user rows or rows owned by another feature.

Clear turn orders delete `managedTs01Rows` entries for that turn. Spreadsheet import clears that memory only when TS01 import succeeds (TS01 is not in `failedSections`). Restoring a savepoint clears it as well. The next setup pass must rediscover its rows from the turnsheet, not from order numbers that belonged to a replaced sheet.

Army headcount and training do not write TS01 themselves. The setup cost pipeline is the only writer for sections 3, 4, 5, and 6.

Set Up Brigades hosts share only pure row normalization, TS-section ordering, and cost helpers. Their depot rules, visible-row rules, localStorage prefixes, and save callbacks remain host-specific.

## Verify

Create, edit, and remove the owning action. Confirm exactly one companion TS01 row is created/updated/removed and unrelated TS01 rows survive. Clear the turn, then open Set-Up Brigades and confirm it does not rewrite slots from the previous sheet's order numbers. Import a spreadsheet where TS01 succeeds and confirm the same. Import one where TS01 fails and confirm remembered order numbers are not cleared.

## Related handoffs

- [Turnsheet API and sections](02-turnsheet-api-and-sections.md)
- [Army](army.md)
- [Navy](navy.md)
