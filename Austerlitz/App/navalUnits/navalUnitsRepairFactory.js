"use strict";

austerlitzModule.factory(
  "navalUnitsRepairFactory",
  function (navyFleetValidationFactory, stateColorFactory) {
  var TS09_MAX_ROWS = 6;
  var REPAIR_FLEET_MIN = 11;
  var REPAIR_FLEET_MAX = 59;

  function isRepairFleetNo(value) {
    var n = navyFleetValidationFactory.toInt(value);
    return n != null && n >= REPAIR_FLEET_MIN && n <= REPAIR_FLEET_MAX;
  }

  function repairGoods(buildQty, condition) {
    var qty = parseInt(buildQty, 10);
    var cond = parseInt(condition, 10);
    if (isNaN(qty) || qty <= 0 || isNaN(cond) || cond >= 100) return 0;
    return Math.round((qty * (100 - cond)) / 500);
  }

  function marineRepairCount(ship, refShip) {
    var needed = parseInt(refShip && refShip.citizens, 10);
    if (isNaN(needed) || needed < 0) needed = 0;
    if (!ship || ship.marines == null || ship.marines === "") {
      return repairGoods(needed, ship && ship.conditionRaw);
    }
    var aboard = parseInt(ship.marines, 10);
    if (isNaN(aboard) || aboard < 0) aboard = 0;
    return Math.max(0, needed - aboard);
  }

  function costForShip(ship, refShip) {
    refShip = refShip || {};
    return {
      wood: repairGoods(refShip.wood, ship.conditionRaw),
      ecPts: repairGoods(refShip.ecPts, ship.conditionRaw),
      textiles: repairGoods(refShip.textiles, ship.conditionRaw),
      louisdore: repairGoods(refShip.cost, ship.conditionRaw),
      citizens: marineRepairCount(ship, refShip),
    };
  }

  function damagedShipsForItem(itemNo, ships, isAtShipyard) {
    var parsed = navyFleetValidationFactory.toInt(itemNo);
    var matched = [];
    var i;
    var fleetOrder = isRepairFleetNo(parsed);
    if (fleetOrder) {
      for (i = 0; i < ships.length; i++) {
        if (parseInt(ships[i].fleet, 10) === parsed) matched.push(ships[i]);
      }
      if (
        matched.length &&
        typeof isAtShipyard === "function" &&
        !isAtShipyard(matched[0])
      ) {
        return [];
      }
    } else {
      for (i = 0; i < ships.length; i++) {
        if (parseInt(ships[i].id, 10) === parsed) {
          matched.push(ships[i]);
          break;
        }
      }
    }

    var damaged = [];
    for (i = 0; i < matched.length; i++) {
      var condition = parseInt(matched[i].conditionRaw, 10);
      if (isNaN(condition) || condition >= 100) continue;
      damaged.push(matched[i]);
    }
    return damaged;
  }

  return {
    costRepairOrders: function (itemNos, ships, getRefShip, isAtShipyard) {
      var lines = [];
      ships = ships || [];
      for (var i = 0; i < (itemNos || []).length; i++) {
        var shipsForItem = damagedShipsForItem(itemNos[i], ships, isAtShipyard);
        for (var s = 0; s < shipsForItem.length; s++) {
          var ship = shipsForItem[s];
          var cost = costForShip(
            ship,
            typeof getRefShip === "function" ? getRefShip(ship.type) : null,
          );
          lines.push({
            x: ship.x,
            y: ship.y,
            wood: cost.wood,
            ecPts: cost.ecPts,
            textiles: cost.textiles,
            louisdore: cost.louisdore,
            citizens: cost.citizens,
          });
        }
      }
      return lines;
    },

    attach: function ($scope, turnSheetFactory) {
      function findTs09RowByItemNo(rows, itemNo) {
        for (var i = 0; i < (rows || []).length; i++) {
          if ($scope.sameNullableInt(rows[i].itemNo, itemNo)) return rows[i];
        }
        return null;
      }

      function findNextEmptyTs09Row(rows) {
        rows = rows || [];
        for (var orderNo = 1; orderNo <= TS09_MAX_ROWS; orderNo++) {
          var existing = null;
          for (var i = 0; i < rows.length; i++) {
            if ($scope.sameNullableInt(rows[i].orderNo, orderNo)) {
              existing = rows[i];
              break;
            }
          }
          if (!existing) {
            var newRow = {
              turnId: $scope.masterData.turnId,
              orderNo: orderNo,
            };
            rows.push(newRow);
            return newRow;
          }
          if (existing.itemNo == null) {
            return existing;
          }
        }
        return null;
      }

      $scope.isShipEligibleForRepair = function (ship) {
        if (!ship) return false;
        var condition = parseInt(ship.conditionRaw, 10);
        if (isNaN(condition) || condition >= 100) return false;
        return $scope.isShipAtEligibleShipyard(ship);
      };

      function getAllShips() {
        return ($scope.warshipRows || []).concat($scope.merchantRows || []);
      }

      function getShipsInFleet(fleetNo) {
        return getAllShips().filter(function (ship) {
          return $scope.sameNullableInt(ship.fleet, fleetNo);
        });
      }

      function repairableFleetShips(fleetNo) {
        var ships = getShipsInFleet(fleetNo);
        var repairable = [];
        for (var i = 0; i < ships.length; i++) {
          var condition = parseInt(ships[i].conditionRaw, 10);
          if (isNaN(condition) || condition >= 100) continue;
          repairable.push(ships[i]);
        }
        return repairable;
      }

      function fleetRepairTarget(fleetNo) {
        var parsedFleetNo = navyFleetValidationFactory.toInt(fleetNo);
        if (!isRepairFleetNo(parsedFleetNo)) {
          return null;
        }

        var fleetShips = getShipsInFleet(parsedFleetNo);
        if (!fleetShips.length) return null;
        if (!$scope.isShipAtEligibleShipyard(fleetShips[0])) return null;

        var repairable = repairableFleetShips(parsedFleetNo);
        if (!repairable.length) return null;
        return {
          fleetNo: parsedFleetNo,
          position: repairable[0].position || "",
          shipCount: getShipsInFleet(parsedFleetNo).length,
          damagedCount: repairable.length,
        };
      }

      $scope.eligibleRepairShips = [];

      $scope.isFleetEligibleForRepair = function (fleet) {
        var fleetNo = fleet && fleet.fleetNo != null ? fleet.fleetNo : fleet;
        return !!fleetRepairTarget(fleetNo);
      };

      $scope.getEligibleRepairShips = function () {
        return $scope.eligibleRepairShips;
      };

      function repairLabel(itemNo, target) {
        if (target && target.fleetNo != null && target.id == null) {
          return "Fleet " + itemNo;
        }
        return "Ship " + itemNo;
      }

      function orderedItemNo(target) {
        if (!target) return null;
        if (target.fleetNo != null && target.id == null) {
          return parseInt(target.fleetNo, 10);
        }
        if (target.id != null) return parseInt(target.id, 10);
        return null;
      }

      $scope.isNavyRepairOrdered = function (target) {
        var itemNo = orderedItemNo(target);
        if (itemNo == null || isNaN(itemNo)) return false;
        return !!($scope.navyRepairOrderedItemNos || {})[itemNo];
      };

      $scope.getNavyRepairButtonStyle = function (target) {
        if (!$scope.isNavyRepairOrdered(target)) return {};
        var stateCode =
          $scope.masterData && $scope.masterData.selectedState
            ? $scope.masterData.selectedState
            : "";
        var background = stateColorFactory.getColor(stateCode);
        return {
          "background-color": background,
          color: stateColorFactory.getTextColor(stateCode),
          "border-color": background,
        };
      };

      $scope.loadNavyRepairOrders = function () {
        var turnId = $scope.masterData && $scope.masterData.turnId;
        if (!turnId || turnId === "Unknown") {
          $scope.navyRepairOrderedItemNos = {};
          return null;
        }
        return turnSheetFactory
          .getTSRepairShips_BaggageTrains(turnId)
          .then(
            function (rows) {
              var ordered = {};
              for (var i = 0; i < (rows || []).length; i++) {
                var itemNo = parseInt(rows[i].itemNo, 10);
                if (!isNaN(itemNo) && itemNo > 0) ordered[itemNo] = true;
              }
              $scope.navyRepairOrderedItemNos = ordered;
            },
            function () {
              $scope.navyRepairOrderedItemNos = {};
            },
          );
      };

      function shipRepairLine(ship) {
        var ref = $scope.getRefShipByType(ship.type) || {};
        var cost = costForShip(ship, ref);
        var name = ship.name ? ship.name : $scope.getShipTypeLabel(ship.type);
        return {
          id: ship.id,
          label: ship.id + (name ? " " + name : ""),
          condition: ship.condition,
          wood: cost.wood,
          ecPts: cost.ecPts,
          textiles: cost.textiles,
          louisdore: cost.louisdore,
          marines: cost.citizens,
        };
      }

      function emptyRepairTotals() {
        return {
          wood: 0,
          ecPts: 0,
          textiles: 0,
          louisdore: 0,
          marines: 0,
        };
      }

      function addRepairLine(totals, line) {
        totals.wood += line.wood;
        totals.ecPts += line.ecPts;
        totals.textiles += line.textiles;
        totals.louisdore += line.louisdore;
        totals.marines += line.marines;
      }

      function shipyardLabelForShip(ship) {
        var yards = $scope.eligibleShipyards || [];
        for (var i = 0; i < yards.length; i++) {
          var yard = yards[i];
          if (
            $scope.sameNullableInt(yard.x, ship.x) &&
            $scope.sameNullableInt(yard.y, ship.y)
          ) {
            return "Shipyard " + yard.itemNo + " at " + ship.position;
          }
        }
        return ship && ship.position ? ship.position : "";
      }

      function shipsForRepairTarget(target) {
        if (target.fleetNo != null && target.id == null) {
          return repairableFleetShips(target.fleetNo);
        }
        return [target];
      }

      function shipyardLabelsForShips(ships) {
        var seen = {};
        var labels = [];
        for (var i = 0; i < ships.length; i++) {
          var label = shipyardLabelForShip(ships[i]);
          if (!label || seen[label]) continue;
          seen[label] = true;
          labels.push(label);
        }
        return labels.join("; ");
      }

      function openRepairConfirm(itemNo, target) {
        var ships = shipsForRepairTarget(target);
        var lines = [];
        var totals = emptyRepairTotals();
        for (var i = 0; i < ships.length; i++) {
          var line = shipRepairLine(ships[i]);
          lines.push(line);
          addRepairLine(totals, line);
        }
        if (!lines.length) return;

        var modal = $scope.navyRepairModal;
        modal.isOpen = true;
        modal.title = "Repair " + repairLabel(itemNo, target);
        modal.shipyardLabel = shipyardLabelsForShips(ships);
        modal.lines = lines;
        modal.totals = totals;
        modal.itemNo = itemNo;
        modal.target = target;
      }

      $scope.closeNavyRepairModal = function () {
        var modal = $scope.navyRepairModal;
        modal.isOpen = false;
        modal.title = "";
        modal.shipyardLabel = "";
        modal.lines = [];
        modal.totals = emptyRepairTotals();
        modal.itemNo = null;
        modal.target = null;
      };

      $scope.confirmNavyRepair = function () {
        var modal = $scope.navyRepairModal;
        if (!modal.isOpen || modal.itemNo == null) return;
        saveRepairItem(modal.itemNo, modal.target);
      };

      function saveRepairItem(itemNo, target) {
        var label = repairLabel(itemNo, target);
        turnSheetFactory
          .getTSRepairShips_BaggageTrains($scope.masterData.turnId)
          .then(function (rows) {
            rows = rows || [];
            if (findTs09RowByItemNo(rows, itemNo)) {
              alert(label + " is already on the repair orders.");
              return;
            }

            var targetRow = findNextEmptyTs09Row(rows);
            if (!targetRow) {
              alert("TS_09 is full (max " + TS09_MAX_ROWS + " rows).");
              return;
            }

            targetRow.turnId = $scope.masterData.turnId;
            targetRow.itemNo = itemNo;
            return turnSheetFactory
              .postTSRecords(rows, "RepairShips_BaggageTrains")
              .then(function () {
                $scope.navyRepairOrderedItemNos =
                  $scope.navyRepairOrderedItemNos || {};
                $scope.navyRepairOrderedItemNos[itemNo] = true;
                $scope.closeNavyRepairModal();
                $scope.$emit("navyRepairOrdersChanged");
              });
          });
      }

      $scope.repairNavyTarget = function (target) {
        if (!target) return;

        if (target.fleetNo != null && target.id == null) {
          if (
            !$scope.isFleetEligibleForRepair(target.fleetNo) &&
            !$scope.isNavyRepairOrdered(target)
          ) {
            return;
          }
          openRepairConfirm(parseInt(target.fleetNo, 10), target);
          return;
        }

        if (
          target.id != null &&
          ($scope.isShipEligibleForRepair(target) ||
            $scope.isNavyRepairOrdered(target))
        ) {
          openRepairConfirm(parseInt(target.id, 10), target);
        }
      };
    },
  };
});
