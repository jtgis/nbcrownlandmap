/* ==========================================================================
   report.js - The "what's here" panel
   ========================================================================== */

const CrownReport = (function () {
    'use strict';

    let panel, titleEl, subEl, bodyEl;
    const esc = s => CrownUtils.escapeHtml(s);

    function init() {
        panel = document.getElementById('report-panel');
        titleEl = document.getElementById('report-title');
        subEl = document.getElementById('report-subtitle');
        bodyEl = document.getElementById('report-body');
    }

    function open(title, subtitle) {
        titleEl.textContent = title;
        subEl.textContent = subtitle || '';
        subEl.hidden = !subtitle;
        panel.classList.remove('hidden');
        panel.setAttribute('aria-hidden', 'false');
    }

    function close() {
        panel.classList.add('hidden');
        panel.setAttribute('aria-hidden', 'true');
    }

    function isOpen() { return !panel.classList.contains('hidden'); }

    function showLoading(title, subtitle) {
        open(title, subtitle);
        bodyEl.innerHTML = `<div class="report-loading"><div class="spinner-ring"></div><div>Checking the provincial maps…</div></div>`;
    }

    function showError(msg) {
        bodyEl.innerHTML = `<div class="report-error">${esc(msg)}</div>`;
    }

    // ---- Building blocks ----

    function rgb(key) {
        const c = CrownConfig.LAYERS[key].color;
        return `rgb(${c[0]},${c[1]},${c[2]})`;
    }

    function answer(color, what, detail, no) {
        return `<div class="answer${no ? ' no' : ''}">
            <span class="dot" style="background:${no ? '#e2e8f0' : color}"></span>
            <div><div class="what">${what}</div>${detail ? `<div class="detail">${detail}</div>` : ''}</div>
        </div>`;
    }

    function unknown(label) {
        return answer('#e2e8f0', `${esc(label)}: not available`, 'That government service did not answer. Try again shortly.', true);
    }

    function section(title, html) {
        return `<div class="report-section"><h4>${esc(title)}</h4>${html}</div>`;
    }

    function titleCase(s) {
        s = String(s || '').trim();
        if (!s || s !== s.toUpperCase()) return s;
        return s.toLowerCase().replace(/\b([a-zà-ÿ])/g, m => m.toUpperCase());
    }

    function km(n) {
        return n < 10 ? `${CrownUtils.fmt(n, 1)} km` : `${CrownUtils.fmt(n, 0)} km`;
    }

    function stationHtml(p, distanceKm) {
        const name = titleCase(p.AGENT_NAME) || 'Registration station';
        const bits = [];
        if (distanceKm != null) bits.push(`${km(distanceKm)} away in a straight line`);
        const addr = [titleCase(p.ADDRESS_E), titleCase(p.TOWN)].filter(Boolean).join(', ');
        if (addr) bits.push(esc(addr));
        if (p.PHONE) bits.push(esc(p.PHONE));
        if (p.HOURS) bits.push(esc(p.HOURS));
        return answer('#b45309', esc(name), bits.join('<br>'));
    }

    // ---- Point report ----

    function renderPoint(latlng, r) {
        const parts = [];
        const L_ = CrownConfig.LAYERS;

        // Crown land or not
        let pill;
        if (r.crown == null) {
            pill = `<div class="status-pill private">Crown land: not available</div>`;
        } else if (r.crown.length) {
            pill = `<div class="status-pill crown">Provincial Crown land</div>`;
        } else {
            pill = `<div class="status-pill private">Not Crown land</div>`;
        }
        const crownNote = r.crown && r.crown.length
            ? 'Managed by the Department of Natural Resources and Energy Development. Licences, leases and closures may still apply.'
            : 'Most likely private or other public land. Ask the owner before you hunt, camp or cross it.';
        parts.push(`${pill}<p class="detail" style="font-size:12px;color:#64748b">${r.crown == null ? '' : esc(crownNote)}</p>`);

        // Protected areas
        const prot = [];
        if (r.parks == null) prot.push(unknown('Parks'));
        else r.parks.forEach(p => prot.push(answer(rgb('parks'),
            esc(CrownConfig.PARK_HOLDERS[p.HOLDER] || 'Park'), 'Park rules apply. Hunting is generally not allowed.')));
        if (r.pna == null) prot.push(unknown('Protected natural areas'));
        else r.pna.forEach(p => {
            const d = [p.CLASS ? `Class ${esc(p.CLASS)}` : '', p.IUCN_CATEGORY ? `IUCN ${esc(p.IUCN_CATEGORY)}` : '',
                p.YEAR_PROTECTED ? `protected ${esc(p.YEAR_PROTECTED)}` : '',
                p.HECTARES ? `${CrownUtils.fmt(p.HECTARES, 0)} ha` : ''].filter(Boolean).join(' · ');
            prot.push(answer(rgb('pna'), esc(titleCase(p.NAME) || 'Protected natural area') + ' <span style="font-weight:400;color:#64748b">PNA</span>', d));
        });
        if (r.legacy == null) prot.push(unknown('Nature legacy areas'));
        else r.legacy.forEach(p => {
            const d = [p.PROTECTION_STATUS ? esc(p.PROTECTION_STATUS) : '',
                p.PROTECTION_DATE ? `since ${esc(CrownUtils.fmtDate(p.PROTECTION_DATE))}` : ''].filter(Boolean).join(' · ');
            prot.push(answer(rgb('legacy'), esc(titleCase(p.NAME) || 'Nature legacy protected area'), d));
        });
        if (!prot.length) prot.push(answer('', 'No park or protected area here', '', true));
        parts.push(section('Parks & protected areas', prot.join('')));

        // Hunting
        const hunt = [];
        if (r.wmz == null) hunt.push(unknown('Wildlife management zone'));
        else if (r.wmz.length) hunt.push(answer(rgb('wmz'), `Wildlife management zone ${esc(r.wmz.map(z => z.WMZ).join(', '))}`,
            'Seasons, bag limits and permit draws are set by zone.'));
        else hunt.push(answer('', 'Outside the wildlife management zones', '', true));
        if (r.refuge == null) hunt.push(unknown('Wildlife refuges'));
        else if (r.refuge.length) r.refuge.forEach(p => hunt.push(answer(rgb('refuge'),
            esc(titleCase(p.NAME) || 'Wildlife refuge'), (p.W_CLASS ? `${esc(p.W_CLASS)} · ` : '') + 'Hunting and trapping are restricted in refuges.')));
        else hunt.push(answer('', 'Not in a wildlife refuge', '', true));
        if (r.station) hunt.push(stationHtml(r.station.feature.properties || {}, r.station.km));
        parts.push(section('Hunting', hunt.join('')));

        // Fishing
        const fish = [];
        if (r.tidal == null) fish.push(unknown('Tidal waters'));
        else if (r.tidal.length) r.tidal.forEach(p => fish.push(answer(rgb('tidal'),
            'Tidal waters' + (p.NAME1 ? `: ${esc(titleCase(p.NAME1))}` : ''),
            (p.SECT_DESC ? esc(p.SECT_DESC) + '<br>' : '') + 'Tidal-water fishing rules apply below this limit.')));
        else fish.push(answer('', 'Not in tidal waters', 'On rivers and lakes here, inland (non-tidal) fishing rules apply.', true));
        parts.push(section('Fishing', fish.join('')));

        parts.push(`<p class="report-method">Point ${CrownUtils.fmt(latlng.lat, 5)}, ${CrownUtils.fmt(latlng.lng, 5)}.
            Boundaries are from provincial open data and are not legal surveys. Always check the current
            New Brunswick hunting, trapping and fishing summaries and any posted signs before you go.</p>`);

        bodyEl.innerHTML = parts.join('');
    }

    function renderStation(feature) {
        const p = feature.properties || {};
        open(titleCase(p.AGENT_NAME) || 'Registration station', 'Deer registration station');
        bodyEl.innerHTML = section('Station', stationHtml(p, null))
            + (p.DISTRICT ? section('District', `<p>${esc(titleCase(p.DISTRICT))}</p>`) : '')
            + `<p class="report-method">Hours and phone numbers come from the province's list and can change; call ahead.</p>`;
    }

    return { init, open, close, isOpen, showLoading, showError, renderPoint, renderStation };
})();
