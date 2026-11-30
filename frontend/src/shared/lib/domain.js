export const categories = [
  "방음",
  "수압",
  "채광",
  "환기",
  "주차",
  "관리",
  "벌레",
  "결로",
];
const checklistTips = [
  "복도와 이웃집 소음",
  "온수와 수압 확인",
  "낮 시간 햇빛 방향",
  "창문·환풍기 작동",
  "주차 가능 대수와 비용",
  "공용부 청결과 관리",
  "방충망·틈새·흔적",
  "창틀·벽면 습기",
  "수도·인터넷·전기 포함 여부",
];
/**
 * 기본 방문 체크리스트. ID는 기존 브라우저 기록의 체크 순번(0~8)과 같아 이전 기록을 그대로 읽는다.
 */
export const defaultChecklist = [...categories, "관리비 포함 항목"].map((label, index) => ({
  id: String(index), label, tip: checklistTips[index],
}));
/** 회원이 구성한 체크리스트가 없으면 기본 항목을 돌려준다. */
export const checklistItems = (custom) => (Array.isArray(custom) && custom.length ? custom : defaultChecklist);
/** 현재 체크리스트 기준으로 확인 완료한 항목 수를 센다. 삭제한 항목의 과거 체크는 세지 않는다. */
export function checkedCount(visit, items) {
  const checks = visit?.checks || {};
  return items.filter((item) => checks[item.id]).length;
}
export const isDemoReview = (review) => typeof review?.id === "string" && review.id.startsWith("review-demo:");
export const money = (v) =>
  v == null
    ? "정보 없음"
    : `${new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 }).format(v / 10000)}만`;
export const fixedCost = (r) =>
  r.rent == null || r.fee == null ? null : r.rent + r.fee;
/** 대장상 호실 용도가 근린생활시설이면 주거용 임대가 아닐 수 있다(이른바 근생 원룸). */
export const isNonResidentialUse = (use) => typeof use === "string" && use.includes("근린생활시설");
/** 사용승인일(YYYYMMDD)을 2013.02.14 형식으로 바꾼다. 형식이 다르면 원래 값을 돌려준다. */
export function formatApprovedOn(value) {
  const m = String(value || "").match(/^(\d{4})(\d{2})(\d{2})$/);
  return m ? `${m[1]}.${m[2]}.${m[3]}` : value || null;
}
/** 사용승인일로부터 지난 햇수. 날짜가 없거나 형식이 다르면 null이다. */
export function buildingAge(value, today = new Date()) {
  const m = String(value || "").match(/^(\d{4})(\d{2})(\d{2})$/);
  if (!m) return null;
  let years = today.getFullYear() - Number(m[1]);
  if (today.getMonth() + 1 < Number(m[2]) || (today.getMonth() + 1 === Number(m[2]) && today.getDate() < Number(m[3]))) years -= 1;
  return Math.max(0, years);
}
const SHORT_PROVINCES = [["서울시?", "서울특별시"], ["부산시?", "부산광역시"], ["대구시?", "대구광역시"], ["인천시?", "인천광역시"],
  ["광주시?", "광주광역시"], ["대전시?", "대전광역시"], ["울산시?", "울산광역시"], ["세종시?", "세종특별자치시"], ["경기", "경기도"], ["강원", "강원도"],
  ["충북", "충청북도"], ["충남", "충청남도"], ["전북", "전라북도"], ["전남", "전라남도"], ["경북", "경상북도"], ["경남", "경상남도"], ["제주도?", "제주특별자치도"]];
const PROVINCE = /^(서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원특별자치도|강원도|충청북도|충청남도|전북특별자치도|전라북도|전라남도|경상북도|경상남도|제주특별자치도)/;
function normalizeAddress(value) {
  let text = String(value || "").trim();
  for (const [short, full] of SHORT_PROVINCES) text = text.replace(new RegExp(`^${short}\\s`), `${full} `);
  return text.replace(/\([^)]*\)/g, "").replace(/번지/g, "").replace(/\s+/g, "").replace(PROVINCE, "");
}
/**
 * 서버(BuildingLedgerService.addressMatches)와 같은 규칙으로 등록 주소와 공식 주소가 같은 건물인지 미리 본다.
 * 저장할 때 서버가 다시 판정하므로 화면 미리보기에만 쓴다.
 */
