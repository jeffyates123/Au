'use strict';

austerlitzModule.factory('turnMapsSharedFactory', function () {
    return {
        attach: function ($scope) {
            $scope.attachUnitsToMapCoordinates = function () {
                if ($scope.mapCoordinates && $scope.masterData && $scope.masterData.turnReport && $scope.masterData.turnReport.movementItemList) {
                    angular.forEach($scope.mapCoordinates, function (mapRow) {
                        angular.forEach(mapRow, function (coordinate) {
                            coordinate.units = [];
                        });
                    });

                    angular.forEach($scope.masterData.turnReport.movementItemList, function (item) {
                        if ($scope.mapCoordinates[item.y] && $scope.mapCoordinates[item.y][item.x]) {
                            $scope.mapCoordinates[item.y][item.x].units.push(item.itemNo);
                        }
                    });
                }

                $scope.rebuildTradeMapLookups();
            };

            $scope.rebuildTradeMapLookups = function () {
                var report = ($scope.masterData && $scope.masterData.turnReport) || {};
                var cities = {};
                angular.forEach(report.tradingPortsAndCities || report.TradingPortsAndCities || [], function (city) {
                    var x = parseInt(city && (city.x != null ? city.x : city.X), 10);
                    var y = parseInt(city && (city.y != null ? city.y : city.Y), 10);
                    if (isNaN(x) || isNaN(y)) {
                        return;
                    }
                    var rate = parseInt(city.rate != null ? city.rate : city.Rate, 10);
                    cities[x + ',' + y] = {
                        rate: isNaN(rate) ? 0 : rate,
                        name: ((city.name != null ? city.name : city.Name) || '').toString().trim()
                    };
                });
                $scope.tradeCityByCoordinate = cities;

                var carriers = {};
                angular.forEach(report.movementItemList || [], function (item) {
                    var typeName = $scope.resolveItemTypeName(item);
                    if (typeName !== 'BaggageTrain' && typeName !== 'MerchantShip') {
                        return;
                    }
                    var x = parseInt(item && item.x, 10);
                    var y = parseInt(item && item.y, 10);
                    if (isNaN(x) || isNaN(y)) {
                        return;
                    }
                    carriers[x + ',' + y] = true;
                });
                $scope.tradeCarrierByCoordinate = carriers;
            };

            $scope.getTradeCityAt = function (x, y) {
                return ($scope.tradeCityByCoordinate || {})[parseInt(x, 10) + ',' + parseInt(y, 10)] || null;
            };

            $scope.coordinateHasTradeCarrier = function (x, y) {
                return !!($scope.tradeCarrierByCoordinate || {})[parseInt(x, 10) + ',' + parseInt(y, 10)];
            };

            $scope.getTradeStateLabel = function (stateCode) {
                var code = (stateCode || '').toString().trim().toUpperCase();
                if (!code) {
                    return 'unknown';
                }
                var matchName = '';
                angular.forEach($scope.stateList || [], function (state) {
                    if (matchName) {
                        return;
                    }
                    var rowCode = (state && (state.state || state.State) ? (state.state || state.State) : '')
                        .toString()
                        .trim()
                        .toUpperCase();
                    if (rowCode !== code) {
                        return;
                    }
                    matchName = (state.stateName || state.StateName || '').toString().trim();
                });
                return matchName ? matchName + ' (' + code + ')' : code;
            };

            $scope.getTradeCityHoverText = function (coord) {
                if (!$scope.isTradeOverlayEnabled || !$scope.isTradeOverlayEnabled() || !coord) {
                    return '';
                }
                var city = $scope.getTradeCityAt(coord.x, coord.y);
                if (!city) {
                    return '';
                }
                return 'Trade rate ' + city.rate + ', State: ' + $scope.getTradeStateLabel(coord.state);
            };

            $scope.getTradeCityBorder = function (rate) {
                if (rate === 6) {
                    return { width: 4, color: '#1b7a32' };
                }
                if (rate === 2) {
                    return { width: 4, color: '#7ec8e3' };
                }
                if (rate >= 3 && rate <= 5) {
                    return { width: 2, color: '#5c6b73' };
                }
                return null;
            };

            $scope.getMapCellStyle = function (col) {
                var style = {
                    width: ($scope.mapCellWidth || 24) + 'px',
                    height: ($scope.mapCellHeight || 12) + 'px'
                };

                if ($scope.isIntelligenceMode && $scope.isIntelligenceMode() && $scope.getIntelligenceCellStyle) {
                    var intelligenceStyle = $scope.getIntelligenceCellStyle(col) || {};
                    angular.extend(style, intelligenceStyle);
                    style.width = ($scope.mapCellWidth || 24) + 'px';
                    style.height = ($scope.mapCellHeight || 12) + 'px';
                    return style;
                }
                if (!$scope.isTradeOverlayEnabled || !$scope.isTradeOverlayEnabled() || !col || col.x <= 0 || col.y <= 0) {
                    return style;
                }

                var shadows = [];
                var city = $scope.getTradeCityAt(col.x, col.y);
                var cityBorder = city ? $scope.getTradeCityBorder(city.rate) : null;
                var hasCarrier = $scope.coordinateHasTradeCarrier(col.x, col.y);
                if (cityBorder) {
                    var cityWidth = cityBorder.width;
                    if (hasCarrier) {
                        cityWidth = cityWidth + 2;
                    }
                    shadows.push('inset 0 0 0 ' + cityWidth + 'px ' + cityBorder.color);
                }
                if (hasCarrier) {
                    shadows.unshift('inset 0 0 0 2px #000');
                }
                if (shadows.length) {
                    style['box-shadow'] = shadows.join(', ');
                }
                return style;
            };

            $scope.getJumpOffPointText = function (coord) {
                if (!coord) return '';

                var x = parseInt(coord.x);
                var y = parseInt(coord.y);
                var terrain = coord.terrain || '';
                var isSea = '*+.'.indexOf(terrain) > -1;

                if (!isSea) return '';

                if (x === 1 && y >= 11 && y <= 20) return 'Europe -> Caribbean';
                if (x === 40 && y >= 71 && y <= 80) return 'Caribbean -> Europe';
                if (x === 1 && y >= 41 && y <= 50) return 'Europe -> India';
                if (x === 51 && y >= 81 && y <= 90) return 'India -> Europe';
                if (x >= 65 && x <= 66 && y === 65) return 'Red Sea -> India';
                if (x === 51 && y >= 75 && y <= 76) return 'India -> Red Sea';
                if (x === 40 && y >= 86 && y <= 90) return 'Caribbean (E) -> India (SW)';
                if (x >= 56 && x <= 60 && y === 99) return 'India (SW) -> Caribbean (E)';
                if (x === 1 && y >= 91 && y <= 95) return 'Caribbean (W) -> India (NE)';
                if (x === 90 && y >= 71 && y <= 75) return 'India (NE) -> Caribbean (W)';
                if (x >= 8 && x <= 12 && y === 99) return 'Caribbean (SW) -> India (SE)';
                if (x === 90 && y >= 88 && y <= 92) return 'India (SE) -> Caribbean (SW)';

                return '';
            };

            $scope.markJumpOffPoints = function () {
                if (!$scope.mapCoordinates) return;

                angular.forEach($scope.mapCoordinates, function (mapRow) {
                    angular.forEach(mapRow, function (coordinate) {
                        coordinate.jumpOffText = $scope.getJumpOffPointText(coordinate);
                    });
                });
            };


            $scope.getItemTypeName = function (itemType) {
                if (itemType === null || itemType === undefined) return '';
                if (typeof itemType === 'string') return itemType;

                switch (parseInt(itemType)) {
                    case 0: return 'Commander';
                    case 1: return 'Brigade';
                    case 2: return 'Warship';
                    case 3: return 'MerchantShip';
                    case 4: return 'BaggageTrain';
                    case 5: return 'Spy';
                    default: return '';
                }
            };

            $scope.normalizeItemTypeName = function (itemTypeName) {
                return (itemTypeName == null ? '' : itemTypeName.toString()).trim();
            };

            $scope.resolveItemTypeName = function (item) {
                if (!item) return '';

                var fromType = $scope.getItemTypeName(item.itemType);
                if (fromType) return fromType;

                var explicitTypeName = $scope.normalizeItemTypeName(item.itemTypeName);
                if (explicitTypeName === 'Brigade'
                    || explicitTypeName === 'Commander'
                    || explicitTypeName === 'Warship'
                    || explicitTypeName === 'MerchantShip'
                    || explicitTypeName === 'BaggageTrain'
                    || explicitTypeName === 'Spy') {
                    return explicitTypeName;
                }

                return explicitTypeName;
            };

            $scope.isNavalItemTypeName = function (itemTypeName) {
                var normalized = $scope.normalizeItemTypeName(itemTypeName);
                return normalized === 'Warship' || normalized === 'MerchantShip';
            };

            $scope.isNavalMovementItem = function (item) {
                if (!item) return false;
                if ($scope.isNavalItemTypeName(item.itemTypeName)) return true;
                return $scope.isNavalItemTypeName($scope.getItemTypeName(item.itemType));
            };

            $scope.getItemTypeAbbrev = function (item) {
                if (!item) return '';

                var typeName = $scope.resolveItemTypeName(item);

                switch (typeName) {
                    case 'Brigade': return 'Bgd';
                    case 'Commander': return 'Cmd';
                    case 'Warship': return item.shipTypeNo != null ? item.shipTypeNo.toString() : 'War';
                    case 'Spy': return 'Spy';
                    case 'BaggageTrain': return 'BagT';
                    case 'MerchantShip': return item.shipTypeNo != null ? item.shipTypeNo.toString() : 'Mer';
                    case 'Federation': return 'Fed';
                    default: return typeName;
                }
            };

            $scope.clearDisplayField = function () {
                angular.forEach($scope.mapCoordinates, function (mapcol) {
                    angular.forEach(mapcol, function (coordinate) {
                        coordinate.displayField = '';
                    });
                });
            };

            $scope.getTerrainMP = function (terrain) {
                var breakLoop = false;
                var rtnMP = 0;

                if ('*+.'.indexOf(terrain) > -1) return 99;

                angular.forEach($scope.terrainList, function (terrainItem) {
                    if (!breakLoop && terrainItem.terrainId == terrain) {
                        rtnMP = parseInt(terrainItem.mp);
                        breakLoop = true;
                    }
                });
                return rtnMP;
            };

            $scope.getNextCoordinate = function (dir, currentCoord) {
                var newX = currentCoord.x;
                var newY = currentCoord.y;

                switch (parseInt(dir)) {
                    case 1: newY--; break;
                    case 2: newY--; newX++; break;
                    case 3: newX++; break;
                    case 4: newY++; newX++; break;
                    case 5: newY++; break;
                    case 6: newY++; newX--; break;
                    case 7: newX--; break;
                    case 8: newY--; newX--; break;
                }
                return $scope.getCoordinateByXY(newX, newY);
            };

            $scope.getCoordinateByXY = function (x, y) {
                if (!$scope.mapCoordinates) return null;

                var xi = parseInt(x, 10);
                var yi = parseInt(y, 10);
                if (isNaN(xi) || isNaN(yi)) return null;

                var mapRow = $scope.mapCoordinates[yi];
                if (!mapRow) return null;

                return mapRow[xi] || null;
            };

            $scope.getCoordinatesInADirection = function (requiredDirection, requiredDistance, beginCoordinate, item, className) {
                var nextCoordinate = beginCoordinate;
                var travelledDistance = 0;
                var distance = parseInt(requiredDistance, 10);
                if (!nextCoordinate || !$scope.selectedMapChoice || isNaN(distance) || distance <= 0) {
                    return nextCoordinate;
                }

                while (travelledDistance < distance && nextCoordinate.x >= $scope.selectedMapChoice.rangeMinX && nextCoordinate.x <= $scope.selectedMapChoice.rangeMaxX && nextCoordinate.y >= $scope.selectedMapChoice.rangeMinY && nextCoordinate.y <= $scope.selectedMapChoice.rangeMaxY) {
                    var stepCoordinate = $scope.getNextCoordinate(requiredDirection, nextCoordinate);
                    if (!stepCoordinate) break;
                    nextCoordinate = stepCoordinate;
                    var nextMoveCostMP = $scope.getTerrainMPForItem(nextCoordinate, item);

                    if (nextMoveCostMP <= (item.mp - item.mpUsed)) {
                        nextCoordinate.displayField = className;
                    } else {
                        nextCoordinate.displayField = 'moveInvalid';
                    }

                    item.mpUsed = item.mpUsed + nextMoveCostMP;
                    travelledDistance++;
                }

                return nextCoordinate;
            };

            $scope.defineCoordClass = function (terrain, state, population, productionSite, owner, bonusSymbol, displayField, units, x, y, routeCandidate, jumpOffText) {
                var baseClass = '';
                var intelligenceCoord = {
                    terrain: terrain,
                    state: state,
                    population: population,
                    productionSite: productionSite,
                    owner: owner,
                    bonus: bonusSymbol,
                    x: x,
                    y: y
                };

                switch ($scope.selectedDisplayOption.name) {
                    case 'Movement':
                    case 'Boarding':
                        baseClass = (terrain == '.' || terrain == '*' || terrain == '+') ? 'terrain_sea' : 'terrain_' + terrain;
                        if (displayField) {
                            baseClass = baseClass + ' ' + displayField;
                        }
                        break;
                    case 'SetUpBrigades':
                    case 'FormFederation':
                        baseClass = (terrain == '.' || terrain == '*' || terrain == '+') ? 'terrain_sea' : 'terrain_' + terrain;
                        break;
                    case 'Terrain':
                        baseClass = (terrain == '.' || terrain == '*' || terrain == '+') ? 'terrain_sea unitExists' : 'terrain_' + terrain;
                        break;
                    case 'State':
                        baseClass = 'state_' + state;
                        break;
                    case 'ProductionSite':
                        baseClass = $scope.getProductionSiteEligibilityClass({
                            terrain: terrain,
                            state: state,
                            population: population,
                            productionSite: productionSite,
                            bonus: bonusSymbol
                        });
                        break;
                    case 'Inc. Pop. Density':
                        baseClass = $scope.getPopulationDensityEligibilityClass({
                            terrain: terrain,
                            state: state,
                            population: population,
                            productionSite: productionSite,
                            owner: owner,
                            bonus: bonusSymbol,
                            x: x,
                            y: y
                        });
                        break;
                    case 'Intelligence':
                        baseClass = $scope.getIntelligenceClass
                            ? $scope.getIntelligenceClass(intelligenceCoord)
                            : 'intelStateBg_Default intelText_Dark';
                        break;
                }

                if ($scope.isProductionSiteMode && $scope.isProductionSiteMode() && $scope.hasBuildProductionSiteAtCoordinate && $scope.hasBuildProductionSiteAtCoordinate(x, y)) {
                    baseClass = (baseClass ? baseClass + ' ' : '') + 'prodSite_BuiltThisTurn';
                }

                var tradeOverlay = $scope.isTradeOverlayEnabled && $scope.isTradeOverlayEnabled();
                if (!tradeOverlay
                    && $scope.selectedDisplayOption.name !== 'Intelligence'
                    && $scope.selectedDisplayOption.name !== 'Inc. Pop. Density'
                    && x > 0 && y > 0
                    && units && units.length > 0) {
                    baseClass = (baseClass ? baseClass + ' ' : '') + 'unit_Exists';
                }

                if ($scope.selectedMovementItemCoordinate
                    && $scope.selectedMovementItemCoordinate.x == x
                    && $scope.selectedMovementItemCoordinate.y == y) {
                    baseClass = (baseClass ? baseClass + ' ' : '') + 'movementItemSelected';
                }

                if (jumpOffText && !displayField) {
                    baseClass = (baseClass ? baseClass + ' ' : '') + 'jumpOffPoint';
                }

                if (routeCandidate) {
                    baseClass = (baseClass ? baseClass + ' ' : '') + $scope.getRouteCandidateClass(state);
                }

                return baseClass;
            };

            $scope.filterMapFn = function (col) {
                if (col.x == 0 || (col.x >= $scope.selectedMapChoice.minX && col.x <= $scope.selectedMapChoice.maxX)) {
                    if (col.y == 0) return true;
                    if (col.y >= $scope.selectedMapChoice.minY && col.y <= $scope.selectedMapChoice.maxY) return true;
                }

                return false;
            };
        }
    };
});
