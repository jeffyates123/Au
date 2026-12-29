"use strict";

austerlitzModule.controller(
  "intelligenceProductionNeedsController",
  function (
    $scope,
    $q,
    masterData,
    turnDataLoaderService,
    rulesCatalogFactory,
    intelligenceProductionNeedsFactory,
  ) {
    $scope.masterData = masterData;
    $scope.productionNeedsRows = [];
    $scope.isProductionNeedsLoading = false;
    $scope.productionNeedsLoadError = null;

    function ensureTurnReportLoaded() {
      var hasMapCoordinates =
        masterData &&
        masterData.turnReport &&
        (
          (masterData.turnReport.mapCoordinates && masterData.turnReport.mapCoordinates.length) ||
          (masterData.turnReport.MapCoordinates && masterData.turnReport.MapCoordinates.length)
        );
      return hasMapCoordinates
        ? $q.when(masterData.turnReport)
        : turnDataLoaderService.loadTR(masterData, masterData.turnId);
    }

    $scope.initProductionNeeds = function () {
      if (!masterData || !masterData.turnId || masterData.turnId === "Unknown") {
        $scope.productionNeedsRows = [];
        $scope.productionNeedsLoadError = "Select a turn to view production needs.";
        return;
      }

      $scope.isProductionNeedsLoading = true;
      $scope.productionNeedsLoadError = null;
      $q
        .all([ensureTurnReportLoaded(), rulesCatalogFactory.getRefProductionSites()])
        .then(function (results) {
          $scope.productionNeedsRows = intelligenceProductionNeedsFactory.analyse(
            results[0] || {},
            results[1] || [],
            masterData.selectedMonthYear || masterData.turnId,
          );
        })
        .catch(function (error) {
          $scope.productionNeedsRows = [];
          $scope.productionNeedsLoadError = (error && error.data) || "Unable to load production needs.";
        })
        .finally(function () {
          $scope.isProductionNeedsLoading = false;
        });
    };
  },
);
