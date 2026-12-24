<script setup lang="ts">
/** Shows an `html preview` code block, the code that runs on it, and the map they make. */
import { nextTick, ref, useTemplateRef } from "vue";

const { html, js } = defineProps<{ html: string; js?: string }>();

const view = ref<"html" | "code" | "map">("html");
const state = ref<"loading" | "ready" | "failed">("loading");
const container = useTemplateRef<HTMLDivElement>("container");

/** Leaflet needs a browser, so load it on demand rather than while the site is built. */
async function showMap(): Promise<void> {
  if (view.value === "map") {
    return;
  }
  view.value = "map";
  try {
    const [{ defineLeafletElements }] = await Promise.all([
      import("../../../packages/leaflet-wc/src/index.js"),
      import("leaflet/dist/leaflet.css"),
    ]);
    defineLeafletElements();
    state.value = "ready";
  } catch (error) {
    console.error(error);
    state.value = "failed";
    return;
  }
  await nextTick();
  // Leaving the map while it loads removes the container, and coming back
  // makes a new one, so run the code once for each.
  if (js !== undefined && container.value && !container.value.querySelector("script")) {
    const script = document.createElement("script");
    script.type = "module";
    script.textContent = js;
    container.value.append(script);
  }
}
</script>

<template>
  <div class="map-preview">
    <div class="views" role="group" aria-label="Show the example as">
      <button type="button" :aria-pressed="view === 'html'" @click="view = 'html'">HTML</button>
      <button v-if="js" type="button" :aria-pressed="view === 'code'" @click="view = 'code'">
        Code
      </button>
      <button type="button" :aria-pressed="view === 'map'" @click="showMap">Map</button>
    </div>
    <div v-show="view === 'html'"><slot name="html" /></div>
    <div v-if="js" v-show="view === 'code'"><slot name="code" /></div>
    <template v-if="view === 'map'">
      <!-- The HTML and the script are code blocks of these docs, not user input. -->
      <div v-if="state === 'ready'" ref="container" class="map" v-html="html"></div>
      <p v-else role="status">
        {{ state === "failed" ? "The map could not be loaded." : "Loading the map…" }}
      </p>
    </template>
  </div>
</template>

<style scoped>
.map-preview {
  margin: 16px 0;
}

.views {
  display: flex;
  gap: 4px;
  margin-bottom: 8px;
}

.views button {
  padding: 2px 12px;
  border-radius: 6px;
  color: var(--vp-c-text-2);
  font-size: 14px;
  font-weight: 500;
}

.views button:hover {
  color: var(--vp-c-text-1);
}

.views button[aria-pressed="true"] {
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}

/* Keeps Leaflet's z-indexes, up to 1000, below the site's navigation. */
.map {
  isolation: isolate;
  overflow: hidden;
  border-radius: 8px;
}
</style>
