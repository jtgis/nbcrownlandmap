/* ==========================================================================
   config.js - Data source addresses, layer colours and labels
   ========================================================================== */

const CrownConfig = (function () {
    'use strict';

    // GNB Natural Resources and Energy Development (open data, ArcGIS Server)
    const ERD = 'https://gis-erd-der.gnb.ca/server/rest/services';
    const GEONB = 'https://geonb.snb.ca/arcgis/rest/services';

    const URLS = {
        CROWN:   ERD + '/OpenData/Crown_Lands/MapServer',
        WMZ:     ERD + '/OpenData/WMZ/MapServer',
        REFUGE:  ERD + '/OpenData/WildlifeRefuge/MapServer',
        PARKS:   ERD + '/OpenData/Parks/MapServer',
        PNA:     ERD + '/OpenData/PNAs/MapServer',
        LEGACY:  ERD + '/OpenData/Nature_Legacy_Protected_Areas/MapServer',
        TIDAL:   ERD + '/FishingRegulations/TidalExtent/MapServer',
        ROADS:   ERD + '/OpenData/ForestRoads/MapServer',
        DEER:    ERD + '/BigGameRegistration/DeerAgents/MapServer/0',

        // Place names for the search box (Natural Resources Canada, via GeoNB)
        PLACES:  GEONB + '/GeoNB_NRCan_PlaceNames/MapServer/0',

        NB_OUTLINE: 'https://services6.arcgis.com/MgHatnn8VBHh0mIt/ArcGIS/rest/services/Canada_Province_Boundary/FeatureServer/2/query'
            + '?where=PRENAME%3D%27New%20Brunswick%27&outFields=PRENAME&outSR=4326&returnGeometry=true&f=geojson'
            + '&maxAllowableOffset=0.005&geometryPrecision=4'
    };

    // Parks layer HOLDER codes (from the service's own renderer)
    const PARK_HOLDERS = {
        63: 'Provincial park',
        66: 'Provincial park',
        54: 'National park'
    };

    // One entry per map layer. `color` is [r, g, b]; `sub` is the sublayer id.
    // `on` = shown when the page opens. `minZoom` keeps heavy layers off at
    // province scale.
    const LAYERS = {
        crown:   { label: 'Crown land',                   url: URLS.CROWN,  sub: 0, color: [74, 222, 128], fill: 0.38, on: true },
        parks:   { label: 'Provincial & national parks',  url: URLS.PARKS,  sub: 0, color: [13, 148, 136], fill: 0.55, on: true },
        pna:     { label: 'Protected natural areas',      url: URLS.PNA,    sub: 0, color: [168, 85, 247], fill: 0.5,  on: true },
        legacy:  { label: 'Nature legacy protected areas', url: URLS.LEGACY, sub: 0, color: [236, 72, 153], fill: 0.45, on: false },
        refuge:  { label: 'Wildlife refuges',             url: URLS.REFUGE, sub: 0, color: [249, 115, 22], fill: 0.9,  on: true, hatch: true },
        wmz:     { label: 'Wildlife management zones',    url: URLS.WMZ,    sub: 0, color: [250, 204, 21], fill: 0,    on: true, line: 1.6 },
        tidal:   { label: 'Tidal waters (fishing limit)', url: URLS.TIDAL,  sub: 1, color: [34, 211, 238], fill: 0.45, on: false, lineSub: 0 },
        roads:   { label: 'Forest roads',                 url: URLS.ROADS,  sub: 0, color: [253, 186, 116], fill: 0,  on: false, line: 1, minZoom: 11, isLine: true }
    };

    return { URLS, PARK_HOLDERS, LAYERS };
})();
