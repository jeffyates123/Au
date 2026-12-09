"use strict";

austerlitzModule.controller("mathBattlesStatsController", function ($scope, $timeout, rulesCatalogFactory, mathBattlesCombatHelperFactory, simMatchupCalculatorFactory) {
    var RECRUITS_PER_BATTALION = 800;
    var RECRUITS_PER_EC_BLOCK = 25;
    var TRAINING_START_EF = 3;
    var TRAINING_COST_DIVISOR = 10;

    $scope.armyStatsRows = [];
    $scope.armyStatsLoading = false;
    $scope.armyStatsLoadError = "";
    $scope.statsStateCode = "";
    $scope.availableStatsNations = [];
    $scope.selectedStatsNation = "";
    $scope.hasUserSelectedStatsNation = false;
    $scope.activeStatsTab = "unitStats";
    $scope.matchup = {
        attackerNation: "",
        defenderNation: "",
        attackerItemNo: "",
        defenderItemNo: "",
        attackerEf: 3,
        defenderEf: 3,
        attackerFormation: "",
        defenderFormation: "",
        attackerCoverType: "clear",
        defenderCoverType: "clear",
        distance: 1,
    };
    $scope.matchupRangeOptions = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
    $scope.matchupCoverTypes = [
        { code: "clear", label: "Clear 100%" },
        { code: "bushes", label: "Bushes 80%" },
        { code: "forest", label: "Forest 60%" },
        { code: "village", label: "Village 50%" },
        { code: "entrenchment", label: "Entrenchment" },
        { code: "river", label: "River 125%" }
    ];
    $scope.matchupRows = {
        attacker: [],
        defender: []
    };
    $scope.matchupLoading = {
        attacker: false,
        defender: false
    };
    $scope.matchupErrors = {
        attacker: "",
        defender: ""
    };
    $scope.matchupFormationOptions = {
        attacker: [],
        defender: []
    };
    $scope.matchupResult = null;
    $scope.showMatchupMultipliers = false;

    $scope.normalizeStateCode = function (value) {
        return ((value || "") + "").trim().toUpperCase();
    };

    $scope.toPositiveNumber = function (value) {
        var parsed = parseFloat(value);
        return isNaN(parsed) || parsed <= 0 ? 0 : parsed;
    };

    $scope.toPositiveInt = function (value) {
        var parsed = parseInt(value, 10);
        return isNaN(parsed) || parsed <= 0 ? 0 : parsed;
    };

    $scope.getArmyItemPointValue = function (armyItem, propertyNames) {
        if (!armyItem || !propertyNames || !propertyNames.length) {
            return 0;
        }

        for (var i = 0; i < propertyNames.length; i++) {
            var value = $scope.toPositiveNumber(armyItem[propertyNames[i]]);
            if (value > 0) {
                return value;
            }
        }

        return 0;
    };

    $scope.resolveLoadedStateCode = function () {
        var selectedState = $scope.normalizeStateCode($scope.masterData && $scope.masterData.selectedState);
        if (selectedState) {
            return selectedState;
        }

        var turnId = ($scope.masterData && $scope.masterData.turnId) || "";
        return turnId.length >= 4 ? $scope.normalizeStateCode(turnId.substr(3, 1)) : "";
    };

    $scope.getStateField = function (stateItem, lowerName, upperName) {
        if (!stateItem) {
            return "";
        }

        var value = stateItem[lowerName] != null ? stateItem[lowerName] : stateItem[upperName];
        return ((value || "") + "").trim();
    };

    $scope.extractStateCatalogRows = function () {
        var rulesCatalog = $scope.masterData ? $scope.masterData.rulesCatalog : null;
        return rulesCatalog ? (rulesCatalog.States || rulesCatalog.states || []) : [];
    };

    $scope.mapStateCatalogToNationOptions = function (states) {
        var seen = {};
        var options = [];

        for (var i = 0; i < (states || []).length; i++) {
            var state = states[i] || {};
            var code = $scope.normalizeStateCode($scope.getStateField(state, "state", "State"));
            if (!code || seen[code]) {
                continue;
            }

            seen[code] = true;
            var stateName = $scope.getStateField(state, "stateName", "StateName");
            options.push({
                code: code,
                label: stateName ? (code + " - " + stateName) : code
            });
        }

        options.sort(function (left, right) {
            return left.label.localeCompare(right.label);
        });

        return options;
    };

    $scope.hasNationOption = function (stateCode) {
        var normalized = $scope.normalizeStateCode(stateCode);
        if (!normalized || !$scope.availableStatsNations.length) {
            return false;
        }

        for (var i = 0; i < $scope.availableStatsNations.length; i++) {
            if ($scope.availableStatsNations[i].code === normalized) {
                return true;
            }
        }

        return false;
    };

    $scope.resolveInitialSelectedNation = function () {
        var currentSelected = $scope.normalizeStateCode($scope.selectedStatsNation);
        if ($scope.hasNationOption(currentSelected)) {
            return currentSelected;
        }

        var preferredLoaded = $scope.resolveLoadedStateCode();
        if ($scope.hasNationOption(preferredLoaded)) {
            return preferredLoaded;
        }

        return $scope.availableStatsNations.length ? $scope.availableStatsNations[0].code : "";
    };

    $scope.isArtilleryItemNo = function (itemNo) {
        return mathBattlesCombatHelperFactory.isArtilleryArmyItem({ itemNo: itemNo });
    };

    $scope.mapArmyItemToStatsRow = function (armyItem) {
        var ef = $scope.toPositiveNumber(armyItem.ef != null ? armyItem.ef : armyItem.EF);
        var totalEf = $scope.toPositiveInt(armyItem.ef != null ? armyItem.ef : armyItem.EF);
        var lr = $scope.toPositiveNumber(armyItem.lr != null ? armyItem.lr : armyItem.LR);
        var rg = $scope.toPositiveNumber(armyItem.rg != null ? armyItem.rg : armyItem.RG);
        var hc = $scope.toPositiveNumber(armyItem.hc != null ? armyItem.hc : armyItem.HC);
        var itemNo = $scope.toPositiveInt(armyItem.itemNo != null ? armyItem.itemNo : armyItem.ItemNo);
        var cost = $scope.toPositiveNumber(armyItem.cost != null ? armyItem.cost : armyItem.Cost);
        var ecPtsPer25 = $scope.toPositiveNumber(armyItem.ecPtsPer25 != null ? armyItem.ecPtsPer25 : armyItem.EcPtsPer25);
        var calcLR = Math.round($scope.getArmyItemPointValue(armyItem, ["LR_Points", "lR_Points", "lr_Points", "lrPoints", "LRPoints"]));
        var calcHC = Math.round($scope.getArmyItemPointValue(armyItem, ["HC_Points", "hC_Points", "hc_Points", "hcPoints", "HCPoints"]));
        var calcTotal = Math.round($scope.getArmyItemPointValue(armyItem, ["Total_Points", "total_Points", "totalPoints", "TotalPoints"]));

        var calcArtillery = $scope.isArtilleryItemNo(itemNo) ? calcLR : 0;

        var louisdorePerBattalion = Math.round(RECRUITS_PER_BATTALION * cost);
        var trainingSteps = Math.max(0, totalEf - TRAINING_START_EF);
        var trainingCostPerTraining = Math.round(louisdorePerBattalion / TRAINING_COST_DIVISOR);
        var totalTrainingCost = Math.round(trainingCostPerTraining * trainingSteps);
        var louisdorePerBattalionWithTraining = louisdorePerBattalion + totalTrainingCost;
        var ectsPerBattalion = Math.round(
            Math.ceil(RECRUITS_PER_BATTALION / RECRUITS_PER_EC_BLOCK) * ecPtsPer25
        );

        return {
            itemNo: armyItem.itemNo != null ? armyItem.itemNo : armyItem.ItemNo,
            name: armyItem.name != null ? armyItem.name : armyItem.Name,
            shortName: armyItem.shortName != null ? armyItem.shortName : armyItem.ShortName,
            lr: lr,
            rg: rg,
            simMP: armyItem.simMP != null ? armyItem.simMP : armyItem.SimMP,
            mp: armyItem.mp != null ? armyItem.mp : armyItem.MP,
            ef: ef,
            hc: hc,
            formation: armyItem.formation != null ? armyItem.formation : armyItem.Formation,
            troopSpecification: armyItem.troopSpecification != null ? armyItem.troopSpecification : armyItem.TroopSpecification,
            cost: cost,
            ecPtsPer25: ecPtsPer25,
            ectsPerBattalion: ectsPerBattalion,
            louisdorePerBattalion: louisdorePerBattalion,
            louisdorePerBattalionWithTraining: louisdorePerBattalionWithTraining,
            calcArtillery: calcArtillery,
            calcLR: calcLR,
            calcHC: calcHC,
            calcTotal: calcTotal,
            pointsPerLouisdore: calcTotal > 0
                ? Math.round(louisdorePerBattalion / calcTotal)
                : null,
            pointsPerLouisdoreWithTraining: calcTotal > 0
                ? Math.round(louisdorePerBattalionWithTraining / calcTotal)
                : null
        };
    };

    $scope.getMatchupSelectedNation = function (side) {
        return side === "defender" ? $scope.matchup.defenderNation : $scope.matchup.attackerNation;
    };

    $scope.setMatchupSelectedNation = function (side, nationCode) {
        if (side === "defender") {
            $scope.matchup.defenderNation = nationCode;
        } else {
            $scope.matchup.attackerNation = nationCode;
        }
    };

    $scope.getMatchupSelectedItemNo = function (side) {
        return side === "defender" ? $scope.matchup.defenderItemNo : $scope.matchup.attackerItemNo;
    };

    $scope.setMatchupSelectedItemNo = function (side, itemNo) {
        if (side === "defender") {
            $scope.matchup.defenderItemNo = itemNo;
        } else {
            $scope.matchup.attackerItemNo = itemNo;
        }
    };

    $scope.getMatchupSelectedFormation = function (side) {
        return side === "defender" ? $scope.matchup.defenderFormation : $scope.matchup.attackerFormation;
    };

    $scope.setMatchupSelectedFormation = function (side, formation) {
        if (side === "defender") {
            $scope.matchup.defenderFormation = formation;
        } else {
            $scope.matchup.attackerFormation = formation;
        }
    };

    $scope.getMatchupSelectedEf = function (side) {
        return side === "defender" ? $scope.matchup.defenderEf : $scope.matchup.attackerEf;
    };

    $scope.setMatchupSelectedEf = function (side, ef) {
        if (side === "defender") {
            $scope.matchup.defenderEf = ef;
        } else {
            $scope.matchup.attackerEf = ef;
        }
    };

    $scope.findMatchupRow = function (side) {
        var rows = $scope.matchupRows[side] || [];
        var selectedItemNo = $scope.getMatchupSelectedItemNo(side);
        for (var i = 0; i < rows.length; i++) {
            if (((rows[i].itemNo || "") + "") === ((selectedItemNo || "") + "")) {
                return rows[i];
            }
        }

        return null;
    };

    $scope.syncFormationOptions = function (side) {
        var selectedRow = $scope.findMatchupRow(side);
        var formations = selectedRow ? simMatchupCalculatorFactory.getAvailableFormations(selectedRow) : [];
        $scope.matchupFormationOptions[side] = formations;
        $scope.setMatchupSelectedFormation(
            side,
            simMatchupCalculatorFactory.getPreferredFormation(selectedRow, $scope.getMatchupSelectedFormation(side))
        );
    };

    $scope.getMatchupEfBounds = function (side) {
        var selectedRow = $scope.findMatchupRow(side);
        var tableEf = selectedRow ? $scope.toPositiveInt(selectedRow.ef) : 0;
        var minEf = 3;
        var maxEf = Math.max(minEf, tableEf + 2);
        return {
            min: minEf,
            base: tableEf || minEf,
            max: maxEf
        };
    };

    $scope.getMatchupEfOptions = function (side) {
        var bounds = $scope.getMatchupEfBounds(side);
        var values = [];
        for (var ef = bounds.min; ef <= bounds.max; ef++) {
            values.push(ef);
        }
        return values;
    };

    $scope.clampMatchupEf = function (side, proposedEf) {
        var bounds = $scope.getMatchupEfBounds(side);
        var parsed = parseInt(proposedEf, 10);
        if (isNaN(parsed)) {
            parsed = bounds.base;
        }
        if (parsed < bounds.min) {
            parsed = bounds.min;
        }
        if (parsed > bounds.max) {
            parsed = bounds.max;
        }
        return parsed;
    };

    $scope.ensureMatchupEfDefaultedToBase = function (side) {
        var current = $scope.getMatchupSelectedEf(side);
        var hasValue = current !== null && current !== undefined && ((current + "") !== "");
        if (!hasValue) {
            var bounds = $scope.getMatchupEfBounds(side);
            $scope.setMatchupSelectedEf(side, bounds.base);
            return;
        }

        $scope.setMatchupSelectedEf(side, $scope.clampMatchupEf(side, current));
    };

    $scope.syncMatchupEfFromSelectedUnit = function (side) {
        var selectedRow = $scope.findMatchupRow(side);
        var defaultEf = selectedRow ? $scope.toPositiveInt(selectedRow.ef) : 3;
        $scope.setMatchupSelectedEf(side, $scope.clampMatchupEf(side, defaultEf));
    };

    $scope.recalculateMatchup = function () {
        var attackerUnit = $scope.findMatchupRow("attacker");
        var defenderUnit = $scope.findMatchupRow("defender");
        if (!attackerUnit || !defenderUnit) {
            $scope.matchupResult = null;
            return;
        }

        var distance = parseInt($scope.matchup.distance, 10);
        if (isNaN(distance) || distance < 1) {
            distance = 1;
        }
        if (distance > 15) {
            distance = 15;
        }
        $scope.matchup.distance = distance;

        var attackerEffectiveEf = $scope.clampMatchupEf("attacker", $scope.matchup.attackerEf);
        var defenderEffectiveEf = $scope.clampMatchupEf("defender", $scope.matchup.defenderEf);
        $scope.matchup.attackerEf = attackerEffectiveEf;
        $scope.matchup.defenderEf = defenderEffectiveEf;

        $scope.matchupResult = simMatchupCalculatorFactory.calculateMatchup({
            attackerUnit: angular.extend({}, attackerUnit, { effectiveEf: attackerEffectiveEf }),
            defenderUnit: angular.extend({}, defenderUnit, { effectiveEf: defenderEffectiveEf }),
            attackerFormation: $scope.matchup.attackerFormation,
            defenderFormation: $scope.matchup.defenderFormation,
            distance: distance,
            attackerCoverType: $scope.matchup.attackerCoverType,
            defenderCoverType: $scope.matchup.defenderCoverType
        });
    };

    $scope.loadMatchupRows = function (side, stateCode, preferredItemNo) {
        var normalizedStateCode = $scope.normalizeStateCode(stateCode);
        $scope.setMatchupSelectedNation(side, normalizedStateCode);
        $scope.matchupErrors[side] = "";

        if (!normalizedStateCode) {
            $scope.matchupRows[side] = [];
            $scope.setMatchupSelectedItemNo(side, "");
            $scope.setMatchupSelectedEf(side, 3);
            $scope.matchupFormationOptions[side] = [];
            $scope.setMatchupSelectedFormation(side, "");
            $scope.recalculateMatchup();
            return;
        }

        $scope.matchupLoading[side] = true;
        rulesCatalogFactory.getArmyList(normalizedStateCode).then(function (armyList) {
            var rows = (armyList || []).map(function (item) {
                return $scope.mapArmyItemToStatsRow(item || {});
            });
            $scope.matchupRows[side] = rows;

            var selectedItemNo = ((preferredItemNo || "") + "").trim();
            if (selectedItemNo) {
                var exists = false;
                for (var i = 0; i < rows.length; i++) {
                    if (((rows[i].itemNo || "") + "") === selectedItemNo) {
                        exists = true;
                        break;
                    }
                }
                $scope.setMatchupSelectedItemNo(side, exists ? selectedItemNo : (rows.length ? rows[0].itemNo : ""));
            } else {
                $scope.setMatchupSelectedItemNo(side, rows.length ? rows[0].itemNo : "");
            }
            $scope.syncMatchupEfFromSelectedUnit(side);
            $scope.syncFormationOptions(side);
            $scope.recalculateMatchup();
            $timeout(function () {
                $scope.syncMatchupEfFromSelectedUnit(side);
                $scope.recalculateMatchup();
            }, 0);
        }, function () {
            $scope.matchupRows[side] = [];
            $scope.setMatchupSelectedItemNo(side, "");
            $scope.setMatchupSelectedEf(side, 3);
            $scope.matchupFormationOptions[side] = [];
            $scope.setMatchupSelectedFormation(side, "");
            $scope.matchupErrors[side] = "Could not load army list.";
            $scope.recalculateMatchup();
        }).finally(function () {
            $scope.matchupLoading[side] = false;
        });
    };

    $scope.loadStatsRows = function (stateCode) {
        var normalizedStateCode = $scope.normalizeStateCode(stateCode);
        $scope.statsStateCode = normalizedStateCode;
        $scope.armyStatsLoadError = "";

        if (!normalizedStateCode) {
            $scope.armyStatsRows = [];
            return;
        }

        $scope.armyStatsLoading = true;
        rulesCatalogFactory.getArmyList(normalizedStateCode).then(function (armyList) {
            $scope.armyStatsRows = (armyList || []).map(function (item) {
                return $scope.mapArmyItemToStatsRow(item || {});
            });
        }, function () {
            $scope.armyStatsRows = [];
            $scope.armyStatsLoadError = "Could not load army stats for the selected nation.";
        }).finally(function () {
            $scope.armyStatsLoading = false;
        });
    };

    $scope.applyNationOptions = function (options) {
        $scope.availableStatsNations = options || [];

        var selectedNation = $scope.resolveInitialSelectedNation();
        if (!selectedNation) {
            $scope.selectedStatsNation = "";
            $scope.loadStatsRows("");
            return;
        }

        $scope.selectedStatsNation = selectedNation;
        $scope.loadStatsRows(selectedNation);
        $scope.initializeMatchupDefaults(selectedNation);
    };

    $scope.initializeMatchupDefaults = function (selectedNation) {
        if (!$scope.availableStatsNations.length) {
            $scope.matchup.attackerNation = "";
            $scope.matchup.defenderNation = "";
            $scope.loadMatchupRows("attacker", "", "");
            $scope.loadMatchupRows("defender", "", "");
            return;
        }

        var attackerNation = selectedNation || $scope.availableStatsNations[0].code;
        var defenderNation = attackerNation;
        for (var i = 0; i < $scope.availableStatsNations.length; i++) {
            if ($scope.availableStatsNations[i].code !== attackerNation) {
                defenderNation = $scope.availableStatsNations[i].code;
                break;
            }
        }

        $scope.loadMatchupRows("attacker", attackerNation, $scope.matchup.attackerItemNo);
        $scope.loadMatchupRows("defender", defenderNation, $scope.matchup.defenderItemNo);
    };

    $scope.loadNationOptions = function () {
        var existingStateCatalogRows = $scope.extractStateCatalogRows();
        if (existingStateCatalogRows.length) {
            $scope.applyNationOptions($scope.mapStateCatalogToNationOptions(existingStateCatalogRows));
            return;
        }

        rulesCatalogFactory.getRefStates().then(function (states) {
            $scope.applyNationOptions($scope.mapStateCatalogToNationOptions(states || []));
        }, function () {
            var fallbackStateCode = $scope.resolveLoadedStateCode();
            $scope.availableStatsNations = fallbackStateCode ? [{ code: fallbackStateCode, label: fallbackStateCode }] : [];
            $scope.selectedStatsNation = fallbackStateCode;
            $scope.loadStatsRows(fallbackStateCode);
        });
    };

    $scope.onSelectedStatsNationChanged = function () {
        $scope.hasUserSelectedStatsNation = true;
        $scope.selectedStatsNation = $scope.normalizeStateCode($scope.selectedStatsNation);
        $scope.loadStatsRows($scope.selectedStatsNation);
    };

    $scope.onMatchupNationChanged = function (side) {
        var nation = $scope.getMatchupSelectedNation(side);
        $scope.loadMatchupRows(side, nation, "");
    };

    $scope.onMatchupUnitChanged = function (side) {
        $scope.syncMatchupEfFromSelectedUnit(side);
        $scope.syncFormationOptions(side);
        $scope.recalculateMatchup();
    };

    $scope.onMatchupFormationChanged = function () {
        $scope.recalculateMatchup();
    };

    $scope.onMatchupDistanceChanged = function () {
        var parsed = parseInt($scope.matchup.distance, 10);
        if (isNaN(parsed) || parsed < 1) {
            parsed = 1;
        }
        if (parsed > 15) {
            parsed = 15;
        }
        $scope.matchup.distance = parsed;
        $scope.recalculateMatchup();
    };

    $scope.onMatchupCoverChanged = function () {
        $scope.recalculateMatchup();
    };

    $scope.onMatchupEfChanged = function (side) {
        $scope.ensureMatchupEfDefaultedToBase(side);
        $scope.recalculateMatchup();
    };

    $scope.onMatchupEfBlur = function (side) {
        var current = $scope.getMatchupSelectedEf(side);
        if (current === null || current === undefined || ((current + "") === "")) {
            var bounds = $scope.getMatchupEfBounds(side);
            $scope.setMatchupSelectedEf(side, bounds.base);
        } else {
            $scope.setMatchupSelectedEf(side, $scope.clampMatchupEf(side, current));
        }
        $scope.recalculateMatchup();
    };

    $scope.selectStatsTab = function (tabName) {
        $scope.activeStatsTab = tabName === "simMatchup" ? "simMatchup" : "unitStats";
        if ($scope.activeStatsTab === "simMatchup") {
            $scope.syncMatchupEfFromSelectedUnit("attacker");
            $scope.syncMatchupEfFromSelectedUnit("defender");
            $scope.recalculateMatchup();
            $timeout(function () {
                $scope.syncMatchupEfFromSelectedUnit("attacker");
                $scope.syncMatchupEfFromSelectedUnit("defender");
                $scope.recalculateMatchup();
            }, 0);
        }
    };

    $scope.toggleMatchupMultipliers = function () {
        $scope.showMatchupMultipliers = !$scope.showMatchupMultipliers;
    };

    $scope.formatFormationLabel = function (formation) {
        var code = ((formation || "") + "").toLowerCase();
        if (code === "column") {
            return "Column";
        }
        if (code === "line") {
            return "Line";
        }
        if (code === "skirmish") {
            return "Skirmish";
        }
        if (code === "square") {
            return "Square";
        }
        if (code === "artillery") {
            return "Artillery";
        }

        return formation;
    };

    $scope.getMatchupRatioClass = function () {
        if (!$scope.matchupResult || $scope.matchupResult.attackerToDefenderRatio == null) {
            return "";
        }

        var ratio = $scope.matchupResult.attackerToDefenderRatio;
        if (ratio >= 1.15) {
            return "text-success";
        }
        if (ratio <= 0.85) {
            return "text-danger";
        }

        return "text-warning";
    };

    $scope.trySetPreferredNationFromLoadedState = function () {
        if ($scope.hasUserSelectedStatsNation || !$scope.availableStatsNations.length) {
            return;
        }

        var preferredLoaded = $scope.resolveLoadedStateCode();
        if (!preferredLoaded || preferredLoaded === $scope.selectedStatsNation || !$scope.hasNationOption(preferredLoaded)) {
            return;
        }

        $scope.selectedStatsNation = preferredLoaded;
        $scope.loadStatsRows(preferredLoaded);
    };

    $scope.$watch(function () {
        var state = $scope.masterData ? $scope.masterData.selectedState : "";
        var turnId = $scope.masterData ? $scope.masterData.turnId : "";
        return $scope.normalizeStateCode(state) + "|" + (turnId || "");
    }, function (newValue, oldValue) {
        if (newValue !== oldValue) {
            $scope.trySetPreferredNationFromLoadedState();
        }
    });

    $scope.$watch(function () {
        return $scope.extractStateCatalogRows().length;
    }, function (newValue, oldValue) {
        if (newValue > 0 && newValue !== oldValue && !$scope.availableStatsNations.length) {
            $scope.applyNationOptions($scope.mapStateCatalogToNationOptions($scope.extractStateCatalogRows()));
        }
    });

    $scope.$watch(function () {
        return ($scope.matchup.attackerItemNo || "") + "|" + ($scope.matchupRows.attacker || []).length;
    }, function () {
        $scope.ensureMatchupEfDefaultedToBase("attacker");
    });

    $scope.$watch(function () {
        return ($scope.matchup.defenderItemNo || "") + "|" + ($scope.matchupRows.defender || []).length;
    }, function () {
        $scope.ensureMatchupEfDefaultedToBase("defender");
    });

    $scope.$watch(function () {
        return $scope.matchup.attackerEf;
    }, function (newValue) {
        if (newValue === null || newValue === undefined || ((newValue + "") === "")) {
            $scope.ensureMatchupEfDefaultedToBase("attacker");
        }
    });

    $scope.$watch(function () {
        return $scope.matchup.defenderEf;
    }, function (newValue) {
        if (newValue === null || newValue === undefined || ((newValue + "") === "")) {
            $scope.ensureMatchupEfDefaultedToBase("defender");
        }
    });

    $scope.loadNationOptions();
});
