"use strict";

austerlitzModule.factory(
  "intelligenceProductionNeedsFactory",
  function (
    economyConfigFactory,
    economyParseUtilsFactory,
    economyProductionFactory,
    economySphereFactory,
  ) {
    var toInt = economyParseUtilsFactory.toInt;
    var toText = economyParseUtilsFactory.toText;
    var normalizeStateCode = economyParseUtilsFactory.normalizeStateCode;
    var inBounds = economySphereFactory.inBounds;
    var getEstateClimateFactor = economyProductionFactory.getEstateClimateFactor;
    var monthNumberFromCode = economyProductionFactory.monthNumberFromCode;
    var populationCitizensByDensity = economyConfigFactory.populationCitizensByDensity;
    var sphereByTab = economyConfigFactory.sphereByTab;
    var estateBaseFood = economyConfigFactory.estateBaseFood;
    var estateRandomMidpoint = economyConfigFactory.estateRandomMidpoint;
    var woolPerTextile = economyConfigFactory.woolPerTextile;
    var sphereKeys = ["europe", "caribbean", "india"];

    function flattenMapCoordinates(rawMapCoordinates) {
      var output = [];
      (rawMapCoordinates || []).forEach(function (rowOrCoord) {
        if (angular.isArray(rowOrCoord)) {
          (rowOrCoord || []).forEach(function (coord) {
            output.push(coord);
          });
          return;
        }
        output.push(rowOrCoord);
      });
      return output;
    }

    function citizensForCoordinate(coord) {
      var density = toInt(coord && (coord.population != null ? coord.population : coord.Population), 0);
      if (density > 0 && populationCitizensByDensity[density]) {
        return populationCitizensByDensity[density];
      }
      var terrain = toText(coord && (coord.terrain != null ? coord.terrain : coord.Terrain), "").toUpperCase();
      return terrain === "D" ? 250 : 500;
    }

    function sphereKeyForCoordinate(x, y) {
      var i;
      for (i = 0; i < sphereKeys.length; i++) {
        if (inBounds(x, y, sphereByTab[sphereKeys[i]])) {
          return sphereKeys[i];
        }
      }
      return "";
    }

    function buildProductionRulesBySymbol(productionSiteRules) {
      var rulesBySymbol = {};
      (productionSiteRules || []).forEach(function (rule) {
        ["symbol", "secondarySymbol"].forEach(function (fieldName) {
          var pascalName = fieldName.charAt(0).toUpperCase() + fieldName.slice(1);
          var symbol = toText(rule && (rule[fieldName] != null ? rule[fieldName] : rule[pascalName]), "").toUpperCase();
          if (!symbol) {
            return;
          }
          rulesBySymbol[symbol] = rulesBySymbol[symbol] || [];
          rulesBySymbol[symbol].push(rule);
        });
      });
      return rulesBySymbol;
    }

    function selectProductionRule(rules, coord) {
      if (!rules || !rules.length) {
        return null;
      }
      if (rules.length === 1) {
        return rules[0];
      }
      var bonus = toText(coord && (coord.bonus != null ? coord.bonus : coord.Bonus), "");
      var terrain = toText(coord && (coord.terrain != null ? coord.terrain : coord.Terrain), "");
      var i;
      for (i = 0; i < rules.length; i++) {
        var bonusSymbol = toText(rules[i].bonusSymbol != null ? rules[i].bonusSymbol : rules[i].BonusSymbol, "");
        if (bonus && bonusSymbol && bonusSymbol.toUpperCase() === bonus.toUpperCase()) {
          return rules[i];
        }
      }
      for (i = 0; i < rules.length; i++) {
        var terrains = toText(rules[i].terrain != null ? rules[i].terrain : rules[i].Terrain, "");
        if (terrain && terrains && terrains.indexOf(terrain) >= 0) {
          return rules[i];
        }
      }
      return rules[0];
    }

    function siteIsPrime(rule, coord) {
      var bonusSymbol = toText(rule && (rule.bonusSymbol != null ? rule.bonusSymbol : rule.BonusSymbol), "");
      var coordBonus = toText(coord && (coord.bonus != null ? coord.bonus : coord.Bonus), "");
      return !!(bonusSymbol && coordBonus && bonusSymbol.toUpperCase() === coordBonus.toUpperCase());
    }

    function siteKey(rule, coord) {
      var siteTypeNo = toInt(rule && (rule.siteTypeNo != null ? rule.siteTypeNo : rule.SiteTypeNo), 0);
      var productionType = toText(
        rule && (rule.productionType != null ? rule.productionType : rule.ProductionType),
        "",
      ).toLowerCase();
      if (siteTypeNo === 4) return "factories";
      if (siteTypeNo === 5) return "weaving";
      if (siteTypeNo === 7) return siteIsPrime(rule, coord) ? "primeEstates" : "estates";
      if (siteTypeNo === 8) return siteIsPrime(rule, coord) ? "primeSheep" : "sheep";
      if (siteTypeNo === 10) return "lumber";
      if (siteTypeNo === 12 && productionType === "ore") return "oreMine";
      if (siteTypeNo === 12 && productionType === "zinc") return "zincMine";
      return "";
    }

    function siteIsWorking(rule, coord) {
      var population = toInt(coord && (coord.population != null ? coord.population : coord.Population), 0);
      var minPopulation = toInt(rule && (rule.minPopulation != null ? rule.minPopulation : rule.MinPopulation), 0);
      var maxPopulation = toInt(rule && (rule.maxPopulation != null ? rule.maxPopulation : rule.MaxPopulation), 0);
      if (population < minPopulation) {
        return false;
      }
      if (maxPopulation > 0 && population > maxPopulation) {
        return false;
      }
      return true;
    }

    function emptyCountryTotals() {
      return {
        citizens: 0,
        foodProduce: 0,
        factories: 0,
        weaving: 0,
        woolProduce: 0,
        woodProduce: 0,
        oreProduce: 0,
        underpopulated: 0,
        siteCount: 0,
      };
    }

    function addFlag(flags, text) {
      if (flags.indexOf(text) < 0) {
        flags.push(text);
      }
    }

    function shortBy(have, need) {
      return Math.max(0, Math.round(need - have));
    }

    function formatShort(value) {
      return Math.round(value).toLocaleString();
    }

    function buildFlags(totals) {
      var flags = [];
      var foodNeed = Math.ceil(Math.max(0, totals.citizens) / 1000);
      var foodShort = shortBy(totals.foodProduce, foodNeed);
      if (foodShort > 0) {
        addFlag(flags, "Low food, short " + formatShort(foodShort));
      }
      if (totals.factories > 0) {
        var textileNeed = totals.factories * 100;
        var millTextiles = totals.weaving * 125;
        var woolTarget = Math.min(millTextiles, textileNeed) * woolPerTextile;
        var textilesMade = Math.min(millTextiles, Math.floor(totals.woolProduce / woolPerTextile));
        var millShort = shortBy(millTextiles, textileNeed);
        var woolShort = shortBy(totals.woolProduce, woolTarget);
        var textileShort = shortBy(textilesMade, textileNeed);
        var woodShort = shortBy(totals.woodProduce, totals.factories * 400);
        var oreShort = shortBy(totals.oreProduce, totals.factories * 20);
        if (millShort > 0) {
          addFlag(flags, "Not enough mills for factories, short " + formatShort(millShort) + " textiles");
        }
        if (woolShort > 0) {
          addFlag(flags, "Not enough wool for mills, short " + formatShort(woolShort));
        }
        if (textileShort > 0) {
          addFlag(flags, "Not enough textiles for factories, short " + formatShort(textileShort));
        }
        if (woodShort > 0) {
          addFlag(flags, "Not enough wood for factories, short " + formatShort(woodShort));
        }
        if (oreShort > 0) {
          addFlag(flags, "Not enough ore for factories, short " + formatShort(oreShort));
        }
      }
      if (totals.underpopulated > 0) {
        addFlag(
          flags,
          totals.underpopulated +
            (totals.underpopulated === 1 ? " underpopulated site" : " underpopulated sites"),
        );
      }
      if (!flags.length) {
        flags.push("Sites cover food and factory needs");
      }
      return flags;
    }

    function analyse(turnReport, productionSiteRules, monthCode) {
      var coordinates = flattenMapCoordinates(
        (turnReport && (turnReport.mapCoordinates || turnReport.MapCoordinates)) || [],
      );
      var rulesBySymbol = buildProductionRulesBySymbol(productionSiteRules);
      var monthNumber = monthNumberFromCode(monthCode) || 1;
      var totalsByState = {};

      coordinates.forEach(function (coord) {
        if (!coord) {
          return;
        }
        var x = toInt(coord.x != null ? coord.x : coord.X, 0);
        var y = toInt(coord.y != null ? coord.y : coord.Y, 0);
        var sphereKey = sphereKeyForCoordinate(x, y);
        if (!sphereKey) {
          return;
        }
        var state = normalizeStateCode(coord.state != null ? coord.state : coord.State);
        if (!state || state < "A" || state > "Z") {
          return;
        }
        if (!totalsByState[state]) {
          totalsByState[state] = emptyCountryTotals();
        }
        var totals = totalsByState[state];
        totals.citizens += citizensForCoordinate(coord);

        var symbol = toText(
          coord.productionSite != null ? coord.productionSite : coord.ProductionSite,
          "",
        ).toUpperCase();
        if (!symbol || symbol === "." || symbol === " ") {
          return;
        }
        var rule = selectProductionRule(rulesBySymbol[symbol] || [], coord);
        if (!rule) {
          return;
        }
        totals.siteCount += 1;
        if (!siteIsWorking(rule, coord)) {
          totals.underpopulated += 1;
          return;
        }

        var key = siteKey(rule, coord);
        if (key === "estates" || key === "primeEstates") {
          var climate = getEstateClimateFactor(sphereKey, y, monthNumber);
          var food = Math.round(estateBaseFood * estateRandomMidpoint * climate * (key === "primeEstates" ? 1.2 : 1));
          totals.foodProduce += food;
        } else if (key === "factories") {
          totals.factories += 1;
        } else if (key === "weaving") {
          totals.weaving += 1;
        } else if (key === "sheep") {
          totals.woolProduce += 50;
        } else if (key === "primeSheep") {
          totals.woolProduce += 70;
        } else if (key === "lumber") {
          totals.woodProduce += 350;
        } else if (key === "oreMine") {
          totals.oreProduce += sphereKey === "europe" ? 40 : 20;
        }
      });

      return Object.keys(totalsByState)
        .sort()
        .map(function (state) {
          var totals = totalsByState[state];
          return {
            state: state,
            citizens: totals.citizens,
            factories: totals.factories,
            flags: buildFlags(totals),
            summary: buildFlags(totals).join(". "),
          };
        });
    }

    return {
      analyse: analyse,
    };
  },
);
