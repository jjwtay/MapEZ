<script setup lang="ts">
/** Switches an `html preview` code block between its code (the slot) and the map it makes. */
import { ref } from "vue";

defineProps<{ html: string }>();

const view = ref<"code" | "map">("code");
const state = ref<"idle" | "loading" | "ready" | "failed">("idle");

/** Leaflet needs a browser, so load it on demand rather than while the site is built. */
async function showMap(): Promise<void> {
  view.value = "map";
  if (state.value === "loading" || state.value === "ready") {
    return;
  }
  state.value = "loading";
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
  }
}
</script>

<template>
  <div class="map-preview">
    <div class="views" role="group" aria-label="Show the example as">
      <button type="button" :aria-pressed="view === 'code'" @click="view = 'code'">Code</button>
      <button type="button" :aria-pressed="view === 'map'" @click="showMap">Map</button>
    </div>
    <div v-show="view === 'code'"><slot /></div>
    <template v-if="view === 'map'">
      <!-- The HTML is a code block of these docs, not user input. -->
      <div v-if="state === 'ready'" class="map" v-html="html"></div>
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
