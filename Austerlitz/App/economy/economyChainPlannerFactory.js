"use strict";

austerlitzModule.factory(
  "economyChainPlannerFactory",
  function (economyConfigFactory, economyParseUtilsFactory, economyProductionFactory, economySphereFactory) {
    var toInt = economyParseUtilsFactory.toInt;
    var toText = economyParseUtilsFactory.toText;
    var normalizeStrictUpperStateCode = economyParseUtilsFactory.normalizeStrictUpperStateCode;
    var monthNumberFromCode = economyProductionFactory.monthNumberFromCode;
    var getEstateClimateFactor = economyProductionFactory.getEstateClimateFactor;
    var inBounds = economySphereFactory.inBounds;
    var estateBaseFood = economyConfigFactory.estateBaseFood;
    var estateRandomMidpoint = economyConfigFactory.estateRandomMidpoint;
    var woolPerTextile = economyConfigFactory.woolPerTextile;
    var zincPerFactoryForRefining = economyConfigFactory.zincPerFactoryForRefining;
    var zincOreConsumptionFactor = economyConfigFactory.zincOreConsumptionFactor;
    var factoryEcPtsPerBlock = economyConfigFactory.factoryEcPtsPerBlock;
    var colonialFactoryEcPtsPerBlock = economyConfigFactory.colonialFactoryEcPtsPerBlock;

    var weavingTextilesPerMill = 125;
    var weavingTextilesPerMillMax = 200;
    var factoryBlocksPerSiteMax = 30;
    var sheepWoolPerFarm = 50;
    var lumberWoodPerCamp = 350;
    var europeOrePerMine = 40;
    var colonialOrePerMine = 20;
    var colonialZincPerMine = 8;
    var vineyardWinePerSite = 30;
    var factoryBlocksPerSite = 20;

    function isColonialTab(tabKey) {
      return tabKey === "caribbean" || tabKey === "india";
    }

    function wrapMonth(monthNumber) {
      var month = monthNumber;
      while (month > 12) {
        month -= 12;
      }
      while (month < 1) {
        month += 12;
      }
      return month;
    }

    function representativeEstateY(tabKey, mapRows, selectedState, bounds) {
      var totalY = 0;
      var count = 0;
      (mapRows || []).forEach(function (mapRow) {
        (mapRow || []).forEach(function (coord) {
          if (!coord) {
            return;
          }
          var x = toInt(coord.x != null ? coord.x : coord.X, 0);
          var y = toInt(coord.y != null ? coord.y : coord.Y, 0);
          if (!inBounds(x, y, bounds)) {
            return;
          }
          var state = normalizeStrictUpperStateCode(coord.state != null ? coord.state : coord.State);
          if (!state || state !== selectedState) {
            return;
          }
          var symbol = toText(coord.productionSite != null ? coord.productionSite : coord.ProductionSite, "");
          if (symbol !== "@") {
            return;
          }
          totalY += y;
          count += 1;
        });
      });
      if (count > 0) {
        return Math.round(totalY / count);
      }
      return tabKey === "europe" ? 20 : 80;
    }

    function rowByKey(rows, key) {
      for (var i = 0; i < (rows || []).length; i++) {
        if (rows[i] && rows[i].key === key) {
          return rows[i];
        }
      }
      return null;
    }

    function rowWork(rows, key) {
      var row = rowByKey(rows, key);
      return row ? toInt(row.workCount, 0) : 0;
    }

    function rowResource(rows, key, resourceKey) {
      var row = rowByKey(rows, key);
      return row && row.resources ? Math.max(0, toInt(row.resources[resourceKey], 0)) : 0;
    }

    function ceilDiv(need, yieldPerSite) {
      if (need <= 0 || yieldPerSite <= 0) {
        return 0;
      }
      return Math.ceil(need / yieldPerSite);
    }

    function monthlyFoodNeed(warehouse, soldiers) {
      var people = toInt(warehouse && warehouse.inhabitants, 0) + toInt(warehouse && warehouse.foreign, 0);
      return Math.ceil(people / 1000) + Math.ceil(Math.max(0, soldiers) / 1000);
    }

    function estateFoodForMonth(currentFood, tabKey, estateY, currentMonth, monthNumber) {
      var currentCf = getEstateClimateFactor(tabKey, estateY, currentMonth);
      var monthCf = getEstateClimateFactor(tabKey, estateY, monthNumber);
      if (currentCf <= 0) {
        return 0;
      }
      return Math.round(currentFood * monthCf / currentCf);
    }

    function newEstateFoodForMonth(tabKey, estateY, monthNumber) {
      var climateFactor = getEstateClimateFactor(tabKey, estateY, monthNumber);
      return Math.round(estateBaseFood * estateRandomMidpoint * climateFactor);
    }

    function minStockOverYear(startStock, monthlyProduce, monthlyNeed, extraSites, extraProduce) {
      var stock = startStock;
      var minStock = stock;
      for (var i = 0; i < 12; i++) {
        stock += monthlyProduce(i) + extraSites * extraProduce(i) - monthlyNeed;
        if (stock < minStock) {
          minStock = stock;
        }
      }
      return minStock;
    }

    function extraSitesForYear(startStock, monthlyProduce, monthlyNeed, extraProduce) {
      if (monthlyNeed <= 0) {
        return 0;
      }
      var extra = 0;
      while (extra < 80 && minStockOverYear(startStock, monthlyProduce, monthlyNeed, extra, extraProduce) < 0) {
        extra += 1;
      }
      return extra;
    }

    function extraSitesForMonthlyNeed(warehouseStock, monthlyProduce, monthlyNeed, yieldPerSite) {
      if (monthlyNeed <= 0 || monthlyProduce >= monthlyNeed) {
        return 0;
      }
      var deficit = monthlyNeed - monthlyProduce;
      if (warehouseStock >= deficit * 12) {
        return 0;
      }
      var uncovered = deficit - warehouseStock / 12;
      return ceilDiv(uncovered, yieldPerSite);
    }

    function countSoldiersForTab(brigades, tabKey, bounds) {
      var soldiers = 0;
      (brigades || []).forEach(function (brigade) {
        var x = toInt(brigade && (brigade.x_OrState != null ? brigade.x_OrState : brigade.X_OrState), 0);
        var y = toInt(brigade && (brigade.y_OrFleet != null ? brigade.y_OrFleet : brigade.Y_OrFleet), 0);
        var inSphere = false;
        if (tabKey === "europe") {
          inSphere = y > 0 && y <= 65;
        } else {
          inSphere = inBounds(x, y, bounds);
        }
        if (!inSphere) {
          return;
        }
        for (var slot = 1; slot <= 10; slot++) {
          soldiers += toInt(brigade["batt" + slot + "Size"] != null ? brigade["batt" + slot + "Size"] : brigade["Batt" + slot + "Size"], 0);
        }
      });
      return soldiers;
    }

    function vineyardWineForMonth(vineyardCount, monthNumber) {
      if (monthNumber < 9 || monthNumber > 12) {
        return 0;
      }
      return vineyardCount * vineyardWinePerSite;
    }

    function planChain(input) {
      var tabKey = input.tabKey;
      var warehouse = input.warehouse || {};
      var rows = input.productionRows || [];
      var currentMonth = monthNumberFromCode(input.monthCode) || 1;
      var estateY = representativeEstateY(tabKey, input.mapRows, input.selectedState, input.bounds);
      var recc = {
        factories: 0,
        weaving: 0,
        estates: 0,
        sheep: 0,
        lumber: 0,
        oreMine: 0,
        zincMine: 0,
        vineyards: 0,
      };

      var foodNeed = monthlyFoodNeed(warehouse, input.soldiers);
      var currentFood = rowResource(rows, "primeEstates", "food") + rowResource(rows, "estates", "food");
      recc.estates = extraSitesForYear(
        toInt(warehouse.food, 0),
        function (offset) {
          return estateFoodForMonth(currentFood, tabKey, estateY, currentMonth, wrapMonth(currentMonth + offset));
        },
        foodNeed,
        function (offset) {
          return newEstateFoodForMonth(tabKey, estateY, wrapMonth(currentMonth + offset));
        },
      );

      var reccMax = {
        weaving: 0,
        sheep: 0,
        lumber: 0,
        oreMine: 0,
        zincMine: 0,
      };
      var factoryCount = rowWork(rows, "factories");
      if (factoryCount > 0) {
        var zincNeed = factoryCount * zincPerFactoryForRefining;
        var zincProduce = rowResource(rows, "zincMine", "zinc");
        if (isColonialTab(tabKey)) {
          recc.zincMine = extraSitesForMonthlyNeed(toInt(warehouse.zinc, 0), zincProduce, zincNeed, colonialZincPerMine);
          reccMax.zincMine = recc.zincMine;
        }
        var zincCovered = zincProduce + recc.zincMine * colonialZincPerMine + toInt(warehouse.zinc, 0) / 12 >= zincNeed;
        var orePerBlock = zincCovered ? zincOreConsumptionFactor : 1;
        var blocks = factoryCount * factoryBlocksPerSite;
        var oreNeed = Math.ceil(blocks * orePerBlock);
        var textileNeed = blocks * 5;
        var woodNeed = blocks * 20;
        var woolNeed = textileNeed * woolPerTextile;
        var oreYield = isColonialTab(tabKey) ? colonialOrePerMine : europeOrePerMine;
        var millCount = rowWork(rows, "weaving");
        var currentTextiles = millCount * weavingTextilesPerMill;
        var currentWool = rowResource(rows, "primeSheep", "wool") + rowResource(rows, "sheep", "wool");
        var currentWood = rowResource(rows, "lumber", "wood");
        var currentOre = rowResource(rows, "oreMine", "ore");

        recc.weaving = extraSitesForMonthlyNeed(toInt(warehouse.textiles, 0), currentTextiles, textileNeed, weavingTextilesPerMill);
        recc.sheep = extraSitesForMonthlyNeed(toInt(warehouse.wool, 0), currentWool, woolNeed, sheepWoolPerFarm);
        recc.lumber = extraSitesForMonthlyNeed(toInt(warehouse.wood, 0), currentWood, woodNeed, lumberWoodPerCamp);
        recc.oreMine = extraSitesForMonthlyNeed(toInt(warehouse.ore, 0), currentOre, oreNeed, oreYield);

        var textileNeedMax = factoryCount * factoryBlocksPerSiteMax * 5;
        var woodNeedMax = factoryCount * factoryBlocksPerSiteMax * 20;
        var oreNeedMax = Math.ceil(factoryCount * factoryBlocksPerSiteMax * orePerBlock);
        reccMax.weaving = extraSitesForMonthlyNeed(
          toInt(warehouse.textiles, 0),
          millCount * weavingTextilesPerMillMax,
          textileNeedMax,
          weavingTextilesPerMillMax,
        );
        reccMax.sheep = extraSitesForMonthlyNeed(
          toInt(warehouse.wool, 0),
          currentWool,
          (millCount + reccMax.weaving) * weavingTextilesPerMillMax * woolPerTextile,
          sheepWoolPerFarm,
        );
        reccMax.lumber = extraSitesForMonthlyNeed(toInt(warehouse.wood, 0), currentWood, woodNeedMax, lumberWoodPerCamp);
        reccMax.oreMine = extraSitesForMonthlyNeed(toInt(warehouse.ore, 0), currentOre, oreNeedMax, oreYield);
      }

      var wineNeed = Math.ceil(Math.max(0, toInt(input.marines, 0)) / 1000);
      if (wineNeed > 0) {
        var wineStock = toInt(input.totalWineStock, 0);
        var vineyardCount = toInt(input.totalVineyards, 0);
        recc.vineyards = extraSitesForYear(
          wineStock,
          function (offset) {
            return vineyardWineForMonth(vineyardCount, wrapMonth(currentMonth + offset));
          },
          wineNeed,
          function (offset) {
            return vineyardWineForMonth(1, wrapMonth(currentMonth + offset));
          },
        );
      }

      return { recc: recc, reccMax: reccMax };
    }

    function applyReccToRows(rows, plan) {
      var recc = plan && plan.recc ? plan.recc : plan;
      var reccMax = plan && plan.reccMax ? plan.reccMax : {};
      (rows || []).forEach(function (row) {
        if (!row) {
          return;
        }
        row.reccCount = recc && recc[row.key] ? recc[row.key] : 0;
        row.reccMaxCount = reccMax && reccMax[row.key] ? reccMax[row.key] : row.reccCount;
      });
    }

    return {
      planChain: planChain,
      applyReccToRows: applyReccToRows,
      countSoldiersForTab: countSoldiersForTab,
    };
  },
);
