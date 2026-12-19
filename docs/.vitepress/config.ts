import { defineConfig } from "vitepress";
import typedocSidebar from "../api/typedoc-sidebar.json" with { type: "json" };

export default defineConfig({
  title: "MapEZ",
  description:
    "One interface for projecting geographic positions to pixels, whichever map you use.",
  base: "/MapEZ/",
  cleanUrls: true,
  themeConfig: {
    nav: [
      { text: "Guide", link: "/guide/getting-started" },
      { text: "Packages", link: "/packages/mapi" },
      { text: "API", link: "/api/" },
    ],
    sidebar: [
      {
        text: "Guide",
        items: [
          { text: "Getting started", link: "/guide/getting-started" },
          { text: "Projecting in a web worker", link: "/guide/web-workers" },
        ],
      },
      {
        text: "Packages",
        items: [
          { text: "@mapez/mapi", link: "/packages/mapi" },
          { text: "@mapez/mapi-proj4", link: "/packages/mapi-proj4" },
          { text: "@mapez/mapi-leaflet", link: "/packages/mapi-leaflet" },
          { text: "@mapez/mapi-cesium", link: "/packages/mapi-cesium" },
          { text: "@mapez/mapi-cesium-worker", link: "/packages/mapi-cesium-worker" },
        ],
      },
      { text: "API", link: "/api/", items: typedocSidebar },
    ],
    socialLinks: [{ icon: "github", link: "https://github.com/jjwtay/MapEZ" }],
  },
});
