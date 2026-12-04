import { expect, test, vi } from "vitest";
import { fetchBuildingMap } from "../src/features/spatial/api.js";
import { createMapDocument } from "../src/features/spatial/mapDocument.js";
import { JSDOM } from "jsdom";

const location = { listingId: "listing-1", address: "공식 주소", longitude: 128.99, latitude: 35.19, crs: "EPSG:4326" };
const config = { apiKey: "test-map-key", domain: "http://example.test" };
const response = (value, status = 200) => ({ ok: status < 400, status, json: async () => value });
const fetchFor = (point = location, settings = config) => vi.fn(async url => response(url.endsWith("/location") ? point : settings));

test("loads same-origin coordinates and runtime map settings with session cookies and no cache", async () => {
  const fetchImpl = fetchFor();
  expect(await fetchBuildingMap("listing-1", { fetchImpl })).toEqual({ location, config });
  expect(fetchImpl.mock.calls.map(([url]) => url)).toEqual(["/api/listings/listing-1/location", "/api/listings/listing-1/map-config"]);
  for (const [, options] of fetchImpl.mock.calls) {
    expect(options.credentials).toBe("include");
    expect(options.cache).toBe("no-store");
  }
  expect(localStorage.length).toBe(0);
});

test("rejects wrong listing, wrong CRS, missing or invalid coordinates and map settings", async () => {
  for (const point of [{ ...location, listingId: "another" }, { ...location, crs: "EPSG:3857" },
    { ...location, longitude: "128" }, { ...location, latitude: null }, { ...location, longitude: Infinity }, { ...location, latitude: 91 }]) {
    await expect(fetchBuildingMap("listing-1", { fetchImpl: fetchFor(point) })).rejects.toThrow("좌표 또는 설정");
  }
  for (const domain of ["javascript:alert(1)", "http://example.test/#rooms", "http://user:password@example.test", "http://example.test/path"]) {
    await expect(fetchBuildingMap("listing-1", { fetchImpl: fetchFor(location, { ...config, domain }) })).rejects.toThrow("서비스 URL");
  }
  await expect(fetchBuildingMap("listing-1", { fetchImpl: fetchFor(location, { ...config, apiKey: "" }) })).rejects.toThrow("설정 응답");
});

test("errors use safe messages rather than server error bodies", async () => {
  for (const [status, message] of [[401, "로그인"], [409, "공식 주소"], [502, "VWorld"], [503, "설정"], [504, "시간"]]) {
    await expect(fetchBuildingMap("listing-1", { fetchImpl: async () => response({ message: "secret-key" }, status) })).rejects.toThrow(message);
  }
  await expect(fetchBuildingMap("listing-1", { fetchImpl: async () => { throw new TypeError("secret-key"); } })).rejects.toThrow("연결하지 못했습니다");
});

test("closing aborts both API requests and removes the external abort listener", async () => {
  const controller = new AbortController();
  const fetchImpl = vi.fn((url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("cancel", "AbortError")), { once: true });
  }));
  const pending = fetchBuildingMap("listing-1", { signal: controller.signal, fetchImpl });
  controller.abort();
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  expect(fetchImpl).toHaveBeenCalledTimes(2);
  expect(fetchImpl.mock.calls.every(([, options]) => options.signal.aborted)).toBe(true);
});

test("request timeout is distinguished from a user cancellation", async () => {
  vi.useFakeTimers();
  try {
    const pending = fetchBuildingMap("listing-1", { timeoutMs: 20, fetchImpl: (url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(new DOMException("cancel", "AbortError")), { once: true });
    }) });
    const result = expect(pending).rejects.toThrow("조회 시간이 초과");
    await vi.advanceTimersByTimeAsync(25);
    await result;
  } finally { vi.useRealTimers(); }
});

test("frame uses only the official SDK, preserves attribution and safely serializes runtime values", () => {
  const html = createMapDocument({ location, config: { ...config, apiKey: '</script><script>alert(1)</script>' } }, "</script><img src=x>", "http://localhost");
  expect(html).toContain("https://map.vworld.kr/js/webglMapInit.js.do?");
  expect(html).toContain("version=3.0");
  expect(html).toContain("logo:true");
  expect(html).toContain("facility_build");
  expect(html).not.toContain("</script><script>alert(1)");
  expect(html).not.toContain("</script><img src=x>");
  expect(html).not.toContain("공식 주소");
  expect(html).toContain('"longitude":128.99');
  expect(html).toContain('"latitude":35.19');
});

test("SDK initialization finishes its default layer setup before our camera and building layer are applied", async () => {
  const messages = vi.fn(), show = vi.fn(), cancelFlight = vi.fn(), lookAt = vi.fn();
  let layersReady = false;
  const html = createMapDocument({ location, config }, "test-channel", "http://localhost");
  const dom = new JSDOM(html, { url: "http://localhost", runScripts: "dangerously", beforeParse(window) {
    window.postMessage = messages;
    window.vw = {
      Map: class {
        setOption() {}
        start() { window.vw.ws3dInitCallBack(); layersReady = true; }
        getLayerElement() { return layersReady ? { show, hide: vi.fn() } : null; }
      },
      CameraPosition: class {}, CoordZ: class {}, Direction: class {},
    };
    window.ws3d = { viewer: { entities: { add: vi.fn() }, canvas: window.document.createElement("canvas"),
      camera: { cancelFlight, lookAt, lookAtTransform: vi.fn() } } };
    window.Cesium = { Cartesian3: { fromDegrees: (x, y) => ({ x, y }) }, Cartesian2: class {},
      HeadingPitchRange: class {}, Color: { fromCssColorString: () => ({}), WHITE: {}, BLACK: {} },
      Matrix4: { IDENTITY: {} }, HeightReference: { CLAMP_TO_GROUND: 1 }, LabelStyle: { FILL_AND_OUTLINE: 1 } };
  } });
  try {
    await vi.waitFor(() => expect(messages).toHaveBeenCalledWith({ type: "vworld-ready", channel: "test-channel" }, "http://localhost"));
    expect(show).toHaveBeenCalledOnce();
    expect(cancelFlight).toHaveBeenCalledOnce();
    expect(lookAt.mock.calls[0][0]).toEqual({ x: location.longitude, y: location.latitude });
  } finally { dom.window.close(); }
});
