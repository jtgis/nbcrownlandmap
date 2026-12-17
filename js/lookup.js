/* ==========================================================================
   lookup.js - What's at a point: asks each service at once
   ========================================================================== */

const CrownLookup = (function () {
    'use strict';

    const U = () => CrownConfig.URLS;

    /** Features of one sublayer that contain the point (attributes only). */
    function at(serviceUrl, sub, latlng, fields) {
        return new Promise((resolve, reject) => {
            L.esri.query({ url: `${serviceUrl}/${sub}` })
                .intersects(latlng)
                .fields(fields)
                .returnGeometry(false)
                .limit(20)
                .run((err, fc) => {
                    if (err) reject(err);
                    else resolve(((fc && fc.features) || []).map(f => f.properties || {}));
                });
        });
    }

    /**
     * Everything the map knows about one point. Each answer is either an
     * array of attribute objects or null when that service didn't answer.
     */
    async function lookup(latlng) {
        const u = U();
        const jobs = {
            crown:  at(u.CROWN, 0, latlng, ['OBJECTID', 'HOLDER']),
            wmz:    at(u.WMZ, 0, latlng, ['WMZ']),
            refuge: at(u.REFUGE, 0, latlng, ['NAME', 'NAMF', 'W_CLASS']),
            parks:  at(u.PARKS, 0, latlng, ['HOLDER']),
            pna:    at(u.PNA, 0, latlng, ['NAME', 'CLASS', 'HECTARES', 'IUCN_CATEGORY', 'YEAR_PROTECTED', 'MANAGED_BY']),
            legacy: at(u.LEGACY, 0, latlng, ['NAME', 'PROTECTION_STATUS', 'PROTECTION_DATE']),
            tidal:  at(u.TIDAL, 1, latlng, ['NAME1', 'SECT_DESC'])
        };
        const keys = Object.keys(jobs);
        const settled = await Promise.allSettled(keys.map(k => jobs[k]));
        const out = {};
        keys.forEach((k, i) => {
            out[k] = settled[i].status === 'fulfilled' ? settled[i].value : null;
            if (settled[i].status === 'rejected') console.warn(`${k} lookup failed:`, settled[i].reason);
        });
        out.station = await CrownMap.nearestStation(latlng);
        return out;
    }

    return { lookup };
})();
