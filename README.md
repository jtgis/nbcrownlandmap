# nbcrownlandmap

Crown land, wildlife management zones, wildlife refuges, parks, protected areas and tidal fishing limits for New Brunswick on one interactive map, for hunters, anglers and campers.

**Live:** [crown.nbapps.ca](https://crown.nbapps.ca) · **Source:** [github.com/jtgis/nbcrownlandmap](https://github.com/jtgis/nbcrownlandmap) · Part of [nbapps.ca](https://nbapps.ca)

> **Disclaimer:** This is an unofficial community project. Boundaries come from provincial open data and are not legal surveys. Always check the current New Brunswick hunting, trapping and fishing rules and any posted signs before you go.

---

## Features

- **What's here**: tap anywhere to see whether it is Crown land, its wildlife management zone, any wildlife refuge, park, protected natural area or nature legacy area, and whether it is in tidal waters.
- **Check where I am**: one tap checks your current location, handy in the field.
- **Nearest deer registration station**: name, address, phone, hours and straight-line distance from the point you tapped.
- **Search**: find a town, a wildlife management zone by number, or a protected area or refuge by name.
- **Layers**: Crown land, provincial and national parks, protected natural areas, nature legacy areas, forest roads, wildlife management zones with zone numbers, wildlife refuges, deer registration stations and tidal-water limits.
- **Place names and basemaps**: the NB boundary, city and town labels, Esri World Imagery (default) or OpenStreetMap.

## Data sources

| Source | Provider | What it provides |
|--------|----------|------------------|
| [Crown lands](https://gis-erd-der.gnb.ca/server/rest/services/OpenData/Crown_Lands/MapServer) | GNB Natural Resources and Energy Development | Provincial Crown land |
| [Wildlife management zones](https://gis-erd-der.gnb.ca/server/rest/services/OpenData/WMZ/MapServer) | GNB Natural Resources and Energy Development | Zone boundaries and numbers |
| [Wildlife refuges](https://gis-erd-der.gnb.ca/server/rest/services/OpenData/WildlifeRefuge/MapServer) | GNB Natural Resources and Energy Development | Refuge boundaries, names and classes |
| [Parks](https://gis-erd-der.gnb.ca/server/rest/services/OpenData/Parks/MapServer) | GNB Natural Resources and Energy Development | Provincial and national parks |
| [Protected natural areas](https://gis-erd-der.gnb.ca/server/rest/services/OpenData/PNAs/MapServer) | GNB Natural Resources and Energy Development | PNA boundaries, names, classes and sizes |
| [Nature legacy protected areas](https://gis-erd-der.gnb.ca/server/rest/services/OpenData/Nature_Legacy_Protected_Areas/MapServer) | GNB Natural Resources and Energy Development | Newer protected and conserved areas |
| [Forest roads](https://gis-erd-der.gnb.ca/server/rest/services/OpenData/ForestRoads/MapServer) | GNB Natural Resources and Energy Development | Resource access roads not maintained by the Department of Transportation |
| [Tidal extent](https://gis-erd-der.gnb.ca/server/rest/services/FishingRegulations/TidalExtent/MapServer) | GNB Natural Resources and Energy Development | Limits of tidal waters for fishing purposes |
| [Deer registration stations](https://gis-erd-der.gnb.ca/server/rest/services/BigGameRegistration/DeerAgents/MapServer) | GNB Natural Resources and Energy Development | Station names, addresses, phone numbers and hours |
| [GeoNB place names](https://geonb.snb.ca/arcgis/rest/services/GeoNB_NRCan_PlaceNames/MapServer) | Natural Resources Canada, via GeoNB | Town and place names for search |
| [Canada Province Boundary](https://services6.arcgis.com/MgHatnn8VBHh0mIt/ArcGIS/rest/services/Canada_Province_Boundary/FeatureServer) | ArcGIS Online | New Brunswick boundary |
| [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) | Esri | Satellite basemap |
| [OpenStreetMap](https://www.openstreetmap.org/) | OpenStreetMap contributors | Street basemap |

The GeoNB catalogue's *Limits of inland fisheries* dataset is only offered as a file download, so the map uses the province's live *Tidal extent* service, which marks the same line: where tidal-water fishing rules start.

All data stays the property of its providers and is used under their terms.

## How it works

A static page on GitHub Pages with no server and no build step. Everything is read straight from the government services in the browser:

1. **Layers.** Each layer is drawn by its ArcGIS map service as an image of the current view, styled on the server with `dynamicLayers`, so the whole province draws quickly at any zoom.
2. **What's here.** A tap sends one `query` with the point to every service at once (Crown land, zones, refuges, parks, PNAs, nature legacy areas and tidal waters). If one service is down, the others still answer and the panel says which one is missing.
3. **Zone numbers.** The wildlife management zones are loaded once, simplified, and each zone is labelled at a point inside its largest part.
4. **Nearest station.** The deer registration stations are loaded once; the nearest one is found with Turf's straight-line distance.

Built with:

- **[Leaflet 1.9.4](https://leafletjs.com/)**: the map.
- **[Esri Leaflet 3.0](https://esri.github.io/esri-leaflet/)**: ArcGIS layers and queries.
- **[Turf 6.5](https://turfjs.org/)**: label points and distances.
- **Vanilla JavaScript**: each file is a plain script that exposes one global (`CrownMap`, `CrownLookup`, ...), so the page also works when opened straight from disk.

## Project structure

```
├── index.html          # page markup
├── favicon.svg         # tab icon (matches the nbapps.ca logo)
├── css/style.css       # the whole theme (shared nbapps.ca look)
└── js/
    ├── config.js       # service addresses and layer colours
    ├── utils.js        # shared helpers
    ├── map.js          # Leaflet map, overlays, zone labels, place labels
    ├── lookup.js       # what's at a point
    ├── search.js       # place, zone and protected-area search
    ├── report.js       # the "what's here" panel
    └── app.js          # start-up and UI wiring
```

## Running locally

Open `index.html` in a current browser, or serve the folder:

```bash
python3 -m http.server 8000    # then open http://localhost:8000
```

All data is fetched from public APIs at runtime, so you need an internet connection. Works in current Chrome, Firefox, Edge and Safari.

## Acknowledgements

- **Government of New Brunswick**, for publishing its Crown land, wildlife, parks, protected area and fishing data.
- **Natural Resources Canada**, for the place names.
- **[NB Fire Map](https://fire.nbapps.ca)**, **[nbfloodmap](https://flood.nbapps.ca)** and **[nbtimbermap](https://timber.nbapps.ca)**, for the interface design and the place-name data.
- **Leaflet, Esri and Turf**, for the open-source libraries.
- **OpenStreetMap contributors**, for the street map.

## License

[MIT](LICENSE). The data belongs to its providers and is subject to their terms.
