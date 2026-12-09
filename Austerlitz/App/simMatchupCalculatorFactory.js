"use strict";

austerlitzModule.factory("simMatchupCalculatorFactory", function (mathBattlesCombatHelperFactory) {
    var HEADCOUNT = 800;
    // Official SIM firing table, section 7.2.7. Artillery in column is 100%, not the infantry 40%.
    var FIRING_FORMATION_BY_TROOP = {
        infantry: { column: 0.4, line: 0.8, skirmish: 1.0, square: 0.2 },
        cavalry: { column: 0.4, line: 0.8, skirmish: 1.0, square: 0 },
        artillery: { column: 1.0, line: 0, skirmish: 0, square: 0, artillery: 1.0 }
    };
    // Section 7.2.8. Lancers in line versus infantry replace the 60% line rate with 200%.
    var H2H_FORMATION_BY_TROOP = {
        infantry: { column: 1.0, line: 0.6, skirmish: 0.4, square: 0.35 },
        cavalry: { column: 1.0, line: 0.6, skirmish: 0.4, square: 0 },
        artillery: { column: 1.0, line: 0, skirmish: 0, square: 0, artillery: 1.0 }
    };
    // Section 7.2.7 target-formation exposure.
    var TARGET_EXPOSURE_BY_TROOP = {
        infantry: { column: 1.0, line: 0.8, skirmish: 0.5, square: 1.0 },
        cavalry: { column: 0.85, line: 0.75, skirmish: 0.4, square: 0 },
        artillery: { column: 0.8, line: 0, skirmish: 0, square: 0, artillery: 0.8 }
    };
    // Section 7.2.7 distance table. The closest legal square is 1. Artillery at 1 is exactly 250% (x 2.5).
    var DISTANCE_BY_TROOP = {
        infantry: { 1: 1.0, 2: 0.8, 3: 0.5, 4: 0.5, 5: 0.5, far: 0.35 },
        cavalry: { 1: 1.0, 2: 0.8, 3: 0.5, 4: 0.5, 5: 0.5, far: 0.35 },
        artillery: { 1: 2.5, 2: 2.0, 3: 1.5, 4: 1.0, 5: 0.75, far: 0.75 }
    };
    var LONG_RANGE_TERRAIN = {
        clear: 1.0,
        bushes: 0.8,
        forest: 0.6,
        village: 0.5,
        river: 1.25
    };
    var RANDOM_Z_MIDPOINT = 2;

    function toPositiveNumber(value) {
        var parsed = parseFloat(value);
        return isNaN(parsed) || parsed <= 0 ? 0 : parsed;
    }

    function toPositiveInt(value) {
        var parsed = parseInt(value, 10);
        return isNaN(parsed) || parsed <= 0 ? 0 : parsed;
    }

    function toText(value) {
        return ((value || "") + "").trim();
    }

    function getField(entity, lowerName, upperName) {
        if (!entity) {
            return null;
        }

        return entity[lowerName] != null ? entity[lowerName] : entity[upperName];
    }

    function normalizeFormationName(name) {
        var value = toText(name).toLowerCase();
        if (!value) {
            return "";
        }

        if (value === "co" || value === "col" || value === "column") {
            return "column";
        }

        if (value === "li" || value === "ln" || value === "line") {
            return "line";
        }

        if (value === "sk" || value === "skirmish" || value === "skirmisher") {
            return "skirmish";
        }

        if (value === "sq" || value === "square") {
            return "square";
        }

        if (value === "art" || value === "artillery") {
            return "artillery";
        }

        return "";
    }

    function getAvailableFormations(unit) {
        var raw = toText(getField(unit, "formation", "Formation"));
        var normalized = [];
        var seen = {};
        var segments = raw.split(/[^a-zA-Z]+/);

        for (var i = 0; i < segments.length; i++) {
            var item = normalizeFormationName(segments[i]);
            if (!item || seen[item]) {
                continue;
            }

            seen[item] = true;
            normalized.push(item);
        }

        if (!normalized.length && raw) {
            var compact = raw.toLowerCase();
            if (/co|column/.test(compact)) {
                seen.column = true;
                normalized.push("column");
            }
            if (/li|ln|line/.test(compact)) {
                seen.line = true;
                normalized.push("line");
            }
            if (/sk|skirm/.test(compact)) {
                seen.skirmish = true;
                normalized.push("skirmish");
            }
            if (/sq|square/.test(compact)) {
                seen.square = true;
                normalized.push("square");
            }
            if (/art/.test(compact)) {
                seen.artillery = true;
                normalized.push("artillery");
            }
            if (!normalized.length) {
                if (compact.indexOf("1") >= 0) {
                    normalized.push("column");
                }
                if (compact.indexOf("2") >= 0) {
                    normalized.push("line");
                }
                if (compact.indexOf("3") >= 0) {
                    normalized.push("skirmish");
                }
                if (compact.indexOf("4") >= 0) {
                    normalized.push("square");
                }
            }
        }

        if (!normalized.length) {
            var troopType = mathBattlesCombatHelperFactory.classifyTroopType(unit);
            if (troopType === "Artillery" || troopType === "MountedArt") {
                normalized = ["artillery"];
            } else if (troopType === "Infantry" || troopType === "Sk") {
                normalized = ["line", "column", "skirmish"];
            } else {
                normalized = ["line", "column"];
            }
        }

        return normalized;
    }

    function getPreferredFormation(unit, requestedFormation) {
        var available = getAvailableFormations(unit);
        var normalizedRequested = normalizeFormationName(requestedFormation);
        if (normalizedRequested && available.indexOf(normalizedRequested) >= 0) {
            return normalizedRequested;
        }

        if (available.indexOf("column") >= 0) {
            return "column";
        }

        return available[0] || "line";
    }

    function specTokens(unit) {
        var troopSpecification = toText(getField(unit, "troopSpecification", "TroopSpecification")).toLowerCase();
        return troopSpecification.split(/[^a-z]+/);
    }

    function hasSpecToken(unit, token) {
        var tokens = specTokens(unit);
        for (var i = 0; i < tokens.length; i++) {
            if (tokens[i] === token) {
                return true;
            }
        }

        return false;
    }

    function isLancer(unit) {
        var shortName = toText(getField(unit, "shortName", "ShortName"));
        var name = toText(getField(unit, "name", "Name"));
        return hasSpecToken(unit, "lr") || /lancer/i.test(shortName) || /lancer/i.test(name);
    }

    function isCuirassier(unit) {
        var shortName = toText(getField(unit, "shortName", "ShortName"));
        var name = toText(getField(unit, "name", "Name"));
        return hasSpecToken(unit, "cu") || /cuir/i.test(shortName) || /cuir/i.test(name);
    }

    function isLightCavalry(unit) {
        return hasSpecToken(unit, "lc") || mathBattlesCombatHelperFactory.classifyTroopType(unit) === "Lc";
    }

    function isInfantryLike(unit) {
        var troopType = mathBattlesCombatHelperFactory.classifyTroopType(unit);
        return troopType === "Infantry" || troopType === "Sk";
    }

    function isArtilleryLike(unit) {
        return mathBattlesCombatHelperFactory.isArtilleryArmyItem(unit);
    }

    function getTroopClass(unit) {
        if (isArtilleryLike(unit)) {
            return "artillery";
        }

        var troopType = mathBattlesCombatHelperFactory.classifyTroopType(unit);
        if (troopType === "HC" || troopType === "Lc") {
            return "cavalry";
        }

        return "infantry";
    }

    function formationKey(formation) {
        return formation === "artillery" ? "column" : formation;
    }

    function toPercent(multiplier) {
        return Math.round((toPositiveNumber(multiplier) * 10000)) / 100;
    }

    function lookupTroopFormation(tableSet, unit, formation) {
        var table = tableSet[getTroopClass(unit)] || tableSet.infantry;
        var key = formationKey(formation);
        if (table[key] == null) {
            return 0;
        }

        return table[key];
    }

    function getFireFormationModifier(unit, formation) {
        return lookupTroopFormation(FIRING_FORMATION_BY_TROOP, unit, formation);
    }

    function getTargetExposureModifier(unit, formation) {
        return lookupTroopFormation(TARGET_EXPOSURE_BY_TROOP, unit, formation);
    }

    function normalizeDistance(distance) {
        var dist = parseInt(distance, 10);
        if (isNaN(dist) || dist < 1) {
            return 1;
        }

        return dist;
    }

    function getDistanceModifier(unit, distance) {
        var dist = normalizeDistance(distance);
        var range = toPositiveInt(getField(unit, "rg", "RG"));
        if (range <= 0 || dist > range) {
            return 0;
        }

        var table = DISTANCE_BY_TROOP[getTroopClass(unit)] || DISTANCE_BY_TROOP.infantry;
        if (dist >= 6) {
            return table.far;
        }

        return table[dist] != null ? table[dist] : table.far;
    }

    function getLongRangeTerrainModifier(defenderUnit, coverType) {
        var cover = toText(coverType).toLowerCase() || "clear";
        if (cover === "entrenchment") {
            // Infantry and artillery suffer 50% fewer long-range casualties in an entrenchment.
            return (isInfantryLike(defenderUnit) || isArtilleryLike(defenderUnit)) ? 0.5 : 1.0;
        }

        return LONG_RANGE_TERRAIN[cover] != null ? LONG_RANGE_TERRAIN[cover] : 1.0;
    }

    function getCuirassierModifier(defenderUnit) {
        return isCuirassier(defenderUnit) ? 0.7 : 1.0;
    }

    function canEnterTerrain(unit, coverType) {
        var cover = toText(coverType).toLowerCase() || "clear";
        var troopClass = getTroopClass(unit);
        if (cover === "forest") {
            if (troopClass === "artillery") {
                return false;
            }
            if (troopClass === "cavalry" && !isLightCavalry(unit)) {
                return false;
            }
        }

        if (cover === "bushes" && troopClass === "artillery") {
            return false;
        }

        if (cover === "village" && troopClass !== "infantry") {
            return false;
        }

        return true;
    }

    function getH2hFormationModifier(attackerUnit, formation, defenderUnit) {
        if (isLancer(attackerUnit) && formationKey(formation) === "line" && isInfantryLike(defenderUnit)) {
            return 2.0;
        }

        return lookupTroopFormation(H2H_FORMATION_BY_TROOP, attackerUnit, formation);
    }

    function getCavalryMeleeFactors(attackerUnit, defenderUnit, attackerCover, defenderCover) {
        var access = (canEnterTerrain(attackerUnit, defenderCover) && canEnterTerrain(defenderUnit, attackerCover)) ? 1 : 0;
        var cover = toText(defenderCover).toLowerCase();
        var attackerIsCavalry = getTroopClass(attackerUnit) === "cavalry";
        var defenderIsInfantry = isInfantryLike(defenderUnit);
        var defenderIsCavalry = getTroopClass(defenderUnit) === "cavalry";
        var lcForest = 1;
        var bushes = 1;
        var heavyVsLc = 1;
        var lancerVsCavalry = 1;

        if (cover === "forest" && attackerIsCavalry && defenderIsInfantry && isLightCavalry(attackerUnit)) {
            lcForest = 0.65;
        }

        if (cover === "bushes" && attackerIsCavalry && defenderIsInfantry) {
            bushes = isLightCavalry(attackerUnit) ? 0.8 : 0.7;
        }

        if (attackerIsCavalry && !isLightCavalry(attackerUnit) && isLightCavalry(defenderUnit)) {
            heavyVsLc = 0.85;
        }

        if (isLancer(attackerUnit) && defenderIsCavalry) {
            lancerVsCavalry = 0.8;
        }

        return {
            access: access,
            lcForest: lcForest,
            bushes: bushes,
            heavyVsLc: heavyVsLc,
            lancerVsCavalry: lancerVsCavalry,
            product: access * lcForest * bushes * heavyVsLc * lancerVsCavalry
        };
    }

    function getH2hCoverFactors(attackerUnit, defenderUnit, coverType) {
        var cover = toText(coverType).toLowerCase();
        var entrenchment = 1;
        var village = 1;
        var defenderHoldsWorks = isInfantryLike(defenderUnit) || isArtilleryLike(defenderUnit);

        if (cover === "entrenchment" && defenderHoldsWorks) {
            if (getTroopClass(attackerUnit) === "cavalry") {
                entrenchment = 0.2;
            } else if (isInfantryLike(attackerUnit)) {
                entrenchment = 0.4;
            }
        }

        if (cover === "village" && isInfantryLike(defenderUnit) && canEnterTerrain(attackerUnit, cover)) {
            village = 0.8;
        }

        return {
            entrenchment: entrenchment,
            village: village,
            product: entrenchment * village
        };
    }

    function calculateFireBreakdown(unit, formation, distance) {
        var lr = toPositiveNumber(getField(unit, "lr", "LR"));
        var ef = toPositiveNumber(getField(unit, "effectiveEf", "EffectiveEf")) || toPositiveNumber(getField(unit, "ef", "EF"));
        var base = lr * ef * HEADCOUNT * RANDOM_Z_MIDPOINT / 1500;
        var formationModifier = getFireFormationModifier(unit, formation);
        var rangeModifier = getDistanceModifier(unit, distance);
        var total = base * formationModifier * rangeModifier;
        return {
            score: total,
            baseScore: base,
            formationMultiplier: formationModifier,
            rangeMultiplier: rangeModifier
        };
    }

    function calculateMeleeBreakdown(unit, formation, opponentUnit, distance, ownCover, opponentCover) {
        var hc = toPositiveNumber(getField(unit, "hc", "HC"));
        var ef = toPositiveNumber(getField(unit, "effectiveEf", "EffectiveEf")) || toPositiveNumber(getField(unit, "ef", "EF"));
        var base = hc * ef * HEADCOUNT * RANDOM_Z_MIDPOINT / 1500;
        var dist = normalizeDistance(distance);
        var formationModifier = getH2hFormationModifier(unit, formation, opponentUnit);
        var cavalryFactors = getCavalryMeleeFactors(unit, opponentUnit, ownCover, opponentCover);
        var coverFactors = getH2hCoverFactors(unit, opponentUnit, opponentCover);
        var phaseActive = dist === 1 ? 1 : 0;
        var total = base * formationModifier * cavalryFactors.product * coverFactors.product * phaseActive;
        return {
            score: total,
            baseScore: base,
            formationMultiplier: formationModifier,
            cavalryFactors: cavalryFactors,
            coverFactors: coverFactors,
            phaseActiveMultiplier: phaseActive
        };
    }

    function moraleCheckPoints(unit) {
        var ef = toPositiveNumber(getField(unit, "effectiveEf", "EffectiveEf")) || toPositiveNumber(getField(unit, "ef", "EF"));
        return Math.min(100, 50 + (ef * 5));
    }

    function clampCheck(points) {
        if (points < 0) {
            return 0;
        }
        if (points > 100) {
            return 100;
        }
        return points;
    }

    function attackMoralePoints(attackerUnit, defenderUnit) {
        var points = moraleCheckPoints(attackerUnit);
        if (isInfantryLike(attackerUnit) && getTroopClass(defenderUnit) === "cavalry") {
            points = points - 20;
        } else if (isInfantryLike(attackerUnit) && isArtilleryLike(defenderUnit)) {
            points = points - 10;
        }
        return clampCheck(points);
    }

    function facesSquareAttempt(cavalryUnit, infantryUnit) {
        return getTroopClass(cavalryUnit) === "cavalry" && isInfantryLike(infantryUnit) && getAvailableFormations(infantryUnit).indexOf("square") >= 0;
    }

    function calculateMoraleProbability(unit) {
        var ef = toPositiveNumber(getField(unit, "effectiveEf", "EffectiveEf")) || toPositiveNumber(getField(unit, "ef", "EF"));
        return Math.min(1, (50 + ef * 5) / 100);
    }

    function calculateRound(attackerUnit, attackerFormation, defenderUnit, defenderFormation, distance, defenderCoverType, attackerCoverType) {
        var dist = normalizeDistance(distance);
        var fireBreakdown = calculateFireBreakdown(attackerUnit, attackerFormation, dist);
        var meleeBreakdown = calculateMeleeBreakdown(attackerUnit, attackerFormation, defenderUnit, dist, attackerCoverType, defenderCoverType);
        var exposure = getTargetExposureModifier(defenderUnit, defenderFormation);
        var terrain = getLongRangeTerrainModifier(defenderUnit, defenderCoverType);
        var cuirassier = getCuirassierModifier(defenderUnit);
        var rangedCasualties = fireBreakdown.score * exposure * terrain * cuirassier;
        var h2hCasualties = meleeBreakdown.score;

        return {
            firepowerScore: rangedCasualties,
            meleeScore: h2hCasualties,
            incomingDamageScore: rangedCasualties + h2hCasualties,
            survivabilityAdjustedDamageScore: rangedCasualties + h2hCasualties,
            coverType: toText(defenderCoverType).toLowerCase() || "clear",
            moraleProbability: calculateMoraleProbability(attackerUnit),
            effectivenessScore: rangedCasualties + h2hCasualties,
            multipliers: {
                fireFormationPercent: toPercent(fireBreakdown.formationMultiplier),
                fireRangePercent: toPercent(fireBreakdown.rangeMultiplier),
                fireBasePoints: Math.round(fireBreakdown.baseScore * 100) / 100,
                targetExposurePercent: toPercent(exposure),
                targetCoverProtectionPercent: toPercent(terrain),
                targetCuirassierProtectionPercent: toPercent(cuirassier),
                h2hFormationPercent: toPercent(meleeBreakdown.formationMultiplier),
                h2hTerrainAccessPercent: toPercent(meleeBreakdown.cavalryFactors.access),
                h2hLcForestPercent: toPercent(meleeBreakdown.cavalryFactors.lcForest),
                h2hBushesPercent: toPercent(meleeBreakdown.cavalryFactors.bushes),
                h2hHeavyVsLcPercent: toPercent(meleeBreakdown.cavalryFactors.heavyVsLc),
                h2hLancerVsCavalryPercent: toPercent(meleeBreakdown.cavalryFactors.lancerVsCavalry),
                h2hSpecialPercent: toPercent(meleeBreakdown.cavalryFactors.product),
                h2hEntrenchmentPercent: toPercent(meleeBreakdown.coverFactors.entrenchment),
                h2hVillagePercent: toPercent(meleeBreakdown.coverFactors.village),
                h2hCasualtyPercent: toPercent(meleeBreakdown.coverFactors.product),
                h2hRangePhasePercent: toPercent(meleeBreakdown.phaseActiveMultiplier),
                h2hBasePoints: Math.round(meleeBreakdown.baseScore * 100) / 100,
                moraleCheckPercent: moraleCheckPoints(attackerUnit),
                attackMoralePercent: attackMoralePoints(attackerUnit, defenderUnit),
                squareFormCheckPercent: facesSquareAttempt(defenderUnit, attackerUnit) ? clampCheck(moraleCheckPoints(attackerUnit) - 10) : null,
                squarePenetrationPercent: facesSquareAttempt(attackerUnit, defenderUnit) ? clampCheck(moraleCheckPoints(attackerUnit) - 35) : null
            }
        };
    }

    function safeRatio(numerator, denominator) {
        if (!denominator) {
            return null;
        }

        return numerator / denominator;
    }

    function calculateMatchup(options) {
        var attackerUnit = options && options.attackerUnit ? options.attackerUnit : null;
        var defenderUnit = options && options.defenderUnit ? options.defenderUnit : null;
        if (!attackerUnit || !defenderUnit) {
            return null;
        }

        var distance = normalizeDistance(options.distance);
        var attackerFormation = getPreferredFormation(attackerUnit, options.attackerFormation);
        var defenderFormation = getPreferredFormation(defenderUnit, options.defenderFormation);
        var attackerRound = calculateRound(attackerUnit, attackerFormation, defenderUnit, defenderFormation, distance, options.defenderCoverType, options.attackerCoverType);
        var defenderRound = calculateRound(defenderUnit, defenderFormation, attackerUnit, attackerFormation, distance, options.attackerCoverType, options.defenderCoverType);

        return {
            assumptions: {
                officialRules: [
                    "Firing formation, target exposure, and distance use the section 7.2.7 tables.",
                    "Terrain, cuirassier, entrenchment, village, forest, and bush modifiers use sections 7.2.7 and 7.2.8.",
                    "Hand-to-hand formation uses section 7.2.8. Lancers in line versus infantry are 200%. Artillery column is 100%.",
                    "Hand-to-hand requires both sides to be able to enter the other side's terrain.",
                    "The closest square is range 1. Hand-to-hand is only at range 1. Artillery fire at range 1 is 250%."
                ],
                estimatedRules: [
                    "The random factor z(1-3) is taken as its midpoint, 2.",
                    "Headcount is a full battalion of 800.",
                    "Movement point costs, fleeing, defensive fire, and higher ground are not applied. Square-attack checks are shown and do not scale casualties."
                ]
            },
            inputsResolved: {
                distance: distance,
                attackerFormation: attackerFormation,
                defenderFormation: defenderFormation,
                attackerCoverType: toText(options.attackerCoverType).toLowerCase() || "clear",
                defenderCoverType: toText(options.defenderCoverType).toLowerCase() || "clear"
            },
            attacker: attackerRound,
            defender: defenderRound,
            attackerToDefenderRatio: safeRatio(attackerRound.effectivenessScore, defenderRound.effectivenessScore),
            defenderToAttackerRatio: safeRatio(defenderRound.effectivenessScore, attackerRound.effectivenessScore)
        };
    }

    return {
        getAvailableFormations: getAvailableFormations,
        getPreferredFormation: getPreferredFormation,
        calculateMatchup: calculateMatchup
    };
});
