/* ============================================================
   tools/_headless.mjs — the minimum browser surface the game
   modules touch, so they can be imported and exercised in plain
   Node (no browser, no WebGL) by the validation tools.
   ============================================================ */

function ctx2d(canvas) {
  const grad = { addColorStop() {} };
  const base = {
    canvas: canvas,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    createConicGradient: () => grad,
    createPattern: () => null,
    measureText: (t) => ({ width: String(t).length * 9, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w | 0) * (h | 0) * 4)), width: w | 0, height: h | 0 }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w | 0) * (h | 0) * 4)), width: w | 0, height: h | 0 }),
    putImageData() {},
    getLineDash: () => [],
    setLineDash() {},
    save() {}, restore() {},
  };
  return new Proxy(base, {
    get(t, k) {
      if (k in t) return t[k];
      if (typeof k === 'symbol') return undefined;
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; },
    has() { return true; },
  });
}

export function canvas(w, h) {
  const c = {
    width: w || 300, height: h || 150,
    style: {}, nodeName: 'CANVAS',
    clientWidth: w || 300, clientHeight: h || 150,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: w || 300, height: h || 150, right: w || 300, bottom: h || 150 }),
    addEventListener() {}, removeEventListener() {},
    setAttribute() {}, getAttribute: () => null,
    toDataURL: () => 'data:,',
    getContext: () => ctx2d(c),
  };
  return c;
}

const store = {
  _d: {},
  getItem(k) { return Object.prototype.hasOwnProperty.call(this._d, k) ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; },
};

function defGlobal(name, value) {
  try { Object.defineProperty(globalThis, name, { value: value, writable: true, configurable: true }); }
  catch (e) { /* Node exposes some globals as getter-only */ }
}

export function install() {
  const win = {
    devicePixelRatio: 1,
    innerWidth: 1280, innerHeight: 720,
    addEventListener() {}, removeEventListener() {},
    requestAnimationFrame: (fn) => setTimeout(() => fn(Date.now()), 0),
    matchMedia: () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }),
    localStorage: store,
    navigator: { userAgent: 'node', xr: undefined, getGamepads: () => [] },
    performance: { now: () => Date.now() },
    location: { href: 'http://localhost/', reload() {} },
    AudioContext: undefined, webkitAudioContext: undefined,
  };
  defGlobal('window', win);
  defGlobal('navigator', win.navigator);
  defGlobal('performance', win.performance);
  defGlobal('document', {
    readyState: 'complete',
    createElement: (t) => (t === 'canvas' ? canvas(1, 1) : { style: {}, addEventListener() {}, appendChild() {} }),
    createElementNS: (n, t) => (t === 'canvas' ? canvas(1, 1) : { style: {}, addEventListener() {} }),
    getElementById: () => null,
    addEventListener() {}, removeEventListener() {},
    body: { classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, style: {} },
    documentElement: { style: {} },
  });
  defGlobal('self', win);
  defGlobal('localStorage', store);
  defGlobal('requestAnimationFrame', win.requestAnimationFrame);
  defGlobal('matchMedia', win.matchMedia);
  defGlobal('HTMLCanvasElement', function HTMLCanvasElement() {});
  defGlobal('Image', function Image() { this.addEventListener = () => {}; });
  defGlobal('OffscreenCanvas', function OffscreenCanvas(w, h) { return canvas(w, h); });
}

/** An object whose every property reads back as a no-op function. */
export function stubObject(extra) {
  const noop = () => {};
  return new Proxy(Object.assign({}, extra), {
    get(t, k) {
      if (k in t) return t[k];
      if (typeof k === 'symbol') return undefined;
      return noop;
    },
    set(t, k, v) { t[k] = v; return true; },
    has() { return true; },
  });
}
