var austerlitzModule = angular.module('austerlitzModule', ['ngRoute', 'ui.bootstrap', 'ngSanitize', 'ngGrid','ui-rangeSlider','smart-table'])
    .config(function ($routeProvider, $locationProvider) {
        $routeProvider
        .when('/home', {
            controller: 'homeController',
            templateUrl: '/Templates/homeTemplate.html'
        })
        .when('/TurnMaps', {
            controller: 'turnMapsController',
            templateUrl: '/Templates/turnMapsTemplate.html?v=20261212i'
        })
        .when('/UserSettings', {
            controller: 'userSettingsController',
            templateUrl: '/Templates/userSettingsTemplate.html'
        })
        .when('/TurnSheet', {
            controller: 'turnSheetAllSectionsController',
            templateUrl: '/Templates/turnSheetAllSectionsTemplate.html'
        })
        .when('/TurnSheet/:section', {
            controller: 'turnSheetReadOnlySectionController',
            templateUrl: '/Templates/turnSheetSectionTemplate.html'
        })
        .when('/Military/Brigades', {
            controller: 'landUnitsController',
            templateUrl: '/Templates/landUnitsTemplate.html?v=20261212a'
        })
        .when('/Military/MathBattles', {
            controller: 'mathBattlesController',
            templateUrl: '/Templates/mathBattlesTemplate.html'
        })
        .when('/Military/MathBattles/Stats', {
            controller: 'mathBattlesStatsController',
            templateUrl: '/Templates/mathBattlesStatsTemplate.html?v=20261208j'
        })
        .when('/Military/SeaBattles', {
            controller: 'seaBattlesController',
            templateUrl: '/Templates/seaBattlesTemplate.html'
        })
        .when('/Section/Naval', {
            controller: 'navalUnitsController',
            templateUrl: '/Templates/navalUnitsTemplate.html'
        })
        .when('/Section/Trade', {
            controller: 'tradeController',
            templateUrl: '/Templates/tradeTemplate.html?v=20261213m'
        })
        .when('/Section/Economy', {
            controller: 'economyController',
            templateUrl: '/Templates/economyTemplate.html?v=20261218f'
        })
        .when('/Section/Intelligence', {
            controller: 'intelligencePageController',
            templateUrl: '/Templates/intelligenceTemplate.html'
        })
        .when('/Section/Errors', {
            controller: 'errorsController',
            templateUrl: '/Templates/errorsTemplate.html'
        })
        .when('/Section/:sectionName', {
            controller: 'sectionPlaceholderController',
            templateUrl: '/Templates/sectionPlaceholderTemplate.html'
        })
        .otherwise({
            redirectTo: '/'
        });
        $locationProvider.html5Mode(true);
    });


