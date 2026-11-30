/**
 * jsdom has no layout. Copied from test/setup.ts (the benchmarks don't import from test/): give
 * elements a size so the virtualized body renders rows, and stub what the grid calls.
 */
export {};

if (typeof window !== "undefined") {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;

  const size = { width: 1200, height: 600 };
  Element.prototype.getBoundingClientRect = function () {
    return { x: 0, y: 0, top: 0, left: 0, right: size.width, bottom: size.height, ...size, toJSON() {} } as DOMRect;
  };
  for (const [prop, value] of [
    ["offsetHeight", size.height],
    ["offsetWidth", size.width],
    ["clientHeight", size.height],
    ["clientWidth", size.width],
  ] as const) {
    Object.defineProperty(HTMLElement.prototype, prop, { configurable: true, get: () => value });
  }
  window.HTMLElement.prototype.scrollTo ??= function () {};
  window.HTMLElement.prototype.scrollIntoView ??= function () {};
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}
