import { useRooms } from "../../../app/state/RoomContext.jsx";
import {
  buildingStatistics,
  verdict,
  categories,
  checkedCount,
  checklistItems,
  buildingAge,
  fixedCost,
  isNonResidentialUse,
  money,
  validateComparison,
} from "../../../shared/lib/domain.js";
import { AuditBadge, Icon, PageHeading, RoomScene } from "../../../shared/ui/UI.jsx";
export default function ComparePage({ navigate }) {
  const { rooms, reviews, reviewStats, visits, checklist, selected, toggleSelected } = useRooms();
  // 선택한 순서대로 비교 열을 보여 준다. 선택은 회원별로 저장돼 새로고침 후에도 유지된다.
  const chosen = selected.map((id) => rooms.find((r) => r.id === id)).filter(Boolean);
  const items = checklistItems(checklist);
  const stats = (r) => buildingStatistics(reviews, r.building, reviewStats);
  const rows = [
    ["보증금", (r) => money(r.deposit)],
    ["월세", (r) => money(r.rent)],
    ["고정 관리비", (r) => money(r.fee)],
    ["월 고정비", (r) => <strong>{money(fixedCost(r))}</strong>],
    ["면적 / 종류", (r) => `${r.area ?? "—"}㎡ · ${r.areaType}`],
    ["층수", (r) => `${r.floor ?? "—"}층`],
    [
      "건축물대장 검증",
      (r) => {
        const v = verdict(r);
        return <span className={v.tone === "danger" ? "text-danger" : v.tone === "warning" ? "text-warn" : undefined}>{v.badge}</span>;
      },
    ],
    // 건축물대장 공식 정보. 확인하지 않은 매물은 '미확인'으로 표시한다.
    ...[
      ["호실 용도", (o) => (o.unitUse ? (isNonResidentialUse(o.unitUse) ? <strong className="text-warn">{o.unitUse} · 주의</strong> : o.unitUse) : "자료 없음")],
      ["건물 나이", (o) => { const age = buildingAge(o.approvedOn); return age == null ? "자료 없음" : `${age}년 (${o.approvedOn.slice(0, 4)}년 준공)`; }],
      ["승강기", (o) => (o.elevators == null ? "자료 없음" : o.elevators > 0 ? `${o.elevators}대` : "없음")],
      ["주차", (o) => (o.parking == null ? "자료 없음" : `${o.parking}대`)],
      ["세대수", (o) => (o.households == null ? "자료 없음" : `${o.households}세대`)],
      ["구조", (o) => o.structure || "자료 없음"],
      ["내진설계", (o) => (o.seismicDesign == null ? "자료 없음" : o.seismicDesign ? "적용" : "미적용")],
    ].map(([label, get]) => [label, (r) => (r.official?.buildingId ? get(r.official) : "미확인")]),
    [
      "거주 후기",
      (r) => `${stats(r).count}건 · 건물 기준`,
    ],
    ...categories.map((c) => [
      c,
      (r) => {
        const s = stats(r).items.find(
          (i) => i.label === c,
        );
        return s.value == null ? (
          "N/A"
        ) : (
          <>
            {s.value.toFixed(1)} / 5{" "}
            <small>
              ({s.count}건{s.count < 3 && " · 표본 부족"})
            </small>
          </>
        );
      },
    ]),
    [
      "방문 확인",
      (r) =>
        `${checkedCount(visits[r.id], items)} / ${items.length}개 완료${visits[r.id]?.visitedOn ? ` · ${visits[r.id].visitedOn} 방문` : ""}`,
    ],
  ];
  return (
    <>
      <PageHeading
        kicker="SIDE BY SIDE"
        title="고민되는 방을 한눈에."
        description="같은 기준으로 비교하고, 나에게 중요한 조건을 찾아보세요."
      >
        <button className="secondary" onClick={() => navigate("rooms")}>
          매물 선택하기
        </button>
      </PageHeading>
      {/* 비교 후보는 관심 매물이다. 다른 매물은 매물 둘러보기에서 찜하면 여기에 나온다. */}
      <div className="compare-picker">
        {rooms.filter((r) => r.favorite || selected.includes(r.id)).map((r) => (
          <label key={r.id}>
            <input
              type="checkbox"
              checked={selected.includes(r.id)}
              onChange={() => toggleSelected(r.id)}
            />
            {r.name}
          </label>
        ))}
      </div>
      {validateComparison(selected) ? (
        <>
          <div className="table-wrap">
            <table className="compare-table">
              <thead>
                <tr>
                  <th scope="col">비교 항목</th>
                  {chosen.map((r) => (
                    <th key={r.id} scope="col">
                      <RoomScene theme={r.theme} />
                      <h3>{r.name}</h3>
                      <AuditBadge room={r} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, get]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    {chosen.map((r) => (
                      <td key={r.id}>{get(r)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="helper">
            월 고정비는 월세 + 고정 관리비입니다. 변동 공과금은 포함하지 않으며,
            관리비가 미상이면 합계를 확정하지 않습니다. 후기 평점은 높을수록
            양호합니다.
          </p>
        </>
      ) : (
        <div className="empty large">
          <Icon name="compare" />
          <h2>비교할 방을 2~3개 골라주세요</h2>
          <p>비용, 공식정보, 8개 항목의 거주 경험을 나란히 볼 수 있어요.</p>
        </div>
      )}
    </>
  );
}
