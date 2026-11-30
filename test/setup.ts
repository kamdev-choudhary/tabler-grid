export {};

// jsdom has no layout: give elements a size so the virtualized body renders rows.
if (typeof window !== "undefined") {
  const { cleanup } = await import("@testing-library/react");
  const { afterEach } = await import("vitest");
  afterEach(() => cleanup());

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
