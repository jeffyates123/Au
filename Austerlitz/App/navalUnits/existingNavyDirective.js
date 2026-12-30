"use strict";

austerlitzModule.directive("existingNavy", function () {
  return {
    restrict: "E",
    scope: {
      masterData: "=",
      modalMode: "=",
      movementSelection: "@",
      selectedMovementItemNo: "=?",
      selectedMovementType: "=?",
      pickerPositionFilter: "=?",
      pickerSphereFilter: "=?",
      onMovementSelect: "&",
      isMovementUnitMoved: "&",
      isMovementFleetMoved: "&?",
      onFormFederationSaved: "&",
    },
    templateUrl: "/Templates/existingNavyTemplate.html?v=20261229d",
    controller: function (
      $scope,
      $q,
      turnDataLoaderService,
      rulesCatalogFactory,
      turnSheetFactory,
      navalUnitsStateFactory,
      navalUnitsModelFactory,
      landUnitsTurnSheetFactory,
      navalUnitsFederationFactory,
      navalUnitsRepairFactory,
      unitRenameFactory,
    ) {
      var loadedTurnId = null;

      $scope.modalMode = !!$scope.modalMode;
      angular.extend($scope, navalUnitsStateFactory.createInitialState());
      navalUnitsModelFactory.attach($scope);
      landUnitsTurnSheetFactory.attach($scope, turnSheetFactory);
      navalUnitsFederationFactory.attach($scope, turnSheetFactory);
      navalUnitsRepairFactory.attach($scope, turnSheetFactory);
      unitRenameFactory.attach($scope, turnSheetFactory);

      $scope.isModalMode = function () {
        return !!$scope.modalMode;
      };

      $scope.isMovementSelectionMode = function () {
        return $scope.movementSelection === "true";
      };

      $scope.isLaptopLayout = function () {
        return !($scope.masterData && $scope.masterData.wideScreenEnabled === true);
      };

      $scope.hasSelectedMovementShip = function () {
        return (
          $scope.isMovementSelectionMode() &&
          $scope.selectedMovementItemNo != null &&
          $scope.selectedMovementItemNo !== ""
        );
      };

      $scope.selectMovementShip = function (ship, selectionType) {
        if (!ship || !$scope.isMovementSelectionMode()) return;
        if (
          (selectionType === "fleet" || selectionType === "resetFleet") &&
          (ship.fleet == null || ship.fleet === "")
        ) {
          return;
        }
        $scope.onMovementSelect({ ship: ship, selectionType: selectionType });
      };

      $scope.fleetHasMoved = function (ship) {
        if (!$scope.isMovementSelectionMode() || !$scope.isMovementFleetMoved) {
          return false;
        }

        return !!$scope.isMovementFleetMoved({ ship: ship });
      };

      $scope.movementFleetButtonLabel = function (ship) {
        return $scope.fleetHasMoved(ship) ? "Reset Fleet" : "Move Fleet";
      };

      $scope.selectMovementFleet = function (ship) {
        $scope.selectMovementShip(
          ship,
          $scope.fleetHasMoved(ship) ? "resetFleet" : "fleet",
        );
      };

      $scope.isMovementShipSelected = function (ship) {
        if (!ship || !$scope.isMovementSelectionMode()) return false;
        if ($scope.selectedMovementType === "Fleet") {
          return ship.fleet == $scope.selectedMovementItemNo;
        }
        return ship.id == $scope.selectedMovementItemNo;
      };

      $scope.hasMovementOrder = function (ship) {
        return (
          $scope.isMovementSelectionMode() &&
          !!$scope.isMovementUnitMoved({ ship: ship })
        );
      };

      function navyShipSizeKey(ship) {
        var ref =
          typeof $scope.getRefShipByType === "function"
            ? $scope.getRefShipByType(ship && ship.type)
            : null;
        var shipClass = ref ? parseInt(ref.shipClass, 10) : NaN;
        var typeNo = parseInt(ship && ship.type, 10);
        if (isNaN(typeNo) || typeNo <= 0) {
          typeNo = 999;
        }
        if (isNaN(shipClass) || shipClass <= 0) {
          shipClass = typeNo;
        }

        return {
          shipClass: shipClass,
          typeNo: typeNo,
          id: parseInt(ship && ship.id, 10) || 0,
        };
      }

      function compareNavyShipSize(left, right) {
        if (left.shipClass !== right.shipClass) {
          return left.shipClass - right.shipClass;
        }
        if (left.typeNo !== right.typeNo) {
          return left.typeNo - right.typeNo;
        }
        return left.id - right.id;
      }

      function navyFleetNo(ship) {
        var fleet = parseInt(ship && ship.fleet, 10);
        return !isNaN(fleet) && fleet > 0 ? fleet : 0;
      }

      function navyCoordinateKey(ship) {
        return (parseInt(ship.x, 10) || 0) + ":" + (parseInt(ship.y, 10) || 0);
      }

      function sortNavyShipsForDisplay(rows) {
        var fleetShips = {};
        angular.forEach(
          ($scope.warshipRows || []).concat($scope.merchantRows || []),
          function (ship) {
            if (!$scope.matchesNavyPositionOrSphereFilter(ship)) {
              return;
            }
            var fleet = navyFleetNo(ship);
            if (!fleet) {
              return;
            }
            var key = navyCoordinateKey(ship) + ":" + fleet;
            if (!fleetShips[key]) {
              fleetShips[key] = [];
            }
            fleetShips[key].push(navyShipSizeKey(ship));
          },
        );
        angular.forEach(fleetShips, function (keys) {
          keys.sort(compareNavyShipSize);
        });

        function compareFleetSize(leftKeys, rightKeys) {
          var length = Math.min(leftKeys.length, rightKeys.length);
          var index;
          for (index = 0; index < length; index++) {
            var compared = compareNavyShipSize(leftKeys[index], rightKeys[index]);
            if (compared !== 0) {
              return compared;
            }
          }
          return leftKeys.length - rightKeys.length;
        }

        return (rows || []).slice().sort(function (left, right) {
          var leftX = parseInt(left.x, 10) || 0;
          var rightX = parseInt(right.x, 10) || 0;
          if (leftX !== rightX) {
            return leftX - rightX;
          }
          var leftY = parseInt(left.y, 10) || 0;
          var rightY = parseInt(right.y, 10) || 0;
          if (leftY !== rightY) {
            return leftY - rightY;
          }

          var leftFleet = navyFleetNo(left);
          var rightFleet = navyFleetNo(right);
          if ((leftFleet === 0) !== (rightFleet === 0)) {
            return leftFleet === 0 ? -1 : 1;
          }
          if (!leftFleet) {
            return compareNavyShipSize(
              navyShipSizeKey(left),
              navyShipSizeKey(right),
            );
          }

          var fleetCompare = compareFleetSize(
            fleetShips[navyCoordinateKey(left) + ":" + leftFleet] || [],
            fleetShips[navyCoordinateKey(right) + ":" + rightFleet] || [],
          );
          if (fleetCompare !== 0) {
            return fleetCompare;
          }
          if (leftFleet !== rightFleet) {
            return leftFleet - rightFleet;
          }
          return compareNavyShipSize(
            navyShipSizeKey(left),
            navyShipSizeKey(right),
          );
        });
      }

      var cachedWarshipDisplayRows = [];
      var cachedMerchantDisplayRows = [];

      function reuseNavyDisplayRows(previousRows, nextRows) {
        if (!previousRows || previousRows.length !== nextRows.length) {
          return nextRows;
        }
        for (var i = 0; i < nextRows.length; i++) {
          if (previousRows[i] !== nextRows[i]) {
            return nextRows;
          }
        }
        return previousRows;
      }

      $scope.filteredWarshipRows = function () {
        var rows = ($scope.warshipRows || []).filter(
          $scope.matchesNavyPositionOrSphereFilter,
        );
        cachedWarshipDisplayRows = reuseNavyDisplayRows(
          cachedWarshipDisplayRows,
          sortNavyShipsForDisplay(rows),
        );
        return cachedWarshipDisplayRows;
      };

      $scope.filteredMerchantRows = function () {
        var rows = ($scope.merchantRows || []).filter(
          $scope.matchesNavyPositionOrSphereFilter,
        );
        cachedMerchantDisplayRows = reuseNavyDisplayRows(
          cachedMerchantDisplayRows,
          sortNavyShipsForDisplay(rows),
        );
        return cachedMerchantDisplayRows;
      };

      function loadRefShips() {
        var catalog = $scope.masterData && $scope.masterData.rulesCatalog;
        var ships = catalog && (catalog.Ships || catalog.ships);
        if (ships && ships.length) {
          $scope.refShips = ships;
          $scope.buildRefShipsIndex();
          return $q.when();
        }

        return rulesCatalogFactory.getRulesCatalog().then(
          function (loaded) {
            $scope.refShips = (loaded && (loaded.Ships || loaded.ships)) || [];
            $scope.buildRefShipsIndex();
          },
          function () {
            $scope.refShips = [];
            $scope.buildRefShipsIndex();
          },
        );
      }

      function loadBoardingRows() {
        return turnSheetFactory.getTSBoarding($scope.masterData.turnId).then(
          function (rows) {
            $scope.tsBoardingList = rows || [];
            $scope.buildFleetSummaryRows();
          },
          function () {
            $scope.tsBoardingList = [];
            $scope.buildFleetSummaryRows();
          },
        );
      }

      function replayWarshipRenames() {
        return $scope.replayUnitRenameOrders(function (itemNo) {
          return $scope.getWarshipById(itemNo);
        });
      }

      function refreshExistingNavyData() {
        $scope.buildWarshipRows();
        $scope.buildMerchantRows();
        $scope.buildEligibleShipyardOptions();
        return $q
          .all([
            loadRefShips(),
            loadBoardingRows(),
            replayWarshipRenames(),
            $scope.loadNavyRepairOrders(),
          ])
          .then(function () {
            return $scope.replayNavyFormFederations();
          });
      }

      $scope.initExistingNavy = function (forceReload) {
        var currentMasterData = $scope.masterData;
        var currentTurnId = currentMasterData && currentMasterData.turnId;
        if (!currentMasterData || !currentTurnId || currentTurnId === "Unknown") {
          $scope.warshipRows = [];
          $scope.merchantRows = [];
          $scope.fleetSummaryPairRows = [];
          $scope.fleetSummaryRows = [];
          loadedTurnId = null;
          return $q.when();
        }
        if (!forceReload && loadedTurnId === currentTurnId) return $q.when();

        if (currentMasterData.turnReport && currentMasterData.turnReport.warships) {
          loadedTurnId = currentTurnId;
          return refreshExistingNavyData();
        }

        $scope.isLoading = true;
        $scope.loadError = null;
        return turnDataLoaderService
          .loadTR(currentMasterData, currentTurnId)
          .then(
            function () {
              loadedTurnId = currentTurnId;
              return refreshExistingNavyData();
            },
            function (error) {
              $scope.loadError =
                error && error.data ? error.data : "Unable to load turn report.";
              $scope.warshipRows = [];
              $scope.merchantRows = [];
              $scope.fleetSummaryPairRows = [];
              $scope.fleetSummaryRows = [];
            },
          )
          .finally(function () {
            $scope.isLoading = false;
          });
      };

      $scope.$watch(
        function () {
          return ($scope.masterData && $scope.masterData.turnId) || "";
        },
        function (newTurnId, oldTurnId) {
          if (newTurnId && newTurnId !== oldTurnId) {
            $scope.initExistingNavy(true);
          }
        },
      );

      $scope.$watch(
        function () {
          return $scope.masterData && $scope.masterData.turnReport;
        },
        function (newReport, oldReport) {
          if (newReport && newReport !== oldReport) {
            loadedTurnId = $scope.masterData.turnId;
            refreshExistingNavyData();
          }
        },
      );

      $scope.$watch(
        function () {
          return [
            $scope.pickerPositionFilter || "",
            $scope.pickerSphereFilter || "",
          ].join("|");
        },
        function () {
          if (!$scope.isMovementSelectionMode()) return;
          $scope.navyPositionFilter = $scope.pickerPositionFilter || null;
          $scope.navySphereFilter = $scope.pickerPositionFilter
            ? null
            : !$scope.pickerSphereFilter || $scope.pickerSphereFilter === "All"
              ? null
              : $scope.pickerSphereFilter;
          $scope.buildFleetSummaryRows();
          $scope.refreshWarshipPairRows();
          $scope.refreshMerchantPairRows();
        },
      );

      $scope.initExistingNavy(false);
    },
  };
});
