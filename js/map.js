/* ==========================================================================
   map.js - Leaflet map, basemaps, overlays, zone labels and place labels
   ========================================================================== */

const CrownMap = (function () {
    'use strict';

    const C = () => CrownConfig;

    let map = null;
    const baseLayers = {};
    let currentBase = 'imagery';
    const overlays = {};
    let pickMarker = null;
    let wmzLabels = null;
    let stationLayer = null;
    let stations = [];               // GeoJSON features, also used for "nearest station"
    let stationsReady = null;        // promise
    let onStationClick = () => {};

    const NB_CENTER = [46.7, -66.2];
    const NB_BOUNDS = [[44.0, -69.5], [48.5, -62.0]];

    // Draw order (higher = on top)
    const PANE_Z = {
        crownPane: 410, legacyPane: 412, pnaPane: 413, parksPane: 414,
        refugePane: 415, tidalPane: 416, roadsPane: 417, wmzPane: 420,
        nbBoundaryPane: 430, wmzLabelPane: 640, cityLabelsPane: 650, pickPane: 660
    };

    // ---- ArcGIS dynamic-layer styling helpers ----
    // Colours are [r, g, b, alpha 0-255]; widths are in points.

    function rgba(rgb, a) { return [rgb[0], rgb[1], rgb[2], Math.round(a * 255)]; }
    function sls(color, width) { return { type: 'esriSLS', style: 'esriSLSSolid', color, width }; }
    function sfs(color, outline, style) {
        return { type: 'esriSFS', style: style || 'esriSFSSolid', color, outline };
    }
    function dl(sub, symbol, id) {
        return {
            id: id != null ? id : sub,
            source: { type: 'mapLayer', mapLayerId: sub },
            drawingInfo: { renderer: { type: 'simple', symbol } }
        };
    }

    /** dynamicLayers for one entry of CrownConfig.LAYERS */
    function dynamicLayersFor(def) {
        const c = def.color;
        if (def.isLine) return [dl(def.sub, sls(rgba(c, 0.95), def.line || 1))];
        const outline = sls(rgba(c, 1), def.line || 0.8);
        let fill;
        if (def.fill === 0) fill = sfs([0, 0, 0, 0], outline, 'esriSFSNull');
        else if (def.hatch) fill = sfs(rgba(c, def.fill), outline, 'esriSFSBackwardDiagonal');
        else fill = sfs(rgba(c, def.fill), outline);
        const layers = [dl(def.sub, fill)];
        if (def.lineSub != null) layers.push(dl(def.lineSub, sls(rgba(c, 1), 2), 100));
        return layers;
    }

    /**
     * ArcGIS dynamic map layer with server-side styling. dynamicLayers is
     * passed as a string: in f=image mode esri-leaflet would otherwise write
     * "[object Object]" into the URL.
     */
    function styledMapLayer(url, dynamicLayers, options) {
        const json = JSON.stringify(dynamicLayers);
        const layer = L.esri.dynamicMapLayer(Object.assign({
            url, dynamicLayers: json, format: 'png32',
            f: encodeURIComponent(json).length < 7000 ? 'image' : 'json'
        }, options));
        // Some GNB servers answer f=json with an http:// image link, which is
        // mixed content on an https site: load it over https instead.
        const render = layer._renderImage;
        layer._renderImage = function (src, ...rest) {
            return render.call(this, typeof src === 'string' ? src.replace(/^http:\/\//, 'https://') : src, ...rest);
        };
        return layer;
    }

    // ---- Init ----

    function init() {
        map = L.map('map', {
            center: NB_CENTER,
            zoom: 7,
            minZoom: 5,
            maxZoom: 19,
            zoomControl: false
        });
        map.fitBounds(NB_BOUNDS);

        Object.entries(PANE_Z).forEach(([name, z]) => { map.createPane(name).style.zIndex = z; });
        map.getPane('wmzLabelPane').style.pointerEvents = 'none';

        baseLayers.street = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>',
            maxZoom: 19, maxNativeZoom: 19, crossOrigin: true
        });
        baseLayers.imagery = L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            attribution: '&copy; Esri', maxZoom: 19, maxNativeZoom: 18, crossOrigin: true
        });
        baseLayers.imagery.addTo(map);

        fetchNBBoundary();
        addCityLabels();
        buildOverlays();
        loadWmzLabels();
        stationsReady = loadStations();

        return map;
    }

    // ---- Overlays ----

    function buildOverlays() {
        Object.entries(C().LAYERS).forEach(([key, def]) => {
            const opts = { pane: key + 'Pane', opacity: 1 };
            if (def.minZoom) opts.minZoom = def.minZoom;
            overlays[key] = styledMapLayer(def.url, dynamicLayersFor(def), opts);
        });
    }

    function toggleOverlay(key, visible) {
        if (key === 'deer') {
            if (!stationLayer) return;
            if (visible) stationLayer.addTo(map); else map.removeLayer(stationLayer);
            return;
        }
        const layer = overlays[key];
        if (!layer) return;
        if (visible) layer.addTo(map); else map.removeLayer(layer);
        if (key === 'wmz') updateWmzLabels();
    }

    function isOverlayOn(key) {
        if (key === 'deer') return !!stationLayer && map.hasLayer(stationLayer);
        return !!overlays[key] && map.hasLayer(overlays[key]);
    }

    // ---- Wildlife management zone labels ----
    // One label per zone, at a point inside its largest part.

    async function loadWmzLabels() {
        const url = C().URLS.WMZ + '/0/query?' + new URLSearchParams({
            where: '1=1', outFields: 'WMZ', returnGeometry: 'true', outSR: '4326',
            maxAllowableOffset: '0.01', geometryPrecision: '4', f: 'geojson'
        });
        try {
            const fc = await (await fetch(url)).json();
            const best = {};
            (fc.features || []).forEach(f => {
                const zone = f.properties && f.properties.WMZ;
                if (zone == null || !f.geometry) return;
                const polys = f.geometry.type === 'MultiPolygon'
                    ? f.geometry.coordinates.map(c => turf.polygon(c))
                    : [turf.polygon(f.geometry.coordinates)];
                polys.forEach(p => {
                    const a = turf.area(p);
                    if (!best[zone] || a > best[zone].area) best[zone] = { area: a, poly: p };
                });
            });
            wmzLabels = L.layerGroup();
            Object.entries(best).forEach(([zone, { poly }]) => {
                let pt = turf.centerOfMass(poly);
                if (!turf.booleanPointInPolygon(pt, poly)) pt = turf.pointOnFeature(poly);
                const [lng, lat] = pt.geometry.coordinates;
                L.marker([lat, lng], {
                    pane: 'wmzLabelPane', interactive: false, keyboard: false,
                    icon: L.divIcon({
                        className: 'map-label-icon', iconSize: null,
                        html: `<div class="map-label wmz"><small>WMZ</small>${CrownUtils.escapeHtml(zone)}</div>`
                    })
                }).addTo(wmzLabels);
            });
            map.on('zoomend', updateWmzLabels);
            updateWmzLabels();
        } catch (err) {
            console.warn('WMZ labels failed to load:', err);
        }
    }

    function updateWmzLabels() {
        if (!wmzLabels) return;
        const z = map.getZoom();
        const show = isOverlayOn('wmz') && z >= 7 && z <= 13;
        if (show && !map.hasLayer(wmzLabels)) wmzLabels.addTo(map);
        if (!show && map.hasLayer(wmzLabels)) map.removeLayer(wmzLabels);
    }

    // ---- Deer registration stations ----

    async function loadStations() {
        const url = C().URLS.DEER + '/query?' + new URLSearchParams({
            where: '1=1', outFields: 'AGENT_NAME,ADDRESS_E,TOWN,PHONE,HOURS,DISTRICT',
            returnGeometry: 'true', outSR: '4326', f: 'geojson'
        });
        try {
            const fc = await (await fetch(url)).json();
            stations = (fc.features || []).filter(f => f.geometry && f.geometry.type === 'Point');
            stationLayer = L.geoJSON({ type: 'FeatureCollection', features: stations }, {
                pointToLayer: (f, latlng) => L.marker(latlng, {
                    title: (f.properties && f.properties.AGENT_NAME) || 'Deer registration station',
                    icon: L.divIcon({
                        className: 'station-icon', iconSize: [22, 22], iconAnchor: [11, 11],
                        html: '<div class="station-marker"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-6h6v6"/></svg></div>'
                    })
                }),
                onEachFeature: (f, layer) => layer.on('click', e => {
                    L.DomEvent.stopPropagation(e);
                    onStationClick(f);
                })
            });
            if (document.querySelector('[data-layer="deer"]:checked')) stationLayer.addTo(map);
        } catch (err) {
            console.warn('Deer registration stations failed to load:', err);
        }
    }

    /** The closest registration station to a point, with its distance in km. */
    async function nearestStation(latlng) {
        await stationsReady;
        if (!stations.length) return null;
        const from = turf.point([latlng.lng, latlng.lat]);
        let best = null;
        stations.forEach(f => {
            const km = turf.distance(from, f, { units: 'kilometers' });
            if (!best || km < best.km) best = { feature: f, km };
        });
        return best;
    }

    function setStationClickHandler(fn) { onStationClick = fn; }

    // ---- NB outline ----

    async function fetchNBBoundary() {
        try {
            const geojson = await (await fetch(C().URLS.NB_OUTLINE)).json();
            L.geoJSON(geojson, {
                pane: 'nbBoundaryPane',
                style: { color: '#0b0f19', weight: 3, fill: false, opacity: 0.8 },
                interactive: false
            }).addTo(map);
        } catch (err) {
            console.warn('NB boundary fetch failed:', err);
        }
    }

    // ---- City / town labels (same list as the other nbapps.ca maps) ----

    const CITY_DATA = [
        ['Moncton', 46.0878, -64.7782, 79000], ['Saint John', 45.2733, -66.0633, 69000],
        ['Fredericton', 45.9636, -66.6431, 63000], ['Dieppe', 46.0842, -64.6877, 28500],
        ['Riverview', 46.0617, -64.8052, 20500], ['Miramichi', 47.0281, -65.5019, 17500],
        ['Quispamsis', 45.4319, -65.9469, 19500], ['Edmundston', 47.3730, -68.3251, 16000],
        ['Rothesay', 45.3830, -65.9965, 12000], ['Bathurst', 47.6186, -65.6517, 12000],
        ['Oromocto', 45.8491, -66.4828, 9500], ['Shediac', 46.2197, -64.5403, 7000],
        ['Campbellton', 48.0075, -66.6731, 6700], ['Sackville', 45.8960, -64.3688, 5500],
        ['Grand Bay-Westfield', 45.3629, -66.2306, 5200], ['Woodstock', 46.1527, -67.6016, 5200],
        ['Grand Falls', 47.0469, -67.7394, 5200], ['Memramcook', 46.0020, -64.5480, 5000],
        ['Tracadie', 47.5081, -64.9117, 4800], ['St. Stephen', 45.1942, -67.2756, 4500],
        ['Hampton', 45.5322, -65.8332, 4400], ['Sussex', 45.7221, -65.5060, 4300],
        ['Caraquet', 47.7943, -64.9386, 4200], ['Dalhousie', 48.0658, -66.3737, 2900],
        ['Shippagan', 47.7400, -64.7078, 2700], ['Bouctouche', 46.4711, -64.7400, 2400],
        ['Minto', 46.1480, -66.0840, 2400], ['Cap-Pelé', 46.2260, -64.2750, 2400],
        ['Saint-Quentin', 47.5120, -67.3920, 2100], ['St. Andrews', 45.0730, -67.0530, 2100],
        ['Perth-Andover', 46.7372, -67.7089, 1600], ['Florenceville-Bristol', 46.4448, -67.6170, 1600],
        ['Neguac', 47.2420, -65.0580, 1500], ['St. George', 45.1290, -66.8270, 1500],
        ['Petit-Rocher', 47.7900, -65.7130, 1400], ['Bas-Caraquet', 47.7860, -64.9730, 1400],
        ['Richibucto', 46.6770, -64.8710, 1300], ['Saint-Léonard', 47.1640, -67.9250, 1300],
        ['Hillsborough', 45.9190, -64.7630, 1300], ['Rogersville', 46.7370, -65.4380, 1200],
        ['Chipman', 46.1680, -65.8820, 1200], ['McAdam', 45.5940, -67.3250, 1100],
        ['Plaster Rock', 46.9108, -67.3949, 1100], ['Nackawic', 45.9960, -67.2510, 950],
        ['Hartland', 46.2990, -67.5150, 950], ['Kedgwick', 47.6450, -67.3430, 950],
        ['Blacks Harbour', 45.0520, -66.7880, 900], ['Rexton', 46.6490, -64.8750, 830],
        ['Doaktown', 46.5550, -66.1180, 800]
    ];

    function getCityZoomThreshold(pop) {
        if (pop >= 50000) return 6;
        if (pop >= 15000) return 7;
        if (pop >= 5000) return 8;
        if (pop >= 2000) return 9;
        return 10;
    }

    const cityMarkers = [];

    function addCityLabels() {
        CITY_DATA.forEach(([name, lat, lng, pop]) => {
            const marker = L.marker([lat, lng], {
                icon: L.divIcon({ className: 'city-marker-icon', iconSize: [0, 0] }),
                pane: 'cityLabelsPane',
                interactive: false,
                keyboard: false
            });
            marker.bindTooltip(`<span class="city-label">${name}</span>`,
                { permanent: true, direction: 'top', className: 'city-label-tooltip', offset: [0, 2] });
            marker._cityPop = pop;
            marker._cityThreshold = getCityZoomThreshold(pop);
            cityMarkers.push(marker);
        });
        map.on('moveend', updateCityVisibility);
        updateCityVisibility();
    }

    function updateCityVisibility() {
        const zoom = map.getZoom();
        const visible = cityMarkers.filter(m => {
            if (zoom >= m._cityThreshold && zoom < 14) return true;
            if (map.hasLayer(m)) map.removeLayer(m);
            return false;
        });
        visible.sort((a, b) => b._cityPop - a._cityPop);
        const placed = [];
        visible.forEach(m => {
            const pt = map.latLngToContainerPoint(m.getLatLng());
            if (placed.some(o => pt.distanceTo(o) < 80)) {
                if (map.hasLayer(m)) map.removeLayer(m);
            } else {
                if (!map.hasLayer(m)) m.addTo(map);
                placed.push(pt);
            }
        });
    }

    // ---- Picked point ----

    function showPick(latlng, fly) {
        clearPick();
        pickMarker = L.marker(latlng, {
            pane: 'pickPane', interactive: false, keyboard: false,
            icon: L.divIcon({ className: 'pick-icon', iconSize: [18, 18], iconAnchor: [9, 9], html: '<div class="pick-marker"></div>' })
        }).addTo(map);
        if (fly) map.flyTo(latlng, Math.max(map.getZoom(), fly), { duration: 0.6 });
    }

    function clearPick() {
        if (pickMarker) { map.removeLayer(pickMarker); pickMarker = null; }
    }

    // ---- Basic controls ----

    function switchBasemap(key) {
        if (!baseLayers[key] || key === currentBase) return;
        map.removeLayer(baseLayers[currentBase]);
        baseLayers[key].addTo(map);
        currentBase = key;
    }

    function resetView() { if (map) map.flyToBounds(NB_BOUNDS, { duration: 0.6 }); }
    function zoomIn() { if (map) map.zoomIn(); }
    function zoomOut() { if (map) map.zoomOut(); }
    function fitGeoJSON(geojson) {
        const b = L.geoJSON(geojson).getBounds();
        if (b.isValid()) map.flyToBounds(b.pad(0.1), { duration: 0.6, maxZoom: 14 });
    }

    return {
        init, toggleOverlay, isOverlayOn, switchBasemap, resetView, zoomIn, zoomOut,
        showPick, clearPick, fitGeoJSON, nearestStation, setStationClickHandler,
        getMap: () => map
    };
})();
