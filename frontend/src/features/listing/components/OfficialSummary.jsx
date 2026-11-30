import { audit, buildingAge, formatApprovedOn, safetyCheck, verdict } from "../../../shared/lib/domain.js";

const count = (value, unit) => (value == null ? "자료 없음" : `${value}${unit}`);
const TONE = {
  danger: { icon: "!", label: "허위 의심" }, warning: { icon: "!", label: "확인 필요" },
  weak: { icon: "?", label: "검증 정보 부족" }, ok: { icon: "✓", label: "공식 확인" }, none: { icon: "–", label: "미확인" },
};

/**
 * 광고(등록 정보)와 건축물대장 공식 기록의 대조 결과를 보여 준다. 조회·저장 기능은 없다(SFR-007).
 * <p>판정 표에는 실제로 비교한 항목만 두고, 광고에 없어 비교하지 못한 항목은 한 줄로 모은다.
 * 호실 용도는 광고 대조와 별개의 안전 확인으로 따로 보여 준다.
 * @param {Object} props.room 매물 값과 official(공식 기록 또는 저장 전 미리보기)
 * @param {boolean} [props.preview] 저장 전 미리보기면 true. 주소 일치는 저장할 때 서버가 다시 판정한다.
 * @param {string} [props.missingHint] 미확인일 때 덧붙일 안내
 */
export default function OfficialSummary({ room: r, preview = false, missingHint }) {
  const o = r.official;
  const result = verdict(r);
  const tone = TONE[result.tone];
  const heading = <div className={`verdict verdict-${result.tone}`}>
    <span className="verdict-icon" aria-hidden="true">{tone.icon}</span>
    <div>
      <small>건축물대장 대조 · {tone.label}</small>
      <strong>{result.title}</strong>
      <p>{result.subtitle}</p>
    </div>
  </div>;
  if (result.tone === "none") {
    return <section className="official-summary" aria-label="건축물대장 대조 결과">
      {heading}
      {missingHint && <p className="helper">{missingHint}</p>}
    </section>;
  }
  const a = audit(r);
  const compared = a.rows.filter((x) => x.comparable);
  const safety = safetyCheck(r);
  const age = buildingAge(o.approvedOn);
  const facts = [
    ["공식 대상", [o.buildingName, o.dong ? `${o.dong}동` : "", o.ho].filter(Boolean).join(" ") || "건물명 없음"],
    ["도로명주소", o.address || "자료 없음"],
    ["지번주소", o.jibunAddress || "자료 없음"],
    ["건물 용도", o.use || "자료 없음"],
    ["준공", o.approvedOn ? `${formatApprovedOn(o.approvedOn)}${age == null ? "" : ` · ${age}년 된 건물`}` : "자료 없음"],
    ["층수", `지상 ${o.aboveGroundFloors ?? "—"}층 / 지하 ${o.undergroundFloors ?? "—"}층`],
    ["세대수", count(o.households, "세대")],
    ["승강기", o.elevators == null ? "자료 없음" : o.elevators > 0 ? `${o.elevators}대` : "없음"],
    ["주차", count(o.parking, "대")],
    ["구조", o.structure || "자료 없음"],
    ["내진설계", o.seismicDesign == null ? "자료 없음" : o.seismicDesign ? "적용" : "미적용"],
  ];
  return <section className="official-summary" aria-label="건축물대장 대조 결과">
    {heading}
    <p className="helper">{o.source || "공식 기록"} · {preview ? "저장하면 이 조회 결과로 기록돼요" : o.date ? `조회 ${new Date(o.date).toLocaleString("ko-KR")}` : "가상 예시"}</p>
    {compared.length > 0 && <div className="verdict-table" role="table" aria-label="광고와 대장 비교">
      <div className="verdict-row head" role="row">
        <span role="columnheader">항목</span><span role="columnheader">광고</span><span role="columnheader">건축물대장</span><span role="columnheader">판정</span>
      </div>
      {compared.map((x) => <div className={`verdict-row ${x.match ? "" : `differ ${x.severity}`}`} role="row" key={x.label}>
        <strong role="cell">{x.label}</strong>
        <span role="cell">{x.ad}</span>
        <span role="cell">{x.official}</span>
        <span role="cell"><span className={`badge ${x.match ? "good" : x.severity === "high" ? "danger" : "warn"}`}>{x.match ? "일치" : "광고와 다름"}</span></span>
        {!x.match && <small role="cell">{x.reason}</small>}
      </div>)}
    </div>}
    {a.missing.length > 0 && <p className="verdict-missing">
      <span>광고에 없던 정보</span> {a.missing.map((m) => m.label).join(" · ")}
      <small>대장 기록: {a.missing.map((m) => m.official).join(" · ")}</small>
    </p>}
    {safety && <p className={`verdict-safety ${safety.warn ? "warn" : "ok"}`} role={safety.warn ? "alert" : undefined}>
      {safety.warn
        ? <><strong>주거용이 아닐 수 있는 방이에요.</strong> 대장상 호실 용도가 '{safety.use}'예요. 전입신고·전세보증보험·확정일자가 어려울 수 있으니 계약 전에 꼭 확인하세요.</>
        : <>주거용 호실이에요 · {safety.detail || safety.use}</>}
    </p>}
    {o.buildingId && <dl className="official-facts-grid">
      {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>}
  </section>;
}
