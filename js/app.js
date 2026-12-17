/* ==========================================================================
   app.js - Start-up and UI wiring
   ========================================================================== */

(function () {
    'use strict';

    let runId = 0;           // newer lookups cancel older ones

    document.addEventListener('DOMContentLoaded', () => {
        const map = CrownMap.init();
        CrownReport.init();
        CrownSearch.init(onSearchPick);
        CrownMap.setStationClickHandler(f => {
            runId++;
            const [lng, lat] = f.geometry.coordinates;
            CrownMap.showPick(L.latLng(lat, lng));
            togglePanel('layers-panel', false);
            CrownReport.renderStation(f);
        });

        setupSplashScreen();
        setupLeftControls();
        setupLayersPanel();
        setupBottomBar();
        setupModals();
        setupKeyboard();

        // Layers that start switched on
        document.querySelectorAll('[data-layer]').forEach(chk => {
            if (chk.checked) CrownMap.toggleOverlay(chk.dataset.layer, true);
        });

        map.on('click', e => checkPoint(e.latlng));
        document.getElementById('report-close').addEventListener('click', clearAll);
    });

    // ---- Splash ----

    function setupSplashScreen() {
        const splash = document.getElementById('splash-screen');
        if (!splash) return;
        const enterBtn = document.getElementById('splash-enter');
        enterBtn.focus();
        splash.addEventListener('keydown', e => trapFocus(e, splash));
        enterBtn.addEventListener('click', () => {
            splash.classList.add('hidden');
            setTimeout(() => splash.remove(), 500);
        });
    }

    // ---- What's here ----

    async function checkPoint(latlng, fly) {
        const id = ++runId;
        CrownMap.showPick(latlng, fly);
        togglePanel('layers-panel', false);
        CrownReport.showLoading("What's here", `${CrownUtils.fmt(latlng.lat, 5)}, ${CrownUtils.fmt(latlng.lng, 5)}`);
        try {
            const result = await CrownLookup.lookup(latlng);
            if (id !== runId) return;
            const nothing = ['crown', 'wmz', 'refuge', 'parks', 'pna', 'legacy', 'tidal'].every(k => result[k] == null);
            if (nothing) {
                CrownReport.showError('The provincial map services are not answering. Please try again shortly.');
                return;
            }
            CrownReport.renderPoint(latlng, result);
        } catch (err) {
            console.error(err);
            if (id === runId) CrownReport.showError('That point could not be checked. Please try again shortly.');
        }
    }

    function onSearchPick(feature, item) {
        const g = feature.geometry;
        if (!g) return;
        if (g.type === 'Point') {
            const [lng, lat] = g.coordinates;
            checkPoint(L.latLng(lat, lng), 12);
            return;
        }
        // An area: zoom to it, then check a point inside it
        CrownMap.fitGeoJSON(feature);
        let pt;
        try { pt = turf.pointOnFeature(feature).geometry.coordinates; } catch (e) { return; }
        checkPoint(L.latLng(pt[1], pt[0]));
        if (item && item.kind === 'Wildlife management zone' && !CrownMap.isOverlayOn('wmz')) {
            const chk = document.querySelector('[data-layer="wmz"]');
            chk.checked = true;
            CrownMap.toggleOverlay('wmz', true);
        }
    }

    function clearAll() {
        runId++;
        CrownMap.clearPick();
        CrownReport.close();
        CrownSearch.clear();
    }

    // ---- Left controls ----

    function setupLeftControls() {
        document.getElementById('btn-reset').addEventListener('click', () => CrownMap.resetView());
        document.getElementById('btn-zoom-in').addEventListener('click', () => CrownMap.zoomIn());
        document.getElementById('btn-zoom-out').addEventListener('click', () => CrownMap.zoomOut());
        document.getElementById('btn-layers').addEventListener('click', () => togglePanel('layers-panel'));
        document.getElementById('btn-locate').addEventListener('click', locate);
    }

    function locate() {
        if (!('geolocation' in navigator)) {
            CrownUtils.showToast('Location is not available on this device.', 3000);
            return;
        }
        navigator.geolocation.getCurrentPosition(
            pos => checkPoint(L.latLng(pos.coords.latitude, pos.coords.longitude), 14),
            () => CrownUtils.showToast('Location not available', 3000),
            { enableHighAccuracy: true, timeout: 15000 }
        );
    }

    // ---- Layers panel ----

    function setupLayersPanel() {
        document.getElementById('layers-close').addEventListener('click', () => togglePanel('layers-panel', false));
        setupCollapsible('toggle-basemap', 'basemap-section');
        setupCollapsible('toggle-land', 'land-section');
        setupCollapsible('toggle-hunt', 'hunt-section');

        document.querySelectorAll('input[name="basemap"]').forEach(r =>
            r.addEventListener('change', () => CrownMap.switchBasemap(r.value)));
        document.querySelectorAll('[data-layer]').forEach(chk =>
            chk.addEventListener('change', () => CrownMap.toggleOverlay(chk.dataset.layer, chk.checked)));
    }

    function togglePanel(panelId, open) {
        const panel = document.getElementById(panelId);
        if (typeof open === 'boolean') panel.classList.toggle('hidden', !open);
        else panel.classList.toggle('hidden');
    }

    function setupCollapsible(headerId, sectionId) {
        const header = document.getElementById(headerId);
        const section = document.getElementById(sectionId);
        if (!header || !section) return;
        header.addEventListener('click', () => {
            header.classList.toggle('collapsed');
            section.classList.toggle('collapsed-content');
        });
    }

    // ---- Bottom bar ----

    function setupBottomBar() {
        document.getElementById('bb-here').addEventListener('click', locate);
        document.getElementById('bb-layers').addEventListener('click', () => togglePanel('layers-panel'));
        document.getElementById('bb-clear').addEventListener('click', clearAll);
        document.getElementById('bb-help').addEventListener('click', () => openModal('help-modal'));
    }

    // ---- Modals ----

    let lastFocus = null;

    function openModal(id) {
        lastFocus = document.activeElement;
        const m = document.getElementById(id);
        m.classList.remove('hidden');
        const btn = m.querySelector('.modal-close');
        if (btn) btn.focus();
    }

    function closeModal(id) {
        document.getElementById(id).classList.add('hidden');
        if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    function setupModals() {
        document.querySelectorAll('.modal-close').forEach(b =>
            b.addEventListener('click', () => closeModal(b.dataset.close)));
        document.querySelectorAll('.modal-overlay').forEach(o => {
            o.addEventListener('click', e => { if (e.target === o) closeModal(o.id); });
            o.addEventListener('keydown', e => trapFocus(e, o));
        });
    }

    function trapFocus(e, container) {
        if (e.key !== 'Tab') return;
        const f = container.querySelectorAll('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }

    function setupKeyboard() {
        document.addEventListener('keydown', e => {
            if (e.key !== 'Escape') return;
            const modal = document.querySelector('.modal-overlay:not(.hidden)');
            if (modal) { closeModal(modal.id); return; }
            if (document.getElementById('splash-screen')) return;
            const layers = document.getElementById('layers-panel');
            if (!layers.classList.contains('hidden')) { togglePanel('layers-panel', false); return; }
            if (CrownReport.isOpen()) clearAll();
        });
    }
})();
