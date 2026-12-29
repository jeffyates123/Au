"use strict";

austerlitzModule.controller(
  "intelligenceSpyReportsController",
  function (
    $scope,
    $q,
    masterData,
    turnReportFactory,
    turnSheetFactory,
    turnHistoryFactory,
    rulesCatalogFactory,
    economyParseUtilsFactory,
  ) {
    var toInt = economyParseUtilsFactory.toInt;
    var toText = economyParseUtilsFactory.toText;
    var normalizeStateCode = economyParseUtilsFactory.normalizeStateCode;
    var reportCacheByTurnId = {};

    $scope.masterData = masterData;
    $scope.spyReportMonths = [];
    $scope.selectedSpyReportTurnId = "";
    $scope.spyReportRows = [];
    $scope.diploGrid = { states: [], rows: [] };
    $scope.playerState = "";
    $scope.isSpyReportsLoading = false;
    $scope.spyReportsLoadError = null;

    function currentStateCode() {
      return normalizeStateCode(masterData && masterData.selectedState);
    }

    function currentGameNo() {
      return toText(masterData && masterData.selectedGameNo, "");
    }

    function relationshipValue(row) {
      return toInt(row && (row.relationship != null ? row.relationship : row.Relationship), 0);
    }

    function relationshipSource(row) {
      return normalizeStateCode(row && (row.sourceState != null ? row.sourceState : row.SourceState));
    }

    function relationshipTarget(row) {
      return normalizeStateCode(row && (row.state != null ? row.state : row.State));
    }

    function buildMonthOptions(turnsList) {
      var gameNo = currentGameNo();
      var state = currentStateCode();
      var months = [];
      (turnsList || []).forEach(function (turn) {
        var parsed = turnHistoryFactory.parseTurnSummary(turn);
        if (!parsed) {
          return;
        }
        if (gameNo && parsed.gameNo !== gameNo) {
          return;
        }
        if (state && parsed.state !== state) {
          return;
        }
        months.push({
          turnId: parsed.turnId,
          label: (parsed.monthText || "") + (parsed.year || ""),
          sortKey: parsed.turnSortKey,
        });
      });
      months.sort(function (left, right) {
        return right.sortKey - left.sortKey;
      });
      return months;
    }

    function ensureTurnsList() {
      if (masterData.turnsList && masterData.turnsList.length) {
        return $q.when(masterData.turnsList);
      }
      return turnSheetFactory.getAllTurnsList().then(function (turnsList) {
        masterData.turnsList = turnsList || [];
        return masterData.turnsList;
      });
    }

    function loadTurnReport(turnId) {
      if (masterData.turnReport && masterData.turnId === turnId && (masterData.turnReport.spies || masterData.turnReport.Spies)) {
        reportCacheByTurnId[turnId] = masterData.turnReport;
        return $q.when(masterData.turnReport);
      }
      if (reportCacheByTurnId[turnId]) {
        return $q.when(reportCacheByTurnId[turnId]);
      }
      return turnReportFactory.getTRFullTurnDetails(turnId).then(function (turnReport) {
        reportCacheByTurnId[turnId] = turnReport || {};
        return reportCacheByTurnId[turnId];
      });
    }

    function buildSpyRows(turnReport) {
      var spies = (turnReport && (turnReport.spies || turnReport.Spies)) || [];
      return spies
        .map(function (spy) {
          var boarded = toInt(spy && (spy.boarded != null ? spy.boarded : spy.Boarded), 0);
          return {
            itemNo: toInt(spy && (spy.itemNo != null ? spy.itemNo : spy.ItemNo), 0),
            x: toInt(spy && (spy.x != null ? spy.x : spy.X), 0),
            y: toInt(spy && (spy.y != null ? spy.y : spy.Y), 0),
            boarded: boarded > 0 ? boarded : "",
            report: toText(spy && (spy.report != null ? spy.report : spy.Report), ""),
          };
        })
        .sort(function (left, right) {
          return left.itemNo - right.itemNo;
        });
    }

    function relationshipLookup(relationships) {
      var lookup = {};
      (relationships || []).forEach(function (row) {
        var source = relationshipSource(row);
        var target = relationshipTarget(row);
        var value = relationshipValue(row);
        if (!source || !target || value <= 0) {
          return;
        }
        lookup[source + "|" + target] = value;
      });
      return lookup;
    }

    function diploClass(value, known) {
      if (!known) {
        return "intelligenceDiploUnknown";
      }
      if (value === 1) {
        return "intelligenceDiploWar";
      }
      if (value === 2) {
        return "intelligenceDiploColonialWar";
      }
      if (value === 4) {
        return "intelligenceDiploAlliance";
      }
      return "intelligenceDiploPeace";
    }

    function diploTitle(source, target, value, known) {
      if (!known) {
        return source + " to " + target + " unknown";
      }
      if (value === 1) {
        return source + " to " + target + " war";
      }
      if (value === 2) {
        return source + " to " + target + " colonial war";
      }
      if (value === 4) {
        return source + " to " + target + " alliance";
      }
      return source + " to " + target + " " + value;
    }

    function buildDiploGrid(turnReport, refStates) {
      var myState = currentStateCode();
      var states = [];
      var seen = {};
      (refStates || []).forEach(function (refState) {
        var state = normalizeStateCode(refState && (refState.state != null ? refState.state : refState.State));
        if (!state || seen[state]) {
          return;
        }
        seen[state] = true;
        states.push(state);
      });
      if (myState && !seen[myState]) {
        states.push(myState);
      }
      states.sort();
      var lookup = relationshipLookup(
        (turnReport && (turnReport.stateRelationships || turnReport.StateRelationships)) || [],
      );
      var rows = states.map(function (source) {
        return {
          state: source,
          player: source === myState,
          cells: states.map(function (target) {
            if (source === target) {
              return { text: "", cssClass: "intelligenceDiploSelf", title: "" };
            }
            var knownValue = lookup[source + "|" + target];
            var known = knownValue != null;
            var value = known ? knownValue : 3;
            return {
              text: String(value),
              cssClass: diploClass(value, known),
              title: diploTitle(source, target, value, known),
            };
          }),
        };
      });
      return { states: states, rows: rows };
    }

    function showSelectedMonth(turnReport, refStates) {
      $scope.playerState = currentStateCode();
      $scope.spyReportRows = buildSpyRows(turnReport);
      $scope.diploGrid = buildDiploGrid(turnReport, refStates);
    }

    $scope.selectSpyReportMonth = function () {
      var turnId = $scope.selectedSpyReportTurnId;
      if (!turnId) {
        $scope.spyReportRows = [];
        $scope.diploGrid = { states: [], rows: [] };
        return;
      }

      $scope.isSpyReportsLoading = true;
      $scope.spyReportsLoadError = null;
      return $q
        .all([loadTurnReport(turnId), rulesCatalogFactory.getRefStates()])
        .then(function (results) {
          showSelectedMonth(results[0] || {}, results[1] || []);
        })
        .catch(function (error) {
          $scope.spyReportRows = [];
          $scope.diploGrid = { states: [], rows: [] };
          $scope.spyReportsLoadError = (error && error.data) || "Unable to load spy reports.";
        })
        .finally(function () {
          $scope.isSpyReportsLoading = false;
        });
    };

    $scope.initSpyReports = function () {
      if (!masterData || !masterData.turnId || masterData.turnId === "Unknown") {
        $scope.spyReportMonths = [];
        $scope.spyReportRows = [];
        $scope.diploGrid = { states: [], rows: [] };
        $scope.spyReportsLoadError = "Select a turn to view spy reports.";
        return;
      }

      $scope.isSpyReportsLoading = true;
      $scope.spyReportsLoadError = null;
      ensureTurnsList()
        .then(function (turnsList) {
          $scope.spyReportMonths = buildMonthOptions(turnsList);
          $scope.selectedSpyReportTurnId = masterData.turnId;
          var hasCurrent = $scope.spyReportMonths.some(function (month) {
            return month.turnId === masterData.turnId;
          });
          if (!hasCurrent && $scope.spyReportMonths.length) {
            $scope.selectedSpyReportTurnId = $scope.spyReportMonths[0].turnId;
          }
          return $scope.selectSpyReportMonth();
        })
        .catch(function (error) {
          $scope.spyReportsLoadError = (error && error.data) || "Unable to load spy report months.";
          $scope.isSpyReportsLoading = false;
        });
    };
  },
);
