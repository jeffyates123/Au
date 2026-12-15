"use strict";

austerlitzModule.factory(
  "tradeTransportGoodsFactory",
  function ($q, $timeout, turnSheetFactory, turnSheetValueRulesFactory, ts01TransferGoodsUtilsFactory) {
    var maxRows = 10;
    var goodsFields = [
      { key: "money", tsField: "louisdore", label: "Mny" },
      { key: "citizens", tsField: "citizens", label: "Citz" },
      { key: "ecPts", tsField: "ecPts", label: "EcPt" },
      { key: "wood", tsField: "wood", label: "Wood" },
      { key: "horses", tsField: "horses", label: "Hors" },
      { key: "textiles", tsField: "textiles", label: "Text" },
    ];
    var sectionLabels = {
      3: "Set Up Brigades",
      4: "Additional Battalions",
      5: "Headcount",
      6: "Train",
      9: "Navy Repair",
      10: "Navy Build",
    };

    function toInt(value, fallback) {
      var parsed = parseInt(value, 10);
      return isNaN(parsed) ? fallback : parsed;
    }

    function readField(row, names) {
      if (!row) {
        return null;
      }
      for (var i = 0; i < names.length; i++) {
        var value = row[names[i]];
        if (value != null && value !== "") {
          return value;
        }
      }
      return null;
    }

    function readSectionNo(row) {
      var parsed = toInt(readField(row, ["turnSheetSectionNo", "TurnSheetSectionNo"]), null);
      return parsed != null && parsed > 0 ? parsed : null;
    }

    function positiveOrNull(value) {
      return turnSheetValueRulesFactory.toPositiveIntOrNull(value);
    }

    function blankGoods() {
      return {
        money: 0,
        citizens: 0,
        ecPts: 0,
        wood: 0,
        horses: 0,
        textiles: 0,
      };
    }

    function hasGoods(goods) {
      if (!goods) {
        return false;
      }
      for (var i = 0; i < goodsFields.length; i++) {
        if (toInt(goods[goodsFields[i].key], 0) > 0) {
          return true;
        }
      }
      return false;
    }

    function createBlankRow(orderNo, turnId) {
      return {
        turnId: turnId,
        orderNo: orderNo,
        from: null,
        to: null,
        louisdore: null,
        citizens: null,
        ecPts: null,
        wood: null,
        horses: null,
        textiles: null,
        turnSheetSectionNo: null,
      };
    }

    function isWarehouseNo(value) {
      return value === 1 || value === 2 || value === 3;
    }

    function isEconomyTransferRow(row) {
      var fromNo = positiveOrNull(readField(row, ["from", "From"]));
      var toNo = positiveOrNull(readField(row, ["to", "To"]));
      if (!isWarehouseNo(fromNo) || !isWarehouseNo(toNo) || fromNo === toNo) {
        return false;
      }
      return (
        positiveOrNull(readField(row, ["louisdore", "Louisdore"])) != null &&
        positiveOrNull(readField(row, ["citizens", "Citizens"])) == null &&
        positiveOrNull(readField(row, ["ecPts", "EcPts"])) == null &&
        positiveOrNull(readField(row, ["wood", "Wood"])) == null &&
        positiveOrNull(readField(row, ["horses", "Horses"])) == null &&
        positiveOrNull(readField(row, ["textiles", "Textiles"])) == null
      );
    }

    function isCalculatedRow(row) {
      return readSectionNo(row) != null || isEconomyTransferRow(row);
    }

    function userRowHasData(row) {
      if (!row || isCalculatedRow(row)) {
        return false;
      }
      return (
        positiveOrNull(row.from) != null ||
        positiveOrNull(row.to) != null ||
        positiveOrNull(row.louisdore) != null ||
        positiveOrNull(row.citizens) != null ||
        positiveOrNull(row.ecPts) != null ||
        positiveOrNull(row.wood) != null ||
        positiveOrNull(row.horses) != null ||
        positiveOrNull(row.textiles) != null
      );
    }

    function normalizeRow(row, orderNo, turnId) {
      var normalized = createBlankRow(orderNo, turnId);
      if (!row) {
        return normalized;
      }
      normalized.turnId = readField(row, ["turnId", "TurnId"]) || turnId;
      normalized.orderNo = toInt(readField(row, ["orderNo", "OrderNo"]), orderNo);
      normalized.from = positiveOrNull(readField(row, ["from", "From"]));
      normalized.to = positiveOrNull(readField(row, ["to", "To"]));
      normalized.louisdore = positiveOrNull(readField(row, ["louisdore", "Louisdore"]));
      normalized.citizens = positiveOrNull(readField(row, ["citizens", "Citizens"]));
      normalized.ecPts = positiveOrNull(readField(row, ["ecPts", "EcPts"]));
      normalized.wood = positiveOrNull(readField(row, ["wood", "Wood"]));
      normalized.horses = positiveOrNull(readField(row, ["horses", "Horses"]));
      normalized.textiles = positiveOrNull(readField(row, ["textiles", "Textiles"]));
      normalized.turnSheetSectionNo = readSectionNo(row);
      return normalized;
    }

    function normalizeRows(rows, turnId) {
      var byOrder = {};
      (rows || []).forEach(function (row) {
        var orderNo = toInt(readField(row, ["orderNo", "OrderNo"]), 0);
        if (orderNo >= 1 && orderNo <= maxRows) {
          byOrder[orderNo] = row;
        }
      });
      var normalized = [];
      for (var orderNo = 1; orderNo <= maxRows; orderNo++) {
        normalized.push(normalizeRow(byOrder[orderNo], orderNo, turnId));
      }
      return normalized;
    }

    function rowSignature(row) {
      return [
        row.orderNo,
        row.from,
        row.to,
        row.louisdore,
        row.citizens,
        row.ecPts,
        row.wood,
        row.horses,
        row.textiles,
        row.turnSheetSectionNo,
      ].join(":");
    }

    function rowsSignature(rows) {
      return (rows || []).map(rowSignature).join("|");
    }

    function addGoods(target, source, sign) {
      for (var i = 0; i < goodsFields.length; i++) {
        var field = goodsFields[i];
        target[field.key] += sign * toInt(source[field.key], 0);
      }
    }

    function goodsFromTransfer(row) {
      return {
        money: toInt(row && row.louisdore, 0),
        citizens: toInt(row && row.citizens, 0),
        ecPts: toInt(row && row.ecPts, 0),
        wood: toInt(row && row.wood, 0),
        horses: toInt(row && row.horses, 0),
        textiles: toInt(row && row.textiles, 0),
      };
    }

    function readInitialGoods(barracks) {
      var goods = blankGoods();
      goods.money = Math.max(0, toInt(readField(barracks, ["money", "Money"]), 0));
      goods.citizens = Math.max(0, toInt(readField(barracks, ["citizens", "Citizens"]), 0));
      goods.ecPts = Math.max(0, toInt(readField(barracks, ["ecPts", "EcPts"]), 0));
      goods.wood = Math.max(0, toInt(readField(barracks, ["wood", "Wood"]), 0));
      goods.horses = Math.max(0, toInt(readField(barracks, ["horses", "Horses"]), 0));
      goods.textiles = Math.max(0, toInt(readField(barracks, ["text", "Text", "textiles", "Textiles"]), 0));
      return goods;
    }

    function warehouseNoForBarracks(barracks) {
      var x = readField(barracks, ["x", "X"]);
      var y = readField(barracks, ["y", "Y"]);
      var fromCoordinate = ts01TransferGoodsUtilsFactory.getWarehouseNoForCoordinate(x, y);
      if (fromCoordinate) {
        return fromCoordinate;
      }
      var type = (readField(barracks, ["type", "Type"]) || "").toString().toLowerCase();
      if (type.indexOf("eur") === 0) {
        return 1;
      }
      if (type.indexOf("car") === 0) {
        return 2;
      }
      if (type.indexOf("ind") === 0) {
        return 3;
      }
      return null;
    }

    function warehouseLabel(warehouseNo) {
      if (warehouseNo === 1) {
        return "Europe";
      }
      if (warehouseNo === 2) {
        return "Caribbean";
      }
      if (warehouseNo === 3) {
        return "India";
      }
      return "";
    }

    function calculatedLabel(row) {
      var sectionNo = readSectionNo(row);
      if (sectionNo != null) {
        return sectionLabels[sectionNo] || "TS" + sectionNo;
      }
      if (isEconomyTransferRow(row)) {
        return "Economy";
      }
      return "";
    }

    function findEmptyRow(rows) {
      var match = null;
      (rows || []).some(function (row) {
        if (!isCalculatedRow(row) && !userRowHasData(row)) {
          match = row;
          return true;
        }
        return false;
      });
      return match;
    }

    function mergeRows(latestRows, localRows, turnId) {
      var latest = normalizeRows(latestRows, turnId);
      var local = normalizeRows(localRows, turnId);
      return latest.map(function (latestRow, index) {
        if (isCalculatedRow(latestRow)) {
          return latestRow;
        }
        var localRow = local[index];
        localRow.turnId = turnId;
        localRow.orderNo = latestRow.orderNo;
        localRow.turnSheetSectionNo = null;
        return localRow;
      });
    }

    function errorText(error) {
      var data = error && error.data;
      if (typeof data === "string" && data) {
        return data;
      }
      if (data && (data.exceptionMessage || data.ExceptionMessage)) {
        return data.exceptionMessage || data.ExceptionMessage;
      }
      if (data && data.message) {
        return data.message;
      }
      return "Could not save TS01.";
    }

    return {
      goodsFields: goodsFields,
      attach: function ($scope) {
        var editVersion = 0;
        var appliedVersion = 0;
        var loadToken = 0;
        var lastSavedSignature = "";
        var saveTimer = null;
        var persistChain = $q.when(null);
        var lockedOrderNos = {};

        function rememberLocks(rows) {
          var next = {};
          (rows || []).forEach(function (row) {
            if (isCalculatedRow(row)) {
              next[row.orderNo] = calculatedLabel(row);
            }
          });
          lockedOrderNos = next;
        }

        function rowIsLocked(row) {
          return !!(row && lockedOrderNos[row.orderNo]);
        }

        function turnId() {
          var id = $scope.masterData && $scope.masterData.turnId;
          return id && id !== "Unknown" ? id : null;
        }

        function syncMasterRows(rows) {
          if (!$scope.masterData) {
            return;
          }
          $scope.masterData.turnSheet = $scope.masterData.turnSheet || {};
          $scope.masterData.turnSheet.tsTransferGoods = rows;
          $scope.masterData.turnSheet.TSTransferGoods = rows;
        }

        function refreshBarracks() {
          var report = ($scope.masterData && $scope.masterData.turnReport) || {};
          var barracks = report.barracks || report.Barracks || [];
          var transfers = $scope.transportGoodsRows || [];
          var views = [];
          (barracks || []).forEach(function (row) {
            var itemNo = toInt(readField(row, ["itemNo", "ItemNo"]), 0);
            if (!itemNo) {
              return;
            }
            var initial = readInitialGoods(row);
            var current = blankGoods();
            addGoods(current, initial, 1);
            var sentFromInitial = blankGoods();
            transfers.forEach(function (transfer) {
              var moved = goodsFromTransfer(transfer);
              if (toInt(transfer.from, 0) === itemNo) {
                addGoods(current, moved, -1);
                addGoods(sentFromInitial, moved, 1);
              }
              if (toInt(transfer.to, 0) === itemNo) {
                addGoods(current, moved, 1);
              }
            });
            var remaining = blankGoods();
            goodsFields.forEach(function (field) {
              var left = initial[field.key] - sentFromInitial[field.key];
              remaining[field.key] = left > 0 ? left : 0;
            });
            var warehouseNo = warehouseNoForBarracks(row);
            var emptyTitle = "Move the goods that were here at the start of the turn to warehouse " +
              (warehouseNo || "?") +
              (warehouseNo ? " (" + warehouseLabel(warehouseNo) + ")" : "") +
              ". Goods added this turn stay.";
            if (!warehouseNo) {
              emptyTitle = "This location has no sphere warehouse.";
            } else if (!hasGoods(remaining)) {
              emptyTitle = "No starting goods are left to move.";
            } else if (!findEmptyRow(transfers)) {
              emptyTitle = "No empty TS01 row is available.";
            }
            views.push({
              itemNo: itemNo,
              type: readField(row, ["type", "Type"]) || "",
              x: readField(row, ["x", "X"]),
              y: readField(row, ["y", "Y"]),
              fortressSize: toInt(readField(row, ["fortressSize", "FortressSize"]), 0),
              warehouseNo: warehouseNo,
              holdings: current,
              remainingInitial: remaining,
              canEmpty: !!(warehouseNo && hasGoods(remaining) && findEmptyRow(transfers)),
              emptyTitle: emptyTitle,
            });
          });
          views.sort(function (left, right) {
            return left.itemNo - right.itemNo;
          });
          $scope.transportBarracksRows = views;
          if ($scope.refreshTradingFromBarracksHoldings) {
            $scope.refreshTradingFromBarracksHoldings();
          }
        }

        function applyRows(rows) {
          var id = turnId();
          var normalized = normalizeRows(rows, id);
          $scope.transportGoodsRows = normalized;
          lastSavedSignature = rowsSignature(normalized);
          appliedVersion = editVersion;
          rememberLocks(normalized);
          syncMasterRows(normalized);
          refreshBarracks();
        }

        function runPersist() {
          var id = turnId();
          if (!id) {
            return $q.when(null);
          }
          var localRows = normalizeRows($scope.transportGoodsRows, id);
          if (rowsSignature(localRows) === lastSavedSignature) {
            return $q.when(localRows);
          }
          var version = editVersion;
          $scope.transportGoodsSaving = true;
          return turnSheetFactory.getTSTransferGoods(id).then(function (latest) {
            var merged = mergeRows(latest, localRows, id);
            return turnSheetFactory.postTSRecords(merged, "TransferGoods").then(function (saved) {
              var normalizedSaved = normalizeRows(saved || merged, id);
              if (editVersion === version) {
                var localNow = normalizeRows($scope.transportGoodsRows, id);
                if (rowsSignature(normalizedSaved) === rowsSignature(localNow)) {
                  lastSavedSignature = rowsSignature(normalizedSaved);
                  appliedVersion = editVersion;
                  rememberLocks(normalizedSaved);
                  syncMasterRows($scope.transportGoodsRows);
                  refreshBarracks();
                } else {
                  applyRows(saved || merged);
                }
              } else {
                lastSavedSignature = rowsSignature(merged);
              }
              return saved || merged;
            });
          }).finally(function () {
            $scope.transportGoodsSaving = false;
          });
        }

        function persistTransportGoods() {
          persistChain = persistChain.then(runPersist, runPersist);
          return persistChain.then(null, function (error) {
            $scope.transportGoodsMessage = errorText(error);
            $scope.transportGoodsMessageType = "danger";
            return $q.reject(error);
          });
        }

        function queueSave() {
          if (saveTimer) {
            $timeout.cancel(saveTimer);
          }
          saveTimer = $timeout(function () {
            saveTimer = null;
            persistTransportGoods().then(null, function () {
            });
          }, 400);
        }

        $scope.transportGoodsFields = goodsFields;
        $scope.transportGoodsRows = [];
        $scope.transportBarracksRows = [];
        $scope.transportGoodsMessage = null;
        $scope.transportGoodsMessageType = "info";
        $scope.transportGoodsSaving = false;

        $scope.isTransportGoodsRowLocked = function (row) {
          return rowIsLocked(row);
        };

        $scope.transportGoodsRowLabel = function (row) {
          return (row && lockedOrderNos[row.orderNo]) || "";
        };

        $scope.canClearTransportGoodsRow = function (row) {
          if (!row || rowIsLocked(row)) {
            return false;
          }
          return (
            positiveOrNull(row.from) != null ||
            positiveOrNull(row.to) != null ||
            positiveOrNull(row.louisdore) != null ||
            positiveOrNull(row.citizens) != null ||
            positiveOrNull(row.ecPts) != null ||
            positiveOrNull(row.wood) != null ||
            positiveOrNull(row.horses) != null ||
            positiveOrNull(row.textiles) != null
          );
        };

        $scope.touchTransportGoods = function () {
          editVersion++;
          refreshBarracks();
          queueSave();
        };

        $scope.clearTransportGoodsRow = function (row) {
          if (!row || rowIsLocked(row)) {
            return;
          }
          row.from = null;
          row.to = null;
          row.louisdore = null;
          row.citizens = null;
          row.ecPts = null;
          row.wood = null;
          row.horses = null;
          row.textiles = null;
          row.turnSheetSectionNo = null;
          editVersion++;
          refreshBarracks();
          if (saveTimer) {
            $timeout.cancel(saveTimer);
            saveTimer = null;
          }
          persistTransportGoods();
        };

        $scope.emptyInitialHoldings = function (barracks) {
          if (!barracks || !barracks.canEmpty) {
            $scope.transportGoodsMessage = barracks && barracks.emptyTitle
              ? barracks.emptyTitle
              : "Those starting goods cannot be moved.";
            $scope.transportGoodsMessageType = "warning";
            return;
          }
          var slot = findEmptyRow($scope.transportGoodsRows);
          if (!slot) {
            $scope.transportGoodsMessage = "No empty TS01 row is available.";
            $scope.transportGoodsMessageType = "warning";
            return;
          }
          var remaining = barracks.remainingInitial;
          slot.from = barracks.itemNo;
          slot.to = barracks.warehouseNo;
          slot.louisdore = remaining.money || null;
          slot.citizens = remaining.citizens || null;
          slot.ecPts = remaining.ecPts || null;
          slot.wood = remaining.wood || null;
          slot.horses = remaining.horses || null;
          slot.textiles = remaining.textiles || null;
          slot.turnSheetSectionNo = null;
          editVersion++;
          refreshBarracks();
          if (saveTimer) {
            $timeout.cancel(saveTimer);
            saveTimer = null;
          }
          $scope.transportGoodsMessage = null;
          return persistTransportGoods().then(function () {
            $scope.transportGoodsMessage =
              "TS01 order " + slot.orderNo +
              " sends the starting holdings from " + barracks.itemNo +
              " to warehouse " + barracks.warehouseNo +
              " (" + warehouseLabel(barracks.warehouseNo) + ").";
            $scope.transportGoodsMessageType = "info";
          }, function () {
          });
        };

        $scope.resetTransportGoods = function () {
          if (saveTimer) {
            $timeout.cancel(saveTimer);
            saveTimer = null;
          }
          editVersion++;
          applyRows([]);
          $scope.transportGoodsMessage = null;
          $scope.transportGoodsSaving = false;
        };

        $scope.loadTransportGoods = function () {
          var id = turnId();
          if (!id) {
            $scope.resetTransportGoods();
            return $q.when([]);
          }
          if (editVersion !== appliedVersion) {
            return persistTransportGoods();
          }
          var token = ++loadToken;
          var versionAtStart = editVersion;
          return turnSheetFactory.getTSTransferGoods(id).then(function (rows) {
            if (token !== loadToken || editVersion !== versionAtStart) {
              return $scope.transportGoodsRows;
            }
            applyRows(rows || []);
            return $scope.transportGoodsRows;
          }, function () {
            if (token !== loadToken) {
              return [];
            }
            $scope.transportGoodsMessage = "Could not load TS01.";
            $scope.transportGoodsMessageType = "danger";
            return [];
          });
        };
      },
    };
  },
);
