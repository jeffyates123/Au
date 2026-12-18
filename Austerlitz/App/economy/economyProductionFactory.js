"use strict";

austerlitzModule.factory(
  "economyProductionFactory",
  function (economyConfigFactory, economyParseUtilsFactory, economyResourceFactory, economySphereFactory) {
    var productionRowConfig = economyConfigFactory.productionRowConfig;
    var mintGoldPerSiteCap = economyConfigFactory.mintGoldPerSiteCap;
    var mintGoldPerSiteExpected = economyConfigFactory.mintGoldPerSiteExpected;
    var mintLdPerGold = economyConfigFactory.mintLdPerGold;
    var woolPerTextile = economyConfigFactory.woolPerTextile;
    var zincPerFactoryForRefining = economyConfigFactory.zincPerFactoryForRefining;
    var zincOreConsumptionFactor = economyConfigFactory.zincOreConsumptionFactor;
    var factoryEcPtsPerBlock = economyConfigFactory.factoryEcPtsPerBlock;
    var colonialFactoryEcPtsPerBlock = economyConfigFactory.colonialFactoryEcPtsPerBlock;
    var estateBaseFood = economyConfigFactory.estateBaseFood;
    var estateRandomMidpoint = economyConfigFactory.estateRandomMidpoint;
    var primeBonusPercentBySiteType = economyConfigFactory.primeBonusPercentBySiteType;
    var estateClimateFactors = economyConfigFactory.estateClimateFactors;
    var toInt = economyParseUtilsFactory.toInt;
    var toFloat = economyParseUtilsFactory.toFloat;
    var toText = economyParseUtilsFactory.toText;
    var normalizeStrictUpperStateCode = economyParseUtilsFactory.normalizeStrictUpperStateCode;
    var createProductionRow = economyResourceFactory.createProductionRow;
    var inBounds = economySphereFactory.inBounds;

    function mapProductionTypeToResourceKey(productionType) {
      var key = toText(productionType, "").toLowerCase();
      if (!key) {
        return null;
      }
      if (key === "louisdore") {
        return "money";
      }
      if (key === "ecpts") {
        return "ecPts";
      }
      if (key === "citizens") {
        return "citizens";
      }
      return key;
    }

    function buildProductionSiteLookup(productionSites) {
      var lookup = {};
      (productionSites || []).forEach(function (site) {
        var symbol = toText(site.symbol != null ? site.symbol : site.Symbol, "");
        var secondarySymbol = toText(site.secondarySymbol != null ? site.secondarySymbol : site.SecondarySymbol, "");
        if (symbol) {
          lookup[symbol] = lookup[symbol] || [];
          lookup[symbol].push(site);
        }
        if (secondarySymbol) {
          lookup[secondarySymbol] = lookup[secondarySymbol] || [];
          lookup[secondarySymbol].push(site);
        }
      });
      return lookup;
    }

    function createProductionRows() {
      return productionRowConfig.map(createProductionRow);
    }

    function isPrimeCoordinateForRule(rule, coord) {
      var bonusSymbol = toText(rule.bonusSymbol != null ? rule.bonusSymbol : rule.BonusSymbol, "");
      var coordBonus = toText(coord && (coord.bonus != null ? coord.bonus : coord.Bonus), "");
      return !!(bonusSymbol && coordBonus && bonusSymbol.toLowerCase() === coordBonus.toLowerCase());
    }

    function mapEconomySiteTypeNo(rawSiteTypeNo) {
      // Fortification variants share the same upkeep bucket as barracks in economy totals.
      if (rawSiteTypeNo === 15 || rawSiteTypeNo === 21) {
        return 2;
      }
      return rawSiteTypeNo;
    }

    function getProductionRowForRule(rows, rule, coord) {
      var siteTypeNo = mapEconomySiteTypeNo(
        toInt(rule.siteTypeNo != null ? rule.siteTypeNo : rule.SiteTypeNo, 0),
      );
      var productionType = toText(rule.productionType != null ? rule.productionType : rule.ProductionType, "").toLowerCase();
      var cost = toInt(rule.cost != null ? rule.cost : rule.Cost, 0);
      var isPrime = isPrimeCoordinateForRule(rule, coord);

      for (var i = 0; i < (rows || []).length; i++) {
        var row = rows[i];
        if (toInt(row.siteTypeNo, 0) !== siteTypeNo) {
          continue;
        }
        if (row.productionType && row.productionType.toLowerCase() !== productionType) {
          continue;
        }
        if (row.fortressCost && row.fortressCost !== cost) {
          continue;
        }
        if (row.prime === true && !isPrime) {
          continue;
        }
        if (row.prime === false && isPrime) {
          continue;
        }
        return row;
      }

      for (var j = 0; j < (rows || []).length; j++) {
        if (toInt(rows[j].siteTypeNo, 0) === siteTypeNo) {
          return rows[j];
        }
      }
      return null;
    }

    function selectMatchingProductionRule(rules, coord) {
      if (!rules || !rules.length) {
        return null;
      }
      if (rules.length === 1) {
        return rules[0];
      }

      var bonus = toText(coord.bonus != null ? coord.bonus : coord.Bonus, "");
      if (bonus) {
        for (var i = 0; i < rules.length; i++) {
          var bonusSymbol = toText(rules[i].bonusSymbol != null ? rules[i].bonusSymbol : rules[i].BonusSymbol, "");
          if (bonusSymbol && bonusSymbol.toLowerCase() === bonus.toLowerCase()) {
            return rules[i];
          }
        }
      }

      var terrain = toText(coord.terrain != null ? coord.terrain : coord.Terrain, "");
      if (terrain) {
        for (var j = 0; j < rules.length; j++) {
          var terrains = toText(rules[j].terrain != null ? rules[j].terrain : rules[j].Terrain, "");
          if (terrains && terrains.indexOf(terrain) >= 0) {
            return rules[j];
          }
        }
      }

      return rules[0];
    }

    function applyMaintenanceCitizens(rows) {
      (rows || []).forEach(function (row) {
        var sites = toInt(row && row.workCount, 0);
        var citizensPerSite = toFloat(row && row.maintenanceCitizensPerSite, 0);
        if (!row || sites <= 0 || citizensPerSite <= 0) {
          if (row) {
            row.maintenanceWorkers = 0;
          }
          return;
        }
        // Midpoint of the rulebook attrition range, matching Front Cits.
        row.maintenanceWorkers = Math.ceil(sites * citizensPerSite);
      });
    }

    function monthNumberFromCode(monthCode) {
      var code = toText(monthCode, "").substr(0, 3).toUpperCase();
      var months = {
        JAN: 1,
        FEB: 2,
        MAR: 3,
        APR: 4,
        MAY: 5,
        JUN: 6,
        JUL: 7,
        AUG: 8,
        SEP: 9,
        OCT: 10,
        NOV: 11,
        DEC: 12,
      };
      return months[code] || 0;
    }

    function climateSeasonIndex(monthNumber) {
      if (monthNumber === 12 || monthNumber === 1) {
        return 0;
      }
      if (monthNumber >= 2 && monthNumber <= 4) {
        return 1;
      }
      if (monthNumber === 5 || monthNumber === 6) {
        return 2;
      }
      if (monthNumber === 7 || monthNumber === 8) {
        return 3;
      }
      if (monthNumber >= 9 && monthNumber <= 11) {
        return 4;
      }
      return -1;
    }

    function getEstateClimateFactor(tabKey, y, monthNumber) {
      var seasonIndex = climateSeasonIndex(monthNumber);
      if (seasonIndex < 0) {
        return 0;
      }
      var band = estateClimateFactors.europeMid;
      if (tabKey === "caribbean") {
        band = estateClimateFactors.caribbean;
      } else if (tabKey === "india") {
        band = estateClimateFactors.india;
      } else if (y <= 10) {
        band = estateClimateFactors.europeNorth;
      } else if (y >= 36) {
        band = estateClimateFactors.europeSouth;
      }
      return toFloat(band[seasonIndex], 0);
    }

    function isColonialTab(tabKey) {
      return tabKey === "caribbean" || tabKey === "india";
    }

    function populationAllowsProduction(rule, coord) {
      var minPopulation = toInt(rule.minPopulation != null ? rule.minPopulation : rule.MinPopulation, 0);
      var maxPopulation = toInt(rule.maxPopulation != null ? rule.maxPopulation : rule.MaxPopulation, 9);
      var population = toInt(coord && (coord.population != null ? coord.population : coord.Population), 0);
      return population >= minPopulation && population <= maxPopulation;
    }

    function averageRange(minValue, maxValue) {
      if (minValue > 0 && maxValue > 0) {
        return Math.round((minValue + maxValue) / 2);
      }
      return Math.max(minValue, maxValue);
    }

    function getRuleProductionRange(rule, tabKey) {
      var minProduction = toInt(rule.minProduction != null ? rule.minProduction : rule.MinProduction, 0);
      var maxProduction = toInt(rule.maxProduction != null ? rule.maxProduction : rule.MaxProduction, 0);
      if (!isColonialTab(tabKey)) {
        return { minProduction: minProduction, maxProduction: maxProduction };
      }
      var minColonial = toInt(
        rule.minProductionColonial != null ? rule.minProductionColonial : rule.MinProductionColonial,
        0,
      );
      var maxColonial = toInt(
        rule.maxProductionColonial != null ? rule.maxProductionColonial : rule.MaxProductionColonial,
        0,
      );
      if (minColonial > 0 || maxColonial > 0) {
        return { minProduction: minColonial, maxProduction: maxColonial };
      }
      return { minProduction: minProduction, maxProduction: maxProduction };
    }

    function getPrimeBonusPercent(rule, coord) {
      if (!isPrimeCoordinateForRule(rule, coord)) {
        return 0;
      }
      var siteTypeNo = toInt(rule.siteTypeNo != null ? rule.siteTypeNo : rule.SiteTypeNo, 0);
      return toInt(primeBonusPercentBySiteType[siteTypeNo], 0);
    }

    function getSiteProduction(rule, coord, tabKey, monthNumber) {
      var siteTypeNo = toInt(rule.siteTypeNo != null ? rule.siteTypeNo : rule.SiteTypeNo, 0);
      var productionType = toText(rule.productionType != null ? rule.productionType : rule.ProductionType, "").toLowerCase();
      var siteProduction = 0;

      if (siteTypeNo === 7) {
        var climateFactor = getEstateClimateFactor(tabKey, toInt(coord.y != null ? coord.y : coord.Y, 0), monthNumber);
        siteProduction = estateBaseFood * estateRandomMidpoint * climateFactor;
      } else if (siteTypeNo === 13) {
        if (monthNumber < 9 || monthNumber > 12) {
          return 0;
        }
        var vineyardRange = getRuleProductionRange(rule, tabKey);
        siteProduction = averageRange(vineyardRange.minProduction, vineyardRange.maxProduction);
      } else if (siteTypeNo === 6) {
        siteProduction = mintGoldPerSiteExpected * mintLdPerGold;
      } else if (siteTypeNo === 4) {
        var factoryRange = getRuleProductionRange(rule, "europe");
        siteProduction = averageRange(factoryRange.minProduction, factoryRange.maxProduction);
        if (isColonialTab(tabKey)) {
          siteProduction = Math.round((siteProduction * colonialFactoryEcPtsPerBlock) / factoryEcPtsPerBlock);
        }
      } else {
        var range = getRuleProductionRange(rule, tabKey);
        siteProduction = averageRange(range.minProduction, range.maxProduction);
      }

      var bonusPercent = getPrimeBonusPercent(rule, coord);
      if (bonusPercent > 0) {
        siteProduction = siteProduction * (1 + bonusPercent / 100);
      }

      if (siteTypeNo === 4 && productionType === "ecpts") {
        siteProduction = Math.abs(siteProduction);
      }
      return Math.round(siteProduction);
    }

    function applyProductionRuleToRow(row, rule, coord, tabKey, monthNumber) {
      if (!row || !rule) {
        return;
      }

      row.workCount += 1;
      row.maintenanceLd += toInt(rule.maintenance != null ? rule.maintenance : rule.Maintenance, 0);

      if (!populationAllowsProduction(rule, coord)) {
        return;
      }

      var resourceKey = mapProductionTypeToResourceKey(rule.productionType != null ? rule.productionType : rule.ProductionType);
      if (!resourceKey || !Object.prototype.hasOwnProperty.call(row.resources, resourceKey)) {
        return;
      }

      row.resources[resourceKey] += getSiteProduction(rule, coord, tabKey, monthNumber);
    }

    function normalizeBuildRows(rows) {
      return (rows || []).filter(function (row) {
        var siteTypeNo = toInt(row && (row.prodSiteType != null ? row.prodSiteType : row.ProdSiteType), 0);
        var x = toInt(row && (row.x != null ? row.x : row.X), 0);
        var y = toInt(row && (row.y != null ? row.y : row.Y), 0);
        return siteTypeNo > 0 && x > 0 && y > 0;
      });
    }

    function sumProducedResource(productionRows, resourceKey, skipRowKey) {
      var total = 0;
      (productionRows || []).forEach(function (row) {
        if (!row || !row.resources || row.key === skipRowKey) {
          return;
        }
        total += Math.max(0, toInt(row.resources[resourceKey], 0));
      });
      return total;
    }

    function applyWeavingWoolConsumption(productionRows, warehouse) {
      var weavingRow = null;
      (productionRows || []).forEach(function (row) {
        if (row && row.key === "weaving") {
          weavingRow = row;
        }
      });
      if (!weavingRow) {
        return;
      }

      var plannedTextiles = Math.max(0, toInt(weavingRow.resources && weavingRow.resources.textiles, 0));
      var availableWool =
        Math.max(0, toInt(warehouse && warehouse.wool, 0)) + sumProducedResource(productionRows, "wool", "weaving");
      var maxTextilesByWool = Math.floor(availableWool / woolPerTextile);
      var actualTextiles = Math.max(0, Math.min(plannedTextiles, maxTextilesByWool));
      weavingRow.resources.textiles = actualTextiles;
      weavingRow.resources.wool = -(actualTextiles * woolPerTextile);
    }

    function applyFactoryInputConsumption(productionRows, warehouse, tabKey) {
      var factoriesRow = null;
      (productionRows || []).forEach(function (row) {
        if (row && row.key === "factories") {
          factoriesRow = row;
        }
      });
      if (!factoriesRow) {
        return;
      }

      var plannedEcPts = Math.max(0, toInt(factoriesRow.resources && factoriesRow.resources.ecPts, 0));
      var ecPtsPerBlock = isColonialTab(tabKey) ? colonialFactoryEcPtsPerBlock : factoryEcPtsPerBlock;
      var plannedBlocks = Math.floor(plannedEcPts / ecPtsPerBlock);
      var availableOre = Math.max(0, toInt(warehouse && warehouse.ore, 0) + sumProducedResource(productionRows, "ore", "factories"));
      var availableZinc =
        Math.max(0, toInt(warehouse && warehouse.zinc, 0) + sumProducedResource(productionRows, "zinc", "factories"));
      var availableTextiles =
        Math.max(0, toInt(warehouse && warehouse.textiles, 0) + sumProducedResource(productionRows, "textiles", "factories"));
      var availableWood =
        Math.max(0, toInt(warehouse && warehouse.wood, 0) + sumProducedResource(productionRows, "wood", "factories"));

      var producingFactories = plannedBlocks > 0 ? Math.ceil(plannedBlocks / 20) : 0;
      var refiningFactories = Math.min(producingFactories, Math.floor(availableZinc / zincPerFactoryForRefining));
      var orePerBlock = 1;
      if (producingFactories > 0) {
        orePerBlock =
          (refiningFactories * zincOreConsumptionFactor + (producingFactories - refiningFactories) * 1) /
          producingFactories;
      }

      var maxBlocksByOre = orePerBlock > 0 ? Math.floor(availableOre / orePerBlock) : 0;
      var maxBlocksByInputs = Math.min(
        maxBlocksByOre,
        Math.floor(availableTextiles / 5),
        Math.floor(availableWood / 20),
      );
      var actualBlocks = Math.max(0, Math.min(plannedBlocks, maxBlocksByInputs));
      var oreUsed = actualBlocks > 0 ? Math.ceil(actualBlocks * orePerBlock) : 0;
      var zincUsed = actualBlocks > 0 ? refiningFactories * zincPerFactoryForRefining : 0;

      factoriesRow.resources.ecPts = actualBlocks * ecPtsPerBlock;
      factoriesRow.resources.ore = -oreUsed;
      factoriesRow.resources.zinc = -zincUsed;
      factoriesRow.resources.textiles = -(actualBlocks * 5);
      factoriesRow.resources.wood = -(actualBlocks * 20);
    }

    function applyMintGoldConstraint(productionRows, warehouse) {
      var mintsRow = null;
      (productionRows || []).forEach(function (row) {
        if (row && row.key === "mints") {
          mintsRow = row;
        }
      });
      if (!mintsRow) {
        return;
      }

      var mintSiteCount = Math.max(0, toInt(mintsRow.workCount, 0));
      var availableGold =
        Math.max(0, toInt(warehouse && warehouse.gold, 0)) + sumProducedResource(productionRows, "gold", "mints");
      if (mintSiteCount <= 0 || availableGold < 10) {
        mintsRow.resources.money = 0;
        mintsRow.resources.gold = 0;
        return;
      }

      var operatingMints = Math.min(mintSiteCount, Math.floor(availableGold / 10));
      var goldUsed = Math.min(availableGold, operatingMints * mintGoldPerSiteCap, operatingMints * mintGoldPerSiteExpected);
      mintsRow.resources.money = Math.round(goldUsed * mintLdPerGold);
      mintsRow.resources.gold = -goldUsed;
    }

    function buildProductionModel(input) {
      var tabKey = input.tabKey;
      var bounds = input.sphereByTab[tabKey];
      var selectedState = input.selectedState;
      var mapRows = input.mapRows || [];
      var productionSiteRules = input.productionSiteRules || [];
      var buildRows = input.buildRows || [];
      var monthNumber = monthNumberFromCode(input.monthCode);
      var rows = createProductionRows();
      var rulesBySymbol = buildProductionSiteLookup(productionSiteRules);
      var coordLookup = {};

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

          coordLookup[x + "," + y] = coord;

          var symbol = toText(coord.productionSite != null ? coord.productionSite : coord.ProductionSite, "");
          if (!symbol || symbol === "." || symbol === " ") {
            return;
          }

          var matchingRules = rulesBySymbol[symbol] || [];
          var selectedRule = selectMatchingProductionRule(matchingRules, coord);
          if (!selectedRule) {
            return;
          }

          var targetRow = getProductionRowForRule(rows, selectedRule, coord);
          if (!targetRow) {
            return;
          }

          applyProductionRuleToRow(targetRow, selectedRule, coord, tabKey, monthNumber);
        });
      });

      (buildRows || []).forEach(function (row) {
        var x = toInt(row.x != null ? row.x : row.X, 0);
        var y = toInt(row.y != null ? row.y : row.Y, 0);
        if (!inBounds(x, y, bounds)) {
          return;
        }
        var siteTypeNo = toInt(row.prodSiteType != null ? row.prodSiteType : row.ProdSiteType, 0);
        var coord = coordLookup[x + "," + y] || { x: x, y: y };
        var siteTypeRules = (productionSiteRules || []).filter(function (siteRule) {
          return toInt(siteRule.siteTypeNo != null ? siteRule.siteTypeNo : siteRule.SiteTypeNo, 0) === siteTypeNo;
        });
        var selectedRule = selectMatchingProductionRule(siteTypeRules, coord) || { SiteTypeNo: siteTypeNo };
        var target = getProductionRowForRule(rows, selectedRule, coord);
        if (target) {
          target.buildCount += 1;
          target.buildLd += toInt(selectedRule.cost != null ? selectedRule.cost : selectedRule.Cost, 0);
          target.buildCitizens += toInt(
            selectedRule.citizensRequired != null ? selectedRule.citizensRequired : selectedRule.CitizensRequired,
            0,
          );
        }
      });

      applyMaintenanceCitizens(rows);
      applyWeavingWoolConsumption(rows, input.warehouse);
      applyFactoryInputConsumption(rows, input.warehouse, tabKey);
      applyMintGoldConstraint(rows, input.warehouse);
      return rows;
    }

    return {
      buildProductionModel: buildProductionModel,
      createProductionRows: createProductionRows,
      mapProductionTypeToResourceKey: mapProductionTypeToResourceKey,
      normalizeBuildRows: normalizeBuildRows,
      monthNumberFromCode: monthNumberFromCode,
      getEstateClimateFactor: getEstateClimateFactor,
    };
  },
);
