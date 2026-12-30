'use strict';

austerlitzModule.factory('turnMapsMapSelectionFactory', function (turnMapsConfigFactory) {
    return {
        attach: function ($scope) {
    $scope.changeDisplayOption = function () {
        $scope.selectedMapOptions = turnMapsConfigFactory.getSelectedOptions($scope.selectedDisplayOption);
        $scope.refreshMovementPickerDisplayMode();

        $scope.closeMovementPickerModal();

        if ($scope.isProductionSiteMode() || ($scope.isPopulationDensityMode && $scope.isPopulationDensityMode())) {
            $scope.pendingRouteSelection = null;
            $scope.selectedMovementRow = null;
            $scope.selectedMovementItemCoordinate = null;
            $scope.clearDisplayField();
            $scope.clearRouteCandidates();
        }

        if ($scope.isIntelligenceMode()) {
            $scope.pendingRouteSelection = null;
            $scope.selectedMovementRow = null;
            $scope.selectedMovementItemCoordinate = null;
            $scope.clearDisplayField();
            $scope.clearRouteCandidates();
            $scope.closeMovementPickerModal();
            if (typeof $scope.resetIntelligenceFilters === 'function') {
                $scope.resetIntelligenceFilters();
            }
        }

        if (!$scope.isProductionSiteMode() && !($scope.isPopulationDensityMode && $scope.isPopulationDensityMode())) {
            $scope.tryApplyInitialMovementOrderSelection();
        }
        $scope.focusCurrentOrder();

    };

    $scope.isProductionSiteMode = function () {
        return turnMapsConfigFactory.isMode($scope.selectedDisplayOption, 'ProductionSite');
    };

    $scope.isIntelligenceMode = function () {
        return turnMapsConfigFactory.isMode($scope.selectedDisplayOption, 'Intelligence');
    };

    $scope.isMovementXMode = function () {
        return turnMapsConfigFactory.isMode($scope.selectedDisplayOption, 'Movement');
    };

    $scope.isTradeOverlayEnabled = function () {
        return $scope.isMovementXMode()
            && $scope.selectedMapOptions
            && $scope.selectedMapOptions.indexOf('Trade') > -1;
    };

    $scope.toggleSelection = function toggleSelection(mapOption) {
        var idx = $scope.selectedMapOptions.indexOf(mapOption);
        if (mapOption === 'Trade') {
            if (idx > -1) {
                $scope.selectedMapOptions.splice(idx, 1);
            } else {
                $scope.selectedMapOptions = ['Trade'];
            }
            return;
        }

        if (idx > -1) {
            $scope.selectedMapOptions.splice(idx, 1);
            return;
        }

        var tradeIdx = $scope.selectedMapOptions.indexOf('Trade');
        if (tradeIdx > -1) {
            $scope.selectedMapOptions.splice(tradeIdx, 1);
        }
        $scope.selectedMapOptions.push(mapOption);
    };

    $scope.getStateCodeFromSelection = function (selectedState) {
        return (selectedState && (selectedState.state || selectedState.State) ? (selectedState.state || selectedState.State) : '')
            .toString()
            .trim()
            .toUpperCase();
    };

    var europeWestDefaultY = null;

    $scope.getPreferredMapIdForStateCode = function (stateCode) {
        var normalizedStateCode = (stateCode || '').toString().trim().toUpperCase();
        if (normalizedStateCode === 'S') return 'EM';

        var eastStateCodes = { P: true, A: true, W: true, R: true, T: true };

        return eastStateCodes[normalizedStateCode] ? 'EE' : 'EW';
    };

    $scope.findMapChoiceById = function (mapId) {
        if (!$scope.mapChoice || !$scope.mapChoice.length) return null;

        for (var i = 0; i < $scope.mapChoice.length; i++) {
            if ($scope.mapChoice[i].mapId === mapId) return $scope.mapChoice[i];
        }

        return null;
    };

    $scope.applyMapChoiceForSelectedState = function () {
        var stateCode = $scope.getStateCodeFromSelection($scope.selectedState);
        var preferredMapId = $scope.getPreferredMapIdForStateCode(stateCode);
        var preferredMapChoice = $scope.findMapChoiceById(preferredMapId);
        var europeWest = $scope.findMapChoiceById('EW');

        if (europeWest) {
            if (!europeWestDefaultY) {
                europeWestDefaultY = { minY: europeWest.minY, maxY: europeWest.maxY };
            }

            europeWest.minY = europeWestDefaultY.minY;
            europeWest.maxY = europeWestDefaultY.maxY;
            if (stateCode === 'G') {
                europeWest.minY = 1;
                europeWest.maxY = 40;
            }
        }

        var isWideScreen = $scope.isWideScreenEnabled ? $scope.isWideScreenEnabled() : true;
        if (isWideScreen && (preferredMapId === 'EW' || preferredMapId === 'EM' || preferredMapId === 'EE')) {
            preferredMapChoice = $scope.findMapChoiceById('E') || preferredMapChoice;
        }

        var storedMapId = $scope.masterData && $scope.masterData.getLastMapId
            ? $scope.masterData.getLastMapId(isWideScreen)
            : null;
        var storedMapChoice = storedMapId ? $scope.findMapChoiceById(storedMapId) : null;
        if (storedMapChoice) {
            preferredMapChoice = storedMapChoice;
        }

        if (preferredMapChoice) {
            $scope.selectedMapChoice = preferredMapChoice;
        }

        $scope.mapChoicePersistenceReady = true;
    };

    $scope.handleSelectedStateChange = function () {
        if ($scope.masterData) {
            $scope.masterData.selectedState = $scope.getStateCodeFromSelection($scope.selectedState);
        }

        $scope.applyMapChoiceForSelectedState();
        $scope.loadPreviousMapCoordinates();
        $scope.rebuildSpyCoordinateReportLookup();
        $scope.rebuildArmyCoordinateLookup();
    };

    function isSeaCoordinate(coord) {
        var terrain = coord && (coord.terrain || coord.Terrain);
        if (terrain == null) return false;

        terrain = terrain.toString().trim().toUpperCase();
        return terrain === '*' ||
            terrain === '+' ||
            terrain === '.' ||
            terrain === 'SEA' ||
            terrain === 'WATER';
    }

    function listedUnitIds(coord) {
        var units = coord && (coord.units || coord.Units);
        return units && units.length ? units : [];
    }

    function hasAdjacentSea(x, y) {
        return [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]
            .some(function (position) {
                return isSeaCoordinate(
                    $scope.getCoordinateByXY(position[0], position[1]),
                );
            });
    }

    function isCoastalBarracks(x, y) {
        var report = $scope.masterData && $scope.masterData.turnReport;
        var hasBarracks = (report && report.barracks || []).some(function (barracks) {
            return barracks.x == x && barracks.y == y;
        });
        if (!hasBarracks) return false;

        return hasAdjacentSea(x, y);
    }

    function isCoastalShipyardSite(coord) {
        if (!coord || !$scope.isShipyardCoordinate || !$scope.isShipyardCoordinate(coord)) return false;
        return hasAdjacentSea(coord.x, coord.y);
    }

    function listedUnitsIncludeShip(coord) {
        var ids = listedUnitIds(coord);
        if (!ids.length) return false;

        var report = ($scope.masterData && $scope.masterData.turnReport) || {};
        return (report.movementItemList || []).some(function (item) {
            var itemNo = item.originalItemNo != null ? item.originalItemNo : item.itemNo;
            var isListed = ids.some(function (id) {
                return id == itemNo || id == item.itemNo;
            });
            return isListed && $scope.isNavalMovementItem(item);
        });
    }

    $scope.selectMovementXPickerView = function (view) {
        if (!$scope.movementXPickerIsShipyard) return;
        $scope.movementXPickerView = view === 'navy' ? 'navy' : 'army';
    };

    $scope.coordinateClick = function (x, y) {
        var coord = $scope.getCoordinateByXY(x, y);
        if (!coord) return;

        $scope.selectedCoordinateDetails = '(X:' + x + ',Y: ' + y + ') ' + coord.state + coord.population + coord.productionSite + ' - ' + coord.owner + coord.terrain + coord.bonus;

        if ($scope.isIntelligenceMode()) {
            if (typeof $scope.openIntelligencePopupAtCoordinate === 'function') {
                $scope.openIntelligencePopupAtCoordinate(coord);
            }
            return;
        }

        if ($scope.pendingRouteSelection && !$scope.isProductionSiteMode() && !($scope.isPopulationDensityMode && $scope.isPopulationDensityMode())) {
            var routeKey = x + '_' + y;
            var pendingMovement = $scope.pendingRouteSelection;
            var selectedRoute = pendingMovement.routesByCoord[routeKey];
            var movementRow = pendingMovement.row;

            if ($scope.orderUi) $scope.orderUi.awaitingMovementDestination = false;
            $scope.pendingRouteSelection = null;
            $scope.clearRouteCandidates();

            if (selectedRoute) {
                $scope.applyRouteToMovementRow(movementRow, selectedRoute.segments);
                $scope.movementClickRow({ entity: movementRow }, false);
                $scope.queueAutoSaveTsGrid('Movement');
                return;
            }

            if ($scope.orderUi) $scope.orderUi.suppressCoordinatePickerOpenUntil = 0;

            if (pendingMovement.previousSegments && pendingMovement.previousSegments.length) {
                $scope.applyRouteToMovementRow(movementRow, pendingMovement.previousSegments);
                $scope.movementClickRow({ entity: movementRow }, false);
            } else if ($scope.shouldAutoClearUnroutedMovementOrder(movementRow)) {
                $scope.clearMovementOrderRowValues(movementRow);
                $scope.selectedMovementRow = null;
                $scope.selectedMovementItemCoordinate = null;
                $scope.clearDisplayField();
                $scope.queueAutoSaveTsGrid('Movement');
            } else {
                $scope.selectedMovementRow = null;
                $scope.selectedMovementItemCoordinate = null;
                $scope.clearDisplayField();
            }
        }

        if ($scope.isProductionSiteMode()) {
            $scope.selectProductionSiteRowAtCoordinate(x, y);
        }

        if ($scope.isPopulationDensityMode && $scope.isPopulationDensityMode()) {
            if (typeof $scope.showPopulationDensityRowAtCoordinate === 'function') {
                $scope.showPopulationDensityRowAtCoordinate(x, y);
            } else {
                $scope.selectPopulationDensityRowAtCoordinate(x, y);
            }
            return;
        }

        if ($scope.isMovementXMode()) {
            var isSea = isSeaCoordinate(coord);
            var isShipyard = !isSea && (isCoastalBarracks(x, y) || isCoastalShipyardSite(coord));
            var hasArmyAtCoordinate =
                $scope.hasMovementXArmyUnitAtCoordinate(x, y);
            var hasShipsAtCoordinate =
                $scope.hasMovementXShipAtCoordinate(x, y);
            var hasListedUnit = listedUnitIds(coord).length > 0;
            if (hasListedUnit && !hasArmyAtCoordinate && !hasShipsAtCoordinate) {
                if (isSea || listedUnitsIncludeShip(coord)) hasShipsAtCoordinate = true;
                else hasArmyAtCoordinate = true;
            }
            var hasUnitsAtCoordinate = hasArmyAtCoordinate || hasShipsAtCoordinate;

            $scope.movementXPickerIsShipyard = isShipyard;
            $scope.movementXPickerView = isSea || (hasShipsAtCoordinate && !hasArmyAtCoordinate)
                ? 'navy'
                : 'army';
            $scope.movementXPickerPositionFilter = hasUnitsAtCoordinate
                ? parseInt(x, 10) + '/' + parseInt(y, 10)
                : null;
            $scope.movementXPickerSphereFilter = hasUnitsAtCoordinate
                ? 'All'
                : $scope.getMovementPickerSphereFromCoordinates(x, y);
            $scope.movementXPickerShowCurrentSelection = false;
        }

        if ($scope.isMovementXMode() && !$scope.isProductionSiteMode()) {
            if ($scope.orderUi.suppressCoordinatePickerOpenUntil > new Date().getTime()) {
                return;
            }
            var showedSoleRoute = $scope.trySelectSoleMovementAtCoordinate(x, y);
            if (showedSoleRoute && !$scope.isMovementPickerPanelMode()) {
                $scope.closeMovementPickerModal();
            } else {
                $scope.openMovementPickerModal(true);
            }
        }
    };

    $scope.coordinateDblClick = function (x, y) {
        if ($scope.isIntelligenceMode()) {
            return;
        }

        if ($scope.isProductionSiteMode()) {
            var prodCoord = $scope.getCoordinateByXY(x, y);
            if (!prodCoord) return;

            $scope.selectedCoordinateDetails = '(X:' + x + ',Y: ' + y + ') ' + prodCoord.state + prodCoord.population + prodCoord.productionSite + ' - ' + prodCoord.owner + prodCoord.terrain + prodCoord.bonus;

            var productionSiteClass = $scope.defineCoordClass(
                prodCoord.terrain,
                prodCoord.state,
                prodCoord.population,
                prodCoord.productionSite,
                prodCoord.owner,
                prodCoord.bonus,
                prodCoord.displayField,
                prodCoord.units,
                prodCoord.x,
                prodCoord.y,
                prodCoord.routeCandidate,
                prodCoord.jumpOffText
            );
            productionSiteClass = (productionSiteClass || '').split(' ')[0];

            if (!$scope.canAddProductionSiteAtCoordinate(prodCoord, productionSiteClass)) return;

            $scope.addOrUpdateProductionSiteRecord(x, y, productionSiteClass);
            return;
        }

        if ($scope.isPopulationDensityMode && $scope.isPopulationDensityMode()) {
            $scope.addPopulationDensityOrderAtCoordinate(x, y);
            return;
        }

        if ($scope.selectedMovementItemCoordinate
            && $scope.selectedMovementRow
            && $scope.selectedMovementItemCoordinate.x == x
            && $scope.selectedMovementItemCoordinate.y == y) {
            $scope.selectedMovementRow.direction1 = null;
            $scope.selectedMovementRow.distance1 = null;
            $scope.selectedMovementRow.direction2 = null;
            $scope.selectedMovementRow.distance2 = null;
            $scope.selectedMovementRow.direction3 = null;
            $scope.selectedMovementRow.distance3 = null;
            $scope.selectedMovementRow.mpUsed = 0;

            $scope.clearDisplayField();
            $scope.clearRouteCandidates();
            $scope.pendingRouteSelection = null;
            $scope.queueAutoSaveTsGrid('Movement');
            return;
        }

        var startCoord = $scope.getCoordinateByXY(x, y);
        $scope.selectedCoordinateDetails = '(X:' + x + ',Y: ' + y + ') ' + startCoord.state + startCoord.population + startCoord.productionSite + ' - ' + startCoord.owner + startCoord.terrain + startCoord.bonus;

        var maxDistance = 32;
        for (var dir = 1; dir < 9; dir++) {
            $scope.getCoordinatesInADirection(dir, startCoord, maxDistance);
        }
    };

    $scope.getMovementPickerSphereFromCoordinates = function (x, y) {
        var parsedX = parseInt(x, 10);
        var parsedY = parseInt(y, 10);
        if (isNaN(parsedX) || isNaN(parsedY)) return 'Unknown';

        if (parsedX <= 80 && parsedY <= 65) return 'Europe';
        if (parsedX <= 40 && parsedY <= 99) return 'Caribbean';
        if (parsedX <= 90 && parsedY <= 99) return 'India';
        return 'Unknown';
    };
        }
    };
});