export function addressMatches(ad, road, jibun) {
  const a = normalizeAddress(ad);
  return [road, jibun].some((official) => {
    const o = normalizeAddress(official);
    if (!o) return false;
    if (a === o) return true;
    return a.startsWith(o) && /^(?:[, ]*(?:지하)?[0-9A-Za-z-]+(?:동|층|호))+$/.test(a.slice(o.length));
  });
}
export function audit(r) {
  if (!r.official) return { rows: [], rate: null, count: 0 };
  const o = r.official;
  const rows = [
    {
      label: "면적",
      ad: r.area == null ? "정보 없음" : `${r.area}㎡ (${r.areaType})`,
      official: o.area == null ? "자료 없음" : `${o.area}㎡ (${o.areaType})`,
      comparable:
        r.area != null &&
        o.area != null &&
        r.areaType !== "미상" &&
        r.areaType === o.areaType &&
        o.scope === "호실",
      match: Math.abs(r.area - o.area) <= 0.5,
      reason: r.area == null || o.area == null ? "등록 면적 또는 해당 호실의 공식 전유면적 자료가 없습니다."
        : r.areaType !== o.areaType || r.areaType === "미상" ? "면적 종류가 다르거나 미상이어서 비교할 수 없습니다."
        : o.scope !== "호실" ? "건물 전체 면적은 호실 면적과 비교할 수 없습니다."
        : Math.abs(r.area - o.area) <= 0.5 ? "동일 호실·전용 기준 허용오차 0.5㎡ 이내입니다."
        : `광고가 ${Math.abs(r.area - o.area).toFixed(2)}㎡(${Math.round((Math.abs(r.area - o.area) / o.area) * 100)}%) ${r.area > o.area ? "더 넓게" : "더 좁게"} 적혀 있어요.`,
      // 공식 면적보다 10% 넘게 다르면 허위 의심, 그보다 작으면 확인 필요로 본다.
      severity: o.area ? (Math.abs(r.area - o.area) / o.area >= 0.1 ? "high" : "medium") : "medium",
    },
    {
      label: "층수",
      ad: r.floor == null ? "정보 없음" : `${r.floor}층`,
      official: o.floor == null ? "자료 없음" : `${o.floor}층`,
      comparable: r.floor != null && o.floor != null && o.scope === "호실",
      match: r.floor === o.floor,
      reason: r.floor == null || o.floor == null || o.scope !== "호실" ? "같은 호실의 공식 층수 자료가 있어야 비교할 수 있습니다."
        : r.floor === o.floor ? "같은 호실의 층수가 일치합니다."
        : o.floor < 0 && r.floor > 0 ? "대장상 지하층이에요. 반지하·지하 여부를 꼭 확인하세요."
        : `광고 ${r.floor}층 / 대장 ${o.floor}층 · ${Math.abs(r.floor - o.floor)}개 층 차이예요.`,
      // 지하를 지상으로 광고했거나 2개 층 이상 다르면 허위 의심으로 본다.
      severity: r.floor != null && o.floor != null && ((o.floor < 0 && r.floor > 0) || Math.abs(r.floor - o.floor) >= 2) ? "high" : "medium",
    },
  ];
  if (o.buildingId) rows.unshift({
    label: "주소", ad: r.address, official: o.address || o.jibunAddress || "자료 없음",
    comparable: Boolean(o.address || o.jibunAddress), match: o.addressMatch === true,
    reason: o.addressMatch ? "등록 주소가 선택한 공식 도로명 또는 지번주소와 일치합니다. 동·호실은 선택한 대상을 별도로 확인하세요."
      : "광고 주소와 대장 주소가 달라요. 주소 오기인지 다른 건물인지 확인하세요.",
    severity: "medium",
  });
  if (o.buildingId && o.scope === "호실") {
    const ho = r.address.match(/(?:^|\s|,)([0-9A-Za-z-]+)호(?:\s|$)/)?.[1];
    const dong = r.address.match(/(?:^|\s|,)([0-9A-Za-z-]+)동(?:\s|$)/)?.[1];
    const clean = value => String(value || "").replace(/[\s동호]/g, "");
    const same = clean(ho) === clean(o.ho) && (!dong || clean(dong) === clean(o.dong));
    rows.splice(1, 0, {
      label: "동·호실", ad: ho ? `${dong ? `${dong}동 ` : ""}${ho}호` : "호실 미입력",
      official: [o.dong ? `${o.dong}동` : "", o.ho || ""].filter(Boolean).join(" ") || "자료 없음",
      comparable: Boolean(ho && o.ho), match: same,
      reason: !ho ? "등록 주소에 호실이 없어 선택한 공식 호실과의 동일 여부는 확인할 수 없습니다."
        : same ? "등록 주소의 동·호실과 선택한 공식 호실이 일치합니다."
        : "광고의 동·호실과 대장의 호실이 달라요. 광고한 방이 실제 그 호실인지 확인하세요.",
      severity: "high",
    });
  }
  // 광고(등록 정보)에 없어 비교하지 못했지만 대장에는 있는 값. 판정하지 않고 참고로만 보여 준다.
  const missing = [];
  if (o.buildingId && o.scope === "호실" && o.ho && !/[0-9A-Za-z-]+호(?:\s|$)/.test(r.address || "")) {
    missing.push({ label: "호실", official: [o.dong ? `${o.dong}동` : "", o.ho].filter(Boolean).join(" ") });
  }
  if (r.area == null && o.area != null) missing.push({ label: "면적", official: `전용 ${o.area}㎡` });
  if (r.floor == null && o.floor != null) missing.push({ label: "층", official: o.floor < 0 ? `지하 ${-o.floor}층` : `${o.floor}층` });
  let count = rows.filter((x) => x.comparable).length;
  return {
    rows,
    missing,
    count,
    rate: count
      ? Math.round(
          (rows.filter((x) => x.comparable && x.match).length / count) * 100,
        )
      : null,
  };
}
/**
 * 호실 용도로 주거용 임대가 가능한 방인지 본다. 광고 대조와 별개의 안전 확인이다.
 * @return {?{use: string, detail: ?string, warn: boolean}} 호실 용도 자료가 없으면 null
 */
