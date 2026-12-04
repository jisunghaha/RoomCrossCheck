/**
 * 로그인 세션으로 매물 좌표와 브라우저용 지도 설정을 조회한다. 브라우저 저장소에 보관하지 않는다.
 * @param {string} listingId 서버에 저장된 매물 번호
 * @param {Object} [options] 취소 신호·테스트 요청 함수·제한 시간
 * @return {Promise<Object>} 검증한 location과 config
 */
export async function fetchBuildingMap(listingId, { signal, fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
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
          404: "매물 또는 공식 주소의 좌표를 찾지 못했습니다.",
          409: "정보 수정에서 건축물대장 공식 주소를 먼저 확인해 주세요.",
          502: "VWorld 조회에 실패했습니다. 인증키·서비스 URL 설정과 주소를 확인해 주세요.",
          503: "VWorld 설정 또는 조회 한도를 확인한 뒤 다시 시도해 주세요.",
          504: "VWorld 응답 시간이 초과되었습니다. 다시 시도해 주세요.",
        };
        throw new Error(messages[response.status] || "3D 지도 정보를 불러오지 못했습니다.");
      }
      return response.json();
    };
    const [location, config] = await Promise.all([request("location"), request("map-config")]);
    if (location?.listingId !== listingId || location.crs !== "EPSG:4326"
        || !Number.isFinite(location.longitude) || Math.abs(location.longitude) > 180
        || !Number.isFinite(location.latitude) || Math.abs(location.latitude) > 90
        || typeof location.address !== "string" || !location.address.trim()
        || typeof config?.apiKey !== "string" || !config.apiKey.trim()) {
      throw new Error("지도 좌표 또는 설정 응답을 확인하지 못했습니다.");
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
