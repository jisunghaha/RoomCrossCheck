let callbackSequence = 0;

/**
 * VWorld 주소 API로 공식 주소를 WGS84 좌표로 바꾼다.
 * VWorld는 해외 서버 접속을 차단하고 CORS를 허용하지 않으므로, 국내 사용자 브라우저에서 JSONP로 조회한다.
 * 3D 지도 SDK도 같은 VWorld 스크립트로 불러오므로 신뢰 범위는 늘어나지 않는다.
 * @param {{address: string, addressType: string}} target 서버가 준 공식 주소와 유형(road·parcel)
 * @param {{apiKey: string, domain: string}} config 브라우저용 지도 설정
 * @param {Object} [options] 취소 신호와 테스트용 문서
 * @return {Promise<{longitude: number, latitude: number}>}
 */
export function geocodeInBrowser({ address, addressType }, config, { signal, documentImpl = document } = {}) {
  return new Promise((resolve, reject) => {
    const name = `__roomVworldGeocode${Date.now().toString(36)}${(callbackSequence++).toString(36)}`;
    const script = documentImpl.createElement("script");
    const finish = () => {
      // 늦게 도착한 응답이 정의되지 않은 함수를 호출하지 않도록 빈 함수로 남긴다.
      window[name] = () => {};
      script.remove();
      signal?.removeEventListener("abort", abort);
    };
    const fail = error => { finish(); reject(error); };
    const abort = () => fail(new DOMException("지도 조회 취소", "AbortError"));
    if (signal?.aborted) { abort(); return; }
    signal?.addEventListener("abort", abort, { once: true });
    window[name] = body => {
      finish();
      const result = body?.response;
      if (result?.status === "NOT_FOUND") { reject(new Error("공식 주소에 해당하는 좌표를 찾지 못했습니다.")); return; }
      const longitude = Number(result?.result?.point?.x);
      const latitude = Number(result?.result?.point?.y);
      if (result?.status !== "OK" || !Number.isFinite(longitude) || Math.abs(longitude) > 180
          || !Number.isFinite(latitude) || Math.abs(latitude) > 90) {
        reject(new Error("VWorld 좌표 조회에 실패했습니다. 인증키·서비스 URL 설정과 주소를 확인해 주세요."));
        return;
      }
      resolve({ longitude, latitude });
    };
    script.onerror = () => fail(new Error("VWorld 좌표 조회에 연결하지 못했습니다. 연결 상태를 확인해 주세요."));
    const url = new URL("https://api.vworld.kr/req/address");
    url.search = new URLSearchParams({ service: "address", request: "getcoord", version: "2.0", crs: "EPSG:4326",
      format: "json", type: addressType, address, key: config.apiKey, domain: config.domain, callback: name });
    script.src = url.href;
    documentImpl.head.appendChild(script);
  });
}

/**
 * 로그인 세션으로 공식 주소와 브라우저용 지도 설정을 받고, 좌표는 브라우저에서 VWorld로 조회한다.
 * 브라우저 저장소에 보관하지 않는다.
 * @param {string} listingId 서버에 저장된 매물 번호
 * @param {Object} [options] 취소 신호·테스트 요청 함수·좌표 조회 함수·제한 시간
 * @return {Promise<Object>} 검증한 location과 config
 */
export async function fetchBuildingMap(listingId, { signal, fetchImpl = globalThis.fetch, geocode = geocodeInBrowser, timeoutMs = 15000 } = {}) {
  if (typeof listingId !== "string" || !listingId.trim()) throw new Error("매물 번호를 확인해 주세요.");
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  if (signal?.aborted) controller.abort();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  try {
    const request = async suffix => {
      const response = await fetchImpl(`/api/listings/${encodeURIComponent(listingId)}/${suffix}`, {
        credentials: "include", cache: "no-store", signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        const messages = {
          401: "로그인 후 3D 지도를 이용해 주세요.", 403: "이 매물을 조회할 권한이 없습니다.",
          404: "매물을 찾지 못했습니다.",
          409: "정보 수정에서 건축물대장 공식 주소를 먼저 확인해 주세요.",
          503: "VWorld 지도 설정을 확인한 뒤 다시 시도해 주세요.",
        };
        throw new Error(messages[response.status] || "3D 지도 정보를 불러오지 못했습니다.");
      }
      return response.json();
    };
    const [target, config] = await Promise.all([request("map-address"), request("map-config")]);
    if (target?.listingId !== listingId || !["road", "parcel"].includes(target.addressType)
        || typeof target.address !== "string" || !target.address.trim()
        || typeof config?.apiKey !== "string" || !config.apiKey.trim()) {
      throw new Error("지도 주소 또는 설정 응답을 확인하지 못했습니다.");
    }
    let domain;
    try { domain = new URL(config.domain); } catch { throw new Error("VWorld에 등록한 서비스 URL을 확인해 주세요."); }
    if (!["http:", "https:"].includes(domain.protocol) || domain.username || domain.password
        || domain.search || domain.hash || domain.pathname !== "/") {
      throw new Error("VWorld에 등록한 서비스 URL을 확인해 주세요.");
    }
    if (window.location.protocol === "https:" && domain.protocol !== "https:") {
      throw new Error("HTTPS 사이트에서는 VWorld에 HTTPS 주소를 등록하고 지도 설정도 변경해 주세요.");
    }
    const point = await geocode(target, config, { signal: controller.signal });
    const location = { listingId, buildingId: target.buildingId, address: target.address.trim(),
      addressType: target.addressType, longitude: point.longitude, latitude: point.latitude, crs: "EPSG:4326" };
    return { location, config };
  } catch (error) {
    controller.abort();
    if (timedOut) throw new Error("3D 지도 정보 조회 시간이 초과되었습니다. 다시 시도해 주세요.");
    if (signal?.aborted) throw new DOMException("지도 조회 취소", "AbortError");
    if (error instanceof SyntaxError) throw new Error("지도 서버의 응답 형식을 확인하지 못했습니다.");
    if (error instanceof TypeError) throw new Error("지도 서버에 연결하지 못했습니다. 연결 상태를 확인해 주세요.");
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
