"use strict";

austerlitzModule.factory("setUpTransferPipelineFactory", function () {
  function getTransferGoodsRowByOrderNo(rows, orderNo, toInt) {
    if (!rows) return null;
    for (var i = 0; i < rows.length; i++) {
      if (toInt(rows[i] && rows[i].orderNo, 0) === toInt(orderNo, 0)) {
        return rows[i];
      }
    }
    return null;
  }

  function writeManagedTransferGoodsRows(config) {
    var managedSectionNo =
      config.managedSectionNo != null ? config.managedSectionNo : null;
    var isManagedRowOwned =
      typeof config.isManagedRowOwned === "function"
        ? config.isManagedRowOwned
        : function () {
            return true;
          };
    var resolveManagedSectionNo =
      typeof config.resolveManagedSectionNo === "function"
        ? config.resolveManagedSectionNo
        : function () {
            return managedSectionNo;
          };

    var lines = config.lines || [];
    var previousManaged = (config.previousManagedOrderNos || []).slice();
    var existingManagedRows = previousManaged
      .map(function (orderNo) {
        return getTransferGoodsRowByOrderNo(
          config.transferGoodsRows,
          orderNo,
          config.toInt,
        );
      })
      .filter(function (row) {
        return isManagedRowOwned(row);
      })
      .filter(Boolean)
      .sort(function (left, right) {
        return (
          config.toInt(left && left.orderNo, 0) -
          config.toInt(right && right.orderNo, 0)
        );
      });

    var availableEmptyRows = (config.transferGoodsRows || [])
      .filter(function (row) {
        var orderNo = config.toInt(row && row.orderNo, 0);
        if (!orderNo || previousManaged.indexOf(orderNo) >= 0) return false;
        return config.isTransferGoodsRowEmpty(row);
      })
      .sort(function (left, right) {
        return (
          config.toInt(left && left.orderNo, 0) -
          config.toInt(right && right.orderNo, 0)
        );
      });

    function rowSectionNo(row) {
      var sectionNo = row && row.turnSheetSectionNo;
      if (sectionNo == null || sectionNo === "") return null;
      var parsed = parseInt(sectionNo, 10);
      return isNaN(parsed) ? null : parsed;
    }

    function takeManagedRow(predicate) {
      for (var index = 0; index < existingManagedRows.length; index++) {
        if (predicate(existingManagedRows[index])) {
          return existingManagedRows.splice(index, 1)[0];
        }
      }
      return null;
    }

    var targetRows = [];
    for (var i = 0; i < lines.length; i++) {
      var wantedSection = resolveManagedSectionNo(lines[i]);
      var matched = null;
      if (wantedSection != null) {
        matched = takeManagedRow(function (candidate) {
          return rowSectionNo(candidate) === wantedSection;
        });
      }
      if (!matched) {
        matched = takeManagedRow(function (candidate) {
          return rowSectionNo(candidate) == null;
        });
      }
      if (!matched) {
        matched = takeManagedRow(function () {
          return true;
        });
      }
      if (!matched && availableEmptyRows.length && targetRows.length < config.rowLimit) {
        matched = availableEmptyRows.shift();
      }
      if (!matched) break;
      targetRows.push(matched);
    }

    var changed = false;
    var managedOrderNos = [];
    var used = {};

    angular.forEach(targetRows, function (row, idx) {
      var line = lines[idx];
      var before = config.getRowSignature(row);
      var resolvedSectionNo = resolveManagedSectionNo(line, row);
      if (resolvedSectionNo != null) {
        row.turnSheetSectionNo = resolvedSectionNo;
      }
      row.from = line.from;
      row.to = line.to;
      row.louisdore = config.toInt(line.goods.louisdore, 0) || null;
      row.citizens = config.toInt(line.goods.citizens, 0) || null;
      row.ecPts = config.toInt(line.goods.ecPts, 0) || null;
      row.horses = config.toInt(line.goods.horses, 0) || null;
      row.wood = config.toInt(line.goods.wood, 0) || null;
      row.textiles = config.toInt(line.goods.textiles, 0) || null;
      var after = config.getRowSignature(row);
      if (before !== after) changed = true;

      var orderNo = config.toInt(row.orderNo, 0);
      if (orderNo > 0) {
        managedOrderNos.push(orderNo);
        used[orderNo] = true;
      }
    });

    angular.forEach(existingManagedRows, function (row) {
      var orderNo = config.toInt(row.orderNo, 0);
      if (!orderNo || used[orderNo]) return;
      var before = config.getRowSignature(row);
      config.clearTransferGoodsRowValues(row);
      var after = config.getRowSignature(row);
      if (before !== after) changed = true;
    });

    managedOrderNos.sort(function (left, right) {
      return left - right;
    });
    if (managedOrderNos.join(",") !== previousManaged.join(",")) {
      changed = true;
    }

    return {
      changed: changed,
      managedOrderNos: managedOrderNos,
      overflowCount: lines.length - targetRows.length,
    };
  }

  return {
    getTransferGoodsRowByOrderNo: getTransferGoodsRowByOrderNo,
    writeManagedTransferGoodsRows: writeManagedTransferGoodsRows,
  };
});
