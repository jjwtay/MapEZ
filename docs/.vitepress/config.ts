import { fileURLToPath } from "node:url";
import ts from "typescript";
import { defineConfig } from "vitepress";
import tsconfig from "../../tsconfig.base.json" with { type: "json" };
import typedocSidebar from "../api/typedoc-sidebar.json" with { type: "json" };

/** Takes our packages from their source, so that the site can be built before they are. */
const alias = Object.entries(tsconfig.compilerOptions.paths).map(([name, [path]]) => ({
  find: new RegExp(`^${name}$`),
  replacement: fileURLToPath(new URL(`../../${path}`, import.meta.url)),
}));

/** Compiles a React example to CommonJS, so MapPreview can give it its modules. */
const compileReact = (source: string): string =>
  ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;

const base = "/MapEZ/";

/** The published site. Link previews need the absolute URL of their image. */
const SITE = "https://jjwtay.github.io/MapEZ/";

export default defineConfig({
  title: "MapEZ",
  description:
    "One interface for projecting geographic positions to pixels, whichever map you use.",
  base,
  // VitePress does not add the base to what is in the head.
  head: [
    ["link", { rel: "icon", type: "image/svg+xml", href: `${base}logo.svg` }],
    ["meta", { property: "og:image", content: `${SITE}social.png` }],
    ["meta", { name: "twitter:card", content: "summary_large_image" }],
  ],
  cleanUrls: true,
  vite: { resolve: { alias } },
  markdown: {
    config(md) {
      // A code block marked `html preview` can also be shown as the map it makes.
      // A `js preview` block right after it is the code to run on that map.
      // A `tsx preview` block is a React example, whose `App` export makes the map.
      const { fence } = md.renderer.rules;
      md.renderer.rules.fence = (tokens, index, options, env, self) => {
        const isPreview = (at: number, lang: string): boolean =>
          tokens[at]?.type === "fence" && tokens[at].info.trim() === `${lang} preview`;
        const block = (at: number): string => fence?.(tokens, at, options, env, self) ?? "";
        const attribute = (at: number): string => md.utils.escapeHtml(tokens[at].content);

        if (isPreview(index, "tsx")) {
          const react = md.utils.escapeHtml(compileReact(tokens[index].content));
          return `<MapPreview react="${react}"><template #react>${block(index)}</template></MapPreview>`;
        }

        if (isPreview(index, "js") && isPreview(index - 1, "html")) {
          return ""; // Shown with the HTML.
        }
        if (!isPreview(index, "html")) {
          return block(index);
        }
        const next = index + 1;
        const [js, code] = isPreview(next, "js")
          ? [` js="${attribute(next)}"`, `<template #code>${block(next)}</template>`]
          : ["", ""];
        return `<MapPreview html="${attribute(index)}"${js}><template #html>${block(index)}</template>${code}</MapPreview>`;
      };
    },
  },
  themeConfig: {
    logo: { light: "/logo-wordmark.svg", dark: "/logo-wordmark-dark.svg", alt: "MapEZ" },
    siteTitle: false,
    nav: [
      { text: "Guide", link: "/guide/getting-started" },
      { text: "Packages", link: "/packages/mapi" },
      { text: "API", link: "/api/" },
      { text: "Changelog", link: "/changelog" },
    ],
    sidebar: [
      {
        text: "Guide",
        items: [
          { text: "Getting started", link: "/guide/getting-started" },
          { text: "Projecting in a web worker", link: "/guide/web-workers" },
          { text: "Leaflet web components", link: "/guide/leaflet-web-components" },
          { text: "CesiumJS web components", link: "/guide/cesium-web-components" },
          { text: "Map servers in any map library", link: "/guide/map-servers" },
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
          { text: "@mapez/cesium-overlay", link: "/packages/cesium-overlay" },
          { text: "@mapez/leaflet-wc", link: "/packages/leaflet-wc" },
          { text: "@mapez/cesium-wc", link: "/packages/cesium-wc" },
          { text: "@mapez/leaflet-proj4", link: "/packages/leaflet-proj4" },
          { text: "@mapez/geometry", link: "/packages/geometry" },
          { text: "@mapez/wms-client", link: "/packages/wms-client" },
          { text: "@mapez/wmts-client", link: "/packages/wmts-client" },
          { text: "@mapez/arcgis-client", link: "/packages/arcgis-client" },
          { text: "@mapez/client-core", link: "/packages/client-core" },
          { text: "@mapez/feature-canvas", link: "/packages/feature-canvas" },
          { text: "@mapez/interactions", link: "/packages/interactions" },
          { text: "@mapez/element-core", link: "/packages/element-core" },
        ],
      },
      { text: "API", link: "/api/", items: typedocSidebar },
      { text: "Changelog", link: "/changelog" },
    ],
    socialLinks: [{ icon: "github", link: "https://github.com/jjwtay/MapEZ" }],
  },
});
