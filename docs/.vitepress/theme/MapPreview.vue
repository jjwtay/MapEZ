<script setup lang="ts">
/**
 * Shows an example and the map it makes: an `html preview` code block with the
 * code that runs on it, or a `tsx preview` block with a React component.
 */
import { nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from "vue";

const { html, js, react } = defineProps<{ html?: string; js?: string; react?: string }>();

type View = "html" | "code" | "react" | "map";

const sources: readonly { readonly view: View; readonly label: string }[] = [
  ...(html === undefined ? [] : [{ view: "html", label: "HTML" } as const]),
  ...(js === undefined ? [] : [{ view: "code", label: "Code" } as const]),
  ...(react === undefined ? [] : [{ view: "react", label: "React" } as const]),
];

const view = ref<View>(sources[0]?.view ?? "map");
const state = ref<"loading" | "ready" | "failed">("loading");
const container = useTemplateRef<HTMLDivElement>("container");
let unmountReact: (() => void) | undefined;

/** Leaflet needs a browser, so load it on demand rather than while the site is built. */
async function showMap(): Promise<void> {
  if (view.value === "map") {
    return;
  }
  view.value = "map";
  try {
    const [{ defineLeafletElements }, renderReact] = await Promise.all([
      import("../../../packages/leaflet-wc/src/index.js"),
      react === undefined ? undefined : loadReact(react),
      import("leaflet/dist/leaflet.css"),
    ]);
    defineLeafletElements();
    state.value = "ready";
    await nextTick();
    // Leaving the map while it loads removes the container, and coming back
    // makes a new one, so run the code once for each.
    if (!container.value) {
      return;
    }
    if (renderReact) {
      unmountReact ??= renderReact(container.value);
    } else if (js !== undefined && !container.value.querySelector("script")) {
      const script = document.createElement("script");
      script.type = "module";
      script.textContent = js;
      container.value.append(script);
    }
  } catch (error) {
    console.error(error);
    state.value = "failed";
  }
}

/** Loads React, and returns what renders the example's `App` and gives how to unmount it. */
async function loadReact(code: string): Promise<(container: Element) => () => void> {
  const [React, jsxRuntime, { createRoot }] = await Promise.all([
    import("react"),
    import("react/jsx-runtime"),
    import("react-dom/client"),
  ]);
  const modules: Readonly<Record<string, unknown>> = {
    react: React,
    "react/jsx-runtime": jsxRuntime,
    // Loaded by showMap.
    "@mapez/leaflet-wc/define": {},
    "leaflet/dist/leaflet.css": {},
    // Only has types.
    "@mapez/leaflet-wc/react": {},
  };
  const require = (name: string): unknown => {
    if (!(name in modules)) {
      throw new Error(`The example imports ${name}, which MapPreview does not provide`);
    }
    return modules[name];
  };
  return (element) => {
    const exports: { App?: React.ComponentType } = {};
    // The code is a code block of these docs, not user input.
    new Function("require", "exports", code)(require, exports);
    if (!exports.App) {
      throw new Error("The example does not export App");
    }
    const root = createRoot(element);
    root.render(React.createElement(exports.App));
    return () => root.unmount();
  };
}

function unmount(): void {
  unmountReact?.();
  unmountReact = undefined;
}

// Runs before Vue removes the container.
watch(view, unmount);
onBeforeUnmount(unmount);
</script>

<template>
  <div class="map-preview">
    <div class="views" role="group" aria-label="Show the example as">
      <button
        v-for="source in sources"
        :key="source.view"
        type="button"
        :aria-pressed="view === source.view"
        @click="view = source.view"
      >
        {{ source.label }}
      </button>
      <button type="button" :aria-pressed="view === 'map'" @click="showMap">Map</button>
    </div>
    <div v-for="source in sources" v-show="view === source.view" :key="source.view">
      <slot :name="source.view" />
    </div>
    <template v-if="view === 'map'">
      <template v-if="state === 'ready'">
        <div v-if="react" ref="container" class="map"></div>
        <!-- The HTML and the script are code blocks of these docs, not user input. -->
        <div v-else ref="container" class="map" v-html="html"></div>
      </template>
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
