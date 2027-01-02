---
layout: home

hero:
  name: MapEZ
  tagline: One interface for projecting latitude, longitude and altitude to pixels, whichever map you use.
  image:
    src: /logo.svg
    alt: A folded map in the shape of an M, with a winking map pin
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: API reference
      link: /api/

features:
  - title: One interface
    details: Write overlay and marker code once against Mapi from @mapez/mapi.
  - title: Leaflet, CesiumJS or proj4js
    details: LeafletMapi, CesiumMapi and Proj4Mapi plug in the map you already use.
  - title: Web workers
    details: CesiumWorkerMapi reproduces a Cesium camera off the main thread.
  - title: Leaflet in HTML
    details: "@mapez/leaflet-wc: reactive web components for Leaflet 2 maps, panes, layers and controls."
  - title: CesiumJS in HTML
    details: "@mapez/cesium-wc: a globe with layers of tiles, WMS, WMTS and ArcGIS, markers and popups as web components, also for a viewer that you already have."
  - title: WMS, WMTS and ArcGIS
    details: Clients that find tiles, load features, ask what was clicked and log in, for any map library.
  - title: Leaflet in any projection
    details: "@mapez/leaflet-proj4: polar maps, national grids and every other CRS that proj4js knows."
---
