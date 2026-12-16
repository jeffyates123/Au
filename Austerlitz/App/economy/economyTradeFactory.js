"use strict";

austerlitzModule.factory(
  "economyTradeFactory",
  function (economyParseUtilsFactory, economyResourceFactory, economySphereFactory, tradePriceFactory, tradeGoodsFactory) {
    var tradingGoodsConfig = tradeGoodsFactory.tradingGoodsConfig || [];
    var tradeGoodsKeyById = tradeGoodsFactory.tradeGoodsKeyById || {};
    var tradeGoodsFactorByKey = tradeGoodsFactory.tradeGoodsFactorByKey || {};
    var toInt = economyParseUtilsFactory.toInt;
    var toText = economyParseUtilsFactory.toText;
    var createEmptyResourceBag = economyResourceFactory.createEmptyResourceBag;
    var mapTradeResourceKey = economyResourceFactory.mapTradeResourceKey;
    var inBounds = economySphereFactory.inBounds;
    var getWarehouseNoForTab = economySphereFactory.getWarehouseNoForTab;
    var moneyGoodsId = 10;
    (tradingGoodsConfig || []).forEach(function (good) {
      if (good && good.key === "money" && good.goodsId != null) {
        moneyGoodsId = toInt(good.goodsId, 10);
      }
    });

    function orderNoOf(row) {
      return toInt(row && (row.orderNo != null ? row.orderNo : row.OrderNo), 0);
    }

    function getTradeRows(context) {
      var turnSheet = context.turnSheet || {};
      function ordered(rows) {
        return (rows || []).slice().sort(function (left, right) {
          return orderNoOf(left) - orderNoOf(right);
        });
      }
      var ts17Rows = turnSheet.tsTradeAndLoading1 || turnSheet.TSTradeAndLoading1 || [];
      var ts19Rows = turnSheet.tsTradeAndLoading2 || turnSheet.TSTradeAndLoading2 || [];
      return ordered(ts17Rows).concat(ordered(ts19Rows));
    }

    function getTradingCityLookup(context) {
      var turnReport = context.turnReport || {};
      var tradingCities = turnReport.tradingPortsAndCities || turnReport.TradingPortsAndCities || [];
      var cityLookup = {};
      (tradingCities || []).forEach(function (city) {
        var itemNo = toInt(city.itemNo != null ? city.itemNo : city.ItemNo, 0);
        if (itemNo > 0) {
          cityLookup[itemNo] = city;
        }
      });
      return cityLookup;
    }

    function getBounds(context) {
      return context.sphereByTab && context.sphereByTab[context.tabKey];
    }

    function getCityTradeStock(city, cityKey) {
      if (!city || !cityKey) {
        return 0;
      }
      return toInt(
        city[cityKey] != null ? city[cityKey] : city[cityKey.charAt(0).toUpperCase() + cityKey.slice(1)],
        0,
      );
    }

    function buildTradeDirectByGoodForSphere(context) {
      var totals = createEmptyResourceBag();
      var bounds = getBounds(context);
      if (!bounds) {
        return totals;
      }

      var allRows = getTradeRows(context);
      if (!allRows.length) {
        return totals;
      }

      var cityLookup = getTradingCityLookup(context);
      var grouped = {};
      (allRows || []).forEach(function (row) {
        var marker = toText(row.rowMarker != null ? row.rowMarker : row.RowMarker, "").toUpperCase();
        if (marker && marker !== "TRADE") {
          return;
        }
        var goodsId = toInt(row.goods != null ? row.goods : row.Goods, 0);
        var qty = Math.max(0, toInt(row.quantity != null ? row.quantity : row.Quantity, 0));
        if (goodsId <= 0 || qty <= 0) {
          return;
        }
        var fromNo = toInt(row.from != null ? row.from : row.From, toInt(row.source != null ? row.source : row.Source, 0));
        var toNo = toInt(row.to != null ? row.to : row.To, toInt(row.destination != null ? row.destination : row.Destination, 0));
        if (fromNo <= 0 || toNo <= 0) {
          return;
        }
        var fromCity = cityLookup[fromNo];
        var toCity = cityLookup[toNo];
        var fromIsTradeCity = !!fromCity;
        var toIsTradeCity = !!toCity;
        if (fromIsTradeCity === toIsTradeCity) {
          return;
        }
        var city = fromIsTradeCity ? fromCity : toCity;
        var cityX = toInt(city && (city.x != null ? city.x : city.X), 0);
        var cityY = toInt(city && (city.y != null ? city.y : city.Y), 0);
        if (!inBounds(cityX, cityY, bounds)) {
          return;
        }
        var cityItemNo = fromIsTradeCity ? fromNo : toNo;
        var key = cityItemNo + "|" + goodsId;
        if (!grouped[key]) {
          grouped[key] = { cityItemNo: cityItemNo, goodsId: goodsId, directBuyQty: 0, sellTotalQty: 0 };
        }
        // Direction rule: TO trade city = sell, FROM trade city = buy.
        if (toIsTradeCity) {
          grouped[key].sellTotalQty += qty;
        } else {
          grouped[key].directBuyQty += qty;
        }
      });

      Object.keys(grouped).forEach(function (groupKey) {
        var item = grouped[groupKey];
        var cityKey = tradeGoodsKeyById[item.goodsId];
        if (!cityKey) {
          return;
        }
        var resourceKey = mapTradeResourceKey(cityKey);
        if (!Object.prototype.hasOwnProperty.call(totals, resourceKey)) {
          return;
        }
        var netGoods = toInt(item.directBuyQty, 0) - toInt(item.sellTotalQty, 0);
        totals[resourceKey] += netGoods;
      });

      return totals;
    }

    function estimateTradeSummaryForSphere(context) {
      var fromTurnSheet = estimateTradeSummaryFromTurnSheet(context);
      if (fromTurnSheet !== null) {
        return fromTurnSheet;
      }

      return { directSelling: 0, directBuying: 0 };
    }

    function estimateTradeSummaryFromTurnSheet(context) {
      var bounds = getBounds(context);
      if (!bounds) {
        return null;
      }

      var allRows = getTradeRows(context);
      if (!allRows.length) {
        return null;
      }

      var cityLookup = getTradingCityLookup(context);
      var grouped = {};
      var relevantCount = 0;
      var hasAnyTradeMarkerRows = false;

      (allRows || []).forEach(function (row) {
        var marker = toText(row.rowMarker != null ? row.rowMarker : row.RowMarker, "").toUpperCase();
        if (marker && marker !== "TRADE") {
          return;
        }
        hasAnyTradeMarkerRows = true;

        var goodsId = toInt(row.goods != null ? row.goods : row.Goods, 0);
        var qty = Math.max(0, toInt(row.quantity != null ? row.quantity : row.Quantity, 0));
        if (goodsId <= 0 || qty <= 0) {
          return;
        }

        var fromNo = toInt(row.from != null ? row.from : row.From, toInt(row.source != null ? row.source : row.Source, 0));
        var toNo = toInt(row.to != null ? row.to : row.To, toInt(row.destination != null ? row.destination : row.Destination, 0));
        if (fromNo <= 0 || toNo <= 0) {
          return;
        }

        var fromCity = cityLookup[fromNo];
        var toCity = cityLookup[toNo];
        var fromIsTradeCity = !!fromCity;
        var toIsTradeCity = !!toCity;
        if (fromIsTradeCity === toIsTradeCity) {
          return;
        }

        var city = fromIsTradeCity ? fromCity : toCity;
        var cityX = toInt(city && (city.x != null ? city.x : city.X), 0);
        var cityY = toInt(city && (city.y != null ? city.y : city.Y), 0);
        if (!inBounds(cityX, cityY, bounds)) {
          return;
        }

        var cityItemNo = fromIsTradeCity ? fromNo : toNo;

        relevantCount += 1;
        var key = cityItemNo + "|" + goodsId;
        if (!grouped[key]) {
          grouped[key] = {
            cityItemNo: cityItemNo,
            goodsId: goodsId,
            directBuyQty: 0,
            sellQuantities: [],
          };
        }

        // Direction rule: TO trade city = sell, FROM trade city = buy.
        if (toIsTradeCity) {
          grouped[key].sellQuantities.push(qty);
        } else {
          grouped[key].directBuyQty += qty;
        }
      });

      if (!relevantCount) {
        // If TRADE rows exist but none target this sphere's warehouse,
        // net trade for this sphere is explicitly zero.
        if (hasAnyTradeMarkerRows) {
          return { directSelling: 0, directBuying: 0 };
        }
        return null;
      }

      var totalDirectSelling = 0;
      var totalDirectBuying = 0;
      Object.keys(grouped).forEach(function (groupKey) {
        var item = grouped[groupKey];
        var city = cityLookup[item.cityItemNo];
        var cityRate = Math.max(0, toInt(city.rate != null ? city.rate : city.Rate, 0));
        if (cityRate <= 0) {
          return;
        }

        var cityKey = tradeGoodsKeyById[item.goodsId];
        if (!cityKey) {
          return;
        }

        var goodsFactor = Math.max(0, toInt(tradeGoodsFactorByKey[cityKey], 0));
        var cityStock = Math.max(0, getCityTradeStock(city, cityKey));
        var pricedBuys = tradePriceFactory.calculate({
          goodsFactor: goodsFactor,
          stock: cityStock,
          directBuyQty: item.directBuyQty,
          qty: 0,
          n: 0,
          rate: cityRate,
        });
        totalDirectBuying += pricedBuys.totalDirect;

        var stockAfterBuys = Math.max(0, cityStock - item.directBuyQty);
        (item.sellQuantities || []).forEach(function (sellQty) {
          var pricedSell = tradePriceFactory.calculate({
            goodsFactor: goodsFactor,
            stock: stockAfterBuys,
            directBuyQty: 0,
            qty: sellQty,
            n: 1,
            rate: cityRate,
          });
          totalDirectSelling += pricedSell.totalSell;
          stockAfterBuys += sellQty;
        });
      });

      return {
        directSelling: totalDirectSelling,
        directBuying: totalDirectBuying,
      };
    }

    function getCarrierItemNos(context) {
      var turnReport = context.turnReport || {};
      var ships = turnReport.merchantShips || turnReport.MerchantShips || [];
      var trains = turnReport.baggageTrains || turnReport.BaggageTrains || [];
      var itemNos = {};
      (ships || []).concat(trains || []).forEach(function (item) {
        var itemNo = toInt(item && (item.itemNo != null ? item.itemNo : item.ItemNo), 0);
        if (itemNo > 0) {
          itemNos[itemNo] = true;
        }
      });
      return itemNos;
    }

    function getCarrierMoneyByItemNo(context) {
      var turnReport = context.turnReport || {};
      var ships = turnReport.merchantShips || turnReport.MerchantShips || [];
      var trains = turnReport.baggageTrains || turnReport.BaggageTrains || [];
      var balances = {};

      (ships || []).concat(trains || []).forEach(function (item) {
        var itemNo = toInt(item && (item.itemNo != null ? item.itemNo : item.ItemNo), 0);
        if (itemNo <= 0) {
          return;
        }

        var money = Math.max(0, toInt(item && (item.money != null ? item.money : item.Money), 0));
        balances[itemNo] = money;
      });

      return balances;
    }

    // Net louisdore leaving this sphere warehouse for a merchant ship or baggage train.
    // A negative result is money coming back from a ship or train.
    function estimateCarrierMoneyLeavingWarehouse(context) {
      var warehouseNo = getWarehouseNoForTab(context && context.tabKey);
      if (warehouseNo <= 0) {
        return 0;
      }
      var carriers = getCarrierItemNos(context || {});
      var carrierMoneyByItemNo = getCarrierMoneyByItemNo(context || {});
      var netLeaving = 0;
      getTradeRows(context || {}).forEach(function (row) {
        var marker = toText(row.rowMarker != null ? row.rowMarker : row.RowMarker, "").toUpperCase();
        if (marker && marker !== "TRADE") {
          return;
        }
        var goodsId = toInt(row.goods != null ? row.goods : row.Goods, 0);
        var qty = Math.max(0, toInt(row.quantity != null ? row.quantity : row.Quantity, 0));
        if (goodsId !== moneyGoodsId || qty <= 0) {
          return;
        }
        var fromNo = toInt(
          row.from != null ? row.from : row.From,
          toInt(row.source != null ? row.source : row.Source, 0),
        );
        var toNo = toInt(
          row.to != null ? row.to : row.To,
          toInt(row.destination != null ? row.destination : row.Destination, 0),
        );
        var fromIsCarrier = !!carriers[fromNo];
        var toIsCarrier = !!carriers[toNo];
        var fromCarrierMoney = fromIsCarrier ? Math.max(0, toInt(carrierMoneyByItemNo[fromNo], 0)) : 0;

        if (fromNo === warehouseNo && toIsCarrier) {
          netLeaving += qty;
          carrierMoneyByItemNo[toNo] = Math.max(0, toInt(carrierMoneyByItemNo[toNo], 0)) + qty;
        } else if (toNo === warehouseNo && fromIsCarrier) {
          var unloadAmount = Math.min(qty, fromCarrierMoney);
          netLeaving -= unloadAmount;
          carrierMoneyByItemNo[fromNo] = fromCarrierMoney - unloadAmount;
        } else if (fromIsCarrier && toIsCarrier) {
          var carriedAmount = Math.min(qty, fromCarrierMoney);
          carrierMoneyByItemNo[fromNo] = fromCarrierMoney - carriedAmount;
          carrierMoneyByItemNo[toNo] = Math.max(0, toInt(carrierMoneyByItemNo[toNo], 0)) + carriedAmount;
        }
      });
      return netLeaving;
    }

    return {
      buildTradeDirectByGoodForSphere: buildTradeDirectByGoodForSphere,
      estimateTradeSummaryForSphere: estimateTradeSummaryForSphere,
      estimateTradeSummaryFromTurnSheet: estimateTradeSummaryFromTurnSheet,
      estimateCarrierMoneyLeavingWarehouse: estimateCarrierMoneyLeavingWarehouse,
    };
  },
);
