---
"@mapez/mapi-proj4": patch
---

Fix shapes in `projectShape` that touch the edge of the map:

- **In Mollweide and other maps with a curved edge,** positions exactly at the eastern edge were put at the western edge of the next world.
- **In systems with another datum,** such as those of Austria and Belgium, positions at the edge could jump to the other side of the map.
- **On conformal conic maps,** a shape with the pole that is infinitely far away was `undefined`. It now ends 5 degrees before that pole.
