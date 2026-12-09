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
  expect(html).not.toContain("facility_build_all");
  expect(html).not.toContain("</script><script>alert(1)");
  expect(html).not.toContain("</script><img src=x>");
  expect(html).not.toContain("공식 주소");
  expect(html).toContain('"longitude":128.99');
  expect(html).toContain('"latitude":35.19');
});

test("SDK initialization finishes its default layer setup before our camera and building layer are applied", async () => {
  const messages = vi.fn(), changeLayer = vi.fn(), cancelFlight = vi.fn(), lookAt = vi.fn(), requestRender = vi.fn();
  const surface = { x: 1, y: 2, height: 100 };
  const ground = { x: 3, y: 4, height: 50 };
  const pickPosition = vi.fn(() => surface), pickGround = vi.fn(() => ground);
  const camera = { cancelFlight, lookAt, lookAtTransform: vi.fn(), getPickRay: vi.fn(() => ({})), heading: 0, pitch: -Math.PI / 4, positionWC: {} };
  let layersReady = false;
  let terrainHeight = 75;
  const html = createMapDocument({ location, config }, "test-channel", "http://localhost");
  const dom = new JSDOM(html, { url: "http://localhost", runScripts: "dangerously", pretendToBeVisual: true, beforeParse(window) {
    window.Date.now = () => Date.parse("2026-12-03T15:30:00Z");
    window.postMessage = messages;
    window.vw = {
      Map: class {
        setOption() {}
        start() { window.vw.ws3dInitCallBack(); layersReady = true; }
        getLayerElement() { return { show: changeLayer, hide: changeLayer }; }
      },
      CameraPosition: class {}, CoordZ: class {}, Direction: class {},
    };
    window.ws3d = { viewer: { clock: {}, entities: { add: vi.fn() }, canvas: window.document.createElement("canvas"),
      camera, scene: { requestRender, pickPositionSupported: true, pickPosition, globe: { getHeight: () => terrainHeight, pick: pickGround } } } };
    Object.defineProperties(window.ws3d.viewer.canvas, { clientWidth: { value: 800 }, clientHeight: { value: 600 } });
    window.Cesium = { JulianDate: { fromIso8601: value => new Date(value) }, SunLight: class {}, ShadowMode: { ENABLED: 1 }, Cartographic: { fromDegrees: (x, y) => ({ x, y }) }, Cartesian3: { fromDegrees: (x, y, height) => ({ x, y, height }), distance: () => 425 }, Cartesian2: class { constructor(x, y) { Object.assign(this, { x, y }); } },
      HeadingPitchRange: class { constructor(heading, pitch, range) { Object.assign(this, { heading, pitch, range }); } }, Color: { fromCssColorString: () => ({}), WHITE: {}, BLACK: {} },
      Matrix4: { IDENTITY: {} }, HeightReference: { CLAMP_TO_GROUND: 1 }, LabelStyle: { FILL_AND_OUTLINE: 1 } };
  } });
  try {
    await vi.waitFor(() => expect(messages).toHaveBeenCalledWith({ type: "vworld-ready", channel: "test-channel" }, "http://localhost"));
    expect(layersReady).toBe(true);
    expect(changeLayer).not.toHaveBeenCalled();
    const viewer = dom.window.ws3d.viewer;
    expect(viewer.clock.shouldAnimate).toBe(false);
    expect(viewer.clock.currentTime.toISOString()).toBe("2026-12-04T00:00:00.000Z");
    expect(viewer.scene.light).toBeInstanceOf(dom.window.Cesium.SunLight);
    expect(viewer.scene.globe.enableLighting).toBe(true);
    expect(viewer.terrainShadows).toBe(dom.window.Cesium.ShadowMode.ENABLED);
    expect(viewer.shadows).toBe(true);
    expect(dom.window.document.querySelector("time").dateTime).toBe("2026-12-04T09:00:00+09:00");
    expect(cancelFlight).toHaveBeenCalledOnce();
    expect(lookAt.mock.calls[0][0]).toEqual({ x: location.longitude, y: location.latitude, height: 75 });
    const click = id => dom.window.document.getElementById(id).click();
    click("rotate-left");
    expect(pickPosition).toHaveBeenLastCalledWith(expect.objectContaining({ x: 400, y: 300 }));
    expect(lookAt.mock.lastCall[0]).toBe(surface);
    expect(lookAt.mock.lastCall[1]).toMatchObject({ heading: -Math.PI / 12, range: 425 });
    click("rotate-right");
    expect(lookAt.mock.lastCall[1].heading).toBeCloseTo(Math.PI / 12);
    click("view-above");
    expect(lookAt.mock.lastCall[1].pitch).toBeCloseTo(-55 * Math.PI / 180);
    click("view-side");
    expect(lookAt.mock.lastCall[1].pitch).toBeCloseTo(-35 * Math.PI / 180);
    camera.pitch = -84 * Math.PI / 180;
    click("view-above");
    expect(lookAt.mock.lastCall[1].pitch).toBeCloseTo(-85 * Math.PI / 180);
    camera.pitch = -11 * Math.PI / 180;
    click("view-side");
    expect(lookAt.mock.lastCall[1].pitch).toBeCloseTo(-10 * Math.PI / 180);
    expect(requestRender).toHaveBeenCalledTimes(8);
    pickPosition.mockReturnValue(undefined);
    click("rotate-left");
    expect(lookAt.mock.lastCall[0]).toBe(ground);
    pickGround.mockReturnValue(undefined);
    const movesBeforeSky = lookAt.mock.calls.length;
    click("rotate-left");
    expect(lookAt).toHaveBeenCalledTimes(movesBeforeSky);
    click("home");
    expect(lookAt.mock.lastCall[1]).toMatchObject({ heading: 0, pitch: -Math.PI / 4, range: 850 });
    terrainHeight = undefined;
    click("home");
    expect(lookAt.mock.lastCall[0].height).toBe(0);
    const rendersBeforeToggle = requestRender.mock.calls.length;
    click("show-shadows");
    expect(viewer.shadows).toBe(false);
    click("show-shadows");
    expect(viewer.shadows).toBe(true);
    expect(requestRender).toHaveBeenCalledTimes(rendersBeforeToggle + 2);
    const dateInput = dom.window.document.getElementById("sunlight-date");
    const hourInput = dom.window.document.getElementById("sunlight-hour");
    const changeDate = value => { dateInput.value = value; dateInput.dispatchEvent(new dom.window.Event("change")); };
    changeDate("2026-06-21");
    expect(viewer.clock.currentTime.toISOString()).toBe("2026-06-21T00:00:00.000Z");
    const rendersBeforeDrag = requestRender.mock.calls.length;
    for (const minutes of [600, 720, 930]) {
      hourInput.value = String(minutes);
      hourInput.dispatchEvent(new dom.window.Event("input"));
    }
    await vi.waitFor(() => expect(viewer.clock.currentTime.toISOString()).toBe("2026-06-21T06:30:00.000Z"));
    expect(requestRender).toHaveBeenCalledTimes(rendersBeforeDrag + 1);
    expect(hourInput.getAttribute("aria-valuetext")).toBe("15:30 한국 시간");
    expect(dom.window.document.querySelector("time").textContent).toBe("15:30 (한국 시간)");
    hourInput.value = "0";
    changeDate("2026-12-21");
    expect(viewer.clock.currentTime.toISOString()).toBe("2026-12-20T15:00:00.000Z");
    hourInput.value = "1435";
    changeDate("2026-12-21");
    expect(viewer.clock.currentTime.toISOString()).toBe("2026-12-21T14:55:00.000Z");
    const validTime = viewer.clock.currentTime;
    changeDate("");
    expect(viewer.clock.currentTime).toBe(validTime);
    expect(messages).not.toHaveBeenCalledWith(expect.objectContaining({ type: "vworld-error" }), expect.anything());
  } finally { dom.window.close(); }
});
