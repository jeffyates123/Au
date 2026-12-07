"use strict";

austerlitzModule.factory("landUnitsLocationCostFactory", function (boardingSharedFactory) {
  return {
    attach: function ($scope, rulesCatalogFactory) {
      var refStatesLoadPromise = null;

      $scope.getTurnStateCode = function () {
        if ($scope.masterData && $scope.masterData.selectedState) {
          return $scope.masterData.selectedState;
        }

        if (
          $scope.masterData &&
          $scope.masterData.turnId &&
          $scope.masterData.turnId.length >= 4
        ) {
          return $scope.masterData.turnId.substr(3, 1);
        }

        return null;
      };

      $scope.normalizeStateCode = function (value) {
        var text = (value || "").toString().trim().toUpperCase();
        return text ? text.substr(0, 1) : "";
      };

      $scope.normalizePoliticalSphereToken = function (value) {
        var text = (value || "").toString().trim();
        return text ? text.toUpperCase() : "";
      };

      $scope.buildRefStatesByCode = function (stateList) {
        var byCode = {};
        angular.forEach(stateList || [], function (state) {
          if (!state) return;
          var code = $scope.normalizeStateCode(state.State || state.state);
          if (!code) return;
          byCode[code] = state;
        });
        return byCode;
      };

      $scope.setRefStatesForPoliticalSphere = function (stateList) {
        $scope.refStatesList = stateList || [];
        $scope.refStatesByCode = $scope.buildRefStatesByCode(
          $scope.refStatesList,
        );
      };

      $scope.loadRefStatesForPoliticalSphere = function () {
        if (refStatesLoadPromise) return refStatesLoadPromise;
        refStatesLoadPromise = rulesCatalogFactory.getRefStates().then(
          function (stateList) {
            $scope.setRefStatesForPoliticalSphere(stateList || []);
            return $scope.refStatesList;
          },
          function () {
            $scope.setRefStatesForPoliticalSphere([]);
            return [];
          },
        );
        return refStatesLoadPromise;
      };

      $scope.getPoliticalSphereTokenSetForState = function (stateCode) {
        var homeState = $scope.normalizeStateCode(stateCode);
        if (!homeState) return {};
        var stateRow = ($scope.refStatesByCode || {})[homeState];
        if (!stateRow) return {};

        var rawSphere =
          stateRow.PoliticalSphere != null
            ? stateRow.PoliticalSphere
            : stateRow.politicalSphere;
        var text = rawSphere == null ? "" : rawSphere.toString().trim();
        if (!text || text.toLowerCase() === "none") return {};

        var tokenSet = {};
        angular.forEach(text.split(","), function (token) {
          var normalized = $scope.normalizePoliticalSphereToken(token);
          if (!normalized) return;
          tokenSet[normalized] = true;
        });
        return tokenSet;
      };

      $scope.getEuropeLocationCostRule = function (mapCoord, loadedStateCode) {
        var homeState = $scope.normalizeStateCode(loadedStateCode);
        if (!homeState || !mapCoord) {
          return {
            code: "",
            tooltip: "",
            moneyMultiplier: 1,
            isForeignEuropeOutsideSphere: false,
          };
        }

        var regionState = $scope.normalizeStateCode(mapCoord.state);
        var ownerCode = $scope.normalizePoliticalSphereToken(mapCoord.owner);
        if (regionState === homeState && ownerCode === homeState) {
          return {
            code: "H",
            tooltip: "H - 1x cost as brigade resides in European Home region.",
            moneyMultiplier: 1,
            isForeignEuropeOutsideSphere: false,
          };
        }

        var politicalSphereTokens =
          $scope.getPoliticalSphereTokenSetForState(homeState);

        if (regionState === homeState && politicalSphereTokens[ownerCode]) {
          return {
            code: "P",
            tooltip:
              "P - 1.5x cost as brigade resides in European Political sphere.",
            moneyMultiplier: 1.5,
            isForeignEuropeOutsideSphere: false,
          };
        }

        if (homeState != regionState) {
          return {
            code: "",
            tooltip: "",
            moneyMultiplier: 1,
            isForeignEuropeOutsideSphere: false,
          };
        }

        return {
          code: "O",
          tooltip:
            "O - 3x cost as brigade resides in European Outside region (not home or political sphere).",
          moneyMultiplier: 3,
          isForeignEuropeOutsideSphere: true,
        };
      };

      $scope.getMapCoordinateAt = function (x, y) {
        var px = parseInt(x, 10);
        var py = parseInt(y, 10);
        if (isNaN(px) || isNaN(py)) {
          return null;
        }

        var mapRows =
          ($scope.masterData &&
            $scope.masterData.turnReport &&
            $scope.masterData.turnReport.mapCoordinates) ||
          [];
        if (!mapRows[py] || !mapRows[py][px]) {
          return null;
        }
        return mapRows[py][px];
      };

      $scope.getLocationCostBadgeForBrigade = function (brigade) {
        if (!brigade || !brigade.source) {
          return { code: "", tooltip: "" };
        }

        var sphere = $scope.getBrigadeSphere(brigade);
        if (sphere === "Caribbean") {
          return {
            code: "C",
            tooltip: "C - 1x cost as brigade resides in Caribbean region.",
          };
        }
        if (sphere === "India") {
          return {
            code: "I",
            tooltip: "I - 1x cost as brigade resides in India region.",
          };
        }
        if (sphere !== "Europe") {
          return { code: "", tooltip: "" };
        }

        var mapCoord = $scope.getMapCoordinateAt(
          brigade.source.x_OrState,
          brigade.source.y_OrFleet,
        );
        var rule = $scope.getEuropeLocationCostRule(
          mapCoord,
          $scope.getTurnStateCode(),
        );
        return { code: rule.code, tooltip: rule.tooltip };
      };

      $scope.getExistingArmyLocationBadge = function (brigade) {
        return $scope.getLocationCostBadgeForBrigade(brigade);
      };

      $scope.getSphereFromCoordinates = function (x, y) {
        return boardingSharedFactory.getSphereFromCoordinates(x, y);
      };

      $scope.getBrigadeSphere = function (brigade) {
        if (!brigade || !brigade.source) {
          return "Unknown";
        }

        return $scope.getSphereFromCoordinates(
          brigade.source.x_OrState,
          brigade.source.y_OrFleet,
        );
      };

      function getCommanderTransportNo(commander) {
        var boardingFleetNo = parseInt(commander && commander.boardingFleetNo, 10);
        if (!isNaN(boardingFleetNo) && boardingFleetNo > 0) {
          return boardingFleetNo;
        }

        var reportBoarded = parseInt(
          commander && commander.source && commander.source.boarded,
          10,
        );
        return !isNaN(reportBoarded) && reportBoarded > 0 ? reportBoarded : null;
      }

      function findCommanderShip(commander) {
        var transportNo = getCommanderTransportNo(commander);
        if (transportNo == null) {
          return null;
        }

        var turnReport =
          ($scope.masterData && $scope.masterData.turnReport) || {};
        var ships = boardingSharedFactory.collectTurnReportShips(turnReport);
        for (var i = 0; i < ships.length; i++) {
          if (parseInt(ships[i] && ships[i].itemNo, 10) === transportNo) {
            return ships[i];
          }
        }

        return null;
      }

      $scope.getCommanderPosition = function (commander) {
        var ship = findCommanderShip(commander);
        if (ship) {
          var shipX = parseInt(ship.x, 10);
          var shipY = parseInt(ship.y, 10);
          if (!isNaN(shipX) && !isNaN(shipY) && shipX > 0 && shipY > 0) {
            return shipX + "/" + shipY;
          }
        }

        return commander && commander.position ? commander.position : "";
      };

      $scope.getCommanderSphere = function (commander) {
        if (!commander || !commander.source) {
          return "Unknown";
        }

        var ship = findCommanderShip(commander);
        if (ship) {
          return $scope.getSphereFromCoordinates(ship.x, ship.y);
        }

        if (getCommanderTransportNo(commander) != null) {
          return "Unknown";
        }

        return $scope.getSphereFromCoordinates(
          commander.source.x,
          commander.source.y,
        );
      };

      $scope.getLandUnitSphere = function (unit) {
        if (unit && unit.kind === "commander") {
          return $scope.getCommanderSphere(unit);
        }

        return $scope.getBrigadeSphere(unit);
      };

      function positiveTransportNo(value) {
        var parsed = parseInt(value, 10);
        return !isNaN(parsed) && parsed > 0 ? parsed : null;
      }

      function readShipNumber(ship, fieldName, altFieldName) {
        if (!ship) {
          return null;
        }
        return positiveTransportNo(
          ship[fieldName] != null ? ship[fieldName] : ship[altFieldName],
        );
      }

      function readShipCoordinate(ship) {
        var x = parseInt(ship && (ship.x != null ? ship.x : ship.X), 10);
        var y = parseInt(ship && (ship.y != null ? ship.y : ship.Y), 10);
        if (isNaN(x) || isNaN(y) || x <= 0 || y <= 0) {
          return null;
        }
        return { x: x, y: y };
      }

      $scope.getLoadedTransportNo = function (unit) {
        if (!unit) {
          return null;
        }

        var fromOrder = positiveTransportNo(unit.boardingFleetNo);
        if (fromOrder != null) {
          return fromOrder;
        }

        if (unit.kind === "spy") {
          return positiveTransportNo(unit.reportBoarded);
        }

        if (unit.kind === "commander") {
          return getCommanderTransportNo(unit);
        }

        return unit.source
          ? boardingSharedFactory.getReportBoardedFleetNo(unit.source)
          : null;
      };

      $scope.getLoadedTransportPlacement = function (unit) {
        var transportNo = $scope.getLoadedTransportNo(unit);
        if (transportNo == null) {
          return null;
        }

        var turnReport =
          ($scope.masterData && $scope.masterData.turnReport) || {};
        var ships = boardingSharedFactory.collectTurnReportShips(turnReport);
        var matchedShip = null;
        var fleetCoordinates = [];

        for (var i = 0; i < ships.length; i++) {
          var ship = ships[i];
          var coordinate = readShipCoordinate(ship);
          if (
            readShipNumber(ship, "itemNo", "ItemNo") === transportNo ||
            readShipNumber(ship, "id", "Id") === transportNo
          ) {
            matchedShip = ship;
          }
          var shipFleetNo =
            readShipNumber(ship, "fleetNo", "FleetNo") ||
            readShipNumber(ship, "fleet", "Fleet");
          if (coordinate && shipFleetNo === transportNo) {
            fleetCoordinates.push(coordinate);
          }
        }

        if (matchedShip) {
          var shipCoordinate = readShipCoordinate(matchedShip);
          var shipName = (matchedShip.name || matchedShip.Name || "")
            .toString()
            .trim();
          return {
            transportNo: transportNo,
            isFleet: false,
            label: shipName || String(transportNo),
            coordinates: shipCoordinate ? [shipCoordinate] : [],
          };
        }

        if (transportNo >= 11 && transportNo <= 30) {
          return {
            transportNo: transportNo,
            isFleet: true,
            label: "Flt " + transportNo,
            coordinates: fleetCoordinates,
          };
        }

        return {
          transportNo: transportNo,
          isFleet: false,
          label: String(transportNo),
          coordinates: [],
        };
      };

      $scope.getMovementTablePosition = function (unit) {
        var placement = $scope.getLoadedTransportPlacement(unit);
        if (placement) {
          return placement.label;
        }

        if (unit && unit.kind === "commander") {
          return $scope.getCommanderPosition(unit) || unit.position || "-";
        }

        return (unit && unit.position) || "-";
      };

      $scope.getMovementTablePositionTitle = function (unit) {
        var placement = $scope.getLoadedTransportPlacement(unit);
        if (placement) {
          return placement.isFleet
            ? "Loaded on fleet " + placement.transportNo
            : "Loaded on ship " + placement.label;
        }

        if ($scope.isMovementSelectionMode && $scope.isMovementSelectionMode()) {
          return $scope.getMovementTablePosition(unit);
        }

        return "Double-click to toggle between this X/Y and this sphere";
      };

      $scope.loadedTransportMatchesPicker = function (placement) {
        if (!placement || !placement.coordinates.length) {
          return false;
        }

        if ($scope.positionFilter) {
          var parts = $scope.positionFilter.toString().trim().split("/");
          var filterX = parseInt(parts[0], 10);
          var filterY = parseInt(parts[1], 10);
          if (isNaN(filterX) || isNaN(filterY)) {
            return false;
          }

          for (var i = 0; i < placement.coordinates.length; i++) {
            if (
              placement.coordinates[i].x === filterX &&
              placement.coordinates[i].y === filterY
            ) {
              return true;
            }
          }
          return false;
        }

        if (!$scope.selectedSphere || $scope.selectedSphere === "All") {
          return true;
        }

        for (var c = 0; c < placement.coordinates.length; c++) {
          if (
            $scope.getSphereFromCoordinates(
              placement.coordinates[c].x,
              placement.coordinates[c].y,
            ) === $scope.selectedSphere
          ) {
            return true;
          }
        }

        return false;
      };

      $scope.isVisibleOnMovementMap = function (unit, getSphere) {
        var placement = $scope.getLoadedTransportPlacement(unit);
        if (
          $scope.isMovementBoardedOnly &&
          $scope.isMovementBoardedOnly()
        ) {
          return !!(placement && $scope.loadedTransportMatchesPicker(placement));
        }

        if (placement) {
          return $scope.loadedTransportMatchesPicker(placement);
        }

        if (!$scope.selectedSphere || $scope.selectedSphere === "All") {
          return $scope.matchesPositionFilter(unit);
        }

        return (
          getSphere(unit) === $scope.selectedSphere &&
          $scope.matchesPositionFilter(unit)
        );
      };
    },
  };
});
