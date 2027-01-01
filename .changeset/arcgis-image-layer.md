---
"@mapez/leaflet-wc": minor
---

The new element `<leaflet-arcgis-image-layer>` shows an image service of ArcGIS, such as for heights or satellite images:

- **`raster-function` and `bands`** say how the server makes an image of the data.
- **`event.hit` is the value of the pixel,** such as a height in meters, whatever the image shows. Where there is no data, the event goes on to the layers below. `query-raster-function` asks for something else, such as the slope.
- **`valueAt(latlng)`** asks without a click.
