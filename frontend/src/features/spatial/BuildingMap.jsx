import { useEffect, useRef, useState } from "react";
import { fetchBuildingMap } from "./api.js";
import { createMapDocument } from "./mapDocument.js";
import "./spatial.css";

/** 버튼을 누른 경우만 공식 주소의 3D 지도를 로딩한다. 닫기·매물 변경 시 요청과 프레임을 정리한다. */
export default function BuildingMap({ room, dataMode }) {
  const [opened, setOpened] = useState(false);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState({ phase: "idle" });
  const frame = useRef(null);
  const serverMode = dataMode === "listing-api";
  const confirmed = Boolean(room.official?.buildingId);

  useEffect(() => {
    if (!opened || !serverMode || !confirmed) return;
    const controller = new AbortController();
    // 현재 배포 주소가 HTTP이므로 보안 컨텍스트에서만 제공되는 randomUUID 대신 사용한다.
    const channel = Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16)).join("-");
    let active = true;
    let deadline;
    setState({ phase: "locating" });
    const listen = event => {
      if (!active || event.source !== frame.current?.contentWindow || event.origin !== window.location.origin
          || event.data?.channel !== channel) return;
      if (event.data.type === "vworld-ready") {
        clearTimeout(deadline);
        setState(current => ({ ...current, phase: "ready" }));
      } else if (event.data.type === "vworld-error") {
        clearTimeout(deadline);
        setState({ phase: "error", error: "3D 지도를 불러오지 못했습니다. 등록 URL·네트워크·브라우저 WebGL 지원을 확인해 주세요." });
      }
    };
    window.addEventListener("message", listen);
    fetchBuildingMap(room.id, { signal: controller.signal }).then(data => {
      if (!active) return;
      setState({ phase: "loading", location: data.location, document: createMapDocument(data, channel, window.location.origin) });
      deadline = setTimeout(() => {
        if (active) setState({ phase: "error", error: "3D 지도 로딩 시간이 초과되었습니다. 다시 시도해 주세요." });
      }, 35000);
    }).catch(error => {
      if (active && error.name !== "AbortError") setState({ phase: "error", error: error.message });
    });
    return () => { active = false; controller.abort(); clearTimeout(deadline); window.removeEventListener("message", listen); };
  }, [opened, revision, room.id, serverMode, confirmed]);

  function close() { setOpened(false); setState({ phase: "idle" }); }
  return <section className="building-map" aria-label="대상 및 주변 건물 3D 조회">
    <div className="building-map-heading">
      <div><h3>대상 및 주변 건물 3D 조회</h3><p className="helper">공식 주소의 위치와 주변 건물 배치를 확인하세요.</p></div>
      {opened ? <button type="button" className="secondary" onClick={close}>3D 지도 닫기</button>
        : <button type="button" className="primary" disabled={!serverMode || !confirmed} onClick={() => setOpened(true)}>3D로 보기</button>}
    </div>
    {!serverMode && <p className="helper">3D 지도는 서버에 저장한 매물에서 사용할 수 있어요.</p>}
    {serverMode && !confirmed && <p className="helper">건축물대장 공식 주소를 확인한 뒤 이용할 수 있어요.</p>}
    {opened && <>
      {state.phase === "locating" && <p role="status">공식 주소의 위치를 찾고 있어요…</p>}
      {state.phase === "loading" && <p role="status">3D 지도를 불러오고 있어요…</p>}
      {state.phase === "error" && <div className="building-map-error"><p role="alert">{state.error}</p>
        <button type="button" className="secondary" onClick={() => setRevision(value => value + 1)}>3D 지도 다시 불러오기</button></div>}
      {state.document && <iframe ref={frame} title="대상 및 주변 건물 3D 지도" className="building-map-frame"
        srcDoc={state.document} sandbox="allow-scripts allow-same-origin" allow="fullscreen" />}
      {state.location && <p className="building-map-address">선택한 공식 주소: {state.location.address}</p>}
      <p className="helper">마우스 드래그·휠과 지도 조작 도구로 회전·확대·축소할 수 있어요. 표시점은 주소 대표 위치이며 특정 동·호실을 식별한 결과가 아니에요. 지역에 따라 3D 건물 자료가 없거나 실제 모습과 다를 수 있어요.</p>
    </>}
  </section>;
}
