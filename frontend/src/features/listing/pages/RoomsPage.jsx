import { useMemo, useState } from "react";
import { useRooms } from "../../../app/state/RoomContext.jsx";
import { verdict } from "../../../shared/lib/domain.js";
import { Icon, PageHeading } from "../../../shared/ui/UI.jsx";
import RoomCard from "../components/RoomCard.jsx";
/**
 * scope="favorites"는 메인의 관심 매물(내가 찜한 매물), scope="all"은 전체 공개 매물 둘러보기다.
 */
export default function RoomsPage({ onAdd, onDetail, onEdit, onDelete, navigate, scope = "favorites" }) {
  const { rooms: allRooms, selected, clearSelected } = useRooms();
  const explore = scope === "all";
  const rooms = explore ? allRooms : allRooms.filter((r) => r.favorite);
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [sort, setSort] = useState("recent");
  const visible = useMemo(
    () =>
      rooms
        .filter(
          (r) =>
            (r.name + " " + r.address).includes(query) &&
            (filter === "all" ||
              (filter === "mine" && r.mine) ||
              (filter === "match" && verdict(r).tone === "ok") ||
              (filter === "check" && verdict(r).tone !== "ok")),
        )
        .sort(
          sort === "rent"
            ? (a, b) => (a.rent ?? Infinity) - (b.rent ?? Infinity)
            : (a, b) => b.createdAt.localeCompare(a.createdAt),
        ),
    [rooms, query, filter, sort],
  );
  const matched = rooms.filter((r) => verdict(r).tone === "ok").length;
  return (
    <>
      <PageHeading
        kicker={explore ? "EXPLORE ROOMS" : "A PLACE TO CALL HOME"}
        title={explore ? "모두가 등록한 방을 둘러보세요." : "나에게 맞는 방, 차근차근."}
        description={explore ? "마음에 드는 방은 하트를 눌러 관심 매물에 담아 두세요." : "찜한 매물의 조건과 실제 거주 경험을 함께 살펴보세요."}
      >
        <button className="primary" onClick={onAdd}>
          <Icon name="plus" />새 매물 등록
        </button>
      </PageHeading>
      <section className="overview">
        {[
          ["home", "", explore ? "전체 매물" : "관심 매물", rooms.length],
          ["shield", "green", "공식정보 일치", matched],
          ["book", "amber", "추가 확인 필요", rooms.length - matched],
        ].map(([icon, color, title, count]) => (
          <div key={title}>
            <span className={`metric-icon ${color}`}>
              <Icon name={icon} />
            </span>
            <div>
              <small>{title}</small>
              <strong>
                {count}
                <em>개</em>
              </strong>
            </div>
          </div>
        ))}
        <div className="overview-note">
          <span>조금 더 꼼꼼하게,</span>
          <strong>내 첫 방을 고르는 시간.</strong>
          <span className="mini-house">⌂</span>
        </div>
      </section>
      <section className="list-section">
        <div className="section-title">
          <h2>
            {explore ? "전체 매물" : "관심 매물"} <span>{rooms.length}</span>
          </h2>
          <p>{explore ? "모든 회원이 등록한 매물이에요" : "마음에 드는 방을 골라 비교해 보세요"}</p>
        </div>
        <div className="toolbar">
          <div className="tabs">
            {[
              ["all", "전체"],
              ["mine", "내가 등록"],
              ["match", "정보 일치"],
              ["check", "확인 필요"],
            ].map(([value, label]) => (
              <button
                key={value}
                className={filter === value ? "selected" : ""}
                onClick={() => setFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="search-sort">
            <label className="search">
              <Icon name="search" />
              <input
                placeholder="매물명, 건물 검색"
                aria-label="매물 검색"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select
              aria-label="정렬"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="recent">최근 등록순</option>
              <option value="rent">월세 낮은순</option>
            </select>
          </div>
        </div>
        <div className="room-grid">
          {visible.length ? (
            visible.map((r) => (
              <RoomCard key={r.id} room={r} onDetail={onDetail} onEdit={onEdit} onDelete={onDelete} />
            ))
          ) : (
            <div className="empty">
              <h3>{!explore && !rooms.length ? "아직 찜한 매물이 없어요" : "찾는 매물이 없어요"}</h3>
              <p>{!explore && !rooms.length ? "매물 둘러보기에서 마음에 드는 방에 하트를 눌러 보세요." : "검색 조건을 바꾸거나 새 매물을 등록해 보세요."}</p>
              {!explore && !rooms.length && (
                <button className="secondary" onClick={() => navigate("explore")}>매물 둘러보기</button>
              )}
            </div>
          )}
        </div>
      </section>
      <div className="bottom-note">
        <Icon name="shield" />
        <div>
          <strong>정보가 일치해도, 현장 확인은 꼭 필요해요.</strong>
          <p>
            일치율은 비교 가능한 공식 항목의 일치 정도입니다. 계약 안전성을
            보증하지 않아요.
          </p>
        </div>
        <button className="text-button" onClick={() => navigate("visits")}>
          방문 준비하기 <Icon name="arrow" />
        </button>
      </div>
      {selected.length > 0 && (
        <div className="dock">
          <div>
            <strong>
              {selected.length}
              <span> / 3</span>
            </strong>
            개 선택됨{" "}
            <span className="dock-hint">최대 3개의 방을 한눈에 비교하세요</span>
          </div>
          <button className="text-button" onClick={clearSelected}>
            선택 해제
          </button>
          <button
            className="primary"
            onClick={() => navigate("compare")}
            disabled={selected.length < 2}
          >
            비교하기 <Icon name="arrow" />
          </button>
        </div>
      )}
    </>
  );
}
