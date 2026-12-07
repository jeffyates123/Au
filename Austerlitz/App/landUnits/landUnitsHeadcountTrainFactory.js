"use strict";

austerlitzModule.factory(
  "landUnitsHeadcountTrainFactory",
  function ($q) {
    function toInt(value, fallback) {
      var parsed = parseInt(value, 10);
      return isNaN(parsed) ? fallback || 0 : parsed;
    }

    return {
      attach: function ($scope, turnSheetFactory) {
        $scope.refreshSetUpCostRowsFromTurnSheets = function () {
          if (!$scope.masterData || !$scope.masterData.turnId) {
            return $q.when(null);
          }

          var turnId = $scope.masterData.turnId;
          return $q
            .all([
              turnSheetFactory
                .getTSIncreaseHeadcount(turnId)
                .then(function (rows) {
                  $scope.tsIncreaseHeadcountList = rows || [];
                }),
              turnSheetFactory
                .getTSIncreaseBrigadeXP(turnId)
                .then(function (rows) {
                  $scope.tsIncreaseBrigadeXpList = rows || [];
                }),
              turnSheetFactory.getTSTransferGoods(turnId).then(function (rows) {
                if (typeof $scope.normalizeTransferGoodsRows === "function") {
                  $scope.tsTransferGoodsList =
                    $scope.normalizeTransferGoodsRows(rows);
                } else {
                  $scope.tsTransferGoodsList = rows || [];
                }
                if (
                  typeof $scope.loadManagedTransferGoodsRowsFromStorage ===
                  "function"
                ) {
                  $scope.loadManagedTransferGoodsRowsFromStorage();
                }
              }),
            ])
            .then(function () {
              if (
                typeof $scope.recalculateTransferGoodsForSetUpBrigades ===
                "function"
              ) {
                $scope.recalculateTransferGoodsForSetUpBrigades();
              }
            });
        };

        $scope.persistHeadcountOrder = function (
          brigade,
          scope,
          targetHeadcount,
        ) {
          var brigadeOrFederation = $scope.getTurnSheetBrigadeOrFederationValue(
            brigade,
            scope,
          );
          if (brigadeOrFederation == null) {
            return $q.when(null);
          }

          return turnSheetFactory
            .getTSIncreaseHeadcount($scope.masterData.turnId)
            .then(function (rows) {
              rows = rows || [];
              var targetRow =
                $scope.findMatchingBrigadeOrFederationRow(
                  rows,
                  brigadeOrFederation,
                ) ||
                $scope.findNextEmptyTurnSheetRowWithinLimit(
                  rows,
                  ["brigadeOrFederation", "increaseAmount"],
                  12,
                );

              if (!targetRow) {
                alert("No empty TS_05 row is available.");
                return null;
              }

              targetRow.turnId = $scope.masterData.turnId;
              targetRow.brigadeOrFederation = brigadeOrFederation;
              targetRow.increaseAmount = targetHeadcount;
              $scope.tsIncreaseHeadcountList = rows;

              return turnSheetFactory
                .postTSRecords(rows, "IncreaseHeadcount")
                .then(function (savedRows) {
                  $scope.tsIncreaseHeadcountList = savedRows || rows;
                  if (
                    typeof $scope.recalculateTransferGoodsForSetUpBrigades ===
                    "function"
                  ) {
                    $scope.recalculateTransferGoodsForSetUpBrigades();
                  }
                }, $scope.showTurnSheetOrderError);
            }, $scope.showTurnSheetOrderError);
        };

        $scope.clearHeadcountOrder = function (brigade, scope) {
          var brigadeOrFederation = $scope.getTurnSheetBrigadeOrFederationValue(
            brigade,
            scope,
          );
          if (brigadeOrFederation == null) {
            return $q.when(null);
          }

          return turnSheetFactory
            .getTSIncreaseHeadcount($scope.masterData.turnId)
            .then(function (rows) {
              rows = rows || [];
              var targetRow = $scope.findMatchingBrigadeOrFederationRow(
                rows,
                brigadeOrFederation,
              );
              if (!targetRow) {
                return null;
              }

              targetRow.turnId = $scope.masterData.turnId;
              targetRow.brigadeOrFederation = null;
              targetRow.increaseAmount = null;
              $scope.tsIncreaseHeadcountList = rows;

              return turnSheetFactory
                .postTSRecords(rows, "IncreaseHeadcount")
                .then(function (savedRows) {
                  $scope.tsIncreaseHeadcountList = savedRows || rows;
                  if (
                    typeof $scope.recalculateTransferGoodsForSetUpBrigades ===
                    "function"
                  ) {
                    $scope.recalculateTransferGoodsForSetUpBrigades();
                  }
                }, $scope.showTurnSheetOrderError);
            }, $scope.showTurnSheetOrderError);
        };

        $scope.persistTrainOrder = function (brigade, scope) {
          var brigadeOrFederation = $scope.getTurnSheetBrigadeOrFederationValue(
            brigade,
            scope,
          );
          if (brigadeOrFederation == null) {
            return $q.when(null);
          }

          return turnSheetFactory
            .getTSIncreaseBrigadeXP($scope.masterData.turnId)
            .then(function (rows) {
              rows = rows || [];
              var targetRow =
                $scope.findMatchingBrigadeOrFederationRow(
                  rows,
                  brigadeOrFederation,
                ) ||
                $scope.findNextEmptyTurnSheetRowWithinLimit(
                  rows,
                  ["brigadeOrFederation"],
                  16,
                );

              if (!targetRow) {
                alert("No empty TS_06 row is available.");
                return null;
              }

              targetRow.turnId = $scope.masterData.turnId;
              targetRow.brigadeOrFederation = brigadeOrFederation;
              $scope.tsIncreaseBrigadeXpList = rows;

              return turnSheetFactory
                .postTSRecords(rows, "IncreaseBrigadeXP")
                .then(function (savedRows) {
                  $scope.tsIncreaseBrigadeXpList = savedRows || rows;
                  if (
                    typeof $scope.recalculateTransferGoodsForSetUpBrigades ===
                    "function"
                  ) {
                    $scope.recalculateTransferGoodsForSetUpBrigades();
                  }
                }, $scope.showTurnSheetOrderError);
            }, $scope.showTurnSheetOrderError);
        };

        $scope.clearTrainOrder = function (
          brigade,
          scope,
          sourceBrigadeOrFederation,
          affectedBrigades,
        ) {
          var brigadeOrFederation =
            sourceBrigadeOrFederation != null
              ? toInt(sourceBrigadeOrFederation, null)
              : $scope.getTurnSheetBrigadeOrFederationValue(brigade, scope);
          if (brigadeOrFederation == null) {
            return $q.when(null);
          }

          return turnSheetFactory
            .getTSIncreaseBrigadeXP($scope.masterData.turnId)
            .then(function (rows) {
              rows = rows || [];
              var clearTargets = {};
              clearTargets[brigadeOrFederation] = true;

              // Federation clear should also remove any stale brigade-scoped TS06
              // rows that may exist for members in that federation.
              if (scope === "federation") {
                (affectedBrigades || []).forEach(function (rowBrigade) {
                  var brigadeId = toInt(rowBrigade && rowBrigade.id, 0);
                  if (brigadeId > 0) {
                    clearTargets[brigadeId] = true;
                  }
                });
              }

              var changed = false;
              (rows || []).forEach(function (row) {
                var rowKey = toInt(
                  row && row.brigadeOrFederation,
                  null,
                );
                if (rowKey == null || !clearTargets[rowKey]) {
                  return;
                }

                row.turnId = $scope.masterData.turnId;
                row.brigadeOrFederation = null;
                changed = true;
              });

              if (!changed) {
                return null;
              }

              $scope.tsIncreaseBrigadeXpList = rows;
              return turnSheetFactory
                .postTSRecords(rows, "IncreaseBrigadeXP")
                .then(function (savedRows) {
                  $scope.tsIncreaseBrigadeXpList = savedRows || rows;
                  if (
                    typeof $scope.recalculateTransferGoodsForSetUpBrigades ===
                    "function"
                  ) {
                    $scope.recalculateTransferGoodsForSetUpBrigades();
                  }
                }, $scope.showTurnSheetOrderError);
            }, $scope.showTurnSheetOrderError);
        };

        $scope.openHeadcountModal = function (brigade) {
          if (!brigade) {
            return;
          }

          if ($scope.brigadeHasLockedBattalion(brigade)) {
            $scope.alertLockedTurnOrder("Increase headcount", brigade);
            return;
          }

          if (!$scope.isBrigadeAtBarracks(brigade)) {
            alert(
              "Headcount can only be increased when the brigade is at one of your barracks.",
            );
            return;
          }

          $scope.headcountModal.isOpen = true;
          $scope.headcountModal.brigade = brigade;
          $scope.headcountModal.targetHeadcount = brigade.headcountPlan
            ? brigade.headcountPlan.increaseBy
            : 800;
          $scope.headcountModal.scope = brigade.headcountPlan
            ? brigade.headcountPlan.scope
            : "brigade";

          if (
            $scope.headcountModal.scope === "federation" &&
            !$scope.canApplyFederationScope(brigade)
          ) {
            $scope.headcountModal.scope = "brigade";
          }

          $scope.refreshHeadcountPreview();
        };

        $scope.closeHeadcountModal = function () {
          $scope.headcountModal.isOpen = false;
          $scope.headcountModal.brigade = null;
          $scope.headcountModal.preview =
            $scope.calculateEmptyHeadcountPreview();
        };

        $scope.onHeadcountScopeChanged = function () {
          if (
            $scope.headcountModal.scope === "federation" &&
            !$scope.canApplyFederationScope($scope.headcountModal.brigade)
          ) {
            $scope.headcountModal.scope = "brigade";
          }
          $scope.refreshHeadcountPreview();
        };

        $scope.refreshHeadcountPreview = function () {
          var brigade = $scope.headcountModal.brigade;
          if (!brigade) {
            $scope.headcountModal.preview =
              $scope.calculateEmptyHeadcountPreview();
            return;
          }

          var targetHeadcount = $scope.normalizeTargetHeadcount(
            $scope.headcountModal.targetHeadcount,
          );
          var affectedBrigades = $scope.getHeadcountAffectedBrigades(
            brigade,
            $scope.headcountModal.scope,
          );
          $scope.headcountModal.preview = $scope.calculateHeadcountPreview(
            affectedBrigades,
            targetHeadcount,
          );
        };

        $scope.applyHeadcountPlan = function () {
          var brigade = $scope.headcountModal.brigade;
          if (!brigade) {
            return;
          }

          var targetHeadcount = $scope.normalizeTargetHeadcount(
            $scope.headcountModal.targetHeadcount,
          );
          var scope =
            $scope.headcountModal.scope === "federation" &&
            $scope.canApplyFederationScope(brigade)
              ? "federation"
              : "brigade";
          var affectedBrigades = $scope.getHeadcountAffectedBrigades(
            brigade,
            scope,
          );
          if (
            $scope.hasAnyLockedBrigade(affectedBrigades, "Increase headcount")
          ) {
            return;
          }

          angular.forEach(affectedBrigades, function (affectedBrigade) {
            $scope.applyHeadcountPlanToBrigade(
              affectedBrigade,
              targetHeadcount,
              scope,
              brigade.id,
            );
          });

          $scope
            .persistHeadcountOrder(brigade, scope, targetHeadcount)
            .then(function () {
              return $scope.refreshSetUpCostRowsFromTurnSheets();
            }, $scope.showTurnSheetOrderError);
          $scope.closeHeadcountModal();
        };

        $scope.clearHeadcountPlan = function () {
          var brigade = $scope.headcountModal.brigade;
          if (!brigade) {
            return;
          }

          var scope =
            $scope.headcountModal.scope === "federation" &&
            $scope.canApplyFederationScope(brigade)
              ? "federation"
              : "brigade";
          var affectedBrigades = $scope.getHeadcountAffectedBrigades(
            brigade,
            scope,
          );
          angular.forEach(
            affectedBrigades,
            $scope.clearHeadcountPlanFromBrigade,
          );

          $scope
            .clearHeadcountOrder(brigade, scope)
            .then(function () {
              return $scope.refreshSetUpCostRowsFromTurnSheets();
            }, $scope.showTurnSheetOrderError);
          $scope.closeHeadcountModal();
        };

        $scope.openTrainModal = function (brigade) {
          if (!brigade) {
            return;
          }

          if ($scope.brigadeHasLockedBattalion(brigade)) {
            $scope.alertLockedTurnOrder("Training", brigade);
            return;
          }

          if (!$scope.isBrigadeAtBarracks(brigade)) {
            alert(
              "Training can only be done when the brigade is at one of your barracks.",
            );
            return;
          }

          $scope.trainModal.isOpen = true;
          $scope.trainModal.brigade = brigade;
          $scope.trainModal.scope = brigade.trainPlan
            ? brigade.trainPlan.scope
            : "brigade";

          if (
            $scope.trainModal.scope === "federation" &&
            !$scope.canApplyFederationScope(brigade)
          ) {
            $scope.trainModal.scope = "brigade";
          }

          $scope.refreshTrainPreview();
        };

        $scope.closeTrainModal = function () {
          $scope.trainModal.isOpen = false;
          $scope.trainModal.brigade = null;
          $scope.trainModal.preview = $scope.calculateEmptyTrainPreview();
        };

        $scope.onTrainScopeChanged = function () {
          if (
            $scope.trainModal.scope === "federation" &&
            !$scope.canApplyFederationScope($scope.trainModal.brigade)
          ) {
            $scope.trainModal.scope = "brigade";
          }
          $scope.refreshTrainPreview();
        };

        $scope.refreshTrainPreview = function () {
          var brigade = $scope.trainModal.brigade;
          if (!brigade) {
            $scope.trainModal.preview = $scope.calculateEmptyTrainPreview();
            return;
          }

          var affectedBrigades = $scope.getHeadcountAffectedBrigades(
            brigade,
            $scope.trainModal.scope,
          );
          $scope.trainModal.preview =
            $scope.calculateTrainPreview(affectedBrigades);
        };

        $scope.applyTrainPlan = function () {
          var brigade = $scope.trainModal.brigade;
          if (!brigade) {
            return;
          }

          var scope =
            $scope.trainModal.scope === "federation" &&
            $scope.canApplyFederationScope(brigade)
              ? "federation"
              : "brigade";
          var affectedBrigades = $scope.getHeadcountAffectedBrigades(
            brigade,
            scope,
          );
          var sourceBrigadeOrFederation =
            $scope.getTurnSheetBrigadeOrFederationValue(brigade, scope);
          if ($scope.hasAnyLockedBrigade(affectedBrigades, "Training")) {
            return;
          }

          angular.forEach(affectedBrigades, function (affectedBrigade) {
            $scope.applyTrainPlanToBrigade(
              affectedBrigade,
              scope,
              sourceBrigadeOrFederation,
            );
          });

          $scope
            .persistTrainOrder(brigade, scope)
            .then(function () {
              return $scope.refreshSetUpCostRowsFromTurnSheets();
            }, $scope.showTurnSheetOrderError);
          $scope.closeTrainModal();
        };

        $scope.clearTrainPlan = function () {
          var brigade = $scope.trainModal.brigade;
          if (!brigade) {
            return;
          }

          // Clear against the currently active saved plan (if present), not the
          // current modal toggle state, so replayed federation orders are reliably removed.
          var activePlan = brigade.trainPlan || null;
          var scope = activePlan
            ? activePlan.scope
            : $scope.trainModal.scope === "federation" &&
                $scope.canApplyFederationScope(brigade)
              ? "federation"
              : "brigade";
          var sourceBrigadeOrFederation = activePlan
            ? toInt(activePlan.sourceBrigadeId, null)
            : $scope.getTurnSheetBrigadeOrFederationValue(brigade, scope);
          var affectedBrigades = [];
          if (activePlan && sourceBrigadeOrFederation != null) {
            affectedBrigades = ($scope.brigadeRows || []).filter(function (
              row,
            ) {
              return (
                row &&
                row.trainPlan &&
                toInt(row.trainPlan.sourceBrigadeId, null) ===
                  sourceBrigadeOrFederation
              );
            });
          }
          if (!affectedBrigades.length) {
            affectedBrigades = $scope.getHeadcountAffectedBrigades(brigade, scope);
          }
          angular.forEach(affectedBrigades, $scope.clearTrainPlanFromBrigade);

          $scope
            .clearTrainOrder(
              brigade,
              scope,
              sourceBrigadeOrFederation,
              affectedBrigades,
            )
            .then(function () {
              return $scope.refreshSetUpCostRowsFromTurnSheets();
            }, $scope.showTurnSheetOrderError);
          $scope.closeTrainModal();
        };
      },
    };
  },
);
