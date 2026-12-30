"use strict";

austerlitzModule.directive("existingArmy", function () {
  return {
    restrict: "E",
    scope: {
      masterData: "=",
      modalMode: "=",
      movementSelection: "@",
      onMovementSelect: "&",
      isMovementUnitMoved: "&",
      isMovementFederationMoved: "&?",
      isMovementUnitDisabled: "&",
      onFormFederationSaved: "&",
      selectedMovementItemNo: "=?",
      selectedMovementType: "=?",
      pickerPositionFilter: "=?",
      pickerSphereFilter: "=?",
      movementBoardedOnly: "@",
    },
    templateUrl: "/Templates/existingArmyTemplate.html?v=20261229d",
    controller: function (
      $scope,
      $q,
      turnDataLoaderService,
      rulesCatalogFactory,
      turnSheetFactory,
      landUnitsStateFactory,
      landUnitsModelFactory,
      landUnitsLocationCostFactory,
      landUnitsDisplayFactory,
      landUnitsFederationSummaryFactory,
      landUnitsEffectsFactory,
      landUnitsTurnSheetFactory,
      landUnitsReplayFactory,
      landUnitsFederationFactory,
      landUnitsHeadcountTrainFactory,
      landUnitsBoardingFactory,
      landUnitsBattalionOrdersFactory,
      landUnitsAddBattalionFactory,
      landUnitsExchangeMergeFactory,
      unitRenameFactory,
      landUnitsUiFactory,
      intelligenceBoardingFactory,
    ) {
      var loadedTurnId = null;

      $scope.modalMode = !!$scope.modalMode;

      angular.extend($scope, landUnitsStateFactory.createExistingArmyState());

      landUnitsModelFactory.attach($scope, rulesCatalogFactory);
      landUnitsLocationCostFactory.attach($scope, rulesCatalogFactory);
      landUnitsDisplayFactory.attach($scope);
      landUnitsFederationSummaryFactory.attach($scope);
      landUnitsEffectsFactory.attach($scope);
      landUnitsTurnSheetFactory.attach($scope, turnSheetFactory);
      landUnitsReplayFactory.attach($scope, $q, turnSheetFactory);
      landUnitsFederationFactory.attach($scope, turnSheetFactory);
      landUnitsHeadcountTrainFactory.attach($scope, turnSheetFactory);
      landUnitsBoardingFactory.attach($scope, turnSheetFactory);
      landUnitsBattalionOrdersFactory.attach($scope, $q);
      landUnitsAddBattalionFactory.attach($scope, turnSheetFactory);
      landUnitsExchangeMergeFactory.attach($scope, turnSheetFactory);
      unitRenameFactory.attach($scope, turnSheetFactory);
      landUnitsUiFactory.attach($scope);
      intelligenceBoardingFactory.attach($scope, turnSheetFactory);

      $scope.isModalMode = function () {
        return !!$scope.modalMode;
      };

      $scope.isMovementSelectionMode = function () {
        return $scope.movementSelection === "true";
      };

      $scope.isMovementBoardedOnly = function () {
        return $scope.movementBoardedOnly === "true";
      };

      $scope.movementSectionVisible = function (allRows, filteredRows) {
        if ($scope.isMovementSelectionMode()) {
          return !!(filteredRows && filteredRows.length);
        }

        return !!(allRows && allRows.length);
      };

      $scope.movementHasLoadedRows = function () {
        return (
          ($scope.filteredBrigadeRows && $scope.filteredBrigadeRows().length) ||
          ($scope.filteredCommanderRows &&
            $scope.filteredCommanderRows().length) ||
          ($scope.filteredSpyRows && $scope.filteredSpyRows().length) ||
          ($scope.filteredBaggageTrainRows &&
            $scope.filteredBaggageTrainRows().length)
        );
      };

      $scope.selectMovementUnit = function (unit, selectionType) {
        if (!unit || !$scope.isMovementSelectionMode()) {
          return;
        }

        if (
          (selectionType === "fed" || selectionType === "resetFed") &&
          (unit.fed == null || unit.fed === "")
        ) {
          return;
        }

        $scope.onMovementSelect({
          unit: unit,
          selectionType: selectionType,
        });
      };

      $scope.isMovementUnitSelected = function (unit) {
        if (!unit || !$scope.isMovementSelectionMode()) {
          return false;
        }

        if ($scope.selectedMovementType === "Fed") {
          return (
            unit.fed != null &&
            unit.fed !== "" &&
            unit.fed == $scope.selectedMovementItemNo
          );
        }

        return unit.id == $scope.selectedMovementItemNo;
      };

      $scope.federationHasMoved = function (unit) {
        if (!$scope.isMovementSelectionMode() || !$scope.isMovementFederationMoved) {
          return false;
        }

        return !!$scope.isMovementFederationMoved({ unit: unit });
      };

      $scope.movementFedButtonLabel = function (unit) {
        return $scope.federationHasMoved(unit) ? "Reset Fed" : "Move Fed";
      };

      $scope.selectMovementFed = function (unit) {
        $scope.selectMovementUnit(
          unit,
          $scope.federationHasMoved(unit) ? "resetFed" : "fed",
        );
      };

      $scope.hasMovementOrder = function (unit) {
        return (
          $scope.isMovementSelectionMode() &&
          !!$scope.isMovementUnitMoved({ unit: unit })
        );
      };

      $scope.isMovementUnitDisabledForMovement = function (unit) {
        return (
          $scope.isMovementSelectionMode() &&
          !!$scope.isMovementUnitDisabled({ unit: unit })
        );
      };

      function replayLandUnitRenames() {
        return $scope.replayUnitRenameOrders(function (itemNo) {
          return typeof $scope.getLandUnitById === "function"
            ? $scope.getLandUnitById(itemNo)
            : null;
        });
      }

      function buildMovementItemMpLookup(targetItemTypeName, targetItemType) {
        var movementItems =
          ($scope.masterData &&
            $scope.masterData.turnReport &&
            $scope.masterData.turnReport.movementItemList) ||
          [];
        var movementItemMpById = {};

        angular.forEach(movementItems, function (item) {
          if (!item) {
            return;
          }

          if (
            item.itemTypeName !== targetItemTypeName &&
            item.itemType !== targetItemType
          ) {
            return;
          }

          var itemNo =
            item.originalItemNo != null ? item.originalItemNo : item.itemNo;
          if (itemNo == null) {
            return;
          }

          movementItemMpById[itemNo] =
            item.originalMP != null ? item.originalMP : item.mp;
        });

        return movementItemMpById;
      }

      function applySpyMovementPoints() {
        var movementItemMpBySpyId = buildMovementItemMpLookup("Spy", 5);

        angular.forEach($scope.spyRows || [], function (spy) {
          spy.mp = Object.prototype.hasOwnProperty.call(
            movementItemMpBySpyId,
            spy.id,
          )
            ? movementItemMpBySpyId[spy.id]
            : null;
        });
      }

      function applyBaggageTrainMovementPoints() {
        var movementItemMpByBaggageTrainId = buildMovementItemMpLookup(
          "BaggageTrain",
          4,
        );

        angular.forEach($scope.baggageTrainRows || [], function (baggageTrain) {
          baggageTrain.mp = Object.prototype.hasOwnProperty.call(
            movementItemMpByBaggageTrainId,
            baggageTrain.id,
          )
            ? movementItemMpByBaggageTrainId[baggageTrain.id]
            : null;
        });
      }

      function refreshSpyBoardingState() {
        return turnSheetFactory.getTSBoarding($scope.masterData.turnId).then(
          function (rows) {
            $scope.replaySpyBoardingFromRows(rows || []);
          },
          function () {
            $scope.replaySpyBoardingFromRows([]);
          },
        );
      }

      function refreshExistingArmyData() {
        $scope.refreshBrigadeRows();
        $scope.refreshCommanderRows();
        $scope.refreshSpyRows();
        $scope.refreshBaggageTrainRows();
        applySpyMovementPoints();
        applyBaggageTrainMovementPoints();
        return $q
          .all([
            $scope.loadArmyListForHeadcountCosts(),
            typeof $scope.loadRefStatesForPoliticalSphere === "function"
              ? $scope.loadRefStatesForPoliticalSphere()
              : $q.when([]),
          ])
          .then($scope.replayBrigadeTurnOrders)
          .then(replayLandUnitRenames)
          .then(refreshSpyBoardingState)
          .then(function () {
            if (
              $scope.headcountModal &&
              $scope.headcountModal.isOpen &&
              typeof $scope.refreshHeadcountPreview === "function"
            ) {
              $scope.refreshHeadcountPreview();
            }
            if (
              $scope.trainModal &&
              $scope.trainModal.isOpen &&
              typeof $scope.refreshTrainPreview === "function"
            ) {
              $scope.refreshTrainPreview();
            }
          });
      }

      $scope.initExistingArmy = function (forceReload) {
        var currentMasterData = $scope.masterData;
        var currentTurnId = currentMasterData && currentMasterData.turnId;

        if (!currentMasterData || !currentTurnId || currentTurnId === "Unknown") {
          $scope.brigadeRows = [];
          $scope.federationSummaryRows = [];
          $scope.federationSummaryPairRows = [];
          $scope.commanderRows = [];
          $scope.spyRows = [];
          $scope.baggageTrainRows = [];
          loadedTurnId = null;
          return $q.when();
        }

        if (!forceReload && loadedTurnId === currentTurnId) {
          return $q.when();
        }

        if (
          !$scope.isMovementSelectionMode() &&
          currentMasterData.turnReport &&
          currentMasterData.turnReport.brigades
        ) {
          loadedTurnId = currentTurnId;
          return refreshExistingArmyData();
        }

        $scope.isLoading = true;
        $scope.loadError = null;

        return turnDataLoaderService
          .loadTR(currentMasterData, currentTurnId)
          .then(
            function () {
              loadedTurnId = currentTurnId;
              return refreshExistingArmyData();
            },
            function (error) {
              $scope.loadError =
                error && error.data ? error.data : "Unable to load turn report.";
              $scope.brigadeRows = [];
              $scope.federationSummaryRows = [];
              $scope.federationSummaryPairRows = [];
              $scope.commanderRows = [];
              $scope.spyRows = [];
              $scope.baggageTrainRows = [];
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
          if (!newTurnId || newTurnId === oldTurnId) {
            return;
          }

          $scope.initExistingArmy(true);
        },
      );

      $scope.$watch(
        function () {
          return $scope.masterData && $scope.masterData.turnReport;
        },
        function (newTurnReport, oldTurnReport) {
          if (!newTurnReport || newTurnReport === oldTurnReport) {
            return;
          }

          loadedTurnId = $scope.masterData.turnId;
          refreshExistingArmyData();
        },
      );

      $scope.$watch(
        function () {
          var turnReport = $scope.masterData && $scope.masterData.turnReport;
          if (!turnReport) {
            return "";
          }

          return [
            (turnReport.brigades || []).length,
            (turnReport.commanders || []).length,
            (turnReport.spies || []).length,
            (turnReport.baggageTrains || []).length,
          ].join("|");
        },
        function (newRowCounts, oldRowCounts) {
          if (!newRowCounts || newRowCounts === oldRowCounts) {
            return;
          }

          loadedTurnId = $scope.masterData.turnId;
          refreshExistingArmyData();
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
          if (!$scope.isMovementSelectionMode()) {
            return;
          }

          $scope.positionFilter = $scope.pickerPositionFilter || null;
          $scope.selectedSphere = $scope.pickerSphereFilter || "All";
          $scope.refreshCommanderPairRows();
          $scope.refreshFederationSummaryPairRows();
        },
      );

      $scope.$watch(
        "replayWarnings",
        function (warnings) {
          if ($scope.masterData) {
            $scope.masterData.movementReplayWarnings = warnings || [];
          }
        },
        true,
      );

      $scope.initExistingArmy(false);
    },
  };
});
