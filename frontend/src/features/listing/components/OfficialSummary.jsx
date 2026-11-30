import { audit, buildingAge, formatApprovedOn, isNonResidentialUse } from "../../../shared/lib/domain.js";

const count = (value, unit) => (value == null ? "자료 없음" : `${value}${unit}`);

/**
 * 등록 정보와 건축물대장 공식 기록의 대조 결과를 보여 준다. 조회·저장 기능은 없다(SFR-007).
 * 매물 상세, 등록·수정의 최종 확인 단계에서 같이 쓴다. 확인하지 않은 매물은 '미확인'으로 표시한다.
 * @param {Object} props.room 매물 값과 official(공식 기록 또는 저장 전 미리보기)
 * @param {boolean} [props.preview] 저장 전 미리보기면 true. 주소 일치는 저장할 때 서버가 다시 판정한다.
 * @param {string} [props.missingHint] 미확인일 때 덧붙일 안내
 */
export default function OfficialSummary({ room: r, preview = false, missingHint }) {
  const o = r.official;
  if (!o?.buildingId) {
    return <section className="official-summary" aria-label="건축물대장 대조 결과">
      <h3>건축물대장 대조 <span className="badge muted">미확인</span></h3>
      <p className="helper">이 매물은 건축물대장으로 확인하지 않았어요. 광고 값만 있고 공식 기록과 비교되지 않았습니다.{missingHint ? ` ${missingHint}` : ""}</p>
    </section>;
  }
  const a = audit(r);
  const matched = a.rows.filter((x) => x.comparable && x.match).length;
  const differ = a.rows.filter((x) => x.comparable && !x.match).length;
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
    <h3>
      건축물대장 대조{" "}
      <span className={`badge ${differ ? "warn" : "good"}`}>{differ ? `확인 필요 ${differ}` : "공식 확인"}</span>
      {matched > 0 && <span className="badge good">일치 {matched}</span>}
    </h3>
    <p className="helper">
      {o.source} · {preview ? "저장하면 이 조회 결과로 기록돼요" : `조회 ${new Date(o.date).toLocaleString("ko-KR")}`}
      {a.count ? ` · 비교 가능한 ${a.count}개 항목 기준` : ""}
    </p>
    {isNonResidentialUse(o.unitUse) && <div className="notice warn" role="alert">
      <strong>주거용이 아닐 수 있는 방이에요.</strong> 대장상 호실 용도가 '{o.unitUse}'입니다.
      전입신고·전세보증보험·확정일자가 어려울 수 있으니 계약 전에 꼭 확인하세요.
    </div>}
    {a.rows.map((x) => (
      <div className="audit-row" key={x.label}>
        <strong>{x.label}</strong>
        <span>
          등록 {x.ad}
          <br />
          공식 {x.official}
          <small>{x.reason}</small>
        </span>
        <span className={`badge ${!x.comparable ? "muted" : x.match ? "good" : "warn"}`}>
          {!x.comparable ? "비교 불가" : x.match ? "일치" : x.label === "호실 용도" ? "주의" : "차이 있음"}
        </span>
      </div>
    ))}
    <dl className="official-facts-grid">
      {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  </section>;
}
