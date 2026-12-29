# Math battles

## Scope

`/Military/MathBattles` displays imported battles and supports estimated/model battles. `/Military/MathBattles/Stats` shows a nation-scoped unit statistics table plus a SIM matchup tool for one-vs-one comparisons.

## Main files

- Client screen: `App/mathBattlesController.js`, `Templates/mathBattlesTemplate.html`
- Stats: `App/mathBattlesStatsController.js`, `Templates/mathBattlesStatsTemplate.html`
- SIM matchup calculation service: `App/simMatchupCalculatorFactory.js`
- Combat helper: `App/mathBattlesCombatHelperFactory.js`
- Report API/import: `Controllers/TurnReportApiController.MathBattles.*.cs`, `Services/TurnReportImportService.MathBattles.cs`
- Estimated-outcome calculation: `Controllers/TurnReportApiController.MathBattles.Calculator.cs`
- Persistence: `Austerlitz.DAL/TR_MathBattle*.cs`

## Rules

The Initial, Result, and Final tabs represent distinct battle states. Imported, estimated, model, and federation-replacement battles have different provenance; preserve it. Combat calculations use terrain and troop-type factors. JSON names such as `LR1` and `H2H1` are compatibility-sensitive.

The battle-number buttons open a saved battle. Model New Battle still saves a model from the current state's army against one other state. Test Battle sits to the right of Model New Battle and does not save. Clicking Test Battle again closes it. Changing the selected turn also closes it. It compares one brigade from each of two states. Each brigade can hold up to seven battalions. Each state can be any nation. Terrain is B, G, H, K, or S. A battalion takes the troop-table EF and 800 men. Fight uses `calculateBrigadeMathValues`, the same LR, artillery, HC, and total points as Calculate Battle. The higher total wins. Equal totals are a draw. Saved battles, estimates, and model battles stay as they are.

Estimated-battle loss allocation is isolated in the calculator partial. Keep its calculation order, rounding, casualty caps, and legacy `CalcArtileery` spelling unchanged unless accompanied by focused regression coverage.

### SIM matchup assumptions

The SIM matchup tool on the Stats route uses the section 7.2.7 and 7.2.8 tables. Calculation lives in `App/simMatchupCalculatorFactory.js`. A distance below 1 is treated as 1.

- Official mechanics applied:
  - Ranged base is `LR × EF × 800 × z / 1500`. Hand-to-hand base is `HC × EF × 800 × z / 1500`. Headcount is a full battalion of 800, and `z` is fixed at its midpoint 2.
  - Firing formation, target exposure, and distance use the printed tables. The closest square is range 1. Artillery at range 1 is 250% for light, heavy, and mounted artillery. Any distance beyond `RG` gives no ranged casualties.
  - Long-range terrain is clear 100%, bushes 80%, forest 60%, village 50%, river/bridge 125%. An entrenchment gives infantry and artillery 50% long-range casualties. Cuirassiers (`Cu`) take 70% of long-range casualties.
  - Hand-to-hand uses the formation table and applies only at range 1. Lancers (`Lr`) in line versus infantry are 200%, which replaces the 60% line rate. Artillery in column is 100% once in contact. Hand-to-hand is zero when either side cannot enter the other side's terrain. Artillery cannot enter forest or bushes. Cavalry other than light cavalry cannot enter forest. Only infantry can enter a village.
  - Cavalry situation factors stay separate from the base score: light cavalry in forest versus infantry 65%, light cavalry in bushes versus infantry 80%, other cavalry in bushes versus infantry 70%, heavy cavalry versus light cavalry 85%, lancers versus cavalry 80%.
  - Hand-to-hand cover, when the defender is infantry or artillery in an entrenchment: cavalry 20%, infantry 40%. A village held by infantry is 80% when the attacker can enter it.
  - Morale, attack morale, square form, and square penetration are shown and do not scale casualties. The morale check is `min(100, 50 + EF × 5)`. Attack morale subtracts 20 when infantry faces cavalry and 10 when infantry faces artillery. Square form is that check minus 10, and square penetration is that check minus 35, shown only when the infantry side can form square.
- Not applied, because the screen has no input for them:
  - Movement (troops that moved fire at 75%; artillery that moved cannot fire).
  - Defensive fire at 75%.
  - Higher ground at +10%.
  - Fleeing.

Range 1 is the adjacent square. It scores the distance-1 fire table and hand-to-hand. Range 2 and beyond scores fire only.

## Verify

Load an imported battle, create or save an estimate if the change affects persistence, check all battle-state tabs, and confirm the Stats route still renders from the selected nation's army list. Open Test Battle, give each army a battalion, fight, click Test Battle again to close it, and confirm the saved battle buttons still open Initial, Result, and Final.

For SIM matchup verification on `/Military/MathBattles/Stats`:

- Select independent attacker and defender nations/units and confirm both loaders work.
- Change range between `1`, a longer in-range distance, and out-of-range values and confirm score changes.
- Confirm range `1` shows ranged fire from the distance table and hand-to-hand where the terrain allows it.
- Confirm artillery at range `1` shows a distance multiplier of 250%, and artillery in column has a hand-to-hand formation multiplier of 100%.
- Confirm changing defender cover type changes received long-range impact.

## Related handoffs

- [Turn report import](01-turn-report-import.md)
- [Rules and reference data](rules-and-reference-data.md)
