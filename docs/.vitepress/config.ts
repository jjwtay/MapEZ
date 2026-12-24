import { defineConfig } from "vitepress";
import typedocSidebar from "../api/typedoc-sidebar.json" with { type: "json" };

export default defineConfig({
  title: "MapEZ",
  description:
    "One interface for projecting geographic positions to pixels, whichever map you use.",
  base: "/MapEZ/",
  cleanUrls: true,
  markdown: {
    config(md) {
      // Code blocks marked `html preview` can also be shown as the map they make.
      const { fence } = md.renderer.rules;
      md.renderer.rules.fence = (tokens, index, options, env, self) => {
        const { info, content } = tokens[index];
        const code = fence?.(tokens, index, options, env, self) ?? "";
        return info.trim() === "html preview"
          ? `<MapPreview html="${md.utils.escapeHtml(content)}">${code}</MapPreview>`
          : code;
      };
    },
  },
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
          { text: "Leaflet web components", link: "/guide/leaflet-web-components" },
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
          { text: "@mapez/leaflet-wc", link: "/packages/leaflet-wc" },
        ],
      },
      { text: "API", link: "/api/", items: typedocSidebar },
    ],
    socialLinks: [{ icon: "github", link: "https://github.com/jjwtay/MapEZ" }],
  },
});
