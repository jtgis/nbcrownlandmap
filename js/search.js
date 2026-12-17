/* ==========================================================================
   search.js - Find a place, a wildlife management zone or a protected area
   ========================================================================== */

const CrownSearch = (function () {
    'use strict';

    let input, list, clearBtn;
    let items = [];
    let active = -1;
    let seq = 0;
    let onPlace = () => {};

    // Named areas that can be searched: service, sublayer, name field, kind label
    function areaSources() {
        const u = CrownConfig.URLS;
        return [
            { url: u.PNA + '/0', field: 'NAME', kind: 'Protected natural area' },
            { url: u.REFUGE + '/0', field: 'NAME', kind: 'Wildlife refuge' },
            { url: u.LEGACY + '/0', field: 'NAME', kind: 'Nature legacy protected area' }
        ];
    }

    function init(placeHandler) {
        onPlace = placeHandler;
        input = document.getElementById('search-input');
        list = document.getElementById('search-results');
        clearBtn = document.getElementById('search-clear');

        input.addEventListener('input', CrownUtils.debounce(run, 250));
        input.addEventListener('keydown', onKey);
        input.addEventListener('focus', () => { if (items.length) show(true); });
        clearBtn.addEventListener('click', () => { clear(); input.focus(); });
        list.addEventListener('click', e => {
            const el = e.target.closest('[data-idx]');
            if (el) pick(Number(el.dataset.idx));
        });
        document.addEventListener('click', e => {
            if (!e.target.closest('.search-box')) show(false);
        });
    }

    function clear() {
        seq++;
        input.value = '';
        items = [];
        list.innerHTML = '';
        show(false);
        clearBtn.hidden = true;
    }

    function show(on) { list.classList.toggle('hidden', !on); }

    // Only letters, digits, spaces and a few separators reach the WHERE clause
    function cleanTerm(raw) {
        return raw.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^A-Z0-9 .,\-]/g, '').trim();
    }

    function query(url, where, fields, limit, geometry) {
        return new Promise(resolve => {
            L.esri.query({ url }).where(where).fields(fields).returnGeometry(!!geometry).limit(limit)
                .run((err, fc) => resolve(err ? [] : ((fc && fc.features) || [])));
        });
    }

    async function run() {
        const raw = input.value;
        clearBtn.hidden = !raw;
        const term = cleanTerm(raw);
        const zone = term.match(/^(?:WMZ|ZONE)?\s*(\d{1,2})$/);
        if (!zone && term.length < 3) { items = []; list.innerHTML = ''; show(false); return; }
        const mySeq = ++seq;
        const found = [];

        if (zone) {
            found.push({ kind: 'Wildlife management zone', name: `Zone ${Number(zone[1])}`,
                url: CrownConfig.URLS.WMZ + '/0', where: `WMZ = ${Number(zone[1])}` });
        }
        if (term.length >= 3) {
            const like = term.replace(/'/g, "''");
            const [places, ...areas] = await Promise.all([
                query(CrownConfig.URLS.PLACES, `UPPER(GEONAME) LIKE '${like}%'`, ['GEONAME', 'CONCISE'], 8, true),
                ...areaSources().map(s => query(s.url, `UPPER(${s.field}) LIKE '%${like}%'`, ['OBJECTID', s.field], 5))
            ]);
            if (mySeq !== seq) return;
            areas.forEach((feats, i) => {
                const s = areaSources()[i];
                feats.forEach(f => found.push({
                    kind: s.kind, name: f.properties[s.field], url: s.url,
                    where: `OBJECTID = ${Number(f.properties.OBJECTID)}`
                }));
            });
            const seen = new Set();
            places.forEach(f => {
                const name = f.properties.GEONAME;
                if (!name || seen.has(name)) return;
                seen.add(name);
                found.push({ kind: 'Place', name, feature: f });
            });
        }
        if (mySeq !== seq) return;
        render(found, 'Nothing found. Try a town, a zone number or an area name.');
    }

    function render(found, emptyText) {
        items = found;
        active = -1;
        const esc = CrownUtils.escapeHtml;
        list.innerHTML = found.length
            ? found.map((it, i) => `
                <li class="search-item" data-idx="${i}" role="option">
                    <span class="search-pan">${esc(it.name || '—')}</span>
                    <span class="search-loc">${esc(it.kind)}</span>
                </li>`).join('')
            : `<li class="search-empty">${esc(emptyText)}</li>`;
        show(true);
    }

    function onKey(e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            if (!items.length) return;
            e.preventDefault();
            active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
            list.querySelectorAll('.search-item').forEach((n, i) => n.classList.toggle('active', i === active));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (items.length) pick(active >= 0 ? active : 0);
        } else if (e.key === 'Escape') {
            show(false);
        }
    }

    function pick(i) {
        const it = items[i];
        if (!it) return;
        input.value = it.name || '';
        show(false);
        if (it.feature) { onPlace(it.feature, it); return; }
        L.esri.query({ url: it.url })
            .where(it.where)
            .returnGeometry(true)
            .simplify(CrownMap.getMap(), 0.5)
            .limit(1)
            .run((err, fc) => {
                if (err || !fc || !fc.features || !fc.features.length) {
                    CrownUtils.showToast('Could not load that place.');
                    return;
                }
                onPlace(fc.features[0], it);
            });
    }

    return { init, clear };
})();
