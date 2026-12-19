// jsdom has no ResizeObserver, which Leaflet 2 needs. Tests never resize, so
// a no-op stand-in is enough.
if (typeof window !== "undefined" && !("ResizeObserver" in window)) {
  class NoopResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  Object.defineProperty(window, "ResizeObserver", {
    value: NoopResizeObserver,
    configurable: true,
  });
  Object.defineProperty(globalThis, "ResizeObserver", {
    value: NoopResizeObserver,
    configurable: true,
  });
}
