'use strict';

//https://www.youtube.com/playlist?list=PL5586336C26BDB324 JAVASCRIPT VIDEOS

function sendRegionalMapFile(file) {
    console.log(file.type);

    var data = new FormData();
    data.append('file1', file);

    $.ajax({
        type: 'post',
        url: '/Api/RulesCatalogApi/RegionalMapFilePost',
        data: data,
        success: function () {
            alert('Succesfully loaded Regional Map');
        },
        error: function () {
            alert('Error while invoking the Web API');
        },
        contentType: false,
        processData: false
    });
}

austerlitzModule.controller('turnMapsController', function (
    $scope,
    $q,
    $routeParams,
    $timeout,
    $window,
    turnReportFactory,
    rulesCatalogFactory,
    turnSheetFactory,
    turnHistoryFactory,
    masterData,
    turnMapsConfigFactory,
    turnMapsSharedFactory,
    turnMapsMovementFactory,
    turnMapsProductionSitesFactory,
    turnMapsPopulationDensityFactory,
    turnMapsSpyLookupFactory,
    turnMapsOrderNavigationFactory,
    turnMapsMapSelectionFactory) {

    $scope.masterData = masterData;
    $scope.autoSavePromises = {};

    angular.extend($scope, turnMapsConfigFactory.createInitialState());

    turnMapsProductionSitesFactory.attach($scope);
    turnMapsPopulationDensityFactory.attach($scope);
    turnMapsSharedFactory.attach($scope);
    turnMapsMovementFactory.attach($scope);
    turnMapsSpyLookupFactory.attach($scope);
    turnMapsOrderNavigationFactory.attach($scope);
    turnMapsMapSelectionFactory.attach($scope);

    $scope.orderUi = {
        movementIndex: 0,
        productionIndex: 0,
        populationDensityIndex: 0,
        movementInitialAutoSelectionDone: false,
        suppressCoordinatePickerOpenUntil: 0,
        awaitingMovementDestination: false,
        movementPickerDisplayMode: 'modal',
        allOrdersModal: {
            isOpen: false,
            mode: ''
        },
        movementPickerModal: {
            isOpen: false
        }
    };
    $scope.spyCoordinateReportByKey = {};
    $scope.spyCoordinatePresenceByKey = {};
    $scope.spyCoordinateStateByKey = {};
    $scope.armyCoordinateByKey = {};
    $scope.navyCoordinateByKey = {};
    $scope.epidemicCoordinateByKey = {};
    $scope.spyTurnReportCacheByTurnId = {};
    $scope.spyLookupRequestId = 0;
    $scope.unitLookupRequestId = 0;
    $scope.previousMapCoordinatesByKey = {};
    $scope.baseMapCoordinates = [];
    $scope.baseTurnReport = null;
    $scope.intelligenceSelectedCoordinate = null;
    $scope.intelligencePopup = {
        isOpen: false,
        title: '',
        lines: []
    };
    $scope.intelligencePreviousSpyReportByKey = {};
    $scope.intelligenceCompare = {
        selectedCountry: '',
        availableTurnsForCountry: [],
        selectedTurnIndex: -1,
        selectedTurnId: '',
        previousTurnId: '',
        hasPrevious: false,
        hasNext: false,
        isLoading: false
    };
    $scope.movementXModalMode = true;
    $scope.movementXPickerPositionFilter = null;
    $scope.movementXPickerSphereFilter = null;
    $scope.movementXPickerShowCurrentSelection = false;
    $scope.movementXSelectedItemNo = null;
    $scope.movementXSelectedType = null;
    $scope.movementXPickerView = 'army';
    $scope.movementXPickerIsShipyard = false;

    function toText(value) {
        return value == null ? '' : value.toString().trim();
    }

    function toUpper(value) {
        return toText(value).toUpperCase();
    }

    function setIntelligenceNavigationState() {
        var compare = $scope.intelligenceCompare || {};
        var turns = compare.availableTurnsForCountry || [];
        var index = parseInt(compare.selectedTurnIndex, 10);
        if (isNaN(index)) index = -1;

        compare.hasPrevious = index > 0;
        compare.hasNext = index >= 0 && index < turns.length - 1;
        compare.selectedTurnId =
            index >= 0 && turns[index] ? turns[index].turnId : '';
        compare.previousTurnId =
            index > 0 && turns[index - 1] ? turns[index - 1].turnId : '';
    }

    function getTurnIdWithCountry(turnId, stateCode) {
        var normalizedTurnId = toText(turnId);
        var normalizedStateCode = toUpper(stateCode);
        if (!normalizedTurnId || normalizedTurnId.length < 4 || !normalizedStateCode) {
            return normalizedTurnId;
        }
        return (
            normalizedTurnId.substring(0, 3) +
            normalizedStateCode +
            normalizedTurnId.substring(4)
        );
    }

    function buildTurnsForCountry(stateCode) {
        var parsedTurns = [];
        var turnsList = ($scope.masterData && $scope.masterData.turnsList) || [];
        var state = toUpper(stateCode);
        var gameNo = '';
        var currentParsed = turnHistoryFactory.parseTurnSummary
            ? turnHistoryFactory.parseTurnSummary({
                turnId: $scope.masterData && $scope.masterData.turnId
            })
            : null;
        if (currentParsed) gameNo = toText(currentParsed.gameNo);

        angular.forEach(turnsList, function (turnRow) {
            var parsed = turnHistoryFactory.parseTurnSummary
                ? turnHistoryFactory.parseTurnSummary(turnRow)
                : null;
            if (!parsed) return;
            if (state && toUpper(parsed.state) !== state) return;
            if (gameNo && toText(parsed.gameNo) !== gameNo) return;
            parsedTurns.push(parsed);
        });

        parsedTurns.sort(function (a, b) {
            if (a.turnSortKey !== b.turnSortKey) {
                return a.turnSortKey - b.turnSortKey;
            }
            if (a.turnId < b.turnId) return -1;
            if (a.turnId > b.turnId) return 1;
            return 0;
        });

        return parsedTurns;
    }

    function findInitialCompareTurnIndex(turnsForCountry, stateCode) {
        var turns = turnsForCountry || [];
        if (!turns.length) return -1;

        var candidateTurnId = getTurnIdWithCountry(
            $scope.masterData && $scope.masterData.turnId,
            stateCode,
        );
        var candidateUpper = toUpper(candidateTurnId);
        for (var i = 0; i < turns.length; i++) {
            if (toUpper(turns[i].turnId) === candidateUpper) return i;
        }

        return turns.length - 1;
    }

    $scope.isIntelligenceCompareActive = function () {
        return !!(
            $scope.isIntelligenceMode &&
            $scope.isIntelligenceMode() &&
            $scope.intelligenceCompare &&
            $scope.intelligenceCompare.selectedTurnId
        );
    };

    $scope.canGoToPreviousIntelligenceMonth = function () {
        return !!($scope.intelligenceCompare && $scope.intelligenceCompare.hasPrevious);
    };

    $scope.canGoToNextIntelligenceMonth = function () {
        return !!($scope.intelligenceCompare && $scope.intelligenceCompare.hasNext);
    };

    $scope.getIntelligencePrevNextTooltip = function (direction) {
        if (direction === 'previous' && !$scope.canGoToPreviousIntelligenceMonth()) {
            return 'No previous month available';
        }
        if (direction === 'next' && !$scope.canGoToNextIntelligenceMonth()) {
            return 'No next month available';
        }
        return '';
    };

    $scope.refreshIntelligenceCompareState = function () {
        var selectedCountry = toUpper(
            $scope.getStateCodeFromSelection
                ? $scope.getStateCodeFromSelection($scope.selectedState)
                : $scope.intelligenceCompare.selectedCountry,
        );
        if (!selectedCountry) {
            selectedCountry = toUpper(
                $scope.masterData && $scope.masterData.selectedState,
            );
        }

        $scope.intelligenceCompare.selectedCountry = selectedCountry;
        $scope.intelligenceCompare.availableTurnsForCountry =
            buildTurnsForCountry(selectedCountry);
        $scope.intelligenceCompare.selectedTurnIndex = findInitialCompareTurnIndex(
            $scope.intelligenceCompare.availableTurnsForCountry,
            selectedCountry,
        );
        setIntelligenceNavigationState();
    };

    $scope.stepIntelligenceMonth = function (direction) {
        if (!$scope.isIntelligenceCompareActive()) return;
        var step = direction === 'next' ? 1 : -1;
        var nextIndex = $scope.intelligenceCompare.selectedTurnIndex + step;
        if (nextIndex < 0) return;
        if (
            nextIndex >=
            ($scope.intelligenceCompare.availableTurnsForCountry || []).length
        )
            return;
        $scope.intelligenceCompare.selectedTurnIndex = nextIndex;
        setIntelligenceNavigationState();
        $scope.refreshIntelligenceModeData();
    };

    $scope.handleIntelligenceCountryChange = function () {
        $scope.refreshIntelligenceCompareState();
        if ($scope.isIntelligenceMode && $scope.isIntelligenceMode()) {
            $scope.refreshIntelligenceModeData();
        }
    };

    $scope.getViewportWidth = function () {
        if ($window && $window.innerWidth) {
            return $window.innerWidth;
        }

        if ($window && $window.document && $window.document.documentElement && $window.document.documentElement.clientWidth) {
            return $window.document.documentElement.clientWidth;
        }

        return 0;
    };

    $scope.isWideScreenEnabled = function () {
        if ($scope.masterData && $scope.masterData.getWideScreenEnabled) {
            return $scope.masterData.getWideScreenEnabled();
        }

        return $scope.masterData ? $scope.masterData.wideScreenEnabled !== false : true;
    };

    $scope.isLaptopLayout = function () {
        return $scope.isWideScreenEnabled() !== true;
    };

    $scope.getSidebarWidth = function () {
        return $scope.isLaptopLayout() ? 108 : 164;
    };

    $scope.getMapColumnCount = function () {
        var mapChoice = $scope.selectedMapChoice;
        if (!mapChoice) {
            return 41;
        }

        return (mapChoice.maxX - mapChoice.minX + 1) + 1;
    };

    $scope.getMapRowCount = function () {
        var mapChoice = $scope.selectedMapChoice;
        if (!mapChoice) {
            return 41;
        }

        return (mapChoice.maxY - mapChoice.minY + 1) + 1;
    };

    $scope.getMapCellFloorWidth = function () {
        if ($scope.isLaptopLayout()) {
            return $scope.laptopMapCellMinWidth || 18;
        }

        return $scope.wideMapCellWidth || 24;
    };

    $scope.getRegionMinMapWidth = function () {
        return ($scope.getMapColumnCount() * $scope.getMapCellFloorWidth()) + 36;
    };

    $scope.getAvailableContentWidth = function () {
        return Math.max(0, $scope.getViewportWidth() - $scope.getSidebarWidth() - 16);
    };

    $scope.canShowMovementPickerPanel = function () {
        var availableWidth = $scope.getAvailableContentWidth();
        var paneMinWidth = 420;
        return (availableWidth - paneMinWidth - 10) >= $scope.getRegionMinMapWidth();
    };

    $scope.refreshMapCellSize = function () {
        if (!$scope.isLaptopLayout()) {
            $scope.mapCellWidth = $scope.wideMapCellWidth || 24;
            $scope.mapCellHeight = $scope.wideMapCellHeight || 12;
            return;
        }

        var minWidth = $scope.laptopMapCellMinWidth || 18;
        var minHeight = $scope.laptopMapCellMinHeight || 15;
        var maxWidth = $scope.wideMapCellWidth || 24;
        var detail = $window.document ? $window.document.querySelector('.turnMapsMainDetail') : null;
        var availableWidth = detail && detail.clientWidth
            ? detail.clientWidth - 16
            : $scope.getAvailableContentWidth() - 24;
        var fittedWidth = Math.floor(availableWidth / Math.max(1, $scope.getMapColumnCount()));
        $scope.mapCellWidth = Math.max(minWidth, Math.min(maxWidth, fittedWidth));

        var table = $window.document ? $window.document.getElementById('mapPanel') : null;
        var tableTop = table ? table.getBoundingClientRect().top : 120;
        var sliderRow = $window.document ? $window.document.querySelector('.map-slider-row-laptop') : null;
        var sliderReserve = sliderRow ? sliderRow.offsetHeight + 2 : 28;
        var leftoverHeight = Math.max(0, ($window.innerHeight || 0) - tableTop - sliderReserve);
        var fittedHeight = Math.floor(leftoverHeight / Math.max(1, $scope.getMapRowCount()));
        $scope.mapCellHeight = Math.max(minHeight, fittedHeight);
    };

    $scope.refreshTurnMapsLayout = function () {
        $scope.refreshMovementPickerDisplayMode();
        $timeout(function () {
            $scope.refreshMapCellSize();
            $timeout(function () {
                $scope.refreshMapCellSize();
            }, 50);
        }, 0);
    };

    $scope.refreshMovementPickerDisplayMode = function () {
        if ($scope.isIntelligenceMode && $scope.isIntelligenceMode()) {
            $scope.orderUi.movementPickerDisplayMode = 'modal';
            $scope.orderUi.movementPickerModal.isOpen = false;
            return;
        }

        var shouldUsePanel = $scope.isMovementXMode()
            && !$scope.isProductionSiteMode()
            && $scope.canShowMovementPickerPanel();

        $scope.orderUi.movementPickerDisplayMode = shouldUsePanel ? 'panel' : 'modal';

        if ($scope.orderUi.movementPickerDisplayMode === 'panel') {
            return;
        }

        if ($scope.isProductionSiteMode()) {
            $scope.orderUi.movementPickerModal.isOpen = false;
        }
    };

    $scope.isMovementPickerPanelMode = function () {
        return $scope.orderUi.movementPickerDisplayMode === 'panel';
    };

    $scope.shouldShowMovementXPickerModal = function () {
        if ($scope.isIntelligenceMode && $scope.isIntelligenceMode()) return false;
        return $scope.orderUi.movementPickerModal.isOpen
            && $scope.isMovementXMode()
            && !$scope.isMovementPickerPanelMode();
    };

    $scope.shouldShowMovementXPickerPanel = function () {
        if ($scope.isIntelligenceMode && $scope.isIntelligenceMode()) return false;
        return $scope.orderUi.movementPickerModal.isOpen
            && $scope.isMovementXMode()
            && $scope.isMovementPickerPanelMode();
    };

    $scope.getMovementPickerUsageTitle = function () {
        var title = 'Select an army unit, ship, federation, or fleet to move.';
        var warnings = $scope.masterData && $scope.masterData.movementReplayWarnings;
        if (!warnings || !warnings.length) {
            return title;
        }

        return title + ' ' + warnings.join(' ');
    };

    function readMovementXCoordinate(item, fieldNames) {
        if (!item) return null;

        for (var i = 0; i < fieldNames.length; i++) {
            var parsed = parseInt(item[fieldNames[i]], 10);
            if (!isNaN(parsed)) return parsed;
        }

        return null;
    }

    function isMovementXRecordAtCoordinate(item, x, y, xFields, yFields) {
        var px = parseInt(x, 10);
        var py = parseInt(y, 10);
        if (isNaN(px) || isNaN(py)) return false;

        return readMovementXCoordinate(item, xFields) === px
            && readMovementXCoordinate(item, yFields) === py;
    }

    $scope.hasMovementXArmyUnitAtCoordinate = function (x, y) {
        var report = ($scope.masterData && $scope.masterData.turnReport) || {};
        var landCollections = [
            { name: 'brigades', xFields: ['x_OrState', 'X_OrState', 'x', 'X'], yFields: ['y_OrFleet', 'Y_OrFleet', 'y', 'Y'] },
            { name: 'commanders', xFields: ['x', 'X'], yFields: ['y', 'Y'] },
            { name: 'spies', xFields: ['x', 'X'], yFields: ['y', 'Y'] },
            { name: 'baggageTrains', xFields: ['x', 'X'], yFields: ['y', 'Y'] }
        ];

        var hasLandUnit = landCollections.some(function (collection) {
            return (report[collection.name] || []).some(function (item) {
                return isMovementXRecordAtCoordinate(item, x, y, collection.xFields, collection.yFields);
            });
        });
        if (hasLandUnit) return true;

        return (report.movementItemList || []).some(function (item) {
            return isMovementXRecordAtCoordinate(item, x, y, ['x', 'X'], ['y', 'Y'])
                && !$scope.isNavalMovementItem(item);
        });
    };

    $scope.hasMovementXShipAtCoordinate = function (x, y) {
        var report = ($scope.masterData && $scope.masterData.turnReport) || {};
        var hasShip = ['warships', 'merchantShips'].some(function (collectionName) {
            return (report[collectionName] || []).some(function (ship) {
                return isMovementXRecordAtCoordinate(ship, x, y, ['x', 'X'], ['y', 'Y']);
            });
        });
        if (hasShip) return true;

        return (report.movementItemList || []).some(function (item) {
            return isMovementXRecordAtCoordinate(item, x, y, ['x', 'X'], ['y', 'Y'])
                && $scope.isNavalMovementItem(item);
        });
    };

    function isMovementXTs20Loaded(itemNo) {
        return ($scope.movementBoardingRows || []).some(function (row) {
            var command = (row && row.command != null ? row.command : '').toString().trim().toUpperCase();
            var fleetNo = parseInt(row && row.fleetNo, 10);
            return command === 'E'
                && row.itemNo == itemNo
                && !isNaN(fleetNo)
                && fleetNo > 0;
        });
    }

    function isMovementXBoardedLandUnit(unit, kind) {
        if (!unit || isMovementXTs20Loaded(unit.itemNo)) return true;
        if (kind === 'brigade') {
            var stateText = (unit.x_OrState != null ? unit.x_OrState : '').toString().trim();
            var stateNo = parseInt(stateText, 10);
            var fleetNo = parseInt(unit.y_OrFleet, 10);
            if (parseInt(unit.boarded, 10) > 0) return true;
            return stateText
                && (isNaN(stateNo) || stateNo <= 0)
                && !isNaN(fleetNo)
                && fleetNo >= 11
                && fleetNo <= 30;
        }
        return parseInt(unit.boarded, 10) > 0;
    }

    function movementXEffectiveAssignment(itemNo, fallback) {
        var lookup = $scope.movementEffectiveFederationByItemNo || {};
        var key = $scope.toMovementPickerItemId
            ? $scope.toMovementPickerItemId(itemNo)
            : parseInt(itemNo, 10);
        if (key != null && Object.prototype.hasOwnProperty.call(lookup, key)) {
            var assigned = parseInt(lookup[key], 10);
            return isNaN(assigned) ? 0 : assigned;
        }
        var fallbackNo = parseInt(fallback, 10);
        return isNaN(fallbackNo) ? 0 : fallbackNo;
    }

    function movementXGroupsAtCoordinate(records, readItemNo, readAssignment, minNo, maxNo) {
        var buckets = {};
        var individuals = [];
        angular.forEach(records, function (record) {
            var itemNo = readItemNo(record);
            if (itemNo == null) return;
            var assignment = readAssignment(record);
            if (assignment >= minNo && assignment <= maxNo) {
                if (!buckets[assignment]) buckets[assignment] = [];
                buckets[assignment].push(itemNo);
                return;
            }
            individuals.push(itemNo);
        });

        var assignmentNos = Object.keys(buckets);
        return {
            count: assignmentNos.length + individuals.length,
            group: assignmentNos.length === 1 && !individuals.length
                ? { itemNo: parseInt(assignmentNos[0], 10), memberId: buckets[assignmentNos[0]][0], grouped: true }
                : individuals.length === 1 && !assignmentNos.length
                    ? { itemNo: individuals[0], memberId: individuals[0], grouped: false }
                    : null
        };
    }

    $scope.trySelectSoleMovementAtCoordinate = function (x, y) {
        var report = ($scope.masterData && $scope.masterData.turnReport) || {};
        var landUnits = [];
        [
            { name: 'brigades', kind: 'brigade', xFields: ['x_OrState', 'X_OrState', 'x', 'X'], yFields: ['y_OrFleet', 'Y_OrFleet', 'y', 'Y'] },
            { name: 'commanders', kind: 'commander', xFields: ['x', 'X'], yFields: ['y', 'Y'] },
            { name: 'spies', kind: 'spy', xFields: ['x', 'X'], yFields: ['y', 'Y'] },
            { name: 'baggageTrains', kind: 'baggageTrain', xFields: ['x', 'X'], yFields: ['y', 'Y'] }
        ].forEach(function (collection) {
            angular.forEach(report[collection.name] || [], function (unit) {
                if (!isMovementXRecordAtCoordinate(unit, x, y, collection.xFields, collection.yFields)) return;
                if (collection.kind !== 'baggageTrain' && isMovementXBoardedLandUnit(unit, collection.kind)) return;
                landUnits.push(unit);
            });
        });

        var ships = [];
        ['warships', 'merchantShips'].forEach(function (collectionName) {
            angular.forEach(report[collectionName] || [], function (ship) {
                if (isMovementXRecordAtCoordinate(ship, x, y, ['x', 'X'], ['y', 'Y'])) {
                    ships.push(ship);
                }
            });
        });

        var landGroups = movementXGroupsAtCoordinate(
            landUnits,
            function (unit) { return toMovementXAssignmentNo(unit.itemNo); },
            function (unit) { return movementXEffectiveAssignment(unit.itemNo, unit.federation); },
            61,
            90
        );
        var shipGroups = movementXGroupsAtCoordinate(
            ships,
            function (ship) { return toMovementXAssignmentNo(ship.itemNo); },
            function (ship) { return movementXEffectiveAssignment(ship.itemNo, ship.fleetNo != null ? ship.fleetNo : ship.FleetNo); },
            11,
            30
        );

        var group = null;
        var selectedType = null;
        if (landGroups.count === 1 && shipGroups.count === 0 && landGroups.group) {
            group = landGroups.group;
            selectedType = group.grouped ? 'Fed' : 'Item';
        } else if (shipGroups.count === 1 && landGroups.count === 0 && shipGroups.group) {
            group = shipGroups.group;
            selectedType = group.grouped ? 'Fleet' : 'Item';
        }
        if (!group) return false;

        var movedIndex = $scope.findRoutedMovementOrderIndexByItemNo(group.itemNo);
        if (movedIndex >= 0) {
            $scope.movementXSelectedItemNo = group.itemNo;
            $scope.movementXSelectedType = selectedType;
            $scope.movementXPickerShowCurrentSelection = true;
            $scope.showExistingMovementOrder(movedIndex);
            return true;
        }

        var isLand = selectedType === 'Fed' || (selectedType === 'Item' && landGroups.count === 1);
        if (isLand) {
            $scope.selectMovementXArmyUnit({
                id: group.memberId,
                fed: group.grouped ? group.itemNo : null
            }, group.grouped ? 'fed' : 'item');
        } else {
            $scope.selectMovementXNavyShip({
                id: group.memberId,
                fleet: group.grouped ? group.itemNo : null
            }, group.grouped ? 'fleet' : 'item');
        }

        return $scope.orderUi && $scope.orderUi.awaitingMovementDestination === true;
    };

    $scope.isMovementXArmyUnitDisabled = function (unit) {
        if (!unit || unit.id == null) return false;

        return ($scope.filteredMovementItemsForMap || []).some(function (item) {
            var itemNo = item.originalItemNo != null ? item.originalItemNo : item.itemNo;
            return itemNo == unit.id && item.isSelectable === false;
        });
    };

    $scope.refreshMovementXFormFederations = function () {
        return turnSheetFactory.getTSFormFederations($scope.masterData.turnId).then(function (rows) {
            $scope.movementFormFederationRows = rows || [];
            $scope.refreshFilteredMovementItemsForMap();
            $scope.refreshMovementGridTypeValues();
        });
    };

    function findMovementXItemById(itemId) {
        var movementItem = null;
        angular.forEach($scope.filteredMovementItemsForMap || [], function (item) {
            if (movementItem) {
                return;
            }

            var itemNo = item.originalItemNo != null ? item.originalItemNo : item.itemNo;
            if (itemNo == itemId) {
                movementItem = item;
            }
        });
        return movementItem;
    }

    function toMovementXAssignmentNo(value) {
        var parsed = parseInt(value, 10);
        return isNaN(parsed) || parsed <= 0 ? null : parsed;
    }

    function withMovementXAssignment(movementItem, assignmentNo) {
        return angular.extend({}, movementItem, {
            fed: assignmentNo
        });
    }

    $scope.isMovementXFleetMoved = function (ship) {
        var fleetNo = toMovementXAssignmentNo(ship && ship.fleet);
        if (fleetNo == null || fleetNo < 11 || fleetNo > 30) return false;

        return ($scope.tsMovementList || []).some(function (movementRow) {
            return $scope.hasMovementItemNo(movementRow)
                && $scope.hasAnyMovementDirectionOrDistance(movementRow)
                && movementRow.itemNo == fleetNo;
        });
    };

    $scope.selectMovementXNavyShip = function (ship, selectionType) {
        if (!ship || ship.id == null) return;

        var effectiveFleetNo = toMovementXAssignmentNo(ship.fleet);
        var isFleetNumber = effectiveFleetNo != null && effectiveFleetNo >= 11 && effectiveFleetNo <= 30;

        if (selectionType !== 'resetFleet' && selectionType !== 'fleet') {
            if (isFleetNumber) {
                var existingFleetIndex = $scope.findRoutedMovementOrderIndexByItemNo(effectiveFleetNo);
                if (existingFleetIndex >= 0) {
                    $scope.movementXSelectedItemNo = effectiveFleetNo;
                    $scope.movementXSelectedType = 'Fleet';
                    $scope.movementXPickerShowCurrentSelection = true;
                    $scope.showExistingMovementOrder(existingFleetIndex);
                    return;
                }
                selectionType = 'fleet';
            } else {
                var shipMovedIndex = $scope.findRoutedMovementOrderIndexByItemNo(ship.id);
                if (shipMovedIndex >= 0) {
                    $scope.movementXSelectedItemNo = ship.id;
                    $scope.movementXSelectedType = 'Item';
                    $scope.movementXPickerShowCurrentSelection = true;
                    $scope.showExistingMovementOrder(shipMovedIndex);
                    return;
                }
            }
        }

        var movementItem = findMovementXItemById(ship.id);
        if (!movementItem) {
            $scope.selectedCoordinateDetails = "Movement ship " + ship.id + " is not available.";
            return;
        }

        var selectedItem = withMovementXAssignment(movementItem, effectiveFleetNo);

        if (selectionType === 'resetFleet' || selectionType === 'fleet') {
            if (!isFleetNumber) return;
            if (selectionType === 'resetFleet') {
                $scope.movementXSelectedItemNo = ship.id;
                $scope.movementXSelectedType = 'Item';
            } else {
                $scope.movementXSelectedItemNo = effectiveFleetNo;
                $scope.movementXSelectedType = 'Fleet';
            }
            $scope.movementXPickerShowCurrentSelection = true;

            var fleetSummary = $scope.getFederationMovementSummary(effectiveFleetNo);
            if (!fleetSummary || fleetSummary.itemNo == null) {
                selectedItem = angular.extend({}, selectedItem, {
                    itemNo: effectiveFleetNo,
                    originalItemNo: effectiveFleetNo,
                    itemTypeName: 'Fed',
                    fed: null
                });
            }
            $scope.selectMovementOrderItem(selectedItem, selectionType);
            return;
        }

        $scope.movementXSelectedItemNo = ship.id;
        $scope.movementXSelectedType = 'Item';
        $scope.movementXPickerShowCurrentSelection = true;
        $scope.selectMovementOrderItem(selectedItem, 'item');
    };

    $scope.isMovementXNavyShipMoved = function (ship) {
        if (!ship || ship.id == null) return false;

        var effectiveFleetNo = toMovementXAssignmentNo(ship.fleet);
        return ($scope.tsMovementList || []).some(function (movementRow) {
            if (!$scope.hasMovementItemNo(movementRow)
                || !$scope.hasAnyMovementDirectionOrDistance(movementRow)) {
                return false;
            }

            var movementItemNo = parseInt(movementRow.itemNo, 10);
            var isFleetOrder = movementItemNo >= 11
                && movementItemNo <= 30
                && effectiveFleetNo != null
                && movementRow.itemNo == effectiveFleetNo;
            return isFleetOrder || movementRow.itemNo == ship.id;
        });
    };

    $scope.isMovementXFederationMoved = function (unit) {
        var federationNo = toMovementXAssignmentNo(unit && unit.fed);
        if (federationNo == null || federationNo < 61 || federationNo > 90) return false;

        return ($scope.tsMovementList || []).some(function (movementRow) {
            return $scope.hasMovementItemNo(movementRow)
                && $scope.hasAnyMovementDirectionOrDistance(movementRow)
                && movementRow.itemNo == federationNo;
        });
    };

    $scope.selectMovementXArmyUnit = function (unit, selectionType) {
        if (!unit || unit.id == null) {
            return;
        }

        var effectiveFederationNo = toMovementXAssignmentNo(unit.fed);
        var isLandFederation = effectiveFederationNo >= 61 && effectiveFederationNo <= 90;
        if (selectionType !== "fed" && selectionType !== "resetFed") {
            if (isLandFederation) {
                var existingFedIndex = $scope.findRoutedMovementOrderIndexByItemNo(effectiveFederationNo);
                if (existingFedIndex >= 0) {
                    $scope.movementXSelectedItemNo = effectiveFederationNo;
                    $scope.movementXSelectedType = "Fed";
                    $scope.movementXPickerShowCurrentSelection = true;
                    $scope.showExistingMovementOrder(existingFedIndex);
                    return;
                }
                selectionType = "fed";
            } else {
                var unitMovedIndex = $scope.findRoutedMovementOrderIndexByItemNo(unit.id);
                if (unitMovedIndex >= 0) {
                    $scope.movementXSelectedItemNo = unit.id;
                    $scope.movementXSelectedType = "Item";
                    $scope.movementXPickerShowCurrentSelection = true;
                    $scope.showExistingMovementOrder(unitMovedIndex);
                    return;
                }
            }
        }

        var movementItem = findMovementXItemById(unit.id);
        if (!movementItem) {
            $scope.selectedCoordinateDetails =
                "Movement item " + unit.id + " is not available.";
            return;
        }

        var selectedItem = withMovementXAssignment(movementItem, effectiveFederationNo);
        var isFederationAction = selectionType === "fed" || selectionType === "resetFed";

        if (selectionType === "resetFed") {
            $scope.movementXSelectedItemNo = unit.id;
            $scope.movementXSelectedType = "Item";
            $scope.movementXPickerShowCurrentSelection = true;
            $scope.selectMovementOrderItem(selectedItem, selectionType);
            return;
        }

        if (isFederationAction) {
            $scope.movementXSelectedItemNo = unit.fed;
            $scope.movementXSelectedType = "Fed";
            $scope.movementXPickerShowCurrentSelection = true;
            $scope.selectMovementOrderItem(selectedItem, selectionType);
            return;
        }

        $scope.movementXSelectedItemNo = unit.id;
        $scope.movementXSelectedType = "Item";
        $scope.movementXPickerShowCurrentSelection = true;
        $scope.selectMovementOrderItem(selectedItem, "item");
    };

    $scope.isMovementXArmyUnitMoved = function (unit) {
        if (!unit || unit.id == null) {
            return false;
        }

        var effectiveFederationNo = toMovementXAssignmentNo(unit.fed);
        var hasMovementOrder = false;
        angular.forEach($scope.tsMovementList || [], function (movementRow) {
            if (hasMovementOrder
                || !$scope.hasMovementItemNo(movementRow)
                || !$scope.hasAnyMovementDirectionOrDistance(movementRow)) {
                return;
            }

            var movementItemNo = parseInt(movementRow.itemNo, 10);
            var isLandFederationOrder = movementItemNo >= 61
                && movementItemNo <= 90
                && effectiveFederationNo != null
                && movementRow.itemNo == effectiveFederationNo;
            var isUnitOrder = !isLandFederationOrder
                && movementRow.itemNo == unit.id;

            hasMovementOrder = isUnitOrder || isLandFederationOrder;
        });

        return hasMovementOrder;
    };

    function getAutoSaveRecordsForTsType(tsType) {
        if (tsType === 'Movement') return $scope.tsMovementList;
        if (tsType === 'BuildProductionSites') return $scope.tsBuildProductionSitesList;
        if (tsType === 'IncreasePopulationDensity') return $scope.tsIncreasePopulationDensityList;
        if (tsType === 'TransferGoods') return $scope.tsTransferGoodsList;
        return null;
    }

    function applyAutoSavedRows(tsType, savedRows) {
        if (tsType === 'BuildProductionSites') $scope.tsBuildProductionSitesList = $scope.normalizeBuildProductionSiteRows(savedRows);
        if (tsType === 'IncreasePopulationDensity') $scope.tsIncreasePopulationDensityList = $scope.normalizeIncreasePopulationDensityRows(savedRows);
        if (tsType === 'TransferGoods') {
            $scope.tsTransferGoodsList = $scope.normalizeTransferGoodsRows(savedRows);
            $scope.refreshTransferGoodsCostRows();
        }
        if (tsType === 'Movement') $scope.tsMovementList = savedRows;
    }

    $scope.executeAutoSaveTsGrid = function (tsType) {
        var records = getAutoSaveRecordsForTsType(tsType);
        if (!records) return;

        turnSheetFactory.postTSRecords(records, tsType).then(function (savedRows) {
            applyAutoSavedRows(tsType, savedRows);
        });
    };

    $scope.flushAutoSaveTsGrid = function (tsType) {
        if ($scope.autoSavePromises[tsType]) {
            $timeout.cancel($scope.autoSavePromises[tsType]);
            $scope.autoSavePromises[tsType] = null;
        }
        $scope.executeAutoSaveTsGrid(tsType);
    };

    $scope.queueAutoSaveTsGrid = function (tsType) {
        if ($scope.autoSavePromises[tsType]) {
            $timeout.cancel($scope.autoSavePromises[tsType]);
        }

        $scope.autoSavePromises[tsType] = $timeout(function () {
            $scope.autoSavePromises[tsType] = null;
            $scope.executeAutoSaveTsGrid(tsType);
        }, 100);
    };


    $scope.handleCurrentMovementFieldChange = function () {
        var currentRow = $scope.currentMovementOrderRow || $scope.getCurrentMovementOrderRow();
        if (!currentRow || currentRow.itemNo == null || currentRow.itemNo === '') {
            return;
        }

        var selectedItem = $scope.getItemFromItemNo(currentRow.itemNo, currentRow.type === 'Fed');
        if (selectedItem && selectedItem.itemNo != null) {
            currentRow.type = $scope.getItemTypeAbbrev(selectedItem);
            currentRow.mp = selectedItem.originalMP != null ? selectedItem.originalMP : selectedItem.mp;
            currentRow.xy = selectedItem.x + '/' + selectedItem.y;
            currentRow.mpUsed = $scope.calculateMovementRowUsedMp(currentRow, selectedItem);
        }

        if ($scope.orderUi) $scope.orderUi.awaitingMovementDestination = false;
        $scope.queueAutoSaveTsGrid('Movement');
        $scope.focusCurrentMovementOrder();
    };

    $scope.handleCurrentProductionFieldChange = function () {
        $scope.queueAutoSaveTsGrid('BuildProductionSites');
        $scope.focusCurrentProductionOrder();
    };

    $scope.clearCurrentMovementOrder = function () {
        var currentRow = $scope.currentMovementOrderRow || $scope.getCurrentMovementOrderRow();
        if (!currentRow) return;

        $scope.removeMovementRow({ entity: currentRow });
    };

    $scope.clearCurrentProductionOrder = function () {
        var currentRow = $scope.currentProductionOrderRow || $scope.getCurrentProductionOrderRow();
        if (!currentRow) return;

        $scope.removeProductionSiteRow({ entity: currentRow });
    };

    $scope.clearCurrentPopulationDensityOrder = function () {
        var currentRow = $scope.currentPopulationDensityOrderRow || $scope.getCurrentPopulationDensityOrderRow();
        if (!currentRow) return;

        $scope.removePopulationDensityRow({ entity: currentRow });
    };

    $scope.saveTSMovement = function () {
        turnSheetFactory.postTSRecords($scope.tsMovementList, 'Movement').then(function (returnTsMovementList) {
            $scope.tsMovementList = returnTsMovementList;
            alert('Turnsheet movement saved and Excel movement section updated successfully.');
        }, function (error) {
            var detail = (error && error.data) ? error.data : '';
            alert('Movement save failed.' + (detail ? ' ' + detail : ''));
        });
    };

    $scope.saveTSBuildProductionSites = function () {
        turnSheetFactory.postTSRecords($scope.tsBuildProductionSitesList, 'BuildProductionSites').then(function (returnTsBuildProductionSitesList) {
            $scope.tsBuildProductionSitesList = $scope.normalizeBuildProductionSiteRows(returnTsBuildProductionSitesList);
            alert('Turnsheet production site records saved and Excel production site section updated successfully.');
        }, function (error) {
            var detail = (error && error.data) ? error.data : '';
            alert('Production site save failed.' + (detail ? ' ' + detail : ''));
        });
    };

    function buildSpyReportLookupForReport(turnReport) {
        var reportLookup = {};
        var report = turnReport || {};
        var spies = report.spies || report.Spies || [];
        angular.forEach(spies, function (spy) {
            var x = $scope.toMapCoordinateInt(spy && (spy.x != null ? spy.x : spy.X));
            var y = $scope.toMapCoordinateInt(spy && (spy.y != null ? spy.y : spy.Y));
            var key = $scope.toMapCoordinateKey(x, y);
            if (!key) return;
            var reportText = toText(spy && (spy.report != null ? spy.report : spy.Report));
            if (!reportText) return;
            reportLookup[key] = reportText;
        });
        return reportLookup;
    }

    function buildPopupChangeLine(label, currentValue, previousValue) {
        var currentText = toText(currentValue);
        var previousText = toText(previousValue);
        if (!currentText) currentText = '-';
        if (!previousText) previousText = '-';
        if (currentText === previousText) {
            return label + ': ' + currentText;
        }
        return label + ': ' + currentText + ' (Was: ' + previousText + ')';
    }

    function resolveCoordinateFromLookup(lookup, x, y) {
        var key = $scope.toMapCoordinateKey(x, y);
        if (!key || !lookup) return null;
        return lookup[key] || null;
    }

    $scope.getIntelligenceCompareChangeInfo = function (coord) {
        if (!coord || !$scope.isIntelligenceCompareActive()) {
            return { hasChanges: false, changedFields: [] };
        }

        var key = $scope.toMapCoordinateKey(coord.x, coord.y);
        if (!key) return { hasChanges: false, changedFields: [] };

        var previousCoord =
            ($scope.previousMapCoordinatesByKey || {})[key] || null;
        if (!previousCoord) {
            return { hasChanges: false, changedFields: [] };
        }

        var changedFields = [];
        if (toText(coord.state) !== toText(previousCoord.state)) {
            changedFields.push('State');
        }
        if (toText(coord.owner) !== toText(previousCoord.owner)) {
            changedFields.push('Owner');
        }
        if (toText(coord.productionSite) !== toText(previousCoord.productionSite)) {
            changedFields.push('Production Site');
        }
        if (toText(coord.population) !== toText(previousCoord.population)) {
            changedFields.push('Population');
        }

        var currentSpy = toText(($scope.spyCoordinateReportByKey || {})[key]);
        var previousSpy = toText(($scope.intelligencePreviousSpyReportByKey || {})[key]);
        if (currentSpy !== previousSpy) {
            changedFields.push('Spy Report');
        }

        return {
            hasChanges: changedFields.length > 0,
            changedFields: changedFields,
        };
    };

    $scope.openIntelligencePopupAtCoordinate = function (coord) {
        if (!coord || !$scope.intelligenceCompare || !$scope.intelligenceCompare.selectedTurnId) {
            return;
        }

        var x = $scope.toMapCoordinateInt(coord.x);
        var y = $scope.toMapCoordinateInt(coord.y);
        var key = $scope.toMapCoordinateKey(x, y);
        if (!key) return;

        var selectedReportLookup = $scope.buildCoordinateLookup($scope.mapCoordinates || []);
        var previousReportLookup = $scope.previousMapCoordinatesByKey || {};
        var selectedCoord = resolveCoordinateFromLookup(selectedReportLookup, x, y) || coord;
        var previousCoord = resolveCoordinateFromLookup(previousReportLookup, x, y);
        var selectedSpyLookup = buildSpyReportLookupForReport(
            $scope.masterData && $scope.masterData.turnReport,
        );
        var previousSpyLookup = buildSpyReportLookupForReport(
            $scope.intelligenceCompare.previousTurnReport,
        );

        var popupLines = [];
        popupLines.push(
            buildPopupChangeLine(
                'State/Owner',
                toText(selectedCoord && selectedCoord.state) + '/' + toText(selectedCoord && selectedCoord.owner),
                previousCoord
                    ? toText(previousCoord.state) + '/' + toText(previousCoord.owner)
                    : '',
            ),
        );
        popupLines.push(
            buildPopupChangeLine(
                'Production Site',
                selectedCoord && selectedCoord.productionSite,
                previousCoord && previousCoord.productionSite,
            ),
        );
        popupLines.push(
            buildPopupChangeLine(
                'Population',
                selectedCoord && selectedCoord.population,
                previousCoord && previousCoord.population,
            ),
        );
        popupLines.push(
            buildPopupChangeLine(
                'Spy Report',
                selectedSpyLookup[key],
                previousSpyLookup[key],
            ),
        );

        $scope.intelligenceSelectedCoordinate = {
            x: x,
            y: y,
            key: key,
        };
        $scope.intelligencePopup = {
            isOpen: true,
            title:
                'Intelligence (' +
                $scope.intelligenceCompare.selectedTurnId +
                ') - ' +
                x +
                '/' +
                y,
            lines: popupLines,
        };
    };

    $scope.closeIntelligencePopup = function () {
        $scope.intelligencePopup = {
            isOpen: false,
            title: '',
            lines: [],
        };
        $scope.intelligenceSelectedCoordinate = null;
    };

    $scope.refreshIntelligenceModeData = function () {
        if (!($scope.isIntelligenceMode && $scope.isIntelligenceMode())) return;
        if (!$scope.intelligenceCompare || !$scope.intelligenceCompare.selectedTurnId) return;

        $scope.intelligenceCompare.isLoading = true;
        var selectedTurnId = $scope.intelligenceCompare.selectedTurnId;
        var previousTurnId = $scope.intelligenceCompare.previousTurnId;

        var selectedMapPromise = turnReportFactory.getMapCoordinates(selectedTurnId);
        var selectedReportPromise = turnReportFactory.getTRFullTurnDetails(selectedTurnId);
        var previousMapPromise = previousTurnId
            ? turnReportFactory.getMapCoordinates(previousTurnId)
            : $q.when([]);
        var previousReportPromise = previousTurnId
            ? turnReportFactory.getTRFullTurnDetails(previousTurnId)
            : $q.when({});

        $q.all([
            selectedMapPromise,
            selectedReportPromise,
            previousMapPromise,
            previousReportPromise,
        ]).then(
            function (results) {
                var selectedMap = results[0] || [];
                var selectedReport = results[1] || {};
                var previousMap = results[2] || [];
                var previousReport = results[3] || {};

                $scope.mapCoordinates = selectedMap;
                $scope.masterData.turnReport = selectedReport;
                $scope.intelligenceCompare.previousTurnReport = previousReport;
                $scope.previousMapCoordinatesByKey =
                    $scope.buildCoordinateLookup(previousMap);
                $scope.intelligencePreviousSpyReportByKey =
                    buildSpyReportLookupForReport(previousReport);
                $scope.rebuildArmyCoordinateLookup();
                $scope.rebuildEpidemicCoordinateLookup();
                $scope.rebuildSpyCoordinateReportLookup();
                $scope.attachUnitsToMapCoordinates();
                $scope.markJumpOffPoints();
                $scope.refreshMovementGridTypeValues();
            },
            function () {
                $scope.previousMapCoordinatesByKey = {};
                $scope.intelligencePreviousSpyReportByKey = {};
            },
        ).finally(function () {
            $scope.intelligenceCompare.isLoading = false;
        });
    };

    $scope.$watch('selectedMapChoice', function () {
        var mapId = ($scope.selectedMapChoice && $scope.selectedMapChoice.mapId ? $scope.selectedMapChoice.mapId : '').toString().toUpperCase();
        if (mapId === 'C') {
            $scope.masterData.bannerMapSphere = 'caribbean';
        } else if (mapId === 'I') {
            $scope.masterData.bannerMapSphere = 'india';
        } else if (mapId) {
            $scope.masterData.bannerMapSphere = 'europe';
        }
        if ($scope.mapChoicePersistenceReady && mapId && $scope.masterData && $scope.masterData.setLastMapId) {
            $scope.masterData.setLastMapId(mapId, $scope.isWideScreenEnabled());
        }
        $scope.refreshFilteredMovementItemsForMap();
        $scope.tryApplyInitialMovementOrderSelection();
        $scope.focusCurrentOrder();
        $scope.refreshTurnMapsLayout();
    }, true);

    $scope.$watch(
        function () {
            return $scope.selectedDisplayOption && $scope.selectedDisplayOption.name;
        },
        function (modeName, previousModeName) {
            if (modeName === previousModeName) return;

            if (modeName === 'Intelligence') {
                $scope.refreshIntelligenceCompareState();
                $scope.refreshIntelligenceModeData();
                return;
            }

            if (previousModeName === 'Intelligence') {
                if ($scope.baseMapCoordinates && $scope.baseMapCoordinates.length) {
                    $scope.mapCoordinates = angular.copy($scope.baseMapCoordinates);
                }
                if ($scope.baseTurnReport) {
                    $scope.masterData.turnReport = angular.copy($scope.baseTurnReport);
                }
                $scope.closeIntelligencePopup();
                $scope.intelligencePreviousSpyReportByKey = {};
                $scope.loadPreviousMapCoordinates();
                $scope.rebuildArmyCoordinateLookup();
                $scope.rebuildEpidemicCoordinateLookup();
                $scope.rebuildSpyCoordinateReportLookup();
                $scope.attachUnitsToMapCoordinates();
                $scope.markJumpOffPoints();
                $scope.refreshMovementGridTypeValues();
            }
        },
    );

    $scope.$watch('masterData.turnsList', function () {
        $scope.loadPreviousMapCoordinates();
        $scope.rebuildSpyCoordinateReportLookup();
        $scope.rebuildArmyCoordinateLookup();
        $scope.refreshIntelligenceCompareState();
    }, true);

    $scope.$watch('masterData.turnReport.movementItemList', function () {
        $scope.refreshFilteredMovementItemsForMap();
        $scope.refreshMovementGridTypeValues();
        $scope.tryApplyInitialMovementOrderSelection();
    }, true);

    $scope.$watch('movementFormFederationRows', function () {
        $scope.refreshFilteredMovementItemsForMap();
        $scope.refreshMovementGridTypeValues();
        $scope.tryApplyInitialMovementOrderSelection();
    }, true);

    $scope.$watch('movementBoardingRows', function () {
        $scope.refreshFilteredMovementItemsForMap();
        $scope.refreshMovementGridTypeValues();
        $scope.tryApplyInitialMovementOrderSelection();
        $scope.rebuildSpyCoordinateReportLookup();
    }, true);

    $scope.$watch('tsMovementList', function () {
        $scope.ensureCurrentOrderIndexForMode('movement');
        $scope.refreshMovementGridTypeValues();
        $scope.tryApplyInitialMovementOrderSelection();
        if (!$scope.isProductionSiteMode() && !($scope.isPopulationDensityMode && $scope.isPopulationDensityMode())) {
            $scope.focusCurrentMovementOrder();
        }
    }, true);

    $scope.$watch('tsBuildProductionSitesList', function () {
        $scope.ensureCurrentOrderIndexForMode('production');
        if ($scope.isProductionSiteMode()) {
            $scope.focusCurrentProductionOrder();
        }
    }, true);

    $scope.$watch('tsIncreasePopulationDensityList', function () {
        $scope.ensureCurrentOrderIndexForMode('populationDensity');
        if ($scope.isPopulationDensityMode()) {
            $scope.focusCurrentPopulationDensityOrder();
        }
    }, true);

    $scope.$watch('selectedProductionSiteRow', function (row) {
        if (!row) return;
        $scope.syncProductionOrderIndexToRow(row);
    });

    $scope.$watch('selectedPopulationDensityRow', function (row) {
        if (!row) return;
        $scope.syncPopulationDensityOrderIndexToRow(row);
    });

    $scope.$watch(
        function () {
            return $scope.getStateCodeFromSelection
                ? $scope.getStateCodeFromSelection($scope.selectedState)
                : '';
        },
        function () {
            $scope.refreshIntelligenceCompareState();
        },
    );

    $scope.$on('userSettings:wideScreenChanged', function (event, payload) {
        if (payload && payload.isEnabled !== undefined) {
            $scope.masterData.wideScreenEnabled = payload.isEnabled === true;
        }
        if ($scope.applyMapChoiceForSelectedState) {
            $scope.applyMapChoiceForSelectedState();
        }
        $scope.refreshTurnMapsLayout();
    });

    var onViewportResize = function () {
        $scope.$evalAsync(function () {
            $scope.refreshTurnMapsLayout();
        });
    };

    angular.element($window).on('resize', onViewportResize);

    $scope.$on('$destroy', function () {
        angular.element($window).off('resize', onViewportResize);
        angular.forEach(Object.keys($scope.autoSavePromises || {}), function (tsType) {
            if ($scope.autoSavePromises[tsType]) {
                $scope.flushAutoSaveTsGrid(tsType);
            }
        });
    });

    turnReportFactory.getMapCoordinates($scope.masterData.turnId).then(function (mapCoordinates) {
        $scope.mapCoordinates = mapCoordinates;
        $scope.baseMapCoordinates = angular.copy(mapCoordinates || []);
        $scope.markJumpOffPoints();
        $scope.attachUnitsToMapCoordinates();
        $scope.refreshMovementGridTypeValues();
        $scope.tryApplyInitialMovementOrderSelection();
    });

    turnReportFactory.getTRFullTurnDetails($scope.masterData.turnId).then(function (turnReport) {
        $scope.masterData.turnReport = turnReport;
        $scope.baseTurnReport = angular.copy(turnReport || {});
        $scope.spyTurnReportCacheByTurnId[$scope.masterData.turnId] = turnReport;
        $scope.rebuildArmyCoordinateLookup();
        $scope.rebuildEpidemicCoordinateLookup();
        $scope.attachUnitsToMapCoordinates();
        $scope.refreshFilteredMovementItemsForMap();
        $scope.refreshMovementGridTypeValues();
        $scope.tryApplyInitialMovementOrderSelection();
        $scope.rebuildSpyCoordinateReportLookup();
    });

    turnSheetFactory.getTSMovement($scope.masterData.turnId).then(function (tsMovementList) {
        $scope.tsMovementList = tsMovementList;
        $scope.refreshMovementGridTypeValues();
        $scope.ensureCurrentOrderIndexForMode('movement');
        $scope.tryApplyInitialMovementOrderSelection();
        $scope.focusCurrentMovementOrder();
    });

    turnSheetFactory.getTSBuildProductionSites($scope.masterData.turnId).then(function (tsBuildProductionSitesList) {
        $scope.tsBuildProductionSitesList = $scope.normalizeBuildProductionSiteRows(tsBuildProductionSitesList);
        $scope.ensureCurrentOrderIndexForMode('production');
        $scope.focusCurrentProductionOrder();
    });

    turnSheetFactory.getTSIncreasePopulationDensity($scope.masterData.turnId).then(function (tsIncreasePopulationDensityList) {
        $scope.tsIncreasePopulationDensityList = $scope.normalizeIncreasePopulationDensityRows(tsIncreasePopulationDensityList);
        $scope.ensureCurrentOrderIndexForMode('populationDensity');
        $scope.focusCurrentPopulationDensityOrder();
    });

    turnSheetFactory.getTSFormFederations($scope.masterData.turnId).then(function (rows) {
        $scope.movementFormFederationRows = rows || [];
        $scope.refreshFilteredMovementItemsForMap();
        $scope.refreshMovementGridTypeValues();
        $scope.tryApplyInitialMovementOrderSelection();
    });

    turnSheetFactory.getTSBoarding($scope.masterData.turnId).then(function (rows) {
        $scope.movementBoardingRows = rows || [];
        $scope.refreshFilteredMovementItemsForMap();
        $scope.refreshMovementGridTypeValues();
        $scope.tryApplyInitialMovementOrderSelection();
        $scope.rebuildSpyCoordinateReportLookup();
    });

    rulesCatalogFactory.getRefProductionSites().then(function (productionSiteList) {
        $scope.productionSiteList = productionSiteList;
        $scope.selectedProductionSite = productionSiteList[5];
    });

    rulesCatalogFactory.getRefStates().then(function (stateList) {
        $scope.stateList = stateList;

        var selectedStateCode = ($scope.masterData && $scope.masterData.selectedState ? $scope.masterData.selectedState : '').toString().trim().toUpperCase();
        var selectedState = null;

        if (selectedStateCode) {
            angular.forEach($scope.stateList, function (state) {
                var stateCode = (state.state || state.State || '').toString().trim().toUpperCase();
                if (!selectedState && stateCode === selectedStateCode) {
                    selectedState = state;
                }
            });
        }

        $scope.selectedState = selectedState || $scope.stateList[3];
        $scope.refreshIntelligenceCompareState();
        $scope.applyMapChoiceForSelectedState();
        $scope.refreshTurnMapsLayout();
        if (typeof $scope.recalculateTransferGoodsForSetUpBrigades === 'function') {
            $scope.recalculateTransferGoodsForSetUpBrigades();
        }
    });

    rulesCatalogFactory.getRefTerrain().then(function (terrainList) {
        $scope.terrainList = terrainList;
        $scope.refreshMovementGridTypeValues();
    });

    $scope.refreshTurnMapsLayout();
    $scope.refreshFilteredMovementItemsForMap();
    $scope.loadPreviousMapCoordinates();
});
