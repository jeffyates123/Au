"use strict";

austerlitzModule.factory("ts01OverflowWarningsFactory", function () {
  var SOURCES = {
    army: "army",
    navy: "navy",
  };

  function getTurnKey(turnId) {
    return (turnId || "").toString();
  }

  function ensureBucket(masterData, turnId) {
    var key = getTurnKey(turnId);
    if (!masterData || !key) return null;
    masterData.ts01OverflowWarningsByTurn =
      masterData.ts01OverflowWarningsByTurn || {};
    if (!masterData.ts01OverflowWarningsByTurn[key]) {
      masterData.ts01OverflowWarningsByTurn[key] = {
        army: [],
        navy: [],
      };
    }
    var bucket = masterData.ts01OverflowWarningsByTurn[key];
    bucket.army = Array.isArray(bucket.army) ? bucket.army : [];
    bucket.navy = Array.isArray(bucket.navy) ? bucket.navy : [];
    return bucket;
  }

  function setWarnings(masterData, turnId, source, warnings) {
    var bucket = ensureBucket(masterData, turnId);
    if (!bucket || !source) return;
    bucket[source] = (warnings || []).slice();
  }

  function getCombinedWarnings(masterData, turnId) {
    var bucket = ensureBucket(masterData, turnId);
    if (!bucket) return [];
    return [].concat(bucket[SOURCES.army] || []).concat(bucket[SOURCES.navy] || []);
  }

  return {
    SOURCES: SOURCES,
    setWarnings: setWarnings,
    getCombinedWarnings: getCombinedWarnings,
  };
});
