austerlitzModule.factory("masterData", function (turnSheetFactory, turnReportFactory) {
    var selectedTurnStorageKey = 'austerlitz.selectedTurnId';
    var selectedGameNoStorageKey = 'austerlitz.selectedGameNo';
    var selectedStateStorageKey = 'austerlitz.selectedState';
    var selectedMonthYearStorageKey = 'austerlitz.selectedMonthYear';
    var wideScreenStorageKey = 'austerlitz.userSettings.wideScreenEnabled';
    var lastMapLaptopStorageKey = 'austerlitz.userSettings.lastMapLaptop';
    var lastMapWideStorageKey = 'austerlitz.userSettings.lastMapWide';
    var wideScreenDefaultMinWidth = 1600;

    var getViewportWidth = function () {
        if (window && window.innerWidth) {
            return window.innerWidth;
        }

        if (window && window.document && window.document.documentElement && window.document.documentElement.clientWidth) {
            return window.document.documentElement.clientWidth;
        }

        return 0;
    };

    var getDefaultWideScreenEnabled = function () {
        return getViewportWidth() >= wideScreenDefaultMinWidth;
    };

    var readStoredValue = function (storageKey) {
        try {
            return window.localStorage.getItem(storageKey);
        }
        catch (e) {
            return null;
        }
    };

    var writeStoredValue = function (storageKey, value) {
        if (!value) {
            return;
        }

        try {
            window.localStorage.setItem(storageKey, value);
        }
        catch (e) {
        }
    };

    var readStoredTurnId = function () {
        return readStoredValue(selectedTurnStorageKey);
    };

    var writeStoredTurnId = function (turnId) {
        writeStoredValue(selectedTurnStorageKey, turnId);
    };

    var masterData = {
        turnId: readStoredTurnId() || 'Unknown',
        selectedGameNo: readStoredValue(selectedGameNoStorageKey),
        selectedState: readStoredValue(selectedStateStorageKey),
        selectedMonthYear: readStoredValue(selectedMonthYearStorageKey),
        wideScreenEnabled: readStoredValue(wideScreenStorageKey) == null
            ? getDefaultWideScreenEnabled()
            : readStoredValue(wideScreenStorageKey) === '1',
        turnsList: {},
        turnSheet: {},
        turnReport: {},
        RulesCatalog: {},
        getSelectedTurnId: function () {
            return readStoredTurnId();
        },
        setSelectedTurnId: function (turnId) {
            if (!turnId) {
                return;
            }

            this.turnId = turnId;
            writeStoredTurnId(turnId);
        },
        setSelectedTurnFilters: function (gameNo, state, monthYear) {
            this.selectedGameNo = gameNo || null;
            this.selectedState = state || null;
            this.selectedMonthYear = monthYear || null;

            writeStoredValue(selectedGameNoStorageKey, this.selectedGameNo);
            writeStoredValue(selectedStateStorageKey, this.selectedState);
            writeStoredValue(selectedMonthYearStorageKey, this.selectedMonthYear);
        },
        getWideScreenEnabled: function () {
            var storedValue = readStoredValue(wideScreenStorageKey);
            if (storedValue == null) {
                this.wideScreenEnabled = getDefaultWideScreenEnabled();
                return this.wideScreenEnabled;
            }

            this.wideScreenEnabled = storedValue === '1';
            return this.wideScreenEnabled;
        },
        hasStoredWideScreenPreference: function () {
            return readStoredValue(wideScreenStorageKey) != null;
        },
        refreshWideScreenFromViewport: function () {
            if (this.hasStoredWideScreenPreference()) {
                return this.getWideScreenEnabled();
            }

            this.wideScreenEnabled = getDefaultWideScreenEnabled();
            return this.wideScreenEnabled;
        },
        setWideScreenEnabled: function (isEnabled) {
            this.wideScreenEnabled = isEnabled === true;
            writeStoredValue(wideScreenStorageKey, this.wideScreenEnabled ? '1' : '0');
        },
        getLastMapId: function (isWideScreen) {
            return readStoredValue(isWideScreen ? lastMapWideStorageKey : lastMapLaptopStorageKey);
        },
        setLastMapId: function (mapId, isWideScreen) {
            if (!mapId) {
                return;
            }

            writeStoredValue(isWideScreen ? lastMapWideStorageKey : lastMapLaptopStorageKey, mapId);
        }
    };

    return masterData;
});