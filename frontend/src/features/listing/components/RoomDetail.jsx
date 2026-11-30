import { useRooms } from "../../../app/state/RoomContext.jsx";
import { fixedCost, money } from "../../../shared/lib/domain.js";
import { AuditBadge, RatingGrid, RoomScene } from "../../../shared/ui/UI.jsx";
import OfficialSummary from "./OfficialSummary.jsx";
export default function RoomDetail({ room: r, onEdit, onDelete, onVisit }) {
  const { reviews, toggleFavorite } = useRooms();
  return (
    <>
      <div className="detail-heading">
        <AuditBadge room={r} />
        <h2>{r.name}</h2>
        <p>{r.address}</p>
      </div>
      <RoomScene theme={r.theme} />
      <div className="detail-prices">
        <div>
          <small>보증금 / 월세</small>
          <strong>
            {money(r.deposit)} / {money(r.rent)}
          </strong>
        </div>
        <div>
          <small>월 고정비</small>
          <strong>{money(fixedCost(r))}</strong>
        </div>
      </div>
      {/* 저장된 매물은 결과만 보여 준다. 건축물대장 확인은 등록·정보 수정 단계에서 한다. */}
      <OfficialSummary room={r} missingHint={r.editable !== false ? "정보 수정에서 건축물대장을 확인할 수 있어요." : undefined} />
      <details>
        <summary>저장한 광고 원문</summary>
        <p className="original">{r.original}</p>
      </details>
      <h3>건물별 거주 평가</h3>
      <RatingGrid reviews={reviews} building={r.building} />
      <div className="modal-actions">
        {r.editable !== false && (
          <button className="text-button danger" onClick={onDelete}>
            매물 삭제
          </button>
        )}
        <button className="secondary" aria-pressed={!!r.favorite} onClick={() => toggleFavorite(r.id)}>
          {r.favorite ? "♥ 관심 매물 해제" : "♡ 관심 매물 담기"}
        </button>
        {r.editable !== false && (
          <button className="secondary" onClick={onEdit}>
            정보 수정
          </button>
        )}
        <button className="primary" onClick={onVisit}>
          방문 기록하기
        </button>
      </div>
    </>
  );
}