export function safetyCheck(r) {
  const o = r.official;
  if (!o?.buildingId || o.scope !== "호실" || !o.unitUse) return null;
  return { use: o.unitUse, detail: o.unitUseDetail || null, warn: isNonResidentialUse(o.unitUse) };
}

/** 마지막 글자 받침에 따라 '이' 또는 '가'를 붙인다. 예: 면적이, 주소가 */
const withSubject = (word) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (code >= 0 && code <= 11171 && code % 28 ? "이" : "가");
};
/**
 * 광고 대조와 안전 확인을 하나의 결론으로 묶는다. 카드 배지·상세 제목·비교표가 같은 결론을 쓴다.
 * tone: danger(허위 의심) · warning(확인 필요) · weak(비교 정보 부족) · ok(공식 확인) · none(미확인)
 */
export function verdict(r) {
  const a = audit(r);
  const safety = safetyCheck(r);
  const compared = a.rows.filter((x) => x.comparable);
  // 브라우저 시연 매물처럼 건물 ID 없이 비교 가능한 가상 기록이 있으면 그 항목으로 판정한다.
  if (!r.official || (!r.official.buildingId && !compared.length)) return { tone: "none", badge: "대장 미확인", title: "건축물대장으로 확인하지 않은 매물이에요", subtitle: "광고 값만 있고 공식 기록과 비교되지 않았어요." };
  const differ = compared.filter((x) => !x.match);
  const high = differ.filter((x) => x.severity === "high");
  if (high.length) return { tone: "danger", badge: `허위 의심 ${differ.length}`, title: `${compared.length}개 중 ${differ.length}개가 광고와 달라요`, subtitle: "허위 의심 · 계약 전에 꼭 확인하세요." };
  if (safety?.warn) return { tone: "danger", badge: "주거용 아님 주의", title: "주거용이 아닐 수 있는 방이에요", subtitle: `대장상 호실 용도가 '${safety.use}'예요.` };
  if (differ.length) return { tone: "warning", badge: `확인 필요 ${differ.length}`, title: differ.length === 1 ? `${withSubject(differ[0].label)} 대장과 달라요` : `${compared.length}개 중 ${differ.length}개가 대장과 달라요`, subtitle: compared.length < 2 ? "광고 정보가 부족해 검증이 약해요." : "표기 차이인지 다른 방인지 확인하세요." };
  if (compared.length < 2) return { tone: "weak", badge: "검증 정보 부족", title: "광고 정보가 부족해 검증이 약해요", subtitle: `비교한 항목이 ${compared.length}개뿐이에요.` };
  return { tone: "ok", badge: "공식 확인", title: "광고와 공식 기록이 일치해요", subtitle: `비교한 ${compared.length}개 항목이 모두 같아요.` };
}

export function statistics(reviews, building) {
  let rs = reviews.filter((x) => x.building === building);
  return {
    count: rs.length,
    items: categories.map((c) => {
      let scores = rs
        .map((x) => x.scores[c])
        .filter((x) => Number.isInteger(x) && x >= 1 && x <= 5);
      return {
        label: c,
        count: scores.length,
        value: scores.length
          ? scores.reduce((a, b) => a + b, 0) / scores.length
          : null,
      };
    }),
  };
}
/**
 * 건물 통계를 고른다. 서버 통계가 있고 그 건물에 브라우저 시연 후기가 없으면 서버 값을, 아니면 화면의 후기로 계산한다.
 * @param {Array} reviews 화면에 표시 중인 후기
 * @param {string} building 건물 키
 * @param {Object} [serverStats] 건물 키별 서버 통계
 * @return {{count: number, items: Array}} 후기 수와 항목별 평균
 */
export function buildingStatistics(reviews, building, serverStats) {
  const server = serverStats?.[building];
  if (server && !reviews.some((review) => review.building === building && isDemoReview(review))) return server;
  return statistics(reviews, building);
}
export function validateComparison(ids) {
  return ids.length >= 2 && ids.length <= 3 && new Set(ids).size === ids.length;
}
