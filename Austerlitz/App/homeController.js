'use strict';

function sendFile(file) {
    console.log(file.type);

    var data = new FormData();
    data.append("file1", file);
    var scope = angular.element($("#homePanel")).scope();
    scope.$apply(function () {
        scope.fileLoading = true;
    });

    $.ajax({
        type: 'post',
        url: '/Api/FileLoadApi/FilePost',
        data: data,
        success: function (result) {

            alert("File Load was successful");

            //http://stackoverflow.com/questions/15112584/using-scope-watch-and-scope-apply//

            scope.$apply(function () {
                var loadedTurnId = (result && (result.turnId || result.TurnId)) ? (result.turnId || result.TurnId) : null;
                if (loadedTurnId && scope.masterData && scope.masterData.setSelectedTurnId) {
                    scope.masterData.setSelectedTurnId(loadedTurnId);
                }

                //scope.myVar = scope.myVar + 1; // trigger a change in a watched data cell which does stuff
                scope.init(); // or call a function directly instead?
                scope.fileLoading = false;
            });
        },
        error: function (xhr, status, err) {
            var detail = xhr.responseText || err || status || "";
            if (detail.length > 500)
                detail = detail.substring(0, 500) + "…";
            scope.$apply(function () {
                scope.fileLoading = false;
            });
            alert("Error while invoking the Web API" + (xhr.status ? " (" + xhr.status + ")" : "") + (detail ? ": " + detail : ""));
        },
        contentType: false,
        processData: false
    });
};

window.sendTurnsheetImportFile = function (file) {
    var scope = angular.element($("#homePanel")).scope();
    if (!scope || !scope.importTurnsheetSpreadsheet) {
        return;
    }

    scope.$apply(function () {
        scope.importTurnsheetSpreadsheet(file);
    });
};

austerlitzModule.controller("homeController", function ($scope, $route, turnDataLoaderService, turnSheetFactory, masterData, ts01TransferGoodsUtilsFactory) {
    $scope.fileLoading = false;
    $scope.turnsheetImportLoading = false;
    $scope.savepointRollbackLoading = false;
    $scope.savepoints = [];
    $scope.selectedSavepointId = null;
    $scope.savepointLoadError = '';
    $scope.masterData = masterData;

    function selectedTurnId() {
        var turnId = $scope.masterData ? $scope.masterData.turnId : null;
        if (!turnId || turnId === 'Unknown') {
            return null;
        }
        return turnId;
    }

    function applySavepoints(items) {
        $scope.savepoints = (items || []).map(function (item) {
            return {
                savepointId: item && (item.savepointId || item.SavepointId),
                number: item && (item.number !== undefined ? item.number : item.Number)
            };
        }).filter(function (item) {
            return !!item.savepointId;
        });
        var stillThere = false;
        for (var i = 0; i < $scope.savepoints.length; i++) {
            if ($scope.savepoints[i].savepointId === $scope.selectedSavepointId) {
                stillThere = true;
                break;
            }
        }
        if (!stillThere) {
            $scope.selectedSavepointId = $scope.savepoints.length ? $scope.savepoints[0].savepointId : null;
        }
    }

    function refreshSavepoints() {
        var turnId = selectedTurnId();
        if (!turnId) {
            applySavepoints([]);
            $scope.savepointLoadError = '';
            return;
        }

        turnSheetFactory.getTurnSavepoints(turnId).then(function (result) {
            if (selectedTurnId() !== turnId) {
                return;
            }
            applySavepoints(result && result.savepoints ? result.savepoints : []);
            $scope.savepointLoadError = '';
        }, function () {
            if (selectedTurnId() !== turnId) {
                return;
            }
            applySavepoints([]);
            $scope.savepointLoadError = 'Savepoints could not be loaded.';
        });
    }

    $scope.$watch(function () {
        return $scope.masterData ? $scope.masterData.turnId : null;
    }, function () {
        refreshSavepoints();
    });

    $scope.$on('turnSavepointCreated', function () {
        refreshSavepoints();
    });

    function hasFailedSection(failedSections, sectionCode) {
        var code = ((sectionCode || '') + '').trim().toUpperCase();
        if (!code) {
            return false;
        }

        for (var i = 0; i < (failedSections || []).length; i++) {
            var row = failedSections[i] || {};
            var section = ((row.section || row.Section || '') + '').trim().toUpperCase();
            if (section === code || section.indexOf(code) === 0) {
                return true;
            }
        }
        return false;
    }

    $scope.importTurnsheetSpreadsheet = function (file) {
        if (!file) {
            alert('Select a turnsheet spreadsheet file to import.');
            return;
        }

        var turnId = selectedTurnId();
        if (!turnId) {
            alert('Select a valid turn before importing a turnsheet spreadsheet.');
            return;
        }

        $scope.turnsheetImportLoading = true;
        turnSheetFactory.importTurnsheetSpreadsheet(turnId, file).then(function (result) {
            var failedSections = result && result.failedSections ? result.failedSections : [];
            var summary = result && result.message ? result.message : 'Turnsheet import completed.';
            if (failedSections.length > 0) {
                var failureText = failedSections.map(function (x) {
                    var section = x && (x.section || x.Section) ? (x.section || x.Section) : 'Unknown';
                    var message = x && (x.message || x.Message) ? (x.message || x.Message) : 'Unknown error';
                    return section + ': ' + message;
                }).join('\n');
                summary += '\n\nFailed sections:\n' + failureText;
            }

            if (!hasFailedSection(failedSections, 'TS01')) {
                ts01TransferGoodsUtilsFactory.clearManagedOrderNosForTurn(turnId);
            }
            turnDataLoaderService.loadTurn($scope.masterData, turnId).finally(function () {
                $scope.turnsheetImportLoading = false;
                if ($route && $route.reload) {
                    $route.reload();
                }
                alert(summary);
            });
        }, function (error) {
            var detail = (error && error.data) ? error.data : '';
            $scope.turnsheetImportLoading = false;
            alert('Turnsheet import failed.' + (detail ? ' ' + detail : ''));
        });
    };

    $scope.rollbackToSavepoint = function () {
        var turnId = selectedTurnId();
        var savepointId = $scope.selectedSavepointId;
        if (!turnId || !savepointId) {
            alert('Select a turn and a savepoint.');
            return;
        }

        if (!window.confirm('Replace the loaded turn ' + turnId + ' with ' + savepointId + '?')) {
            return;
        }

        $scope.savepointRollbackLoading = true;
        turnSheetFactory.restoreTurnSavepoint(turnId, savepointId).then(function (result) {
            ts01TransferGoodsUtilsFactory.clearManagedOrderNosForTurn(turnId);
            turnDataLoaderService.loadTurn($scope.masterData, turnId).finally(function () {
                $scope.savepointRollbackLoading = false;
                if ($route && $route.reload) {
                    $route.reload();
                }
                alert(result && result.message ? result.message : ('Restored ' + savepointId + '.'));
            });
        }, function (error) {
            var detail = (error && error.data) ? error.data : '';
            $scope.savepointRollbackLoading = false;
            alert('Rollback failed.' + (detail ? ' ' + detail : ''));
        });
    };
});