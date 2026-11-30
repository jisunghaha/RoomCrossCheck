import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useRooms } from "../../../app/state/RoomContext.jsx";
import { Field } from "../../../shared/ui/UI.jsx";
import { addressMatches } from "../../../shared/lib/domain.js";

let postcodeScript;
function loadPostcode() {
  if (window.kakao?.Postcode || window.daum?.Postcode) return Promise.resolve();
  if (!postcodeScript) postcodeScript = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js";
    const timeout = setTimeout(() => { script.remove(); postcodeScript = null; reject(new Error("주소 검색 연결이 지연됩니다. 다시 시도하거나 지번을 직접 입력해 주세요.")); }, 15000);
    script.onload = () => { clearTimeout(timeout); resolve(); };
    script.onerror = () => { clearTimeout(timeout); postcodeScript = null; script.remove(); reject(new Error("주소 검색을 불러오지 못했습니다. 연결을 확인하거나 지번을 직접 입력해 주세요.")); };
    document.head.appendChild(script);
  });
  return postcodeScript;
}

/** 조회 결과에서 고른 건물·호실로 저장 전 미리보기용 공식 기록을 만든다. 저장할 때 서버가 같은 조회 결과로 다시 만든다. */
function previewRecord(result, building, unit, address) {
  return {
    source: "국토교통부 건축HUB 건축물대장", date: result.fetchedAt, buildingId: building.id, address: building.address,
    jibunAddress: building.jibunAddress, buildingName: building.name, dong: building.dong, ho: unit?.ho ?? null, use: building.use,
    approvedOn: building.approvedOn, aboveGroundFloors: building.aboveGroundFloors, undergroundFloors: building.undergroundFloors,
    scope: unit ? "호실" : "건물", area: unit?.area ?? null, areaType: "전용", floor: unit?.floor ?? null,
    addressMatch: addressMatches(address, building.address, building.jibunAddress),
    unitUse: unit?.use || null, unitUseDetail: unit?.useDetail || null, households: building.households, elevators: building.elevators,
    parking: building.parking, structure: building.structure || null, seismicDesign: building.seismicDesign ?? null,
  };
}

/**
 * 매물 등록·정보 수정 단계의 건축물대장 확인(SFR-006). 저장은 하지 않고 고른 결과를 상위 단계에 넘긴다.
 * @param {string} props.address 등록할 주소. 주소 검색어와 공식 주소 비교에 쓴다.
 * @param {Object} [props.current] 수정 중인 매물의 기존 공식 기록. 있으면 '그대로 두기'를 보여 준다.
 * @param {function(Object, Object)} props.onConfirm 조회 ID·건물·호실 선택과 미리보기 기록을 받는다.
 * @param {function()} props.onSkip 확인을 건너뛰고 미확인으로 저장한다.
 * @param {function()} [props.onKeep] 기존 공식 기록을 그대로 둔다.
 */
