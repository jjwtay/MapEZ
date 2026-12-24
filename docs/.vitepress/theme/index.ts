import type { Theme } from "vitepress";
import DefaultTheme from "vitepress/theme";
import MapPreview from "./MapPreview.vue";

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component("MapPreview", MapPreview);
  },
} satisfies Theme;
