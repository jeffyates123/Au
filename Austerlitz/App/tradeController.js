"use strict";

austerlitzModule.controller(
  "tradeController",
  function (
    $scope,
    $q,
    masterData,
    turnDataLoaderService,
    turnSheetFactory,
    tradeBoardingFactory,
    boardingSharedFactory,
    tradePriceFactory,
    tradeGoodsFactory,
    tradeTransportGoodsFactory,
  ) {
    var validTradeTabs = {
      baggageTrains: true,
      merchantShips: true,
      tradingCities: true,
      trading: true,
      autoTrading: true,
      transportGoods: true,
    };
    var tradingGoodsConfig = tradeGoodsFactory.tradingGoodsConfig || [];
    var tradeGoodsIdByKey = tradeGoodsFactory.tradeGoodsIdByKey || {};
    var tradeGoodsKeyById = tradeGoodsFactory.tradeGoodsKeyById || {};
    var tradeGoodsLabelById = {};
    (tradingGoodsConfig || []).forEach(function (good) {
      if (!good || good.goodsId == null) {
        return;
      }
      tradeGoodsLabelById[good.goodsId] = toText(good.label, "");
    });
    var tradeRowMarker = "TRADE";
    var tradeTurnSheetMaxRows = 18;
    var sphereWarehouseNos = { 1: true, 2: true, 3: true };
    var moneyGoodsId = 10;

    function toInt(value, fallback) {
      var parsed = parseInt(value, 10);
      return isNaN(parsed) ? fallback : parsed;
    }

    function toOccupiedInt(value, fallback) {
      var parsed = toInt(value, fallback);
      return parsed != null && parsed !== 0 ? parsed : null;
    }

    function toNumber(value, fallback) {
      var parsed = parseFloat(value);
      return isNaN(parsed) ? fallback : parsed;
    }

    function toText(value, fallback) {
      if (value == null) {
        return fallback;
      }
      var text = value.toString().trim();
      return text ? text : fallback;
    }

    function createTradingCalcRow(config) {
      return {
        key: config.key,
        goodsId: config.goodsId,
        itemType: config.itemType,
        label: config.label,
        goodsFactor: config.fallbackGoodsFactor,
        perTon: config.fallbackPerTon,
        stock: 0,
        warehouse: 0,
        directBuyQty: null,
        qty: null,
        n: null,
        qtyS: 0,
        totalDirect: null,
        totalSell: null,
        profitLd: null,
      };
    }

    function getUnitWeightRateLookup() {
      var rulesCatalog = ($scope.masterData && $scope.masterData.rulesCatalog) || {};
      var rows = rulesCatalog.unitWeightsRates || [];
      var lookup = {};
      (rows || []).forEach(function (row) {
        var key = toText(row && row.itemType, "").toLowerCase();
        if (!key) {
          return;
        }
        lookup[key] = {
          goodsFactor: toNumber(row && row.goodsFactors, null),
          perTon: toNumber(row && row.weightOfItem, null),
        };
      });
      return lookup;
    }

    function refreshTradingCalcGoodsMeta() {
      var lookup = getUnitWeightRateLookup();
      ($scope.tradingCalcRows || []).forEach(function (row) {
        var ref = lookup[row.itemType] || {};
        row.goodsFactor =
          ref.goodsFactor != null && ref.goodsFactor > 0
            ? ref.goodsFactor
            : row.goodsFactor;
        row.perTon =
          ref.perTon != null && ref.perTon > 0
            ? ref.perTon
            : row.perTon;
      });
    }

    function refreshTradingCalcStocks() {
      var fromEndpoint = currentTradeEndpoint($scope.selectedTradeFrom);
      var toEndpoint = currentTradeEndpoint($scope.selectedTradeTo);
      var cityEndpoint = tradeCityEndpoint(fromEndpoint, toEndpoint);
      ($scope.tradingCalcRows || []).forEach(function (row) {
        var goodsId = tradeGoodsIdByKey[row.key];
        row.fromStock = fromEndpoint ? projectGoodsQty(fromEndpoint, goodsId) : 0;
        row.toStock = toEndpoint ? projectGoodsQty(toEndpoint, goodsId) : 0;
        row.stock = cityEndpoint ? projectGoodsQty(cityEndpoint, goodsId) : 0;
        row.rate = cityEndpoint ? Math.max(0, toNumber(cityEndpoint.rate, 0)) : 0;
      });
    }

    function getTradeReportRows() {
      var turnReport = ($scope.masterData && $scope.masterData.turnReport) || {};
      return turnReport.baggageTrains || [];
    }

    function getMerchantShipReportRows() {
      var turnReport = ($scope.masterData && $scope.masterData.turnReport) || {};
      return turnReport.merchantShips || turnReport.MerchantShips || [];
    }

    function getTradingCitiesReportRows() {
      var turnReport = ($scope.masterData && $scope.masterData.turnReport) || {};
      return turnReport.tradingPortsAndCities || turnReport.TradingPortsAndCities || [];
    }

    function getWarehouseReportRows() {
      var turnReport = ($scope.masterData && $scope.masterData.turnReport) || {};
      return turnReport.warehouses || [];
    }

    function buildBarracksCoordinateLookup() {
      var turnReport = ($scope.masterData && $scope.masterData.turnReport) || {};
      var barracks = turnReport.barracks || [];
      var lookup = {};
      (barracks || []).forEach(function (row) {
        var x = toInt(row && row.x, null);
        var y = toInt(row && row.y, null);
        if (x == null || y == null) {
          return;
        }
        lookup[x + "," + y] = true;
      });
      return lookup;
    }

    function syncTradeSelection() {
      var fromEndpoint = currentTradeEndpoint($scope.selectedTradeFrom);
      if ($scope.selectedTradeFrom && !fromEndpoint) {
        $scope.selectedTradeFrom = null;
        $scope.selectedTradeTo = null;
        return;
      }
      var toEndpoint = currentTradeEndpoint($scope.selectedTradeTo);
      if ($scope.selectedTradeTo && (!fromEndpoint || !toEndpoint || !isTradeCandidate(fromEndpoint, toEndpoint))) {
        $scope.selectedTradeTo = null;
      }
    }

    function clearTradingInputValues() {
      ($scope.tradingCalcRows || []).forEach(function (row) {
        row.qty = null;
        row.n = null;
      });
      $scope.autoSellQtyByGoodsId = {};
      $scope.autoSellOrdersByGoodsId = {};
    }

    function getSphereForCoordinates(x, y) {
      return boardingSharedFactory.getSphereFromCoordinates(x, y);
    }

    function compareMerchantShipRows(left, right) {
      var sphereRank = { Europe: 0, Caribbean: 1, India: 2 };
      var leftSphere = sphereRank[left && left.sphere];
      var rightSphere = sphereRank[right && right.sphere];
      if (leftSphere == null) {
        leftSphere = 3;
      }
      if (rightSphere == null) {
        rightSphere = 3;
      }
      if (leftSphere !== rightSphere) {
        return leftSphere - rightSphere;
      }

      var fleet = toInt(left && left.fleetNo, 0) - toInt(right && right.fleetNo, 0);
      if (fleet !== 0) {
        return fleet;
      }

      var x = toInt(left && left.x, 9999) - toInt(right && right.x, 9999);
      if (x !== 0) {
        return x;
      }

      var y = toInt(left && left.y, 9999) - toInt(right && right.y, 9999);
      if (y !== 0) {
        return y;
      }

      var type = toInt(left && left.type, 0) - toInt(right && right.type, 0);
      if (type !== 0) {
        return type;
      }

      return toInt(left && left.itemNo, 0) - toInt(right && right.itemNo, 0);
    }

    function compareMerchantShipPickerRows(left, right) {
      var sphereRank = { Europe: 0, Caribbean: 1, India: 2 };
      var leftSphere = sphereRank[left && left.sphere];
      var rightSphere = sphereRank[right && right.sphere];
      if (leftSphere == null) {
        leftSphere = 3;
      }
      if (rightSphere == null) {
        rightSphere = 3;
      }
      if (leftSphere !== rightSphere) {
        return leftSphere - rightSphere;
      }

      var fleet = toInt(left && left.fleetNo, 0) - toInt(right && right.fleetNo, 0);
      if (fleet !== 0) {
        return fleet;
      }

      var x = toInt(left && left.x, 9999) - toInt(right && right.x, 9999);
      if (x !== 0) {
        return x;
      }

      var y = toInt(left && left.y, 9999) - toInt(right && right.y, 9999);
      if (y !== 0) {
        return y;
      }

      var load = toInt(left && left.loadCapacity, 0) - toInt(right && right.loadCapacity, 0);
      if (load !== 0) {
        return load;
      }

      return toInt(left && left.itemNo, 0) - toInt(right && right.itemNo, 0);
    }

    function getSphereForCity(city) {
      return getSphereForCoordinates(city && city.x, city && city.y);
    }

    function getSphereForTradeTrain(train) {
      return getSphereForCoordinates(train && train.x, train && train.y);
    }

    function isSeaTerrainCode(terrainCode) {
      return ".+*".indexOf(toText(terrainCode, "")) >= 0;
    }

    function hasAdjacentSeaCoordinate(x, y) {
      x = toInt(x, null);
      y = toInt(y, null);
      if (x == null || y == null) {
        return false;
      }
      var turnReport = ($scope.masterData && $scope.masterData.turnReport) || {};
      var mapCoordinates = turnReport.mapCoordinates || [];
      var offsets = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ];
      for (var i = 0; i < offsets.length; i++) {
        var cx = offsets[i][0];
        var cy = offsets[i][1];
        if (
          cy < 0 ||
          cy >= mapCoordinates.length ||
          !mapCoordinates[cy] ||
          cx < 0 ||
          cx >= mapCoordinates[cy].length
        ) {
          continue;
        }
        var coord = mapCoordinates[cy][cx];
        if (coord && isSeaTerrainCode(coord.terrain)) {
          return true;
        }
      }
      return false;
    }

    function getTradeTrainStockByGoodsId(train, goodsId) {
      if (!train || goodsId == null) {
        return 0;
      }
      var total = 0;
      if (toInt(train.goods1, null) === goodsId) {
        total += Math.max(0, toInt(train.quantity1, 0));
      }
      if (toInt(train.goods2, null) === goodsId) {
        total += Math.max(0, toInt(train.quantity2, 0));
      }
      return total;
    }

    function getWarehouseRowByItemNo(itemNo) {
      var match = null;
      ($scope.sphereWarehouseRows || []).forEach(function (warehouseRow) {
        if (match) {
          return;
        }
        if (toInt(warehouseRow && warehouseRow.itemNo, null) === toInt(itemNo, null)) {
          match = warehouseRow;
        }
      });
      return match;
    }

    function getTradeTrainByItemNo(itemNo) {
      var match = null;
      ($scope.playerBaggageTrainRows || []).forEach(function (train) {
        if (match) {
          return;
        }
        if (toInt(train && train.itemNo, null) === toInt(itemNo, null)) {
          match = train;
        }
      });
      return match;
    }

    function getMerchantShipByItemNo(itemNo) {
      var match = null;
      ($scope.playerMerchantShipRows || []).forEach(function (ship) {
        if (match) {
          return;
        }
        if (toInt(ship && ship.itemNo, null) === toInt(itemNo, null)) {
          match = ship;
        }
      });
      return match;
    }

    function getTradeBarracksByItemNo(itemNo) {
      var match = null;
      ($scope.tradeBarracksRows || []).forEach(function (barracks) {
        if (match) {
          return;
        }
        if (toInt(barracks && barracks.itemNo, null) === toInt(itemNo, null)) {
          match = barracks;
        }
      });
      return match;
    }

    function readBarracksField(row, names) {
      var i;
      for (i = 0; i < names.length; i++) {
        if (row && row[names[i]] != null && row[names[i]] !== "") {
          return row[names[i]];
        }
      }
      return null;
    }

    function refreshTradeBarracksRows() {
      var turnReport = ($scope.masterData && $scope.masterData.turnReport) || {};
      var barracks = turnReport.barracks || turnReport.Barracks || [];
      $scope.tradeBarracksRows = (barracks || [])
        .map(function (row) {
          var itemNo = toInt(readBarracksField(row, ["itemNo", "ItemNo"]), null);
          if (itemNo == null || itemNo <= 0) {
            return null;
          }
          var x = toInt(readBarracksField(row, ["x", "X"]), null);
          var y = toInt(readBarracksField(row, ["y", "Y"]), null);
          return {
            itemNo: itemNo,
            x: x,
            y: y,
            type: toText(readBarracksField(row, ["type", "Type"]), ""),
            sphere: getSphereForCoordinates(x, y),
            money: toInt(readBarracksField(row, ["money", "Money"]), 0),
            ectPts: toInt(readBarracksField(row, ["ecPts", "EcPts"]), 0),
            wood: toInt(readBarracksField(row, ["wood", "Wood"]), 0),
            horses: toInt(readBarracksField(row, ["horses", "Horses"]), 0),
            textiles: toInt(readBarracksField(row, ["text", "Text", "textiles", "Textiles"]), 0),
          };
        })
        .filter(function (row) {
          return !!row;
        })
        .sort(function (left, right) {
          return left.itemNo - right.itemNo;
        });
    }

    function refreshTradingSelectionLists() {
      syncTradeSelection();
    }

    function refreshSphereWarehouseRows() {
      var sphereNameByItemNo = {
        1: "Europe",
        2: "Carib",
        3: "India",
      };
      var byItemNo = {};
      (getWarehouseReportRows() || []).forEach(function (row) {
        var itemNo = toInt(row && row.itemNo, null);
        if (itemNo == null) {
          return;
        }
        byItemNo[itemNo] = row;
      });

      $scope.sphereWarehouseRows = [1, 2, 3].map(function (itemNo) {
        var row = byItemNo[itemNo] || {};
        return {
          itemNo: itemNo,
          warehouseLabel: "-" + itemNo + "- " + (sphereNameByItemNo[itemNo] || ""),
          inhabitants: toInt(row && (row.inhabitants != null ? row.inhabitants : row.Inhabitants), 0),
          foreign: toInt(row && (row.foreign != null ? row.foreign : row.Foreign), 0),
          money: toInt(row && (row.money != null ? row.money : row.Money), 0),
          citizens: toInt(row && (row.citizens != null ? row.citizens : row.Citizens), 0),
          ectPts: toInt(row && (row.ecPts != null ? row.ecPts : row.EcPts), 0),
          food: toInt(row && (row.food != null ? row.food : row.Food), 0),
          stone: toInt(row && (row.stone != null ? row.stone : row.Stone), 0),
          wood: toInt(row && (row.wood != null ? row.wood : row.Wood), 0),
          ore: toInt(row && (row.ore != null ? row.ore : row.Ore), 0),
          zinc: toInt(row && (row.zinc != null ? row.zinc : row.Zinc), 0),
          horses: toInt(row && (row.horses != null ? row.horses : row.Horses), 0),
          textiles: toInt(row && (row.textiles != null ? row.textiles : row.Textiles), 0),
          wool: toInt(row && (row.wool != null ? row.wool : row.Wool), 0),
          gold: toInt(row && (row.gold != null ? row.gold : row.Gold), 0),
          wine: toInt(row && (row.wine != null ? row.wine : row.Wine), 0),
        };
      });
    }

    function getCityLookupByItemNo() {
      var lookup = {};
      ($scope.tradeCityRows || []).forEach(function (city) {
        var cityItemNo = toInt(city && city.itemNo, null);
        if (cityItemNo == null) {
          return;
        }
        lookup[cityItemNo] = city;
      });
      if (Object.keys(lookup).length) {
        return lookup;
      }
      (getTradingCitiesReportRows() || []).forEach(function (city) {
        var cityItemNo = toInt(city && (city.itemNo != null ? city.itemNo : city.ItemNo), null);
        if (cityItemNo == null) {
          return;
        }
        lookup[cityItemNo] = {
          itemNo: cityItemNo,
          name: toText(city && (city.name != null ? city.name : city.Name), ""),
          rate: toInt(city && (city.rate != null ? city.rate : city.Rate), 0),
          ectPts: toInt(city && (city.ectPts != null ? city.ectPts : city.EctPts), 0),
          food: toInt(city && (city.food != null ? city.food : city.Food), 0),
          stone: toInt(city && (city.stone != null ? city.stone : city.Stone), 0),
          wood: toInt(city && (city.wood != null ? city.wood : city.Wood), 0),
          ore: toInt(city && (city.ore != null ? city.ore : city.Ore), 0),
          zinc: toInt(city && (city.zinc != null ? city.zinc : city.Zinc), 0),
          horses: toInt(city && (city.horses != null ? city.horses : city.Horses), 0),
          textiles: toInt(city && (city.textiles != null ? city.textiles : city.Textiles), 0),
          wool: toInt(city && (city.wool != null ? city.wool : city.Wool), 0),
          gold: toInt(city && (city.gold != null ? city.gold : city.Gold), 0),
          wine: toInt(city && (city.wine != null ? city.wine : city.Wine), 0),
        };
      });
      return lookup;
    }

    var baggageTrainLoadTons = 1500;

    function sphereForWarehouseNo(itemNo) {
      if (toInt(itemNo, null) === 1) {
        return "Europe";
      }
      if (toInt(itemNo, null) === 2) {
        return "Caribbean";
      }
      if (toInt(itemNo, null) === 3) {
        return "India";
      }
      return "Unknown";
    }

    function findTradeRow(kind, itemNo) {
      if (kind === "warehouse") {
        return getWarehouseRowByItemNo(itemNo);
      }
      if (kind === "train") {
        return getTradeTrainByItemNo(itemNo);
      }
      if (kind === "merchant") {
        return getMerchantShipByItemNo(itemNo);
      }
      if (kind === "barracks") {
        return getTradeBarracksByItemNo(itemNo);
      }
      if (kind === "city") {
        var match = null;
        ($scope.tradeCityRows || []).forEach(function (city) {
          if (!match && toInt(city && city.itemNo, null) === toInt(itemNo, null)) {
            match = city;
          }
        });
        return match;
      }
      return null;
    }

    function resolveTradeKind(itemNo) {
      var parsed = toInt(itemNo, null);
      if (parsed == null) {
        return null;
      }
      if (sphereWarehouseNos[parsed]) {
        return "warehouse";
      }
      if (getCityLookupByItemNo()[parsed]) {
        return "city";
      }
      if (getTradeTrainByItemNo(parsed)) {
        return "train";
      }
      if (getMerchantShipByItemNo(parsed)) {
        return "merchant";
      }
      if (getTradeBarracksByItemNo(parsed)) {
        return "barracks";
      }
      return null;
    }

    function rowToTradeEndpoint(kind, row) {
      if (!row) {
        return null;
      }
      var itemNo = toInt(row.itemNo, null);
      if (kind === "warehouse") {
        return {
          kind: "warehouse",
          itemNo: itemNo,
          sphere: sphereForWarehouseNo(itemNo),
          x: null,
          y: null,
          name: row.warehouseLabel,
          source: row,
        };
      }
      return {
        kind: kind,
        itemNo: itemNo,
        sphere: row.sphere || getSphereForCoordinates(row.x, row.y),
        x: toInt(row.x, null),
        y: toInt(row.y, null),
        name: row.name || "",
        rate: toNumber(row.rate, 0),
        isOwned: !!row.isOwned,
        type: row.type,
        source: row,
      };
    }

    function currentTradeEndpoint(selection) {
      if (!selection) {
        return null;
      }
      return rowToTradeEndpoint(selection.kind, findTradeRow(selection.kind, selection.itemNo));
    }

    function canPairTradeKinds(fromKind, toKind) {
      return isTradeKindPairAllowed(fromKind, toKind);
    }

    function warehouseOwnsCity(warehouseEndpoint, cityEndpoint) {
      return !!(
        warehouseEndpoint &&
        cityEndpoint &&
        cityEndpoint.kind === "city" &&
        cityEndpoint.isOwned &&
        getWarehouseNoForCity(cityEndpoint) === warehouseEndpoint.itemNo
      );
    }

    function isCoastalTradeCityEndpoint(cityEndpoint) {
      return !!(
        cityEndpoint &&
        cityEndpoint.kind === "city" &&
        hasAdjacentSeaCoordinate(cityEndpoint.x, cityEndpoint.y)
      );
    }

    function isSameTradeEndpoint(fromEndpoint, toEndpoint) {
      return !!(
        fromEndpoint &&
        toEndpoint &&
        fromEndpoint.kind === toEndpoint.kind &&
        fromEndpoint.itemNo != null &&
        fromEndpoint.itemNo === toEndpoint.itemNo
      );
    }

    function isTradeCandidate(fromEndpoint, toEndpoint) {
      if (!fromEndpoint || !toEndpoint) {
        return false;
      }
      if (isSameTradeEndpoint(fromEndpoint, toEndpoint)) {
        return false;
      }
      if (!canPairTradeKinds(fromEndpoint.kind, toEndpoint.kind)) {
        return false;
      }
      if (fromEndpoint.sphere !== toEndpoint.sphere) {
        return false;
      }
      var fromKind = fromEndpoint.kind;
      var toKind = toEndpoint.kind;

      if (
        (fromKind === "train" && toKind === "warehouse") ||
        (fromKind === "warehouse" && toKind === "train")
      ) {
        if (fromKind === "warehouse") {
          return carrierInOwnedBarracks(toEndpoint, fromEndpoint.sphere);
        }
        return true;
      }
      if (
        (fromKind === "train" && toKind === "barracks") ||
        (fromKind === "barracks" && toKind === "train") ||
        (fromKind === "merchant" && toKind === "barracks") ||
        (fromKind === "barracks" && toKind === "merchant")
      ) {
        return true;
      }
      if (
        (fromKind === "train" && toKind === "merchant") ||
        (fromKind === "merchant" && toKind === "train")
      ) {
        return true;
      }
      if (
        (fromKind === "train" && toKind === "train") ||
        (fromKind === "merchant" && toKind === "merchant")
      ) {
        return true;
      }
      if (
        (fromKind === "train" && toKind === "city") ||
        (fromKind === "city" && toKind === "train")
      ) {
        return true;
      }
      if (
        (fromKind === "warehouse" && toKind === "city") ||
        (fromKind === "city" && toKind === "warehouse")
      ) {
        var warehouseEndpoint = fromKind === "warehouse" ? fromEndpoint : toEndpoint;
        var cityEndpoint = fromKind === "city" ? fromEndpoint : toEndpoint;
        return warehouseOwnsCity(warehouseEndpoint, cityEndpoint);
      }
      if (
        (fromKind === "merchant" && toKind === "city") ||
        (fromKind === "city" && toKind === "merchant")
      ) {
        var coastalCity = fromKind === "city" ? fromEndpoint : toEndpoint;
        return isCoastalTradeCityEndpoint(coastalCity);
      }
      if (
        (fromKind === "warehouse" && toKind === "merchant") ||
        (fromKind === "merchant" && toKind === "warehouse")
      ) {
        if (fromKind === "warehouse") {
          return carrierInOwnedBarracks(toEndpoint, fromEndpoint.sphere);
        }
        return true;
      }
      return false;
    }

    function visibleTradeRows(kind, sphere, counterSelection, side) {
      if (!sphere) {
        return [];
      }
      var sourceRows =
        kind === "warehouse"
          ? $scope.sphereWarehouseRows || []
          : kind === "train"
            ? $scope.playerBaggageTrainRows || []
            : kind === "merchant"
              ? $scope.playerMerchantShipRows || []
              : kind === "barracks"
                ? $scope.tradeBarracksRows || []
                : $scope.tradeCityRows || [];
      var rows = sourceRows.filter(function (row) {
        return rowMatchesSelectedSphere(kind, row, sphere);
      });
      if (kind === "merchant") {
        rows.sort(compareMerchantShipPickerRows);
      }
      var counterEndpoint = currentTradeEndpoint(counterSelection);
      if (!counterEndpoint) {
        return rows.map(function (row) {
          return withTs17Cargo(kind, row);
        });
      }
      return rows
        .filter(function (row) {
          var candidate = rowToTradeEndpoint(kind, row);
          var fromEndpoint = side === "from" ? candidate : counterEndpoint;
          var toEndpoint = side === "to" ? candidate : counterEndpoint;
          return isTradeCandidate(fromEndpoint, toEndpoint);
        })
        .map(function (row) {
          return withTs17Cargo(kind, row);
        });
    }

    function tradeEndpointLabel(endpoint) {
      if (!endpoint) {
        return "Item";
      }
      if (endpoint.kind === "warehouse") {
        return "Warehouse " + endpoint.itemNo;
      }
      if (endpoint.kind === "train") {
        return "Baggage train " + endpoint.itemNo;
      }
      if (endpoint.kind === "merchant") {
        return "Merchant ship " + endpoint.itemNo;
      }
      if (endpoint.kind === "barracks") {
        return "Barracks " + endpoint.itemNo;
      }
      return "Trade city " + endpoint.itemNo + (endpoint.name ? " " + endpoint.name : "");
    }

    function tradeGoodsName(goodsId) {
      var label = toText(tradeGoodsLabelById[goodsId], "");
      return label || "goods " + goodsId;
    }

    function tradeCityEndpoint(fromEndpoint, toEndpoint) {
      if (fromEndpoint && fromEndpoint.kind === "city") {
        return fromEndpoint;
      }
      if (toEndpoint && toEndpoint.kind === "city") {
        return toEndpoint;
      }
      return null;
    }

    function isSellTrade(fromEndpoint, toEndpoint) {
      return !!(fromEndpoint && toEndpoint && fromEndpoint.kind !== "city" && toEndpoint.kind === "city");
    }

    function isMoveTrade(fromEndpoint, toEndpoint) {
      return !!(fromEndpoint && toEndpoint && !tradeCityEndpoint(fromEndpoint, toEndpoint));
    }

    function perTonForGoodsId(goodsId) {
      if (toInt(goodsId, null) === moneyGoodsId) {
        return Number.MAX_SAFE_INTEGER;
      }
      var key = tradeGoodsKeyById[goodsId];
      var match = null;
      ($scope.tradingCalcRows || []).forEach(function (row) {
        if (!match && row.key === key) {
          match = row;
        }
      });
      var perTon = match ? toNumber(match.perTon, 0) : 0;
      return perTon > 0 ? perTon : 1;
    }

    function addSlotQty(slots, goodsId, qty) {
      goodsId = toInt(goodsId, null);
      qty = Math.max(0, toInt(qty, 0));
      if (goodsId === moneyGoodsId) {
        return;
      }
      if (goodsId == null || goodsId <= 0 || qty <= 0) {
        return;
      }
      var i;
      for (i = 0; i < slots.length; i++) {
        if (slots[i].goodsId === goodsId) {
          slots[i].qty += qty;
          return;
        }
      }
      for (i = 0; i < slots.length; i++) {
        if (slots[i].qty <= 0) {
          slots[i].goodsId = goodsId;
          slots[i].qty = qty;
          return;
        }
      }
      slots.push({ goodsId: goodsId, qty: qty });
    }

    function removeSlotQty(slots, goodsId, qty) {
      goodsId = toInt(goodsId, null);
      qty = Math.max(0, toInt(qty, 0));
      if (goodsId === moneyGoodsId) {
        return;
      }
      if (goodsId == null || qty <= 0) {
        return;
      }
      for (var i = 0; i < slots.length; i++) {
        if (slots[i].goodsId !== goodsId) {
          continue;
        }
        slots[i].qty -= qty;
        if (slots[i].qty <= 0) {
          slots[i].goodsId = null;
          slots[i].qty = 0;
        }
        return;
      }
    }

    function reportCarrierSlots(source) {
      var slots = [
        { goodsId: null, qty: 0 },
        { goodsId: null, qty: 0 },
      ];
      addSlotQty(slots, source && source.goods1, source && source.quantity1);
      addSlotQty(slots, source && source.goods2, source && source.quantity2);
      return slots;
    }

    function ts01Rows() {
      var sheet = ($scope.masterData && $scope.masterData.turnSheet) || {};
      return sheet.tsTransferGoods || sheet.TSTransferGoods || $scope.transportGoodsRows || [];
    }

    function readTs01Field(row, names) {
      if (!row) {
        return 0;
      }
      var i;
      for (i = 0; i < names.length; i++) {
        if (row[names[i]] != null && row[names[i]] !== "") {
          return Math.max(0, toInt(row[names[i]], 0));
        }
      }
      return 0;
    }

    function ts01QtyForGoods(row, goodsId) {
      var key = tradeGoodsKeyById[goodsId];
      if (key === "money") {
        return readTs01Field(row, ["louisdore", "Louisdore"]);
      }
      if (key === "ectPts") {
        return readTs01Field(row, ["ecPts", "EcPts"]);
      }
      if (key === "wood") {
        return readTs01Field(row, ["wood", "Wood"]);
      }
      if (key === "horses") {
        return readTs01Field(row, ["horses", "Horses"]);
      }
      if (key === "textiles") {
        return readTs01Field(row, ["textiles", "Textiles"]);
      }
      return 0;
    }

    function barracksHeldQty(endpoint, goodsId) {
      var key = tradeGoodsKeyById[goodsId];
      var qty = Math.max(0, toInt(key ? endpoint.source[key] : 0, 0));
      var itemNo = toInt(endpoint.itemNo, null);
      if (itemNo == null) {
        return qty;
      }
      var delta = 0;
      ts01Rows().forEach(function (row) {
        var moved = ts01QtyForGoods(row, goodsId);
        if (moved <= 0) {
          return;
        }
        var fromNo = toInt(row.from != null ? row.from : row.From, null);
        var toNo = toInt(row.to != null ? row.to : row.To, null);
        if (fromNo === itemNo) {
          delta -= moved;
        }
        if (toNo === itemNo) {
          delta += moved;
        }
      });
      return Math.max(0, qty + delta);
    }

    function readReportGoodsQty(endpoint, goodsId) {
      if (!endpoint || !endpoint.source) {
        return 0;
      }
      if (endpoint.kind === "barracks") {
        return barracksHeldQty(endpoint, goodsId);
      }
      if (toInt(goodsId, null) === moneyGoodsId) {
        return Math.max(0, toInt(endpoint.source.money, 0));
      }
      if (endpoint.kind === "train" || endpoint.kind === "merchant") {
        return getTradeTrainStockByGoodsId(endpoint.source, goodsId);
      }
      var key = tradeGoodsKeyById[goodsId];
      return Math.max(0, toInt(key ? endpoint.source[key] : 0, 0));
    }

    function projectMoneyQty(endpoint, throughSection) {
      if (!endpoint) {
        return 0;
      }
      var qty = readReportGoodsQty(endpoint, moneyGoodsId);
      eachSavedCargoOrder(function (order) {
        if (order.goodsId !== moneyGoodsId) {
          return;
        }
        if (orderMatchesEndpoint(endpoint, order.toNo)) {
          qty += order.quantity;
        } else if (orderMatchesEndpoint(endpoint, order.fromNo)) {
          qty = Math.max(0, qty - order.quantity);
        }
      }, throughSection);
      return qty;
    }

    function eachSavedCargoOrder(visitor, throughSection) {
      function visit(sectionKey, rows) {
        (rows || []).forEach(function (row) {
          var marker = toText(row && row.rowMarker, "").toUpperCase();
          if (marker && marker !== tradeRowMarker) {
            return;
          }
          var goodsId = toInt(row && row.goods, null);
          var quantity = Math.max(0, toInt(row && row.quantity, 0));
          var fromNo = toInt(
            sectionKey === "ts17" ? row && row.from : row && (row.source != null ? row.source : row.from),
            null,
          );
          var toNo = toInt(
            sectionKey === "ts17" ? row && row.to : row && (row.destination != null ? row.destination : row.to),
            null,
          );
          if (goodsId == null || quantity <= 0 || fromNo == null || toNo == null) {
            return;
          }
          visitor({ goodsId: goodsId, quantity: quantity, fromNo: fromNo, toNo: toNo });
        });
      }

      visit("ts17", $scope.ts17Rows);
      if (throughSection !== "ts17") {
        visit("ts19", $scope.ts19Rows);
      }
    }

    function orderMatchesEndpoint(endpoint, itemNo) {
      return !!(
        endpoint &&
        toInt(itemNo, null) === endpoint.itemNo &&
        resolveTradeKind(itemNo) === endpoint.kind
      );
    }

    function projectCarrierSlots(endpoint, throughSection) {
      var slots = reportCarrierSlots(endpoint && endpoint.source);
      eachSavedCargoOrder(function (order) {
        if (orderMatchesEndpoint(endpoint, order.toNo)) {
          addSlotQty(slots, order.goodsId, order.quantity);
        } else if (orderMatchesEndpoint(endpoint, order.fromNo)) {
          removeSlotQty(slots, order.goodsId, order.quantity);
        }
      }, throughSection);
      return slots;
    }

    function projectGoodsQty(endpoint, goodsId, throughSection) {
      if (!endpoint || goodsId == null) {
        return 0;
      }
      if (toInt(goodsId, null) === moneyGoodsId) {
        return projectMoneyQty(endpoint, throughSection);
      }
      if (endpoint.kind === "train" || endpoint.kind === "merchant") {
        var total = 0;
        projectCarrierSlots(endpoint, throughSection).forEach(function (slot) {
          if (slot.goodsId === goodsId) {
            total += Math.max(0, slot.qty);
          }
        });
        return total;
      }
      var qty = readReportGoodsQty(endpoint, goodsId);
      eachSavedCargoOrder(function (order) {
        if (order.goodsId !== goodsId) {
          return;
        }
        if (orderMatchesEndpoint(endpoint, order.toNo)) {
          qty += order.quantity;
        } else if (orderMatchesEndpoint(endpoint, order.fromNo)) {
          qty = Math.max(0, qty - order.quantity);
        }
      }, throughSection);
      return qty;
    }

    function copyTradeRow(row) {
      var copy = {};
      var key;
      for (key in row) {
        if (Object.prototype.hasOwnProperty.call(row, key)) {
          copy[key] = row[key];
        }
      }
      return copy;
    }

    function rowMatchesSelectedSphere(kind, row, sphere) {
      if (!sphere || !row) {
        return false;
      }
      if (kind === "warehouse") {
        return sphereForWarehouseNo(row.itemNo) === sphere;
      }
      return (row.sphere || getSphereForCoordinates(row.x, row.y)) === sphere;
    }

    function withTs17Cargo(kind, row) {
      if (!row) {
        return row;
      }
      var endpoint = rowToTradeEndpoint(kind, row);
      if (!endpoint) {
        return row;
      }
      var shown = copyTradeRow(row);
      if (kind === "train" || kind === "merchant") {
        var slots = projectCarrierSlots(endpoint, "ts17");
        shown.goods1 = slots[0] ? slots[0].goodsId : null;
        shown.quantity1 = slots[0] ? slots[0].qty : 0;
        shown.goods2 = slots[1] ? slots[1].goodsId : null;
        shown.quantity2 = slots[1] ? slots[1].qty : 0;
        return shown;
      }
      tradingGoodsConfig.forEach(function (good) {
        shown[good.key] = projectGoodsQty(endpoint, good.goodsId, "ts17");
      });
      return shown;
    }

    function measureCarrierSlots(slots) {
      var tons = 0;
      var names = [];
      (slots || []).forEach(function (slot) {
        if (!slot || !slot.goodsId || slot.qty <= 0) {
          return;
        }
        tons += slot.qty / perTonForGoodsId(slot.goodsId);
        names.push(tradeGoodsName(slot.goodsId));
      });
      return { tons: tons, names: names };
    }

    function carrierLoadLimit(endpoint) {
      if (!endpoint) {
        return 0;
      }
      if (endpoint.kind === "train") {
        return baggageTrainLoadTons;
      }
      if (endpoint.kind === "merchant") {
        var catalog = ($scope.masterData && ($scope.masterData.rulesCatalog || $scope.masterData.RulesCatalog)) || {};
        var lookup = boardingSharedFactory.buildShipCapacityLookupByType({
          ships: catalog.ships || catalog.Ships || [],
        });
        return boardingSharedFactory.getCatalogShipLoadCapacity({ type: endpoint.type }, lookup);
      }
      return 0;
    }

    function formatTons(value) {
      var rounded = Math.round((toNumber(value, 0) || 0) * 10) / 10;
      if (Math.abs(rounded - Math.round(rounded)) < 0.05) {
        return String(Math.round(rounded));
      }
      return rounded.toFixed(1);
    }

    function formatTradeCoordinate(endpoint) {
      if (!endpoint || endpoint.x == null || endpoint.y == null) {
        return "no coordinate";
      }
      return endpoint.x + "/" + endpoint.y;
    }

    function isWarehouseOwnedCityTrade(fromEndpoint, toEndpoint) {
      if (!fromEndpoint || !toEndpoint) {
        return false;
      }
      if (fromEndpoint.kind === "warehouse" && toEndpoint.kind === "city") {
        return warehouseOwnsCity(fromEndpoint, toEndpoint);
      }
      if (toEndpoint.kind === "warehouse" && fromEndpoint.kind === "city") {
        return warehouseOwnsCity(toEndpoint, fromEndpoint);
      }
      return false;
    }

    function carrierInOwnedBarracks(carrier, sphere) {
      if (!carrier || carrier.x == null || carrier.y == null) {
        return false;
      }
      var match = null;
      ($scope.tradeBarracksRows || []).some(function (barracks) {
        if (
          toInt(barracks.x, null) === carrier.x &&
          toInt(barracks.y, null) === carrier.y
        ) {
          match = barracks;
          return true;
        }
        return false;
      });
      if (!match) {
        return false;
      }
      var barracksSphere = match.sphere || getSphereForCoordinates(match.x, match.y);
      return !sphere || barracksSphere === sphere;
    }

    function warehouseLoadIntoCarrier(fromEndpoint, toEndpoint) {
      if (!fromEndpoint || !toEndpoint || fromEndpoint.kind !== "warehouse") {
        return null;
      }
      if (toEndpoint.kind !== "merchant" && toEndpoint.kind !== "train") {
        return null;
      }
      return { warehouse: fromEndpoint, carrier: toEndpoint };
    }

    function warehouseLoadBlockReason(fromEndpoint, toEndpoint) {
      var load = warehouseLoadIntoCarrier(fromEndpoint, toEndpoint);
      if (!load) {
        return null;
      }
      if (load.warehouse.sphere !== load.carrier.sphere) {
        return (
          tradeEndpointLabel(load.warehouse) +
          " and " +
          tradeEndpointLabel(load.carrier) +
          " are in different spheres."
        );
      }
      if (!carrierInOwnedBarracks(load.carrier, load.warehouse.sphere)) {
        return (
          tradeEndpointLabel(load.carrier) +
          " must be in a barracks you own in the same sphere."
        );
      }
      return null;
    }

    function getTs17BlockReason(fromEndpoint, toEndpoint) {
      if (!fromEndpoint || !toEndpoint) {
        return "Select a From item and a To item first.";
      }
      if (isWarehouseOwnedCityTrade(fromEndpoint, toEndpoint)) {
        return null;
      }
      var warehouseLoadReason = warehouseLoadBlockReason(fromEndpoint, toEndpoint);
      if (warehouseLoadIntoCarrier(fromEndpoint, toEndpoint)) {
        return warehouseLoadReason;
      }
      if (
        toEndpoint.kind === "warehouse" &&
        (fromEndpoint.kind === "train" || fromEndpoint.kind === "merchant")
      ) {
        return (
          "TS17 cannot unload " +
          tradeEndpointLabel(fromEndpoint) +
          " to " +
          tradeEndpointLabel(toEndpoint) +
          "."
        );
      }
      if (
        fromEndpoint.x == null ||
        fromEndpoint.y == null ||
        toEndpoint.x == null ||
        toEndpoint.y == null ||
        fromEndpoint.x !== toEndpoint.x ||
        fromEndpoint.y !== toEndpoint.y
      ) {
        return (
          "TS17 needs the same coordinate. " +
          tradeEndpointLabel(fromEndpoint) +
          " is at " +
          formatTradeCoordinate(fromEndpoint) +
          " and " +
          tradeEndpointLabel(toEndpoint) +
          " is at " +
          formatTradeCoordinate(toEndpoint) +
          "."
        );
      }
      return null;
    }

    function getTransferBlockReason(sectionKey, fromEndpoint, toEndpoint, goodsId, quantity, repeatCount) {
      var repeats = Math.max(1, toInt(repeatCount, 1));
      var requiredQty = quantity * repeats;
      var warehouseLoadReason = warehouseLoadBlockReason(fromEndpoint, toEndpoint);
      if (warehouseLoadReason) {
        return warehouseLoadReason;
      }
      if (isSameTradeEndpoint(fromEndpoint, toEndpoint)) {
        return tradeEndpointLabel(fromEndpoint) + " cannot be both From and To.";
      }
      if (sectionKey === "ts17") {
        var positionReason = getTs17BlockReason(fromEndpoint, toEndpoint);
        if (positionReason) {
          return positionReason;
        }
      } else if (!fromEndpoint || !toEndpoint || fromEndpoint.sphere !== toEndpoint.sphere) {
        return "TS19 needs both items in the same sphere.";
      }

      var available = projectGoodsQty(fromEndpoint, goodsId);
      var isMoney = toInt(goodsId, null) === moneyGoodsId;
      if (isMoney) {
        if (requiredQty > available) {
          return (
            tradeEndpointLabel(fromEndpoint) +
            " has " +
            available +
            " Money available. The quantity is " +
            requiredQty +
            (repeats > 1 ? " (" + quantity + " x " + repeats + ")." : ".")
          );
        }
        return null;
      }
      if (requiredQty > available) {
        return (
          tradeEndpointLabel(fromEndpoint) +
          " has " +
          available +
          " " +
          tradeGoodsName(goodsId) +
          ". The quantity is " +
          requiredQty +
          (repeats > 1 ? " (" + quantity + " x " + repeats + ")." : ".")
        );
      }

      if (toEndpoint.kind === "train" || toEndpoint.kind === "merchant") {
        var slots = projectCarrierSlots(toEndpoint);
        addSlotQty(slots, goodsId, requiredQty);
        var measured = measureCarrierSlots(slots);
        var limit = carrierLoadLimit(toEndpoint);
        if (!(limit > 0)) {
          return tradeEndpointLabel(toEndpoint) + " has no loading capacity for its ship type.";
        }
        if (measured.tons > limit + 0.0001) {
          return (
            tradeEndpointLabel(toEndpoint) +
            " would hold " +
            formatTons(measured.tons) +
            " tons of " +
            measured.names.join(" and ") +
            ". Its loading capacity is " +
            limit +
            " tons."
          );
        }
      }

      return null;
    }

    function joinGoodsNames(names) {
      if (!names || names.length === 0) {
        return "";
      }
      if (names.length === 1) {
        return names[0];
      }
      if (names.length === 2) {
        return names[0] + " and " + names[1];
      }
      return names.slice(0, names.length - 1).join(", ") + " and " + names[names.length - 1];
    }

    function getCarrierGoodsTypeWarning(toEndpoint, goodsId, quantity) {
      if (!toEndpoint || (toEndpoint.kind !== "train" && toEndpoint.kind !== "merchant")) {
        return null;
      }
      if (toInt(goodsId, null) === moneyGoodsId) {
        return null;
      }
      var slots = projectCarrierSlots(toEndpoint);
      addSlotQty(slots, goodsId, quantity);
      var measured = measureCarrierSlots(slots);
      if (measured.names.length <= 2) {
        return null;
      }
      return (
        tradeEndpointLabel(toEndpoint) +
        " would carry " +
            measured.names.join(" and ") +
        ". It can hold two goods types."
      );
    }

    function getTradeRepeatCount(fromEndpoint, toEndpoint, row) {
      if (!isSellTrade(fromEndpoint, toEndpoint)) {
        return 1;
      }
      var parsed = Math.round(toNumber(row && row.n, 1));
      return parsed > 0 ? parsed : 1;
    }

    function buildTradeRecords(goodsId, quantity, fromNo, toNo, repeatCount) {
      var repeats = Math.max(1, toInt(repeatCount, 1));
      var records = [];
      for (var i = 0; i < repeats; i++) {
        records.push({
          goods: goodsId,
          quantity: quantity,
          fromNo: fromNo,
          toNo: toNo,
          rowMarker: tradeRowMarker,
        });
      }
      return records;
    }

    function getTurnSheetRows(sectionKey) {
      return sectionKey === "ts17" ? ($scope.ts17Rows || []) : ($scope.ts19Rows || []);
    }

    function buildTurnSheetTriplets(rows) {
      var triplets = [];
      var byOrderNo = {};
      (rows || []).forEach(function (row) {
        var orderNo = toInt(row && row.orderNo, null);
        if (orderNo == null) {
          return;
        }
        byOrderNo[orderNo] = row;
      });

      for (var i = 1; i <= 6; i++) {
        triplets.push([
          byOrderNo[i] || null,
          byOrderNo[i + 6] || null,
          byOrderNo[i + 12] || null,
        ]);
      }
      return triplets;
    }

    function refreshTurnSheetTriplets() {
      $scope.ts17Triplets = buildTurnSheetTriplets($scope.ts17Rows || []);
      $scope.ts19Triplets = buildTurnSheetTriplets($scope.ts19Rows || []);
    }

    function setTurnSheetRows(sectionKey, rows) {
      if (sectionKey === "ts17") {
        $scope.ts17Rows = rows;
      } else {
        $scope.ts19Rows = rows;
      }
      refreshTurnSheetTriplets();
      refreshVisibleTradePickerRows();
    }

    function setTradeSyncMessage(text, type) {
      $scope.tradeSyncMessage = text || null;
      $scope.tradeSyncMessageType = type || "warning";
    }

    function clearTradeSyncMessage() {
      $scope.tradeSyncMessage = null;
      $scope.tradeSyncMessageType = "warning";
    }

    function getWarehouseNoForCity(city) {
      var sphere = boardingSharedFactory.getSphereFromCoordinates(city && city.x, city && city.y);
      if (sphere === "Europe") {
        return 1;
      }
      if (sphere === "Caribbean") {
        return 2;
      }
      if (sphere === "India") {
        return 3;
      }
      return null;
    }

    function buildTradeRecordPlan(sectionKey, targetRow) {
      var fromEndpoint = currentTradeEndpoint($scope.selectedTradeFrom);
      var toEndpoint = currentTradeEndpoint($scope.selectedTradeTo);
      if (!fromEndpoint || !toEndpoint) {
        return { error: "Select a From item and a To item first.", records: [] };
      }
      if (!targetRow) {
        return { error: "Select a goods row first.", records: [] };
      }

      var goodsId = toInt(targetRow.goodsId, null);
      if (goodsId == null) {
        goodsId = tradeGoodsIdByKey[targetRow.key];
      }
      var quantity = Math.max(0, Math.round(toNumber(targetRow.qty, 0)));
      if (goodsId == null) {
        return { error: "That goods row cannot be written.", records: [] };
      }
      if (quantity <= 0) {
        return { error: "Enter a quantity.", records: [] };
      }
      var repeatCount = getTradeRepeatCount(fromEndpoint, toEndpoint, targetRow);

      var blockReason = getTransferBlockReason(
        sectionKey,
        fromEndpoint,
        toEndpoint,
        goodsId,
        quantity,
        repeatCount,
      );
      if (blockReason) {
        return { error: blockReason, records: [] };
      }

      return {
        error: null,
        warning: getCarrierGoodsTypeWarning(toEndpoint, goodsId, quantity * repeatCount),
        records: buildTradeRecords(goodsId, quantity, fromEndpoint.itemNo, toEndpoint.itemNo, repeatCount),
      };
    }

    function getWritableRowsWithCapacityCheck(sectionKey, recordsToWrite) {
      var existingRows = angular.copy(getTurnSheetRows(sectionKey) || []);
      var byOrderNo = {};
      (existingRows || []).forEach(function (row) {
        byOrderNo[toInt(row && row.orderNo, 0)] = row;
      });

      var availableRows = [];
      for (var orderNo = 1; orderNo <= tradeTurnSheetMaxRows; orderNo++) {
        var row = byOrderNo[orderNo];
        if (!row) {
          row = { turnId: $scope.masterData.turnId, orderNo: orderNo };
          existingRows.push(row);
          byOrderNo[orderNo] = row;
        }
        if (!toOccupiedInt(row.goods, null) || !toOccupiedInt(row.quantity, null)) {
          availableRows.push(row);
        }
      }

      if (availableRows.length < recordsToWrite.length) {
        return {
          hasCapacity: false,
          rows: existingRows,
        };
      }

      for (var i = 0; i < recordsToWrite.length; i++) {
        var record = recordsToWrite[i];
        var targetRow = availableRows[i];
        targetRow.goods = record.goods;
        targetRow.quantity = record.quantity;
        targetRow.rowMarker = record.rowMarker;
        if (sectionKey === "ts17") {
          targetRow.from = record.fromNo;
          targetRow.to = record.toNo;
        } else {
          targetRow.source = record.fromNo;
          targetRow.destination = record.toNo;
        }
      }

      existingRows.sort(function (left, right) {
        return toInt(left && left.orderNo, 0) - toInt(right && right.orderNo, 0);
      });

      return {
        hasCapacity: true,
        rows: existingRows,
      };
    }

    function getPostTypeForSection(sectionKey) {
      return sectionKey === "ts17" ? "TradeAndLoading1" : "TradeAndLoading2";
    }

    function normalizeTurnSheetRow(sectionKey, row) {
      row = row || {};
      var normalized = {
        turnId: row.turnId != null ? row.turnId : row.TurnId,
        orderNo: toInt(row.orderNo != null ? row.orderNo : row.OrderNo, null),
        goods: toOccupiedInt(row.goods != null ? row.goods : row.Goods, null),
        quantity: toOccupiedInt(row.quantity != null ? row.quantity : row.Quantity, null),
        rowMarker: toText(row.rowMarker != null ? row.rowMarker : row.RowMarker, ""),
      };

      if (!normalized.rowMarker) {
        normalized.rowMarker = null;
      }

      if (sectionKey === "ts17") {
        normalized.from = toOccupiedInt(row.from != null ? row.from : row.From, null);
        normalized.to = toOccupiedInt(row.to != null ? row.to : row.To, null);
      } else {
        normalized.source = toOccupiedInt(row.source != null ? row.source : row.Source, null);
        normalized.destination = toOccupiedInt(
          row.destination != null ? row.destination : row.Destination,
          null,
        );
      }

      return normalized;
    }

    function loadTradeTurnSheetRows() {
      var turnId = $scope.masterData && $scope.masterData.turnId;
      if (!turnId || turnId === "Unknown") {
        $scope.ts17Rows = [];
        $scope.ts19Rows = [];
        refreshTurnSheetTriplets();
        refreshVisibleTradePickerRows();
        return $q.when([]);
      }

      return $q
        .all([
          turnSheetFactory.getTSTradeAndLoading1(turnId),
          turnSheetFactory.getTSTradeAndLoading2(turnId),
        ])
        .then(function (result) {
          var ts17Rows = (result[0] || []).map(function (row) {
            return normalizeTurnSheetRow("ts17", row);
          });
          var ts19Rows = (result[1] || []).map(function (row) {
            return normalizeTurnSheetRow("ts19", row);
          });
          ts17Rows.sort(function (left, right) {
            return toInt(left && left.orderNo, 0) - toInt(right && right.orderNo, 0);
          });
          ts19Rows.sort(function (left, right) {
            return toInt(left && left.orderNo, 0) - toInt(right && right.orderNo, 0);
          });
          $scope.ts17Rows = ts17Rows;
          $scope.ts19Rows = ts19Rows;
          refreshTurnSheetTriplets();
          refreshVisibleTradePickerRows();
          refreshTradingCalcStocks();
          return result || [];
        });
    }

    function applyTradeRowsToSection(sectionKey, targetRow) {
      clearTradeSyncMessage();
      var tradePlan = buildTradeRecordPlan(sectionKey, targetRow);
      if (tradePlan.error) {
        setTradeSyncMessage(tradePlan.error, "warning");
        return $q.when(false);
      }

      if (!tradePlan.records.length) {
        setTradeSyncMessage("Enter a quantity.", "warning");
        return $q.when(false);
      }

      var writable = getWritableRowsWithCapacityCheck(sectionKey, tradePlan.records);
      if (!writable.hasCapacity) {
        setTradeSyncMessage("Not enough empty rows in " + (sectionKey === "ts17" ? "TS17" : "TS19") + ". No rows written.", "danger");
        return $q.when(false);
      }

      return turnSheetFactory
        .postTSRecords(writable.rows, getPostTypeForSection(sectionKey))
        .then(function () {
          setTurnSheetRows(sectionKey, writable.rows);
          var wroteText =
            "Wrote " + tradePlan.records.length + " TRADE rows to " + (sectionKey === "ts17" ? "TS17" : "TS19") + ".";
          if (tradePlan.warning) {
            setTradeSyncMessage(wroteText + " " + tradePlan.warning, "warning");
          } else {
            setTradeSyncMessage(wroteText, "success");
          }
          return loadTradeTurnSheetRows().then(function () {
            return true;
          });
        }, function () {
          setTradeSyncMessage("Failed to write rows to " + (sectionKey === "ts17" ? "TS17" : "TS19") + ".", "danger");
          return false;
        });
    }

    function clearTradeOrderValues(sectionKey, row) {
      if (!row) {
        return;
      }
      row.goods = null;
      row.quantity = null;
      row.rowMarker = null;
      if (sectionKey === "ts17") {
        row.from = null;
        row.to = null;
      } else {
        row.source = null;
        row.destination = null;
      }
    }

    function clearTradeRowsFromSection(sectionKey) {
      clearTradeSyncMessage();
      var rows = angular.copy(getTurnSheetRows(sectionKey) || []);
      var changed = 0;

      rows.forEach(function (row) {
        if (toText(row && row.rowMarker, "") !== tradeRowMarker) {
          return;
        }
        changed++;
        clearTradeOrderValues(sectionKey, row);
      });

      if (!changed) {
        setTradeSyncMessage("No TRADE rows found in " + (sectionKey === "ts17" ? "TS17" : "TS19") + ".", "warning");
        return $q.when(false);
      }

      return turnSheetFactory
        .postTSRecords(rows, getPostTypeForSection(sectionKey))
        .then(function () {
          setTurnSheetRows(sectionKey, rows);
          setTradeSyncMessage("Cleared " + changed + " TRADE rows from " + (sectionKey === "ts17" ? "TS17" : "TS19") + ".", "success");
          return loadTradeTurnSheetRows().then(function () {
            return true;
          });
        }, function () {
          setTradeSyncMessage("Failed to clear TRADE rows from " + (sectionKey === "ts17" ? "TS17" : "TS19") + ".", "danger");
          return false;
        });
    }

    $scope.masterData = masterData;
    $scope.activeTradeTab = "trading";
    $scope.tradeRows = [];
    $scope.playerBaggageTrainRows = [];
    $scope.playerMerchantShipRows = [];
    $scope.tradeCityRows = [];
    $scope.tradeBarracksRows = [];
    $scope.ownedTradeCityRows = [];
    $scope.visibleTradeCityRows = [];
    $scope.sphereWarehouseRows = [];
    $scope.availableTradeWarehouseRows = [];
    $scope.availableTradeBaggageTrainRows = [];
    $scope.availableTradeMerchantShipRows = [];
    $scope.tradeSphereChoices = [
      { key: "Europe", label: "Europe" },
      { key: "Caribbean", label: "Caribbean" },
      { key: "India", label: "India" },
    ];
    $scope.tradePickerKindChoices = [
      { key: "city", label: "Trade City" },
      { key: "warehouse", label: "Warehouse" },
      { key: "barracks", label: "Barracks" },
      { key: "train", label: "Baggage Train" },
      { key: "merchant", label: "Merchant Ship" },
    ];
    $scope.selectedTradeFrom = null;
    $scope.selectedTradeTo = null;
    $scope.tradePickerModal = {
      isOpen: false,
      side: null,
      selectedSphere: null,
      selectedKind: null,
      lockedSphere: null,
    };
    $scope.visibleTradePickerCityRows = [];
    $scope.visibleTradePickerWarehouseRows = [];
    $scope.visibleTradePickerBarracksRows = [];
    $scope.visibleTradePickerTrainRows = [];
    $scope.visibleTradePickerMerchantRows = [];
    $scope.tradingCalcRows = tradingGoodsConfig.map(createTradingCalcRow);
    $scope.ts17Rows = [];
    $scope.ts19Rows = [];
    $scope.ts17Triplets = [];
    $scope.ts19Triplets = [];
    $scope.tradeSyncMessage = null;
    $scope.tradeSyncMessageType = "warning";
    $scope.hasNewFederationColumn = false;
    $scope.isLoading = false;
    $scope.loadError = null;

    tradeBoardingFactory.attach($scope, turnSheetFactory);
    tradeTransportGoodsFactory.attach($scope);

    $scope.refreshTradingFromBarracksHoldings = function () {
      refreshVisibleTradePickerRows();
      refreshTradingCalcStocks();
    };

    $scope.selectTradeTab = function (tabKey) {
      var nextTab =
        tabKey && Object.prototype.hasOwnProperty.call(validTradeTabs, tabKey)
          ? tabKey
          : "trading";
      var enteringTransport =
        nextTab === "transportGoods" && $scope.activeTradeTab !== "transportGoods";
      $scope.activeTradeTab = nextTab;
      if (enteringTransport) {
        $scope.loadTransportGoods();
      }
    };

    $scope.sameNullableInt = function (left, right) {
      return parseInt(left, 10) === parseInt(right, 10);
    };

    function isPickerSide(side) {
      return side === "from" || side === "to";
    }

    function getSelectionForSide(side) {
      if (side === "from") {
        return $scope.selectedTradeFrom;
      }
      if (side === "to") {
        return $scope.selectedTradeTo;
      }
      return null;
    }

    function setSelectionForSide(side, selection) {
      if (side === "from") {
        $scope.selectedTradeFrom = selection;
      } else if (side === "to") {
        $scope.selectedTradeTo = selection;
      }
    }

    function getCounterSelectionForSide(side) {
      return side === "from" ? $scope.selectedTradeTo : $scope.selectedTradeFrom;
    }

    function isTradeKindPairAllowed(firstKind, secondKind) {
      if (!firstKind || !secondKind) {
        return false;
      }
      if (firstKind === secondKind) {
        return firstKind === "train" || firstKind === "merchant";
      }
      if (
        (firstKind === "train" && secondKind === "warehouse") ||
        (firstKind === "warehouse" && secondKind === "train")
      ) {
        return true;
      }
      if (
        (firstKind === "train" && secondKind === "merchant") ||
        (firstKind === "merchant" && secondKind === "train")
      ) {
        return true;
      }
      if (
        (firstKind === "train" && secondKind === "city") ||
        (firstKind === "city" && secondKind === "train")
      ) {
        return true;
      }
      if (
        (firstKind === "warehouse" && secondKind === "city") ||
        (firstKind === "city" && secondKind === "warehouse")
      ) {
        return true;
      }
      if (
        (firstKind === "merchant" && secondKind === "city") ||
        (firstKind === "city" && secondKind === "merchant")
      ) {
        return true;
      }
      if (
        (firstKind === "warehouse" && secondKind === "merchant") ||
        (firstKind === "merchant" && secondKind === "warehouse")
      ) {
        return true;
      }
      if (
        (firstKind === "barracks" && secondKind === "train") ||
        (firstKind === "train" && secondKind === "barracks") ||
        (firstKind === "barracks" && secondKind === "merchant") ||
        (firstKind === "merchant" && secondKind === "barracks")
      ) {
        return true;
      }
      return false;
    }

    function getAvailablePickerRows(side, kind, sphere) {
      if (!isPickerSide(side) || !kind || !sphere) {
        return [];
      }
      return visibleTradeRows(kind, sphere, getCounterSelectionForSide(side), side);
    }

    function refreshVisibleTradePickerRows() {
      var modal = $scope.tradePickerModal || {};
      $scope.visibleTradePickerCityRows = getAvailablePickerRows(modal.side, "city", modal.selectedSphere);
      $scope.visibleTradePickerWarehouseRows = getAvailablePickerRows(modal.side, "warehouse", modal.selectedSphere);
      $scope.visibleTradePickerBarracksRows = getAvailablePickerRows(modal.side, "barracks", modal.selectedSphere);
      $scope.visibleTradePickerTrainRows = getAvailablePickerRows(modal.side, "train", modal.selectedSphere);
      $scope.visibleTradePickerMerchantRows = getAvailablePickerRows(modal.side, "merchant", modal.selectedSphere);
    }

    function pickFirstEnabledKind(side) {
      var counterEndpoint = currentTradeEndpoint(getCounterSelectionForSide(side));
      var match = null;
      ($scope.tradePickerKindChoices || []).some(function (choice) {
        var kind = toText(choice && choice.key, "");
        if (!kind) {
          return false;
        }
        if (!counterEndpoint || isTradeKindPairAllowed(counterEndpoint.kind, kind)) {
          match = kind;
          return true;
        }
        return false;
      });
      return match;
    }

    function pickInitialKindForSphere(side, sphere) {
      if (!sphere) {
        return null;
      }
      var match = null;
      ($scope.tradePickerKindChoices || []).some(function (choice) {
        var kind = toText(choice && choice.key, "");
        if (!kind) {
          return false;
        }
        if (getAvailablePickerRows(side, kind, sphere).length > 0 && !$scope.isTradePickerKindDisabled(kind)) {
          match = kind;
          return true;
        }
        return false;
      });
      return match || pickFirstEnabledKind(side);
    }

    function closeTradePickerModal() {
      $scope.tradePickerModal.isOpen = false;
      $scope.tradePickerModal.side = null;
      $scope.tradePickerModal.selectedSphere = null;
      $scope.tradePickerModal.selectedKind = null;
      $scope.tradePickerModal.lockedSphere = null;
      refreshVisibleTradePickerRows();
    }

    $scope.getTradePickButtonLabel = function (side) {
      var endpoint = currentTradeEndpoint(getSelectionForSide(side));
      if (!endpoint) {
        return side === "to" ? "Pick To" : "Pick From";
      }
      return (side === "to" ? "To: " : "From: ") + tradeEndpointLabel(endpoint);
    };

    $scope.getTradePickButtonClass = function (side) {
      return currentTradeEndpoint(getSelectionForSide(side)) ? "btn-primary" : "btn-default";
    };

    $scope.openTradePicker = function (side) {
      if (!isPickerSide(side)) {
        return;
      }
      var ownEndpoint = currentTradeEndpoint(getSelectionForSide(side));
      var counterEndpoint = currentTradeEndpoint(getCounterSelectionForSide(side));
      $scope.tradePickerModal.isOpen = true;
      $scope.tradePickerModal.side = side;
      $scope.tradePickerModal.lockedSphere = counterEndpoint ? counterEndpoint.sphere : null;
      $scope.tradePickerModal.selectedSphere = counterEndpoint
        ? counterEndpoint.sphere
        : ownEndpoint
          ? ownEndpoint.sphere
          : null;
      $scope.tradePickerModal.selectedKind = ownEndpoint ? ownEndpoint.kind : null;

      if (
        $scope.tradePickerModal.selectedSphere &&
        !$scope.tradePickerModal.selectedKind &&
        counterEndpoint
      ) {
        $scope.tradePickerModal.selectedKind = pickInitialKindForSphere(
          side,
          $scope.tradePickerModal.selectedSphere,
        );
      }
      if (
        $scope.tradePickerModal.selectedKind &&
        $scope.isTradePickerKindDisabled($scope.tradePickerModal.selectedKind)
      ) {
        $scope.tradePickerModal.selectedKind = pickInitialKindForSphere(
          side,
          $scope.tradePickerModal.selectedSphere,
        );
      }
      refreshVisibleTradePickerRows();
    };

    $scope.closeTradePickerModal = function () {
      closeTradePickerModal();
    };

    $scope.selectTradePickerSphere = function (sphere) {
      var modal = $scope.tradePickerModal || {};
      if (!modal.isOpen || $scope.isTradePickerSphereDisabled(sphere)) {
        return;
      }
      modal.selectedSphere = sphere;
      if (modal.selectedKind && $scope.isTradePickerKindDisabled(modal.selectedKind)) {
        modal.selectedKind = modal.lockedSphere ? pickInitialKindForSphere(modal.side, sphere) : null;
      }
      refreshVisibleTradePickerRows();
    };

    $scope.selectTradePickerKind = function (kind) {
      var modal = $scope.tradePickerModal || {};
      if (!modal.isOpen || $scope.isTradePickerKindDisabled(kind)) {
        return;
      }
      modal.selectedKind = kind;
    };

    $scope.isTradePickerSphereDisabled = function (sphere) {
      var lockedSphere = $scope.tradePickerModal && $scope.tradePickerModal.lockedSphere;
      return !!lockedSphere && lockedSphere !== sphere;
    };

    $scope.getTradePickerRows = function (kind) {
      var modal = $scope.tradePickerModal || {};
      return getAvailablePickerRows(modal.side, kind, modal.selectedSphere);
    };

    $scope.isTradePickerKindDisabled = function (kind) {
      var modal = $scope.tradePickerModal || {};
      if (!modal.selectedSphere || !modal.side) {
        return true;
      }
      var counterEndpoint = currentTradeEndpoint(getCounterSelectionForSide(modal.side));
      if (!counterEndpoint) {
        return false;
      }
      return !isTradeKindPairAllowed(counterEndpoint.kind, kind);
    };

    $scope.pickTradeEndpointFromModal = function (kind, row) {
      if (!row) {
        return;
      }
      var modal = $scope.tradePickerModal || {};
      if (!modal.isOpen || !isPickerSide(modal.side)) {
        return;
      }
      var itemNo = toInt(row.itemNo, null);
      if (itemNo == null) {
        return;
      }
      setSelectionForSide(modal.side, { kind: kind, itemNo: itemNo });
      clearTradeSyncMessage();
      var fromEndpoint = currentTradeEndpoint($scope.selectedTradeFrom);
      var toEndpoint = currentTradeEndpoint($scope.selectedTradeTo);
      if (fromEndpoint && toEndpoint && !isTradeCandidate(fromEndpoint, toEndpoint)) {
        setSelectionForSide(modal.side === "from" ? "to" : "from", null);
      }
      clearTradingInputValues();
      $scope.clearTradingCalculatedValues();
      refreshTradingCalcStocks();
      closeTradePickerModal();
    };

    $scope.getTradePositionHint = function () {
      var fromEndpoint = currentTradeEndpoint($scope.selectedTradeFrom);
      var toEndpoint = currentTradeEndpoint($scope.selectedTradeTo);
      if (!fromEndpoint || !toEndpoint) {
        return "";
      }
      var loadReason = warehouseLoadBlockReason(fromEndpoint, toEndpoint);
      if (loadReason) {
        return loadReason;
      }
      var reason = getTs17BlockReason(fromEndpoint, toEndpoint);
      if (!reason) {
        return "TS17 and TS19 can both take this transfer.";
      }
      return reason + " TS19 can still write it.";
    };

    $scope.tradePositionHintIsWarning = function () {
      var fromEndpoint = currentTradeEndpoint($scope.selectedTradeFrom);
      var toEndpoint = currentTradeEndpoint($scope.selectedTradeTo);
      return !!(fromEndpoint && toEndpoint && getTs17BlockReason(fromEndpoint, toEndpoint));
    };

    $scope.tradeInvolvesCity = function () {
      var fromEndpoint = currentTradeEndpoint($scope.selectedTradeFrom);
      var toEndpoint = currentTradeEndpoint($scope.selectedTradeTo);
      return !!tradeCityEndpoint(fromEndpoint, toEndpoint);
    };

    $scope.isSellTrade = function () {
      var fromEndpoint = currentTradeEndpoint($scope.selectedTradeFrom);
      var toEndpoint = currentTradeEndpoint($scope.selectedTradeTo);
      return isSellTrade(fromEndpoint, toEndpoint);
    };

    $scope.getTradeUnitsSold = function (row) {
      var quantity = Math.max(0, Math.round(toNumber(row && row.qty, 0)));
      var repeats = Math.round(toNumber(row && row.n, 1));
      if (!(repeats > 0)) {
        repeats = 1;
      }
      return quantity * repeats;
    };

    $scope.isMoveTrade = function () {
      var fromEndpoint = currentTradeEndpoint($scope.selectedTradeFrom);
      var toEndpoint = currentTradeEndpoint($scope.selectedTradeTo);
      return isMoveTrade(fromEndpoint, toEndpoint);
    };

    $scope.getTradingEntryRows = function () {
      var rows = ($scope.tradingCalcRows || []).slice();
      var fromEndpoint = currentTradeEndpoint($scope.selectedTradeFrom);
      var toEndpoint = currentTradeEndpoint($scope.selectedTradeTo);
      if (!fromEndpoint || !toEndpoint) {
        return rows;
      }
      var moveTrade = isMoveTrade(fromEndpoint, toEndpoint);
      var fromIsCarrier = fromEndpoint.kind === "train" || fromEndpoint.kind === "merchant";
      var showDestinationGoods = toEndpoint.kind === "train" || toEndpoint.kind === "merchant";
      var fromRows = [];
      var destinationOnlyRows = [];
      rows.forEach(function (row) {
        var goodsId = toInt(row && row.goodsId, null);
        var fromQty = Math.max(0, toInt(row && row.fromStock, 0));
        var toQty = Math.max(0, toInt(row && row.toStock, 0));
        if (goodsId === moneyGoodsId) {
          if (fromIsCarrier || (moveTrade && fromQty > 0)) {
            fromRows.push(row);
          }
          return;
        }
        if (fromQty > 0) {
          fromRows.push(row);
          return;
        }
        if (showDestinationGoods && goodsId !== moneyGoodsId && toQty > 0) {
          destinationOnlyRows.push(row);
        }
      });
      return fromRows.concat(destinationOnlyRows);
    };

    $scope.isTradeEndpointSelected = function (kind, itemNo) {
      function matches(selection) {
        return !!(
          selection &&
          selection.kind === kind &&
          toInt(selection.itemNo, null) === toInt(itemNo, null)
        );
      }
      return matches($scope.selectedTradeFrom) || matches($scope.selectedTradeTo);
    };

    $scope.getVisibleTradeWarehouseRows = function () {
      return $scope.visibleTradePickerWarehouseRows;
    };

    $scope.getVisibleTradeBarracksRows = function () {
      return $scope.visibleTradePickerBarracksRows;
    };

    $scope.getVisibleTradeBaggageTrainRows = function () {
      return $scope.visibleTradePickerTrainRows;
    };

    $scope.getVisibleTradeMerchantShipRows = function () {
      return $scope.visibleTradePickerMerchantRows;
    };

    $scope.getVisibleTradeCityRows = function () {
      return $scope.visibleTradePickerCityRows;
    };

    $scope.clearTradingCalculatedValues = function () {
      ($scope.tradingCalcRows || []).forEach(function (row) {
        row.qtyS = 0;
        row.totalDirect = null;
        row.totalSell = null;
        row.profitLd = null;
      });
    };

    $scope.tradeOrderDeleting = false;

    $scope.switchTradePicks = function () {
      if (!$scope.selectedTradeFrom && !$scope.selectedTradeTo) {
        return;
      }
      var fromSelection = $scope.selectedTradeFrom;
      $scope.selectedTradeFrom = $scope.selectedTradeTo;
      $scope.selectedTradeTo = fromSelection;
      var swappedFrom = currentTradeEndpoint($scope.selectedTradeFrom);
      var swappedTo = currentTradeEndpoint($scope.selectedTradeTo);
      if (swappedFrom && swappedTo && !isTradeCandidate(swappedFrom, swappedTo)) {
        $scope.selectedTradeTo = null;
      }
      clearTradeSyncMessage();
      $scope.clearTradingCalculatedValues();
      refreshTradingCalcStocks();
    };

    $scope.tradeOrderHasValues = function (row) {
      return !!(
        row &&
        toOccupiedInt(row.goods, null) &&
        toOccupiedInt(row.quantity, null)
      );
    };

    $scope.deleteTradeOrder = function (sectionKey, row) {
      if (
        $scope.tradeOrderDeleting ||
        (sectionKey !== "ts17" && sectionKey !== "ts19") ||
        !$scope.tradeOrderHasValues(row)
      ) {
        return $q.when(false);
      }
      var orderNo = toInt(row.orderNo, null);
      if (orderNo == null) {
        return $q.when(false);
      }

      var rows = angular.copy(getTurnSheetRows(sectionKey) || []);
      var target = null;
      rows.forEach(function (candidate) {
        if (!target && toInt(candidate && candidate.orderNo, null) === orderNo) {
          target = candidate;
        }
      });
      if (!target) {
        return $q.when(false);
      }

      clearTradeSyncMessage();
      clearTradeOrderValues(sectionKey, target);
      $scope.tradeOrderDeleting = true;
      var sectionLabel = sectionKey === "ts17" ? "TS17" : "TS19";
      return turnSheetFactory
        .postTSRecords(rows, getPostTypeForSection(sectionKey))
        .then(function () {
          setTurnSheetRows(sectionKey, rows);
          setTradeSyncMessage("Cleared order " + orderNo + " from " + sectionLabel + ".", "success");
          return loadTradeTurnSheetRows().then(function () {
            return true;
          });
        }, function () {
          setTradeSyncMessage("Failed to clear order " + orderNo + " from " + sectionLabel + ".", "danger");
          return false;
        })
        .finally(function () {
          $scope.tradeOrderDeleting = false;
        });
    };

    $scope.clearTradingGridInputs = function () {
      $scope.selectedTradeFrom = null;
      $scope.selectedTradeTo = null;
      $scope.autoTradeQueue = [];
      clearTradingInputValues();
      $scope.clearTradingCalculatedValues();
      clearTradeSyncMessage();
      refreshTradingCalcStocks();
      closeTradePickerModal();
    };

    $scope.isTradeReadyForInput = function () {
      return !!(currentTradeEndpoint($scope.selectedTradeFrom) && currentTradeEndpoint($scope.selectedTradeTo));
    };

    $scope.isCarrierTradeEndpoint = function (side) {
      var endpoint = side === "to"
        ? currentTradeEndpoint($scope.selectedTradeTo)
        : currentTradeEndpoint($scope.selectedTradeFrom);
      return !!(endpoint && (endpoint.kind === "train" || endpoint.kind === "merchant"));
    };

    $scope.getCarrierTradeMoneyBalance = function (side) {
      var endpoint = side === "to"
        ? currentTradeEndpoint($scope.selectedTradeTo)
        : currentTradeEndpoint($scope.selectedTradeFrom);
      if (!(endpoint && (endpoint.kind === "train" || endpoint.kind === "merchant"))) {
        return null;
      }
      return {
        label: tradeEndpointLabel(endpoint),
        money: Math.max(0, projectGoodsQty(endpoint, moneyGoodsId)),
      };
    };

    $scope.autoTradeUseTs17 = false;
    $scope.autoTradeUseTs19 = false;
    $scope.autoSellQtyByGoodsId = {};
    $scope.autoSellOrdersByGoodsId = {};
    $scope.autoTradeQueue = [];
    $scope.lastAutoTradeUndo = null;
    $scope.autoTradeCalculating = false;
    $scope.autoTradeUndoing = false;

    function queuedQtyForSource(fromEndpoint, goodsId) {
      var total = 0;
      if (!fromEndpoint) {
        return total;
      }
      ($scope.autoTradeQueue || []).forEach(function (item) {
        if (
          item.goodsId === goodsId &&
          item.fromKind === fromEndpoint.kind &&
          item.fromItemNo === fromEndpoint.itemNo
        ) {
          total += item.quantity;
        }
      });
      return total;
    }

    $scope.getAutoTradeRemaining = function (row) {
      var fromEndpoint = currentTradeEndpoint($scope.selectedTradeFrom);
      var goodsId = toInt(row && row.goodsId, null);
      var stock = Math.max(0, toInt(row && row.fromStock, 0));
      return Math.max(0, stock - queuedQtyForSource(fromEndpoint, goodsId));
    };

    $scope.autoTradeSectionLabel = function (sectionKey) {
      return sectionKey === "ts17" ? "Trade 1" : "Trade 2";
    };

    $scope.removeAutoTrade = function (item) {
      $scope.autoTradeQueue = ($scope.autoTradeQueue || []).filter(function (queued) {
        return queued !== item;
      });
    };

    $scope.clearAutoTradePicks = function () {
      $scope.selectedTradeFrom = null;
      $scope.selectedTradeTo = null;
      $scope.autoSellQtyByGoodsId = {};
      $scope.autoSellOrdersByGoodsId = {};
    };

    $scope.editAutoTrade = function (item) {
      if (!item) {
        return;
      }
      $scope.selectedTradeFrom = { kind: item.fromKind, itemNo: item.fromItemNo };
      $scope.selectedTradeTo = { kind: item.toKind, itemNo: item.toItemNo };
      $scope.removeAutoTrade(item);
      refreshTradingCalcStocks();
      $scope.autoSellQtyByGoodsId[item.goodsId] = item.quantity;
      $scope.autoSellOrdersByGoodsId[item.goodsId] = item.orderCount > 0 ? item.orderCount : null;
    };

    function readAutoTradeOrderCount(goodsId) {
      var raw = $scope.autoSellOrdersByGoodsId[goodsId];
      if (raw == null || raw === "") {
        return null;
      }
      return Math.round(toNumber(raw, 0));
    }

    function autoTradeOrdersLeft(sectionKey) {
      var left = listEmptyTradeOrderSlots(sectionKey).length;
      ($scope.autoTradeQueue || []).forEach(function (item) {
        if (item.sectionKey !== sectionKey) {
          return;
        }
        left -= item.orderCount > 0 ? item.orderCount : 1;
      });
      return left;
    }

    function autoTradeOrderCountMessage(sectionKey, orderCount, quantity, goodsName) {
      var sectionLabel = $scope.autoTradeSectionLabel(sectionKey);
      if (!(orderCount > 0)) {
        return "Enter how many orders to use, or leave it blank.";
      }
      var slotsLeft = autoTradeOrdersLeft(sectionKey);
      if (orderCount > slotsLeft) {
        return sectionLabel + " has " + Math.max(0, slotsLeft) + " orders left.";
      }
      if (orderCount > quantity) {
        return quantity + " " + goodsName + " can use " + quantity + " orders.";
      }
      return "";
    }

    function autoTradeWrittenOrdersIntact(undo) {
      var written = undo && undo.written;
      if (!written || !written.length) {
        return false;
      }
      var i;
      for (i = 0; i < written.length; i++) {
        var item = written[i];
        var rows = getTurnSheetRows(item.sectionKey) || [];
        var found = false;
        var rowIndex;
        for (rowIndex = 0; rowIndex < rows.length; rowIndex++) {
          if (autoTradeOrderMatches(item.sectionKey, rows[rowIndex], item)) {
            found = true;
            break;
          }
        }
        if (!found) {
          return false;
        }
      }
      return true;
    }

    $scope.canUndoLastAutoTrade = function () {
      if (!$scope.lastAutoTradeUndo || $scope.autoTradeCalculating || $scope.autoTradeUndoing) {
        return false;
      }
      if (($scope.autoTradeQueue || []).length > 0) {
        return false;
      }
      return autoTradeWrittenOrdersIntact($scope.lastAutoTradeUndo);
    };

    $scope.undoLastAutoTrade = function () {
      var undo = $scope.lastAutoTradeUndo;
      if (!$scope.canUndoLastAutoTrade()) {
        return;
      }
      $scope.autoTradeUndoing = true;
      clearTradeSyncMessage();
      var chain = $q.when(true);
      ["ts17", "ts19"].forEach(function (sectionKey) {
        var written = (undo.written || []).filter(function (item) {
          return item.sectionKey === sectionKey;
        });
        if (!written.length) {
          return;
        }
        chain = chain.then(function () {
          var rows = angular.copy(getTurnSheetRows(sectionKey) || []);
          var cleared = 0;
          rows.forEach(function (row) {
            written.forEach(function (item) {
              if (autoTradeOrderMatches(sectionKey, row, item)) {
                clearTradeOrderValues(sectionKey, row);
                cleared++;
              }
            });
          });
          if (!cleared) {
            return true;
          }
          return turnSheetFactory.postTSRecords(rows, getPostTypeForSection(sectionKey)).then(function () {
            setTurnSheetRows(sectionKey, rows);
          });
        });
      });
      chain.then(function () {
        $scope.autoTradeQueue = angular.copy(undo.queue || []);
        $scope.lastAutoTradeUndo = null;
        setTradeSyncMessage("Restored the last trade to the list.", "success");
        return loadTradeTurnSheetRows();
      }, function () {
        setTradeSyncMessage("Failed to undo the last trade.", "danger");
      }).finally(function () {
        $scope.autoTradeUndoing = false;
      });
    };

    $scope.addAutoTrade = function (sectionKey, row) {
      if (!$scope.isTradeReadyForInput()) {
        return;
      }
      clearTradeSyncMessage();
      refreshTradingCalcStocks();
      var fromEndpoint = currentTradeEndpoint($scope.selectedTradeFrom);
      var toEndpoint = currentTradeEndpoint($scope.selectedTradeTo);
      if (!toEndpoint || toEndpoint.kind !== "city") {
        window.alert("You must be selling to a trade city.");
        return;
      }
      var goodsId = toInt(row && row.goodsId, null);
      var quantity = Math.max(0, Math.round(toNumber($scope.autoSellQtyByGoodsId[goodsId], 0)));
      if (quantity <= 0) {
        setTradeSyncMessage("Enter a quantity to sell.", "warning");
        return;
      }
      var remaining = $scope.getAutoTradeRemaining(row);
      if (quantity > remaining) {
        setTradeSyncMessage(
          tradeEndpointLabel(fromEndpoint) +
            " has " +
            remaining +
            " " +
            tradeGoodsName(goodsId) +
            " available.",
          "warning",
        );
        return;
      }
      var orderCount = readAutoTradeOrderCount(goodsId);
      if (orderCount != null) {
        var orderMessage = autoTradeOrderCountMessage(
          sectionKey,
          orderCount,
          quantity,
          tradeGoodsName(goodsId),
        );
        if (orderMessage) {
          setTradeSyncMessage(orderMessage, "warning");
          return;
        }
      }
      if (sectionKey === "ts17") {
        var ts17Reason = getTs17BlockReason(fromEndpoint, toEndpoint);
        if (ts17Reason) {
          setTradeSyncMessage(ts17Reason, "warning");
          return;
        }
      } else if (fromEndpoint.sphere !== toEndpoint.sphere) {
        setTradeSyncMessage("TS19 needs both items in the same sphere.", "warning");
        return;
      }

      $scope.autoTradeQueue.push({
        sectionKey: sectionKey,
        goodsId: goodsId,
        goodsLabel: row.label,
        goodsFactor: row.goodsFactor,
        quantity: quantity,
        orderCount: orderCount,
        fromKind: fromEndpoint.kind,
        fromItemNo: fromEndpoint.itemNo,
        toKind: toEndpoint.kind,
        toItemNo: toEndpoint.itemNo,
        fromLabel: tradeEndpointLabel(fromEndpoint),
        toLabel: tradeEndpointLabel(toEndpoint),
      });
      $scope.autoSellQtyByGoodsId[goodsId] = null;
      $scope.autoSellOrdersByGoodsId[goodsId] = null;
    };

    function queuedSaleExtraStock(item) {
      var extra = 0;
      var queue = $scope.autoTradeQueue || [];
      var i;
      for (i = 0; i < queue.length; i++) {
        var earlier = queue[i];
        if (earlier === item) {
          break;
        }
        if (
          earlier.goodsId === item.goodsId &&
          earlier.sectionKey === item.sectionKey &&
          earlier.toKind === item.toKind &&
          earlier.toItemNo === item.toItemNo
        ) {
          extra += earlier.quantity;
        }
      }
      return extra;
    }

    $scope.getAutoTradeQueueLouis = function (item) {
      if (!item) {
        return "";
      }
      var city = currentTradeEndpoint({ kind: item.toKind, itemNo: item.toItemNo });
      if (!city || city.kind !== "city") {
        return "";
      }
      var quote = citySellQuote(
        { goodsId: item.goodsId, goodsFactor: item.goodsFactor },
        city,
        queuedSaleExtraStock(item),
      );
      var cacheKey = [
        item.quantity,
        item.orderCount || 0,
        quote.stock,
        quote.rate,
        item.goodsFactor,
      ].join(":");
      if (item.louisKey === cacheKey) {
        return item.listedLouis;
      }
      var priceRow = { goodsFactor: item.goodsFactor };
      var quantities = item.orderCount > 0
        ? bestSellQuantities(priceRow, item.quantity, item.orderCount, quote)
        : [item.quantity];
      item.louisKey = cacheKey;
      item.listedLouis = sellReturnFromStock(
        priceRow,
        quantities,
        quote.stock,
        quote.rate,
      ).toLocaleString("en-GB");
      return item.listedLouis;
    };

    $scope.toggleAutoTradeSection = function (sectionKey) {
      if (sectionKey === "ts17") {
        $scope.autoTradeUseTs17 = !$scope.autoTradeUseTs17;
        return;
      }
      if (sectionKey === "ts19") {
        $scope.autoTradeUseTs19 = !$scope.autoTradeUseTs19;
      }
    };

    $scope.getAutoTradeSellRows = function () {
      return $scope.getTradingEntryRows().filter(function (row) {
        var goodsId = toInt(row && row.goodsId, null);
        return goodsId != null && goodsId !== moneyGoodsId && Math.max(0, toInt(row && row.fromStock, 0)) > 0;
      });
    };

    function listEmptyTradeOrderSlots(sectionKey) {
      var byOrderNo = {};
      (getTurnSheetRows(sectionKey) || []).forEach(function (row) {
        var orderNo = toInt(row && row.orderNo, null);
        if (orderNo != null) {
          byOrderNo[orderNo] = row;
        }
      });
      var slots = [];
      for (var orderNo = 1; orderNo <= tradeTurnSheetMaxRows; orderNo++) {
        var row = byOrderNo[orderNo];
        if (!row || !toOccupiedInt(row.goods, null) || !toOccupiedInt(row.quantity, null)) {
          slots.push({ sectionKey: sectionKey, orderNo: orderNo });
        }
      }
      return slots;
    }

    function evenSplitAscending(total, slotCount) {
      var count = Math.min(slotCount, total);
      var quantities = [];
      if (count <= 0) {
        return quantities;
      }
      var base = Math.floor(total / count);
      var extra = total - base * count;
      var i;
      for (i = 0; i < count - extra; i++) {
        quantities.push(base);
      }
      for (i = 0; i < extra; i++) {
        quantities.push(base + 1);
      }
      return quantities;
    }

    function sellReturnFromStock(row, quantities, stock, rate) {
      var runningStock = Math.max(0, stock);
      var totalSell = 0;
      (quantities || []).forEach(function (qty) {
        var values = tradePriceFactory.calculate({
          goodsFactor: row.goodsFactor,
          stock: runningStock,
          directBuyQty: 0,
          qty: qty,
          n: 1,
          rate: rate,
        });
        totalSell += values.totalSell;
        runningStock += qty;
      });
      return totalSell;
    }

    function citySellQuote(row, cityEndpoint, extraStock) {
      return {
        stock:
          Math.max(0, projectGoodsQty(cityEndpoint, row && row.goodsId)) +
          Math.max(0, toInt(extraStock, 0)),
        rate: Math.max(0, toNumber(cityEndpoint && cityEndpoint.rate, 0)),
      };
    }

    function bestSellQuantities(row, quantity, slotCount, quote) {
      var quantities = evenSplitAscending(quantity, slotCount);
      var guard = 0;
      while (quantities.length > 1 && guard < 100000) {
        guard++;
        var current = sellReturnFromStock(row, quantities, quote.stock, quote.rate);
        var improved = false;
        for (var from = 0; from < quantities.length && !improved; from++) {
          if (quantities[from] <= 1) {
            continue;
          }
          for (var to = 0; to < quantities.length; to++) {
            if (to === from) {
              continue;
            }
            quantities[from] -= 1;
            quantities[to] += 1;
            if (sellReturnFromStock(row, quantities, quote.stock, quote.rate) > current) {
              improved = true;
              break;
            }
            quantities[from] += 1;
            quantities[to] -= 1;
          }
        }
        if (!improved) {
          break;
        }
      }
      return quantities;
    }

    function sellCurve(good, quote, maxOrders) {
      var curve = [];
      var limit = Math.min(maxOrders, good.quantity);
      for (var orderCount = 1; orderCount <= limit; orderCount++) {
        var parts = bestSellQuantities(good.row, good.quantity, orderCount, quote);
        curve[orderCount] = {
          parts: parts,
          louis: sellReturnFromStock(good.row, parts, quote.stock, quote.rate),
        };
      }
      return curve;
    }

    function countSlotShares(maxOrders, usable) {
      var memo = {};
      function walk(index, remaining) {
        var key = index + ":" + remaining;
        if (memo[key] != null) {
          return memo[key];
        }
        var total = 0;
        if (index === maxOrders.length - 1) {
          total = remaining >= 1 && remaining <= maxOrders[index] ? 1 : 0;
        } else {
          var minRest = maxOrders.length - index - 1;
          var highest = Math.min(maxOrders[index], remaining - minRest);
          for (var orderCount = 1; orderCount <= highest; orderCount++) {
            total += walk(index + 1, remaining - orderCount);
          }
        }
        memo[key] = total;
        return total;
      }
      return walk(0, usable);
    }

    function allocationLouis(curves, counts) {
      var total = 0;
      for (var i = 0; i < counts.length; i++) {
        total += curves[i][counts[i]].louis;
      }
      return total;
    }

    function plansFromCounts(goods, curves, counts, louis, attempts) {
      return {
        plans: goods.map(function (good, index) {
          return {
            row: good.row,
            quantity: good.quantity,
            parts: curves[index][counts[index]].parts,
          };
        }),
        louis: louis,
        attempts: attempts,
      };
    }

    function findBestAutoSell(goods, slotCount, cityEndpoint) {
      var quotes = goods.map(function (good) {
        return citySellQuote(good.row, good.cityEndpoint || cityEndpoint, good.extraStock);
      });
      var quantitySum = 0;
      goods.forEach(function (good) {
        quantitySum += good.quantity;
      });
      var usable = Math.min(slotCount, quantitySum);
      if (goods.length > 1 && usable < goods.length) {
        return null;
      }

      var maxOrders = goods.map(function (good) {
        return Math.min(good.quantity, usable);
      });
      var curves = goods.map(function (good, index) {
        return sellCurve(good, quotes[index], maxOrders[index]);
      });
      if (goods.length === 1) {
        var onlyCount = maxOrders[0];
        return plansFromCounts(goods, curves, [onlyCount], curves[0][onlyCount].louis, 1);
      }

      var shareCount = countSlotShares(maxOrders, usable);
      if (!shareCount) {
        return null;
      }

      var bestCounts = null;
      var bestLouis = -1;
      var attempts = 0;
      function consider(counts) {
        var snapshot = counts.slice();
        var louis = allocationLouis(curves, snapshot);
        attempts++;
        if (louis > bestLouis) {
          bestLouis = louis;
          bestCounts = snapshot;
        }
      }

      if (shareCount <= 50000) {
        var counts = [];
        (function walk(index, remaining) {
          if (index === goods.length - 1) {
            if (remaining >= 1 && remaining <= maxOrders[index]) {
              counts[index] = remaining;
              consider(counts.slice());
            }
            return;
          }
          var minRest = goods.length - index - 1;
          var maxRest = 0;
          for (var restIndex = index + 1; restIndex < goods.length; restIndex++) {
            maxRest += maxOrders[restIndex];
          }
          var lowest = Math.max(1, remaining - maxRest);
          var highest = Math.min(maxOrders[index], remaining - minRest);
          for (var orderCount = lowest; orderCount <= highest; orderCount++) {
            counts[index] = orderCount;
            walk(index + 1, remaining - orderCount);
          }
        })(0, usable);
      } else {
        var greedyCounts = [];
        for (var i = 0; i < goods.length; i++) {
          greedyCounts.push(1);
        }
        var assigned = goods.length;
        consider(greedyCounts);
        while (assigned < usable) {
          var pick = -1;
          var gain = -1;
          for (var goodIndex = 0; goodIndex < goods.length; goodIndex++) {
            if (greedyCounts[goodIndex] >= maxOrders[goodIndex]) {
              continue;
            }
            var nextGain =
              curves[goodIndex][greedyCounts[goodIndex] + 1].louis -
              curves[goodIndex][greedyCounts[goodIndex]].louis;
            if (nextGain > gain) {
              gain = nextGain;
              pick = goodIndex;
            }
          }
          if (pick < 0) {
            break;
          }
          greedyCounts[pick] += 1;
          assigned += 1;
          consider(greedyCounts);
        }
        var improved = true;
        while (improved) {
          improved = false;
          for (var from = 0; from < goods.length; from++) {
            if (greedyCounts[from] <= 1) {
              continue;
            }
            for (var to = 0; to < goods.length; to++) {
              if (to === from || greedyCounts[to] >= maxOrders[to]) {
                continue;
              }
              greedyCounts[from] -= 1;
              greedyCounts[to] += 1;
              var movedLouis = allocationLouis(curves, greedyCounts);
              if (movedLouis > bestLouis) {
                consider(greedyCounts);
                improved = true;
              } else {
                greedyCounts[from] += 1;
                greedyCounts[to] -= 1;
              }
            }
          }
        }
      }

      return plansFromCounts(goods, curves, bestCounts, bestLouis, attempts);
    }

    function describeAutoSellSplit(quantities) {
      if (!quantities || !quantities.length) {
        return "no orders";
      }
      if (quantities.length === 1) {
        return "1 order of " + quantities[0];
      }
      var head = quantities[0];
      var last = quantities[quantities.length - 1];
      var headsMatch = true;
      for (var i = 0; i < quantities.length - 1; i++) {
        if (quantities[i] !== head) {
          headsMatch = false;
        }
      }
      if (headsMatch && last === head) {
        return quantities.length + " orders of " + head;
      }
      if (headsMatch) {
        var leadCount = quantities.length - 1;
        var leadLabel = leadCount === 1 ? "1 order" : leadCount + " orders";
        return leadLabel + " of " + head + " and a last order of " + last;
      }
      var rising = true;
      for (var j = 1; j < quantities.length; j++) {
        if (quantities[j] < quantities[j - 1]) {
          rising = false;
        }
      }
      if (rising) {
        return quantities.length + " orders from " + quantities[0] + " up to " + last;
      }
      return quantities.length + " orders";
    }

    function writeAutoSellSection(sectionKey, records) {
      if (!records.length) {
        return $q.when([]);
      }
      var slots = listEmptyTradeOrderSlots(sectionKey);
      var writable = getWritableRowsWithCapacityCheck(sectionKey, records);
      if (!writable.hasCapacity) {
        return $q.reject("Not enough empty rows.");
      }
      var written = [];
      for (var i = 0; i < records.length; i++) {
        written.push({
          sectionKey: sectionKey,
          orderNo: slots[i].orderNo,
          goods: records[i].goods,
          quantity: records[i].quantity,
          fromNo: records[i].fromNo,
          toNo: records[i].toNo,
        });
      }
      return turnSheetFactory.postTSRecords(writable.rows, getPostTypeForSection(sectionKey)).then(function () {
        setTurnSheetRows(sectionKey, writable.rows);
        return written;
      });
    }

    function autoTradeOrderMatches(sectionKey, row, written) {
      if (toInt(row && row.orderNo, null) !== written.orderNo) {
        return false;
      }
      if (toInt(row.goods, null) !== written.goods || toInt(row.quantity, null) !== written.quantity) {
        return false;
      }
      if (sectionKey === "ts17") {
        return toInt(row.from, null) === written.fromNo && toInt(row.to, null) === written.toNo;
      }
      return toInt(row.source, null) === written.fromNo && toInt(row.destination, null) === written.toNo;
    }

    function planAutoTradeSection(sectionKey, lines, slotCount) {
      var fixedOrders = 0;
      var flexibleGoods = [];
      var flexibleIndexes = [];
      var hasFixed = false;
      var i;
      for (i = 0; i < lines.length; i++) {
        var wanted = Math.max(0, toInt(lines[i].orderCount, 0));
        if (wanted > 0) {
          hasFixed = true;
          if (wanted > lines[i].quantity) {
            return {
              problem:
                lines[i].quantity +
                " " +
                tradeGoodsName(lines[i].goodsId) +
                " can use " +
                lines[i].quantity +
                " orders.",
            };
          }
          fixedOrders += wanted;
        } else {
          flexibleGoods.push(lines[i].good);
          flexibleIndexes.push(i);
        }
      }

      var sectionLabel = $scope.autoTradeSectionLabel(sectionKey);
      if (fixedOrders + flexibleGoods.length > slotCount) {
        if (!hasFixed) {
          return {
            problem: sectionLabel + " needs at least " + lines.length + " empty orders.",
          };
        }
        return {
          problem: sectionLabel + " has " + slotCount + " empty orders.",
        };
      }

      var plans = new Array(lines.length);
      var louis = 0;
      var attempts = 0;
      for (i = 0; i < lines.length; i++) {
        var count = Math.max(0, toInt(lines[i].orderCount, 0));
        if (count <= 0) {
          continue;
        }
        var good = lines[i].good;
        var quote = citySellQuote(good.row, good.cityEndpoint, good.extraStock);
        var parts = bestSellQuantities(good.row, lines[i].quantity, count, quote);
        plans[i] = { parts: parts };
        louis += sellReturnFromStock(good.row, parts, quote.stock, quote.rate);
      }
      if (flexibleGoods.length) {
        var best = findBestAutoSell(
          flexibleGoods,
          slotCount - fixedOrders,
          lines[0].toEndpoint,
        );
        if (!best) {
          return {
            problem: sectionLabel + " needs at least " + lines.length + " empty orders.",
          };
        }
        flexibleIndexes.forEach(function (lineIndex, flexIndex) {
          plans[lineIndex] = best.plans[flexIndex];
        });
        louis += best.louis;
        attempts += best.attempts;
      }
      return { plans: plans, louis: louis, attempts: attempts };
    }

    function joinTradePhrases(parts) {
      if (!parts.length) {
        return "";
      }
      if (parts.length === 1) {
        return parts[0];
      }
      if (parts.length === 2) {
        return parts[0] + " and " + parts[1];
      }
      return parts.slice(0, parts.length - 1).join(", ") + " and " + parts[parts.length - 1];
    }

    $scope.calculateAutoTrade = function () {
      var queue = $scope.autoTradeQueue || [];
      if ($scope.autoTradeCalculating) {
        return;
      }
      if (!queue.length) {
        setTradeSyncMessage("Add a trade with +Trade1 or +Trade2.", "warning");
        return;
      }
      $scope.autoTradeCalculating = true;
      clearTradeSyncMessage();
      refreshTradingCalcStocks();

      var linesBySection = { ts17: [], ts19: [] };
      var sourceUsed = {};
      var blocked = null;
      queue.forEach(function (item) {
        if (blocked) {
          return;
        }
        var fromEndpoint = currentTradeEndpoint({ kind: item.fromKind, itemNo: item.fromItemNo });
        var toEndpoint = currentTradeEndpoint({ kind: item.toKind, itemNo: item.toItemNo });
        if (!fromEndpoint || !toEndpoint || toEndpoint.kind !== "city") {
          blocked = item.fromLabel + " to " + item.toLabel + " is no longer a sale to a trade city.";
          return;
        }
        if (item.sectionKey === "ts17") {
          var ts17Reason = getTs17BlockReason(fromEndpoint, toEndpoint);
          if (ts17Reason) {
            blocked = ts17Reason;
            return;
          }
        } else if (fromEndpoint.sphere !== toEndpoint.sphere) {
          blocked = "TS19 needs both items in the same sphere.";
          return;
        }
        var sourceKey = fromEndpoint.kind + ":" + fromEndpoint.itemNo + ":" + item.goodsId;
        var used = sourceUsed[sourceKey] || 0;
        var available = Math.max(0, projectGoodsQty(fromEndpoint, item.goodsId));
        if (used + item.quantity > available) {
          blocked =
            item.fromLabel +
            " has " +
            available +
            " " +
            tradeGoodsName(item.goodsId) +
            " available.";
          return;
        }
        sourceUsed[sourceKey] = used + item.quantity;

        var extraStock = 0;
        linesBySection[item.sectionKey].forEach(function (prior) {
          if (prior.toEndpoint.itemNo === toEndpoint.itemNo && prior.goodsId === item.goodsId) {
            extraStock += prior.quantity;
          }
        });
        var calcRow = null;
        ($scope.tradingCalcRows || []).forEach(function (row) {
          if (!calcRow && toInt(row.goodsId, null) === item.goodsId) {
            calcRow = row;
          }
        });
        linesBySection[item.sectionKey].push({
          goodsId: item.goodsId,
          quantity: item.quantity,
          fromLabel: item.fromLabel,
          toLabel: item.toLabel,
          fromEndpoint: fromEndpoint,
          toEndpoint: toEndpoint,
          orderCount: item.orderCount > 0 ? item.orderCount : null,
          good: {
            row: {
              goodsId: item.goodsId,
              goodsFactor: calcRow ? calcRow.goodsFactor : item.goodsFactor,
            },
            quantity: item.quantity,
            cityEndpoint: toEndpoint,
            extraStock: extraStock,
          },
        });
      });
      if (blocked) {
        $scope.autoTradeCalculating = false;
        setTradeSyncMessage(blocked, "warning");
        return;
      }

      var recordsBySection = { ts17: [], ts19: [] };
      var soldParts = [];
      var louis = 0;
      var attempts = 0;
      var sectionProblem = null;
      try {
      ["ts17", "ts19"].forEach(function (sectionKey) {
        var lines = linesBySection[sectionKey];
        if (!lines.length || sectionProblem) {
          return;
        }
        var slots = listEmptyTradeOrderSlots(sectionKey);
        var best = planAutoTradeSection(sectionKey, lines, slots.length);
        if (best.problem) {
          sectionProblem = best.problem;
          return;
        }
        var slotIndex = 0;
        best.plans.forEach(function (plan, index) {
          var line = lines[index];
          plan.parts.forEach(function (qty) {
            recordsBySection[sectionKey].push({
              goods: line.goodsId,
              quantity: qty,
              fromNo: line.fromEndpoint.itemNo,
              toNo: line.toEndpoint.itemNo,
              rowMarker: tradeRowMarker,
            });
            slotIndex += 1;
          });
          soldParts.push(
            line.quantity +
              " " +
              tradeGoodsName(line.goodsId) +
              " from " +
              line.fromLabel +
              " to " +
              line.toLabel +
              " as " +
              describeAutoSellSplit(plan.parts),
          );
        });
        if (slotIndex > slots.length) {
          sectionProblem = "Not enough empty orders.";
          return;
        }
        louis += best.louis;
        attempts += best.attempts;
      });
      } catch (err) {
        $scope.autoTradeCalculating = false;
        setTradeSyncMessage("Failed to calculate the trade.", "danger");
        return;
      }
      if (sectionProblem) {
        $scope.autoTradeCalculating = false;
        setTradeSyncMessage(sectionProblem, "warning");
        return;
      }

      var triedNote = attempts > 1 ? " Tried " + attempts + " ways to share the empty orders." : "";
      var savedQueue = angular.copy(queue);
      var writtenOrders = [];
      writeAutoSellSection("ts17", recordsBySection.ts17)
        .then(function (writtenTs17) {
          writtenOrders = writtenOrders.concat(writtenTs17 || []);
          return writeAutoSellSection("ts19", recordsBySection.ts19);
        })
        .then(function (writtenTs19) {
          writtenOrders = writtenOrders.concat(writtenTs19 || []);
          $scope.lastAutoTradeUndo = {
            queue: savedQueue,
            written: writtenOrders,
          };
          $scope.autoTradeQueue = [];
          setTradeSyncMessage(
            louis.toLocaleString("en-GB") +
              " Louis d'or. Sold " +
              joinTradePhrases(soldParts) +
              "." +
              triedNote,
            "success",
          );
          return loadTradeTurnSheetRows();
        }, function () {
          setTradeSyncMessage("Failed to write the sell orders.", "danger");
        })
        .finally(function () {
          $scope.autoTradeCalculating = false;
        });
    };

    $scope.calculateTrade = function () {
      if (!$scope.isTradeReadyForInput()) {
        return;
      }
      var fromEndpoint = currentTradeEndpoint($scope.selectedTradeFrom);
      var toEndpoint = currentTradeEndpoint($scope.selectedTradeTo);
      var cityEndpoint = tradeCityEndpoint(fromEndpoint, toEndpoint);
      var isBuy = !!(cityEndpoint && fromEndpoint.kind === "city");
      ($scope.tradingCalcRows || []).forEach(function (row) {
        var quantity = Math.max(0, Math.round(toNumber(row && row.qty, 0)));
        var repeats = getTradeRepeatCount(fromEndpoint, toEndpoint, row);
        if (!cityEndpoint) {
          row.totalDirect = null;
          row.totalSell = null;
          row.profitLd = null;
          return;
        }
        var values = tradePriceFactory.calculate({
          goodsFactor: row.goodsFactor,
          stock: row.stock,
          directBuyQty: isBuy ? quantity : 0,
          qty: isBuy ? 0 : quantity,
          n: !isBuy && quantity > 0 ? repeats : 0,
          rate: cityEndpoint.rate,
        });
        row.totalDirect = values.totalDirect;
        row.totalSell = values.totalSell;
        row.profitLd = values.profitLd;
      });
    };

    $scope.addTrade1 = function () {
      return applyTradeRowsToSection("ts17", null);
    };

    $scope.addTrade2 = function () {
      return applyTradeRowsToSection("ts19", null);
    };

    $scope.addTrade1ForRow = function (row) {
      return applyTradeRowsToSection("ts17", row || null);
    };

    $scope.addTrade2ForRow = function (row) {
      return applyTradeRowsToSection("ts19", row || null);
    };

    $scope.clearTrade1 = function () {
      return clearTradeRowsFromSection("ts17");
    };

    $scope.clearTrade2 = function () {
      return clearTradeRowsFromSection("ts19");
    };

    $scope.getTradingNetStock = function (row) {
      var stock = Math.max(0, toNumber(row && row.stock, 0));
      var directBuyQty = Math.max(
        0,
        Math.round(toNumber(row && row.directBuyQty, 0)),
      );
      return Math.max(0, stock - directBuyQty);
    };

    $scope.getTradingStockPlusWarehouse = function (row) {
      var stock = Math.max(0, toNumber(row && row.stock, 0));
      var warehouse = Math.max(0, toNumber(row && row.warehouse, 0));
      return stock + warehouse;
    };

    $scope.formatTurnSheetGoods = function (goodsId) {
      var id = toInt(goodsId, null);
      if (id == null || id === 0) {
        return "";
      }
      var label = toText(tradeGoodsLabelById[id], "");
      return label ? id + " (" + label + ")" : String(id);
    };

    $scope.formatTurnSheetQuantity = function (quantity) {
      var parsed = toInt(quantity, null);
      if (parsed == null || parsed === 0) {
        return "";
      }
      return parsed.toLocaleString("en-GB");
    };

    $scope.getTradingGoodsCode = function (row) {
      if (!row) {
        return "";
      }
      if (row.goodsId != null) {
        return row.goodsId;
      }
      return tradeGoodsIdByKey[row.key] != null ? tradeGoodsIdByKey[row.key] : "";
    };

    $scope.formatTradeBoarded = function (tradeRow) {
      if (!tradeRow) {
        return "----";
      }

      if (tradeRow.boardingSelected && tradeRow.boardingFleetNo != null) {
        return tradeRow.boardingFleetNo;
      }

      return "----";
    };

    $scope.refreshTradeRows = function () {
      var baggageTrains = getTradeReportRows();
      var hasNewFederation = false;

      var mappedRows = (baggageTrains || [])
        .map(function (train) {
          var itemNo = toInt(train && train.itemNo, null);
          var newFederation =
            train && train.newFederation != null
              ? toInt(train.newFederation, null)
              : null;
          if (newFederation != null) {
            hasNewFederation = true;
          }

          return {
            id: itemNo,
            itemNo: itemNo,
            x: toInt(train && train.x, null),
            y: toInt(train && train.y, null),
            federationNo: toInt(train && train.federationNo, null),
            newFederation: newFederation,
            mp: toInt(train && train.mp, null),
            condition: toInt(train && train.condition, null),
            goods1: toInt(train && train.goods1, null),
            quantity1: toInt(train && train.quantity1, 0),
            goods2: toInt(train && train.goods2, null),
            quantity2: toInt(train && train.quantity2, 0),
            money: toInt(train && train.money, 0),
            sphere: getSphereForCoordinates(train && train.x, train && train.y),
            boardingSelected: false,
            boardingFleetNo: null,
          };
        })
        .sort(function (left, right) {
          return toInt(left && left.itemNo, 0) - toInt(right && right.itemNo, 0);
        });

      $scope.tradeRows = mappedRows;
      $scope.playerBaggageTrainRows = mappedRows;
      $scope.hasNewFederationColumn = hasNewFederation;
      refreshVisibleTradePickerRows();
      refreshTradingSelectionLists();
      refreshTradingCalcStocks();
    };

    function merchantShipCatalogLoad(ship) {
      var catalog =
        ($scope.masterData &&
          ($scope.masterData.rulesCatalog || $scope.masterData.RulesCatalog)) ||
        {};
      var lookup = boardingSharedFactory.buildShipCapacityLookupByType({
        ships: catalog.ships || catalog.Ships || [],
      });
      return boardingSharedFactory.getCatalogShipLoadCapacity(ship, lookup);
    }

    $scope.refreshMerchantShipRows = function () {
      var merchantShips = getMerchantShipReportRows();
      $scope.playerMerchantShipRows = (merchantShips || [])
        .map(function (ship) {
          var itemNo = toInt(ship && (ship.itemNo != null ? ship.itemNo : ship.ItemNo), null);
          var type = toInt(ship && (ship.type != null ? ship.type : ship.Type), null);
          return {
            id: itemNo,
            itemNo: itemNo,
            x: toInt(ship && (ship.x != null ? ship.x : ship.X), null),
            y: toInt(ship && (ship.y != null ? ship.y : ship.Y), null),
            fleetNo: toInt(ship && (ship.fleetNo != null ? ship.fleetNo : ship.FleetNo), 0),
            mp: toInt(ship && (ship.mp != null ? ship.mp : ship.MP), 0),
            condition: toInt(ship && (ship.condition != null ? ship.condition : ship.Condition), 0),
            age: toInt(ship && (ship.age != null ? ship.age : ship.Age), 0),
            goods1: toInt(ship && (ship.goods1 != null ? ship.goods1 : ship.Goods1), null),
            quantity1: toInt(ship && (ship.quantity1 != null ? ship.quantity1 : ship.Quantity1), 0),
            goods2: toInt(ship && (ship.goods2 != null ? ship.goods2 : ship.Goods2), null),
            quantity2: toInt(ship && (ship.quantity2 != null ? ship.quantity2 : ship.Quantity2), 0),
            money: toInt(ship && (ship.money != null ? ship.money : ship.Money), 0),
            type: type,
            loadCapacity: merchantShipCatalogLoad({ type: type }),
            sphere: getSphereForCoordinates(
              ship && (ship.x != null ? ship.x : ship.X),
              ship && (ship.y != null ? ship.y : ship.Y),
            ),
          };
        })
        .sort(compareMerchantShipRows);
      refreshVisibleTradePickerRows();
      refreshTradingSelectionLists();
      refreshTradingCalcStocks();
    };

    $scope.formatTradeGoodsWithName = function (goodsId) {
      var id = toInt(goodsId, null);
      if (id == null || id === 0) {
        return "----";
      }
      var label = toText(tradeGoodsLabelById[id], "");
      return label ? id + " (" + label + ")" : id.toString();
    };

    $scope.refreshTradeCityRows = function () {
      var tradingCities = getTradingCitiesReportRows();
      var barracksLookup = buildBarracksCoordinateLookup();
      var mappedRows = (tradingCities || [])
        .map(function (city) {
          var itemNo = toInt(city && (city.itemNo != null ? city.itemNo : city.ItemNo), null);
          var x = toInt(city && (city.x != null ? city.x : city.X), null);
          var y = toInt(city && (city.y != null ? city.y : city.Y), null);
          return {
            id: itemNo,
            itemNo: itemNo,
            x: x,
            y: y,
            name: toText(city && (city.name != null ? city.name : city.Name), ""),
            rate: toInt(city && (city.rate != null ? city.rate : city.Rate), 0),
            ectPts: toInt(city && (city.ectPts != null ? city.ectPts : city.EctPts), 0),
            food: toInt(city && (city.food != null ? city.food : city.Food), 0),
            stone: toInt(city && (city.stone != null ? city.stone : city.Stone), 0),
            wood: toInt(city && (city.wood != null ? city.wood : city.Wood), 0),
            ore: toInt(city && (city.ore != null ? city.ore : city.Ore), 0),
            zinc: toInt(city && (city.zinc != null ? city.zinc : city.Zinc), 0),
            horses: toInt(city && (city.horses != null ? city.horses : city.Horses), 0),
            textiles: toInt(city && (city.textiles != null ? city.textiles : city.Textiles), 0),
            wool: toInt(city && (city.wool != null ? city.wool : city.Wool), 0),
            gold: toInt(city && (city.gold != null ? city.gold : city.Gold), 0),
            wine: toInt(city && (city.wine != null ? city.wine : city.Wine), 0),
            isOwned: !!barracksLookup[x + "," + y],
            sphere: getSphereForCoordinates(x, y),
          };
        })
        .sort(function (left, right) {
          return toInt(left && left.itemNo, 0) - toInt(right && right.itemNo, 0);
        });

      $scope.tradeCityRows = mappedRows;
      $scope.ownedTradeCityRows = mappedRows.filter(function (city) {
        return !!barracksLookup[city.x + "," + city.y];
      });
      refreshTradeBarracksRows();
      refreshSphereWarehouseRows();
      refreshVisibleTradePickerRows();
      syncTradeSelection();
      refreshTradingSelectionLists();
      refreshTradingCalcStocks();
      $scope.clearTradingCalculatedValues();
    };

    $scope.replayTradeBoardingFromRows = function (boardingRows) {
      boardingSharedFactory.replayBoardingAssignments({
        rows: boardingRows || [],
        units: $scope.tradeRows || [],
        getUnitId: function (tradeRow) {
          return toInt(tradeRow && tradeRow.id, null);
        },
        applyAssigned: function (tradeRow, fleetNo) {
          tradeRow.boardingSelected = true;
          tradeRow.boardingFleetNo = fleetNo;
        },
        applyUnassigned: function (tradeRow) {
          tradeRow.boardingSelected = false;
          tradeRow.boardingFleetNo = null;
        },
        clearUnassigned: true,
      });
    };

    $scope.getTradeBoardToggleStyle = function (isSelected) {
      if (!isSelected) {
        return {};
      }

      return {
        "background-color": "#e8f2ff",
        color: "#1f4f8c",
        "border-color": "#80a7d9",
      };
    };

    function loadBoardingReplay() {
      return turnSheetFactory.getTSBoarding($scope.masterData.turnId).then(
        function (rows) {
          $scope.replayTradeBoardingFromRows(rows || []);
          return rows || [];
        },
        function () {
          $scope.replayTradeBoardingFromRows([]);
          return [];
        },
      );
    }

    function afterTurnReportLoaded() {
      $scope.refreshTradeRows();
      $scope.refreshMerchantShipRows();
      $scope.refreshTradeCityRows();
      refreshTradingCalcGoodsMeta();
      return $q.all([
        loadBoardingReplay(),
        loadTradeTurnSheetRows(),
        $scope.loadTransportGoods(),
      ]);
    }

    $scope.initTrade = function () {
      $scope.autoTradeQueue = [];
      $scope.lastAutoTradeUndo = null;
      if (
        !$scope.masterData ||
        !$scope.masterData.turnId ||
        $scope.masterData.turnId === "Unknown"
      ) {
        $scope.tradeRows = [];
        $scope.playerBaggageTrainRows = [];
        $scope.playerMerchantShipRows = [];
        $scope.tradeCityRows = [];
        $scope.tradeBarracksRows = [];
        $scope.ownedTradeCityRows = [];
        $scope.visibleTradeCityRows = [];
        $scope.sphereWarehouseRows = [];
        $scope.availableTradeWarehouseRows = [];
        $scope.availableTradeBaggageTrainRows = [];
        $scope.availableTradeMerchantShipRows = [];
        $scope.ts17Rows = [];
        $scope.ts19Rows = [];
        refreshTurnSheetTriplets();
        $scope.selectedTradeFrom = null;
        $scope.selectedTradeTo = null;
        clearTradeSyncMessage();
        refreshTradingCalcStocks();
        $scope.clearTradingCalculatedValues();
        $scope.resetTransportGoods();
        $scope.hasNewFederationColumn = false;
        return;
      }

      $scope.isLoading = true;
      $scope.loadError = null;

      var hasTurnReport =
        $scope.masterData.turnReport &&
        ($scope.masterData.turnReport.baggageTrains ||
          $scope.masterData.turnReport.merchantShips ||
          $scope.masterData.turnReport.MerchantShips ||
          $scope.masterData.turnReport.tradingPortsAndCities);
      var loadPromise = hasTurnReport
        ? $q.when($scope.masterData.turnReport)
        : turnDataLoaderService.loadTR($scope.masterData, $scope.masterData.turnId);

      loadPromise
        .then(afterTurnReportLoaded, function (error) {
          $scope.loadError =
            error && error.data ? error.data : "Unable to load trade data.";
          $scope.tradeRows = [];
          $scope.playerBaggageTrainRows = [];
          $scope.playerMerchantShipRows = [];
          $scope.tradeCityRows = [];
          $scope.tradeBarracksRows = [];
          $scope.ownedTradeCityRows = [];
          $scope.visibleTradeCityRows = [];
          $scope.sphereWarehouseRows = [];
          $scope.availableTradeWarehouseRows = [];
          $scope.availableTradeBaggageTrainRows = [];
          $scope.availableTradeMerchantShipRows = [];
          $scope.ts17Rows = [];
          $scope.ts19Rows = [];
          refreshTurnSheetTriplets();
          $scope.selectedTradeFrom = null;
          $scope.selectedTradeTo = null;
          clearTradeSyncMessage();
          refreshTradingCalcStocks();
          $scope.clearTradingCalculatedValues();
          $scope.resetTransportGoods();
          $scope.hasNewFederationColumn = false;
        })
        .finally(function () {
          $scope.isLoading = false;
        });
    };

    refreshTradingCalcGoodsMeta();
  },
);
