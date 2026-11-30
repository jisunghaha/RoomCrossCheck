import { useState } from "react";
import { useRooms } from "../../../app/state/RoomContext.jsx";
import { money, audit, statistics } from "../../../shared/lib/domain.js";
import { Icon, RoomScene, AuditBadge } from "../../../shared/ui/UI.jsx";
/**
 * 매물 카드. 등록자·관리자에게는 ⋯ 메뉴로 정보 수정·삭제를 보여 준다(삭제는 상위에서 확인 창을 띄운다).
 */
export default function RoomCard({ room: r, onDetail, onEdit, onDelete }) {
  const { reviews, selected, toggleSelected, toggleFavorite } = useRooms();
  const [menuOpen, setMenuOpen] = useState(false);
  const manage = r.editable !== false && (onEdit || onDelete);
  const a = audit(r),
    s = statistics(reviews, r.building),
    picked = selected.includes(r.id);
  return (
    <article className={`room-card ${picked ? "picked" : ""}`}>
      <div className="card-image">
        <RoomScene theme={r.theme} />
        <label className="pick">
          <input
            type="checkbox"
            checked={picked}
            onChange={() => toggleSelected(r.id)}
            aria-label={`${r.name} 비교 선택`}
          />
          <span>비교 선택</span>
        </label>
        <button
          type="button"
          className={`favorite-toggle ${r.favorite ? "on" : ""}`}
          aria-pressed={!!r.favorite}
          aria-label={r.favorite ? `${r.name} 관심 매물에서 빼기` : `${r.name} 관심 매물에 담기`}
          onClick={() => toggleFavorite(r.id)}
        >
          {r.favorite ? "♥" : "♡"}{r.favoriteCount > 0 && <span>{r.favoriteCount}</span>}
        </button>
        {manage && (
          <div
            className="card-menu"
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setMenuOpen(false); }}
            onKeyDown={(e) => { if (e.key === "Escape") setMenuOpen(false); }}
          >
            <button type="button" aria-label={`${r.name} 관리 메뉴`} aria-haspopup="menu" aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}>⋯</button>
            {menuOpen && (
              <div className="card-menu-list" role="menu">
                {onEdit && <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onEdit(r.id); }}>정보 수정</button>}
                {onDelete && <button type="button" role="menuitem" className="danger" onClick={() => { setMenuOpen(false); onDelete(r.id); }}>매물 삭제</button>}
              </div>
            )}
          </div>
        )}
        <AuditBadge room={r} />
        <span className="badge muted">{r.source !== "server" ? "가상·브라우저 매물" : r.mine ? "내가 등록" : "공개 매물"}</span>
      </div>
      <div className="card-body">
        <div className="location">{r.address}</div>
        <button className="card-title" onClick={() => onDetail(r.id)}>
          {r.name}
          <Icon name="arrow" />
        </button>
        <div className="price">
          {money(r.deposit)}
          <span>/</span>
          {money(r.rent)}
          <small>보증금 / 월세</small>
        </div>
        <div className="room-meta">
          {r.area ?? "—"}㎡ · {r.areaType} · {r.floor ?? "—"}층{" "}
          <span>관리비 {money(r.fee)}</span>
        </div>
        <div className="tags">
          {r.tags.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        <div className="card-info">
          <div>
            <span>공식정보 일치율</span>
            <strong
              className={
                a.rate === 100
                  ? "green-text"
                  : a.rate != null
                    ? "amber-text"
                    : ""
              }
            >
              {a.rate == null ? "—" : `${a.rate}%`}
              <small>{a.count ? ` ${a.count}개 항목` : " 미실시"}</small>
            </strong>
          </div>
          <div>
            <span>거주 후기</span>
            <strong>
              {s.count ? (
                <>
                  <span className="star">★</span> {s.count}건
                </>
              ) : (
                "아직 없어요"
              )}
            </strong>
          </div>
        </div>
        <button className="card-bottom" onClick={() => onDetail(r.id)}>
          매물 자세히 보기 <Icon name="arrow" />
        </button>
      </div>
    </article>
  );
}
