austerlitzModule.controller("menuController", function ($scope, $q, $location, $route, $window, $rootScope, turnSheetFactory, rulesCatalogFactory, turnDataLoaderService, turnReportFactory, turnHistoryFactory, stateColorFactory, masterData, ts01TransferGoodsUtilsFactory, turnSheetSectionsFactory) {
    $scope.masterData = masterData;
    $scope.sidebarGameNoOptions = [];
    $scope.sidebarStateOptions = [];
    $scope.sidebarMonthYearOptions = [];
    $scope.sidebarSelectedGameNo = $scope.masterData.selectedGameNo || null;
    $scope.sidebarSelectedState = $scope.masterData.selectedState || null;
    $scope.sidebarSelectedMonthYear = $scope.masterData.selectedMonthYear || null;
    $scope.sidebarSelectedTurnDetails = {};
    $scope.sidebarTurnLoading = false;
    $scope.topBarBuildFunds = { europe: 0, caribbean: 0, india: 0 };
    $scope.topBarEconomyBySphere = {
        europe: { startingWarehouse: 0, spent: 0, runningTotal: 0 },
        caribbean: { startingWarehouse: 0, spent: 0, runningTotal: 0 },
        india: { startingWarehouse: 0, spent: 0, runningTotal: 0 }
    };
    $scope.topBarEuropeanWarehouseEntries = [];
    $scope.topBarSlotCounts = {
        ts01: { used: 0, max: 10, remaining: 10 },
        ts09: { used: 0, max: 6, remaining: 6 },
        ts14: { used: 0, max: 21, remaining: 21 },
        ts18: { used: 0, max: 30, remaining: 30 },
        ts20: { used: 0, max: 16, remaining: 16 },
        ts22: { used: 0, max: 4, remaining: 4 }
    };

    function toInt(value, fallback) {
        var parsed = parseInt(value, 10);
        return isNaN(parsed) ? fallback : parsed;
    }

    function toText(value, fallback) {
        if (value === null || value === undefined) {
            return fallback;
        }
        var text = value.toString().trim();
        return text ? text : fallback;
    }

    function getSummaryRows(summary) {
        if (!summary) {
            return [];
        }
        return summary.rows || summary.Rows || [];
    }

    function readBuildFundsValue(row) {
        if (!row) {
            return 0;
        }
        if (row.buildFundsAvailableLd !== undefined && row.buildFundsAvailableLd !== null) {
            return toInt(row.buildFundsAvailableLd, 0);
        }
        return toInt(row.BuildFundsAvailableLd, 0);
    }

    function getRunningTotalsBySphere(summary) {
        var result = { europe: 0, caribbean: 0, india: 0 };
        var rows = getSummaryRows(summary);

        for (var i = 0; i < rows.length; i++) {
            var row = rows[i];
            var sphere = toText(row && (row.sphere !== undefined ? row.sphere : row.Sphere), '').toLowerCase();
            if (sphere === 'europe') {
                result.europe = readBuildFundsValue(row);
            } else if (sphere === 'caribbean') {
                result.caribbean = readBuildFundsValue(row);
            } else if (sphere === 'india') {
                result.india = readBuildFundsValue(row);
            }
        }

        return result;
    }

    function getStartingWarehousesBySphere(turnReport) {
        var result = { europe: 0, caribbean: 0, india: 0 };
        var report = turnReport || {};
        var warehouses = report.warehouses || report.Warehouses || [];

        for (var i = 0; i < warehouses.length; i++) {
            var row = warehouses[i] || {};
            var itemNo = toInt(row.itemNo != null ? row.itemNo : row.ItemNo, 0);
            var money = toInt(row.money != null ? row.money : row.Money, 0);
            if (itemNo === 1) {
                result.europe = money;
            } else if (itemNo === 2) {
                result.caribbean = money;
            } else if (itemNo === 3) {
                result.india = money;
            }
        }

        return result;
    }

    function buildTopBarEconomyBySphere(summary, turnReport) {
        var running = getRunningTotalsBySphere(summary);
        var starting = getStartingWarehousesBySphere(turnReport);

        function buildSphere(startingValue, runningValue) {
            return {
                startingWarehouse: startingValue,
                spent: startingValue - runningValue,
                runningTotal: runningValue
            };
        }

        return {
            europe: buildSphere(starting.europe, running.europe),
            caribbean: buildSphere(starting.caribbean, running.caribbean),
            india: buildSphere(starting.india, running.india)
        };
    }

    function getEmptyTopBarEconomyBySphere() {
        return {
            europe: { startingWarehouse: 0, spent: 0, runningTotal: 0 },
            caribbean: { startingWarehouse: 0, spent: 0, runningTotal: 0 },
            india: { startingWarehouse: 0, spent: 0, runningTotal: 0 }
        };
    }

    function setTopBarBuildFundsDisplay(values) {
        var normalized = values || { europe: 0, caribbean: 0, india: 0 };
        $scope.topBarBuildFunds = normalized;
    }

    function setTopBarEconomyDisplay(values) {
        $scope.topBarEconomyBySphere = values || getEmptyTopBarEconomyBySphere();
    }

    function getWarehouseRowByItemNo(turnReport, itemNo) {
        var report = turnReport || {};
        var warehouses = report.warehouses || report.Warehouses || [];
        for (var i = 0; i < warehouses.length; i++) {
            var row = warehouses[i] || {};
            var rowItemNo = toInt(row.itemNo != null ? row.itemNo : row.ItemNo, 0);
            if (rowItemNo === itemNo) {
                return row;
            }
        }
        return {};
    }

    function getWarehouseFieldValue(row, camelName, pascalName) {
        if (!row) return 0;
        if (row[camelName] !== undefined && row[camelName] !== null) {
            return toInt(row[camelName], 0);
        }
        return toInt(row[pascalName], 0);
    }

    function buildEuropeanWarehouseEntries(currentTurnReport, previousTurnReport, summary) {
        var currentRow = getWarehouseRowByItemNo(currentTurnReport, 1);
        var previousRow = getWarehouseRowByItemNo(previousTurnReport, 1);
        var runningBySphere = getRunningTotalsBySphere(summary);
        var startingBySphere = getStartingWarehousesBySphere(currentTurnReport);
        var fields = [
            { label: 'LD', camel: 'money', pascal: 'Money' },
            { label: 'Citz', camel: 'citizens', pascal: 'Citizens' },
            { label: 'EcPts', camel: 'ecPts', pascal: 'EcPts' },
            { label: 'Food', camel: 'food', pascal: 'Food' },
            { label: 'Stone', camel: 'stone', pascal: 'Stone' },
            { label: 'Wood', camel: 'wood', pascal: 'Wood' },
            { label: 'Ore', camel: 'ore', pascal: 'Ore' },
            { label: 'Zinc', camel: 'zinc', pascal: 'Zinc' },
            { label: 'Horses', camel: 'horses', pascal: 'Horses' },
            { label: 'Textiles', camel: 'textiles', pascal: 'Textiles' },
            { label: 'Wool', camel: 'wool', pascal: 'Wool' },
            { label: 'Gold', camel: 'gold', pascal: 'Gold' },
            { label: 'Wine', camel: 'wine', pascal: 'Wine' }
        ];

        return fields.map(function (field) {
            var currentValue = getWarehouseFieldValue(currentRow, field.camel, field.pascal);
            var startingValue = getWarehouseFieldValue(previousRow, field.camel, field.pascal);
            if (field.label === 'LD') {
                // LD in banner should reflect current available funds, not warehouse stock.
                currentValue = toInt(runningBySphere.europe, 0);
                startingValue = toInt(startingBySphere.europe, 0);
            }
            return {
                label: field.label,
                current: currentValue,
                starting: startingValue
            };
        });
    }

    function setTopBarEuropeanWarehouseEntries(entries) {
        $scope.topBarEuropeanWarehouseEntries = entries || [];
    }

    function isPopulatedTsValue(value) {
        return !(value === null || value === undefined || value === '');
    }

    function getSectionRows(turnSheet, sectionKey) {
        if (!turnSheet || !sectionKey) {
            return [];
        }

        var camelKey = 'ts' + sectionKey;
        var pascalKey = 'TS' + sectionKey;
        return turnSheet[camelKey] || turnSheet[pascalKey] || [];
    }

    function countUsedRows(rows, config) {
        if (!rows || !rows.length || !config || !config.columns) {
            return 0;
        }

        var dataFields = config.columns
            .map(function (column) { return column && column.field; })
            .filter(function (field) { return !!field && field !== 'orderNo'; });

        var used = 0;
        for (var i = 0; i < rows.length; i++) {
            var row = rows[i];
            var hasData = false;
            for (var f = 0; f < dataFields.length; f++) {
                if (isPopulatedTsValue(row && row[dataFields[f]])) {
                    hasData = true;
                    break;
                }
            }
            if (hasData) {
                used++;
            }
        }

        return used;
    }

    function buildSlotCountEntry(turnSheet, sectionKey) {
        var config = turnSheetSectionsFactory.getByKey(sectionKey);
        var maxRows = toInt(config && config.maxRows, 0);
        var usedRows = countUsedRows(getSectionRows(turnSheet, sectionKey), config);
        if (usedRows > maxRows) {
            usedRows = maxRows;
        }
        return {
            used: usedRows,
            max: maxRows,
            remaining: Math.max(0, maxRows - usedRows)
        };
    }

    function buildTopBarSlotCounts(turnSheet) {
        return {
            ts01: buildSlotCountEntry(turnSheet, 'TransferGoods'),
            ts09: buildSlotCountEntry(turnSheet, 'RepairShips_BaggageTrains'),
            ts14: buildSlotCountEntry(turnSheet, 'FormFederations'),
            ts18: buildSlotCountEntry(turnSheet, 'Movement'),
            ts20: buildSlotCountEntry(turnSheet, 'Boarding'),
            ts22: buildSlotCountEntry(turnSheet, 'ChangeNames')
        };
    }

    function setTopBarSlotCounts(values) {
        $scope.topBarSlotCounts = values || buildTopBarSlotCounts({});
    }

    $scope.formatTopBarFundsValue = function (value) {
        return toInt(value, 0).toLocaleString();
    };

    $scope.getTopBarFundsClass = function (value) {
        return toInt(value, 0) < 0 ? 'text-danger' : 'text-success';
    };

    $scope.getTopBarSpentClass = function (value) {
        return toInt(value, 0) > 0 ? 'text-danger' : 'text-success';
    };

    $scope.getTopBarSphereLabel = function (sphereKey) {
        if (sphereKey === 'caribbean') return 'Caribbean';
        if (sphereKey === 'india') return 'India';
        return 'Europe';
    };

    $scope.getTopBarSlotsLabel = function (slot) {
        var data = slot || { remaining: 0, max: 0 };
        return toInt(data.remaining, 0) + '/' + toInt(data.max, 0);
    };

    $scope.getTopBarSelectedSphereKey = function () {
        var path = ($location.path() || '').toLowerCase();
        if (path.indexOf('/turnmaps') !== 0) {
            return null;
        }

        var selected = toText($scope.masterData && $scope.masterData.bannerMapSphere, '').toLowerCase();
        if (selected === 'caribbean' || selected === 'india' || selected === 'europe') {
            return selected;
        }
        return 'europe';
    };

    $scope.getTopBarWarehouseEntryTooltip = function (entry) {
        if (!entry) return '';
        return 'Starting value: ' + toInt(entry.starting, 0).toLocaleString();
    };

    $scope.getTurnErrorCount = function () {
        var turnReport = $scope.masterData ? $scope.masterData.turnReport : null;
        if (!turnReport) {
            return 0;
        }

        var errors = turnReport.errors || turnReport.Errors;
        return errors && errors.length ? errors.length : 0;
    };

    $scope.refreshTopBarBuildFunds = function () {
        var turnId = $scope.masterData ? $scope.masterData.turnId : null;
        if (!turnId || turnId === 'Unknown') {
            setTopBarBuildFundsDisplay({ europe: 0, caribbean: 0, india: 0 });
            setTopBarEconomyDisplay(getEmptyTopBarEconomyBySphere());
            setTopBarSlotCounts(buildTopBarSlotCounts({}));
            setTopBarEuropeanWarehouseEntries([]);
            return;
        }

        var previousTurnId = turnHistoryFactory.getPreviousTurnId
            ? turnHistoryFactory.getPreviousTurnId(($scope.masterData && $scope.masterData.turnsList) || [], turnId)
            : null;

        $q.all([
            turnReportFactory.getTREconomyComputedSummary(turnId),
            turnReportFactory.getTRFullTurnDetails(turnId),
            turnSheetFactory.getTSFullTurnDetails(turnId),
            previousTurnId ? turnReportFactory.getTRFullTurnDetails(previousTurnId) : $q.when(null)
        ]).then(function (results) {
            var summary = results && results[0] ? results[0] : null;
            var turnReport = results && results[1] ? results[1] : null;
            var turnSheet = results && results[2] ? results[2] : {};
            var previousTurnReport = results && results[3] ? results[3] : null;
            setTopBarBuildFundsDisplay(getRunningTotalsBySphere(summary));
            setTopBarEconomyDisplay(buildTopBarEconomyBySphere(summary, turnReport));
            setTopBarSlotCounts(buildTopBarSlotCounts(turnSheet));
            setTopBarEuropeanWarehouseEntries(buildEuropeanWarehouseEntries(turnReport, previousTurnReport, summary));
        }, function () {
            setTopBarBuildFundsDisplay({ europe: 0, caribbean: 0, india: 0 });
            setTopBarEconomyDisplay(getEmptyTopBarEconomyBySphere());
            setTopBarSlotCounts(buildTopBarSlotCounts({}));
            setTopBarEuropeanWarehouseEntries([]);
        });
    };

    $scope.$on('economyBuildFundsChanged', function () {
        $scope.refreshTopBarBuildFunds();
    });

    $scope.init = function () {
        // One-shot hard refresh after Home button navigation.
        // We clear the flag before reload to avoid loops.
        if (window && window.sessionStorage && window.sessionStorage.getItem('homeHardRefreshPending') === '1') {
            window.sessionStorage.removeItem('homeHardRefreshPending');
            if (window.location && window.location.reload) {
                window.location.reload(true);
                return;
            }
        }

        var rememberedTurnId = $scope.masterData.getSelectedTurnId ? $scope.masterData.getSelectedTurnId() : null;
        if (rememberedTurnId) {
            $scope.masterData.turnId = rememberedTurnId;
        }

        $scope.getAllTurnsList().then(function () {
            if ($scope.masterData.turnId && $scope.masterData.turnId !== 'Unknown') {
                $scope.masterData.getTSFullTurnDetails();
                $scope.masterData.getTRFullTurnDetails();
            }
            $scope.refreshTopBarBuildFunds();
        });

        $scope.getRulesCatalog();
    };

    $scope.getAllTurnsList = function () {
        return turnSheetFactory.getAllTurnsList().then(function (turnsList) {
            $scope.masterData.turnsList = turnsList;

            if (!turnsList || turnsList.length === 0) {
                return;
            }

            var rememberedTurnId = $scope.masterData.getSelectedTurnId ? $scope.masterData.getSelectedTurnId() : null;
            var selectedTurn = null;

            if (rememberedTurnId) {
                for (var i = 0; i < turnsList.length; i++) {
                    if (turnsList[i].turnId === rememberedTurnId) {
                        selectedTurn = turnsList[i];
                        break;
                    }
                }
            }

            if (!selectedTurn) {
                selectedTurn = turnsList[0];
            }

            if (selectedTurn && selectedTurn.turnId) {
                if ($scope.masterData.setSelectedTurnId) {
                    $scope.masterData.setSelectedTurnId(selectedTurn.turnId);
                }
                else {
                    $scope.masterData.turnId = selectedTurn.turnId;
                }
            }

            $scope.refreshSidebarGameNoOptions();
            $scope.setSidebarSelectedTurnById($scope.masterData.turnId, false);
        });
    };

    $scope.masterData.getTSFullTurnDetails = function () {
         return turnDataLoaderService.loadTS($scope.masterData, $scope.masterData.turnId);
    };

    $scope.masterData.getTRFullTurnDetails = function () {
        return turnDataLoaderService.loadTR($scope.masterData, $scope.masterData.turnId);
    };

    $scope.getRulesCatalog = function () {
        rulesCatalogFactory.getRulesCatalog().then(function (rulesCatalog) {
            $scope.masterData.rulesCatalog = rulesCatalog;
        });
    };

    $scope.syncSidebarSelectedFiltersToMasterData = function () {
        if ($scope.masterData.setSelectedTurnFilters) {
            $scope.masterData.setSelectedTurnFilters($scope.sidebarSelectedGameNo, $scope.sidebarSelectedState, $scope.sidebarSelectedMonthYear);
            return;
        }

        $scope.masterData.selectedGameNo = $scope.sidebarSelectedGameNo;
        $scope.masterData.selectedState = $scope.sidebarSelectedState;
        $scope.masterData.selectedMonthYear = $scope.sidebarSelectedMonthYear;
    };

    $scope.getSidebarMonthNo = function (monthText) {
        if (!monthText) return 0;

        switch (monthText.toString().substr(0, 3).toUpperCase()) {
            case 'JAN': return 1;
            case 'FEB': return 2;
            case 'MAR': return 3;
            case 'APR': return 4;
            case 'MAY': return 5;
            case 'JUN': return 6;
            case 'JUL': return 7;
            case 'AUG': return 8;
            case 'SEP': return 9;
            case 'OCT': return 10;
            case 'NOV': return 11;
            case 'DEC': return 12;
            default: return 0;
        }
    };

    $scope.normalizeSidebarTurn = function (turn) {
        var parsedTurn = turnHistoryFactory.parseTurnSummary(turn);
        if (!parsedTurn) {
            return null;
        }

        var turnId = parsedTurn.turnId;
        var gameNo = parsedTurn.gameNo;
        var state = parsedTurn.state;
        var monthText = parsedTurn.monthText;
        var year = parsedTurn.year;

        return {
            turnId: turnId,
            gameNo: gameNo,
            state: state,
            monthText: monthText,
            year: year,
            monthNo: $scope.getSidebarMonthNo(monthText),
            monthYearLabel: (monthText || '') + (year || '')
        };
    };

    $scope.getSidebarNormalizedTurns = function () {
        if (!$scope.masterData.turnsList || !$scope.masterData.turnsList.length) {
            return [];
        }

        return $scope.masterData.turnsList
            .map($scope.normalizeSidebarTurn)
            .filter(function (turn) { return !!turn; });
    };

    $scope.setSidebarSelectedTurnById = function (turnId, shouldLoad) {
        var turns = $scope.getSidebarNormalizedTurns();
        var matchedTurn = null;

        for (var i = 0; i < turns.length; i++) {
            if (turns[i].turnId === turnId) {
                matchedTurn = turns[i];
                break;
            }
        }

        if (!matchedTurn && turns.length > 0) {
            matchedTurn = turns[0];
        }

        if (!matchedTurn) {
            return;
        }

        $scope.sidebarSelectedGameNo = matchedTurn.gameNo;
        $scope.refreshSidebarStateOptions();
        $scope.sidebarSelectedState = matchedTurn.state;
        $scope.refreshSidebarMonthYearOptions();
        $scope.sidebarSelectedMonthYear = matchedTurn.monthYearLabel;
        $scope.sidebarSelectedTurnDetails = { turnId: matchedTurn.turnId };
        $scope.syncSidebarSelectedFiltersToMasterData();

        if (shouldLoad) {
            $scope.loadSidebarTurnFromDatabase();
        }
    };

    $scope.refreshSidebarGameNoOptions = function () {
        var turns = $scope.getSidebarNormalizedTurns();
        var seen = {};
        var options = [];

        for (var i = 0; i < turns.length; i++) {
            var gameNo = (turns[i].gameNo || '').toString();
            if (!seen[gameNo]) {
                seen[gameNo] = true;
                options.push(gameNo);
            }
        }

        $scope.sidebarGameNoOptions = options;
    };

    $scope.refreshSidebarStateOptions = function (autoSelectFirst) {
        if (autoSelectFirst === undefined) {
            autoSelectFirst = true;
        }

        var turns = $scope.getSidebarNormalizedTurns().filter(function (turn) {
            return turn.gameNo === $scope.sidebarSelectedGameNo;
        });

        var seen = {};
        var options = [];
        for (var i = 0; i < turns.length; i++) {
            var state = (turns[i].state || '').toString();
            if (!seen[state]) {
                seen[state] = true;
                options.push(state);
            }
        }

        $scope.sidebarStateOptions = options;
        if ($scope.sidebarStateOptions.indexOf($scope.sidebarSelectedState) < 0) {
            $scope.sidebarSelectedState = autoSelectFirst && options.length > 0 ? options[0] : null;
        }
    };

    $scope.refreshSidebarMonthYearOptions = function (autoSelectFirst) {
        if (autoSelectFirst === undefined) {
            autoSelectFirst = true;
        }

        var turns = $scope.getSidebarNormalizedTurns().filter(function (turn) {
            return turn.gameNo === $scope.sidebarSelectedGameNo && turn.state === $scope.sidebarSelectedState;
        });

        var seen = {};
        var options = [];
        for (var i = 0; i < turns.length; i++) {
            var monthYear = turns[i].monthYearLabel;
            if (!seen[monthYear]) {
                seen[monthYear] = true;
                options.push(monthYear);
            }
        }

        $scope.sidebarMonthYearOptions = options;
        if ($scope.sidebarMonthYearOptions.indexOf($scope.sidebarSelectedMonthYear) < 0) {
            $scope.sidebarSelectedMonthYear = autoSelectFirst && options.length > 0 ? options[0] : null;
        }
    };

    $scope.onSidebarGameNoChanged = function () {
        $scope.sidebarSelectedState = null;
        $scope.sidebarSelectedMonthYear = null;
        $scope.sidebarSelectedTurnDetails = {};
        $scope.refreshSidebarStateOptions(false);
        $scope.refreshSidebarMonthYearOptions(false);
        $scope.syncSidebarSelectedFiltersToMasterData();
    };

    $scope.onSidebarStateChanged = function () {
        $scope.sidebarSelectedMonthYear = null;
        $scope.sidebarSelectedTurnDetails = {};
        $scope.refreshSidebarMonthYearOptions(false);
        $scope.syncSidebarSelectedFiltersToMasterData();
    };

    $scope.onSidebarMonthYearChanged = function () {
        $scope.syncSidebarSelectedFiltersToMasterData();

        if (!$scope.sidebarSelectedGameNo || !$scope.sidebarSelectedState || !$scope.sidebarSelectedMonthYear) {
            $scope.sidebarSelectedTurnDetails = {};
            return;
        }

        var turns = $scope.getSidebarNormalizedTurns();
        for (var i = 0; i < turns.length; i++) {
            var turn = turns[i];
            if (turn.gameNo === $scope.sidebarSelectedGameNo
                && turn.state === $scope.sidebarSelectedState
                && turn.monthYearLabel === $scope.sidebarSelectedMonthYear) {
                $scope.sidebarSelectedTurnDetails = { turnId: turn.turnId };
                $scope.loadSidebarTurnFromDatabase();
                return;
            }
        }

        $scope.sidebarSelectedTurnDetails = {};
    };

    $scope.loadSidebarTurnFromDatabase = function () {
        if (!$scope.sidebarSelectedTurnDetails || !$scope.sidebarSelectedTurnDetails.turnId) {
            return;
        }

        $scope.sidebarTurnLoading = true;

        if ($scope.masterData.setSelectedTurnId) {
            $scope.masterData.setSelectedTurnId($scope.sidebarSelectedTurnDetails.turnId);
        }
        else {
            $scope.masterData.turnId = $scope.sidebarSelectedTurnDetails.turnId;
        }

        $scope.syncSidebarSelectedFiltersToMasterData();
        turnDataLoaderService.loadTurn($scope.masterData, $scope.masterData.turnId)
            .finally(function () {
                $scope.refreshTopBarBuildFunds();
                $scope.sidebarTurnLoading = false;
                if ($route && $route.reload) {
                    $route.reload();
                }
            });
    };

    $scope.saveTurnsheetSpreadsheet = function ($event) {
        if ($event && $event.preventDefault) {
            $event.preventDefault();
        }

        var turnId = $scope.masterData ? $scope.masterData.turnId : null;
        if (!turnId || turnId === 'Unknown') {
            alert('Select a valid turn before saving to spreadsheet.');
            return;
        }

        $scope.saveTurnsheetSaving = true;
        turnSheetFactory.saveTurnsheetSpreadsheet(turnId).then(function (result) {
            $scope.saveTurnsheetSaving = false;
            var savepointId = result && (result.savepointId || result.SavepointId);
            var fileName = result && (result.fileName || result.FileName);
            $scope.$broadcast('turnSavepointCreated');
            alert(savepointId ? ('Saved ' + (fileName || savepointId) + '.') : 'Turnsheet spreadsheet saved successfully.');
        }, function (error) {
            $scope.saveTurnsheetSaving = false;
            var detail = (error && error.data) ? error.data : '';
            alert('Spreadsheet save failed.' + (detail ? ' ' + detail : ''));
        });
    };

    $scope.onHomeLinkClicked = function () {
        if (window && window.sessionStorage) {
            window.sessionStorage.setItem('homeHardRefreshPending', '1');
        }
    };

    $scope.clearTurnOrders = function ($event) {
        if ($event && $event.preventDefault) {
            $event.preventDefault();
        }

        var turnId = $scope.masterData ? $scope.masterData.turnId : null;
        if (!turnId || turnId === 'Unknown') {
            alert('Select a valid turn before clearing turn orders.');
            return;
        }

        if (!window.confirm('Clear all TS01-TS23 orders for ' + turnId + '? This cannot be undone.')) {
            return;
        }

        turnSheetFactory.clearTurnOrders(turnId).then(function () {
            ts01TransferGoodsUtilsFactory.clearManagedOrderNosForTurn(turnId);
            turnDataLoaderService.loadTS($scope.masterData, turnId).finally(function () {
                if ($route && $route.reload) {
                    $route.reload();
                }
                alert('Turn orders cleared.');
            });
        }, function (error) {
            var detail = (error && error.data) ? error.data : '';
            alert('Clear turn orders failed.' + (detail ? ' ' + detail : ''));
        });
    };

    $scope.getSelectedStateName = function () {
        var selectedState = ($scope.masterData && $scope.masterData.selectedState) ? $scope.masterData.selectedState : '';
        if (!selectedState) {
            return '';
        }

        var rulesCatalog = $scope.masterData ? $scope.masterData.rulesCatalog : null;
        var states = rulesCatalog ? (rulesCatalog.States || rulesCatalog.states) : null;
        if (!states || !states.length) {
            return selectedState;
        }

        for (var i = 0; i < states.length; i++) {
            var stateCode = (states[i].State || states[i].state || '').toString().trim().toUpperCase();
            if (stateCode === selectedState.toString().trim().toUpperCase()) {
                return states[i].StateName || states[i].stateName || selectedState;
            }
        }

        return selectedState;
    };

    $scope.getSelectedMonthYearText = function () {
        var selectedMonthYear = ($scope.masterData && $scope.masterData.selectedMonthYear) ? $scope.masterData.selectedMonthYear.toString() : '';
        if (!selectedMonthYear || selectedMonthYear.length < 4) {
            return selectedMonthYear;
        }

        var monthCode = selectedMonthYear.substr(0, 3).toUpperCase();
        var year = selectedMonthYear.substr(selectedMonthYear.length - 4, 4);
        var monthName = monthCode;

        switch (monthCode) {
            case 'JAN': monthName = 'January'; break;
            case 'FEB': monthName = 'February'; break;
            case 'MAR': monthName = 'March'; break;
            case 'APR': monthName = 'April'; break;
            case 'MAY': monthName = 'May'; break;
            case 'JUN': monthName = 'June'; break;
            case 'JUL': monthName = 'July'; break;
            case 'AUG': monthName = 'August'; break;
            case 'SEP': monthName = 'September'; break;
            case 'OCT': monthName = 'October'; break;
            case 'NOV': monthName = 'November'; break;
            case 'DEC': monthName = 'December'; break;
        }

        return monthName + ' ' + year;
    };

    $scope.getMenuBarStyle = function () {
        var stateCode = stateColorFactory.normalizeStateCode($scope.masterData && $scope.masterData.selectedState ? $scope.masterData.selectedState : '');
        var backgroundColor = stateColorFactory.getColor(stateCode);
        var textColor = stateColorFactory.getTextColor(stateCode);

        return {
            'background-color': backgroundColor,
            color: textColor,
            'background-image': 'none'
        };
    };

    $scope.isActive = function (path) {
        var currentPath = ($location.path() || '').toLowerCase();
        var targetPath = (path || '').toLowerCase();

        if (targetPath === '/home') {
            return currentPath === '/home' || currentPath === '/' || currentPath === '';
        }

        if (targetPath === '/military') {
            return currentPath.indexOf('/military') === 0;
        }

        if (targetPath === '/turnsheet') {
            return currentPath.indexOf('/turnsheet') === 0;
        }

        return currentPath === targetPath || currentPath.indexOf(targetPath + '/') === 0;
    };

    $scope.isHomeMenuActive = function () {
        var currentPath = ($location.path() || '').toLowerCase();
        return currentPath === '' || currentPath === '/';
    };

    $scope.isLoadImportMenuActive = function () {
        var currentPath = ($location.path() || '').toLowerCase();
        return currentPath === '/home';
    };

    $scope.isLaptopLayout = function () {
        if ($scope.masterData && $scope.masterData.getWideScreenEnabled) {
            return $scope.masterData.getWideScreenEnabled() !== true;
        }

        return !($scope.masterData && $scope.masterData.wideScreenEnabled === true);
    };

    $scope.$on('userSettings:wideScreenChanged', function () {
        if ($scope.masterData && $scope.masterData.getWideScreenEnabled) {
            $scope.masterData.getWideScreenEnabled();
        }
    });

    var onLayoutViewportResize = function () {
        if (!$scope.masterData || !$scope.masterData.refreshWideScreenFromViewport) {
            return;
        }

        if ($scope.masterData.hasStoredWideScreenPreference && $scope.masterData.hasStoredWideScreenPreference()) {
            return;
        }

        $scope.$evalAsync(function () {
            var wasWide = $scope.masterData.wideScreenEnabled === true;
            var isWide = $scope.masterData.refreshWideScreenFromViewport();
            if (wasWide !== isWide) {
                $rootScope.$broadcast('userSettings:wideScreenChanged', { isEnabled: isWide });
            }
        });
    };

    angular.element($window).on('resize', onLayoutViewportResize);

    $scope.$on('$destroy', function () {
        angular.element($window).off('resize', onLayoutViewportResize);
    });
});