export default function OfficialLookup({ address: registeredAddress, current, onConfirm, onSkip, onKeep }) {
  const { dataMode, searchOfficial } = useRooms();
  const [query, setQuery] = useState({ legalCode: "", bun: "", ji: "0", landType: "0" });
  const [address, setAddress] = useState("");
  const [result, setResult] = useState(null);
  const [buildingId, setBuildingId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [ho, setHo] = useState(() => registeredAddress.match(/([0-9A-Za-z-]+호)/)?.[1] || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const picker = useRef(null);
  const requestBusy = useRef(false);
  if (dataMode !== "listing-api") return <section className="official-lookup" aria-label="건축물대장 확인">
    <p className="helper">건축물대장 확인은 서버 연결 모드에서 사용할 수 있어요.</p>
    <button type="button" className="primary" onClick={onSkip || onKeep}>확인 없이 다음으로</button>
  </section>;

  async function openAddress() {
    setError(""); setBusy(true); flushSync(() => setPickerOpen(true));
    try {
      await loadPostcode();
      const Postcode = window.kakao?.Postcode || window.daum?.Postcode;
      new Postcode({ width: "100%", height: "100%", oncomplete(data) {
        const jibun = data.jibunAddress;
        const lot = jibun?.match(/(?:^|\s)(산\s*)?(\d+)(?:-(\d+))?(?:번지)?$/);
        if (!lot || !/^\d{10}$/.test(data.bcode)) {
          setError("지번을 확정할 수 없는 주소입니다. 검색에서 지번주소를 선택하거나 직접 입력해 주세요.");
          return;
        }
        setQuery({ legalCode: data.bcode, bun: lot[2], ji: lot[3] || "0", landType: lot[1] ? "1" : "0" });
        setAddress(data.roadAddress || jibun); setResult(null); setBuildingId(""); setUnitId(""); setPickerOpen(false);
      } }).embed(picker.current, { q: registeredAddress.replace(/(?:,\s*)?\s+[0-9A-Za-z-]+(?:동|층|호)(?=\s|$)/g, "").trim() });
    } catch (e) { setError(e.message); setPickerOpen(false); }
    finally { setBusy(false); }
  }
  async function lookup(withUnit = false) {
    if (requestBusy.current) return;
    requestBusy.current = true; setBusy(true); setError(""); setResult(null); setUnitId("");
    if (!withUnit) setBuildingId("");
    try {
      const next = await searchOfficial({ ...query, ...(withUnit ? { buildingId, ho: ho.trim() } : {}) });
      setResult(next);
      if (next.buildings.length === 1) setBuildingId(next.buildings[0].id);
      if (next.units.length === 1) setUnitId(next.units[0].id);
    } catch (e) { setError(e.message || "공식 조회에 실패했습니다. 다시 시도해 주세요."); }
    finally { requestBusy.current = false; setBusy(false); }
  }
  function confirm(buildingOnly = false) {
    if (!result) return;
    const building = result.buildings.find(b => b.id === buildingId);
    const unit = buildingOnly ? null : result.units.find(u => u.id === unitId) || null;
    if (!building) return;
    onConfirm({ officialSearchId: result.searchId, officialBuildingId: building.id, officialUnitId: unit?.id || null },
      previewRecord(result, building, unit, registeredAddress));
  }
  const change = key => e => { setQuery(q => ({ ...q, [key]: e.target.value })); setAddress(""); setResult(null); setBuildingId(""); setUnitId(""); };
  return <section className="official-lookup" aria-label="건축물대장 확인">
    <h3>이 매물의 건물·호실이 맞나요?</h3>
    <p>등록 주소: <strong>{registeredAddress}</strong></p>
    <p className="helper">주소로 검색해 정확한 건물과 호실을 고르세요. 광고 값은 바꾸지 않고 공식 기록과 비교해 함께 저장합니다.</p>
    {current?.buildingId && onKeep && <div className="notice">
      현재 확인된 기록: <strong>{[current.buildingName, current.dong ? `${current.dong}동` : "", current.ho].filter(Boolean).join(" ")}</strong>
      <div className="official-actions"><button type="button" className="secondary" onClick={onKeep}>기존 확인 결과 그대로 두기</button></div>
    </div>}
    <fieldset disabled={busy} aria-busy={busy}>
      <button type="button" className="secondary" onClick={openAddress}>등록 주소로 검색</button>
      {pickerOpen && <div className="official-address-picker">
        <button type="button" className="text-button" onClick={() => setPickerOpen(false)}>주소 검색 닫기</button>
        <div ref={picker} style={{ height: 420 }} />
      </div>}
      {address && <p className="helper">선택한 조회 주소: {address}</p>}
      <details className="official-manual">
        <summary>지번으로 직접 조회하기</summary>
        <p className="helper">주소 검색을 사용할 수 없을 때 입력하세요. 도로명 건물번호가 아닌 지번입니다.</p>
        <div className="form-grid">
          <Field label="법정동코드 10자리"><input value={query.legalCode} onChange={change("legalCode")} inputMode="numeric" maxLength={10} placeholder="예: 1168010100" /></Field>
          <Field label="지번 본번"><input value={query.bun} onChange={change("bun")} inputMode="numeric" maxLength={4} placeholder="예: 737" /></Field>
          <Field label="지번 부번"><input value={query.ji} onChange={change("ji")} inputMode="numeric" maxLength={4} placeholder="없으면 0" /></Field>
          <Field label="토지 구분"><select value={query.landType} onChange={change("landType")}><option value="0">일반</option><option value="1">산</option></select></Field>
        </div>
      </details>
      <button type="button" className="primary" disabled={!/^\d{10}$/.test(query.legalCode) || !/^\d{1,4}$/.test(query.bun) || !/^\d{1,4}$/.test(query.ji)} onClick={() => lookup()}>건축물대장 조회</button>
      {result && <>
        <p role="status">{result.message}</p>
        {result.fetchedAt && <p className="helper">공식 자료 조회 시각: {new Date(result.fetchedAt).toLocaleString("ko-KR")}{result.cached && " · 최근 10분 이내 조회 자료 재사용"}</p>}
        {result.buildings.map(b => <label className="official-choice" key={b.id}>
          <input type="radio" name="official-building" checked={buildingId === b.id} onChange={() => { setBuildingId(b.id); setUnitId(""); }} />
          <span><strong>{b.name || "건물명 없음"} {b.dong}</strong><br />{b.address || b.jibunAddress}<br /><small>{b.jibunAddress} · {b.use || "용도 정보 없음"} · 지상 {b.aboveGroundFloors ?? "—"}층 / 지하 {b.undergroundFloors ?? "—"}층{b.approvedOn ? ` · 준공 ${b.approvedOn.slice(0, 4)}년` : ""}</small></span>
        </label>)}
        {buildingId && <>
          <Field label="비교할 호실"><input value={ho} maxLength={40} onChange={e => { setHo(e.target.value); setUnitId(""); setResult(r => r ? { ...r, units: [] } : r); }} placeholder="예: 301호" /></Field>
          <button type="button" className="secondary" disabled={!ho.trim()} onClick={() => lookup(true)}>선택한 건물의 호실 조회</button>
          {result.units.map(u => <label className="official-choice" key={u.id}>
            <input type="radio" name="official-unit" checked={unitId === u.id} onChange={() => setUnitId(u.id)} />
            <span>{u.dong ? `${u.dong}동 ` : ""}{u.ho} · 전용 {u.area ?? "미상"}㎡ · {u.floor ?? "미상"}층{u.use ? ` · ${u.use}` : ""}<br /><small>{u.reason}</small></span>
          </label>)}
          <div className="official-actions">
            {unitId && <button type="button" className="primary" onClick={() => confirm()}>이 호실로 확인</button>}
            <button type="button" className="secondary" onClick={() => confirm(true)}>건물 정보만 확인 · 호실 비교 제외</button>
          </div>
        </>}
      </>}
    </fieldset>
    {busy && <p role="status">공식 정보를 처리하고 있어요… 일시적 오류는 최대 3회 자동 재시도합니다.</p>}
    {error && <p role="alert" className="form-error">{error}</p>}
    <p className="helper">보증금·월세·관리비는 건축물대장으로 확인할 수 없습니다. 호실 자료가 없는 건물은 면적·층수를 비교하지 않습니다.</p>
    {onSkip && <div className="official-actions">
      <button type="button" className="text-button" disabled={busy} onClick={onSkip}>건축물대장 확인 건너뛰기 · 미확인 매물로 저장</button>
    </div>}
  </section>;
}
