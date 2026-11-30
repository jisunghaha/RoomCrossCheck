import { test, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import OfficialLookup from "../src/features/listing/components/OfficialLookup.jsx";
import { audit, buildingAge, formatApprovedOn, safetyCheck, verdict } from "../src/shared/lib/domain.js";
import OfficialSummary from "../src/features/listing/components/OfficialSummary.jsx";
const mocks = vi.hoisted(() => ({ searchOfficial: vi.fn() }));
vi.mock("../src/app/state/RoomContext.jsx", () => ({ useRooms: () => ({ dataMode: "listing-api", ...mocks }) }));

test("official audit shows address discrepancy and amount of area/floor difference", () => {
  const result = audit({ address: "다른 주소", area: 23, areaType: "전용", floor: 3, official: { buildingId: "b", address: "공식 주소", addressMatch: false, scope: "호실", area: 20, areaType: "전용", floor: -1 } });
  expect(result.rate).toBe(0);
  expect(result.rows[0].match).toBe(false);
  expect(result.rows.find(r => r.label === "면적").reason).toContain("3.00㎡");
  expect(result.rows.find(r => r.label === "층수").reason).toContain("지하층");
  expect(result.rows.find(r => r.label === "층수").severity).toBe("high");
  expect(verdict({ address: "다른 주소", area: 23, areaType: "전용", floor: 3, official: { buildingId: "b", address: "공식 주소", addressMatch: false, scope: "호실", area: 20, areaType: "전용", floor: -1 } }))
    .toMatchObject({ tone: "danger", title: "3개 중 3개가 광고와 달라요" });
});
test("a different selected unit cannot be presented as all matching", () => {
  const result = audit({ address: "서울 강남구 삼성로 212, 26동 801호", area: 84.43, areaType: "전용", floor: 8,
    official: { buildingId: "b", address: "서울특별시 강남구 삼성로 212", addressMatch: true, scope: "호실", dong: "26", ho: "808호", area: 84.43, areaType: "전용", floor: 8 } });
  expect(result.rate).toBe(75);
  expect(result.rows.find(r => r.label === "동·호실").match).toBe(false);
});
test("building-only data does not claim a room area or floor match", () => {
  const result = audit({ address: "주소", area: 20, areaType: "전용", floor: 3, official: { buildingId: "b", address: "주소", addressMatch: true, scope: "건물", area: null, floor: null } });
  expect(result.count).toBe(1);
  expect(result.rows.filter(r => r.comparable).map(r => r.label)).toEqual(["주소"]);
});
test("manual lookup selects a building and unit then hands back only server identifiers", async () => {
  cleanup(); mocks.searchOfficial.mockReset();
  const onConfirm = vi.fn();
  const b = { id: "b1", name: "테스트 건물", address: "공식 주소", dong: "1", elevators: 1 };
  mocks.searchOfficial.mockResolvedValueOnce({ searchId: "s1", buildings: [b], units: [], message: "건물 선택" })
    .mockResolvedValueOnce({ searchId: "s2", buildings: [b], units: [{ id: "u1", dong: "1", ho: "301호", area: 20, floor: 3, use: "다세대주택" }], message: "호실 선택" });
  render(<OfficialLookup address="등록 주소" onConfirm={onConfirm} onSkip={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("법정동코드 10자리"), { target: { value: "1168010100" } });
  fireEvent.change(screen.getByLabelText("지번 본번"), { target: { value: "737" } });
  fireEvent.click(screen.getByRole("button", { name: "건축물대장 조회" }));
  await screen.findByText("건물 선택");
  fireEvent.change(screen.getByLabelText("비교할 호실"), { target: { value: "301호" } });
  fireEvent.click(screen.getByRole("button", { name: "선택한 건물의 호실 조회" }));
  await screen.findByText("호실 선택");
  fireEvent.click(screen.getByRole("button", { name: "이 호실로 확인" }));
  expect(onConfirm).toHaveBeenCalledWith({ officialSearchId: "s2", officialBuildingId: "b1", officialUnitId: "u1" },
    expect.objectContaining({ buildingId: "b1", scope: "호실", area: 20, floor: 3, unitUse: "다세대주택", elevators: 1 }));
  cleanup();
});
test("lookup failure preserves input and provides retry", async () => {
  mocks.searchOfficial.mockRejectedValueOnce(new Error("공식 서버 연결 실패"));
  render(<OfficialLookup address="주소" onConfirm={vi.fn()} onSkip={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("법정동코드 10자리"), { target: { value: "1168010100" } });
  fireEvent.change(screen.getByLabelText("지번 본번"), { target: { value: "737" } });
  fireEvent.click(screen.getByRole("button", { name: "건축물대장 조회" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("공식 서버 연결 실패");
  expect(screen.getByLabelText("지번 본번")).toHaveValue("737");
  expect(screen.getByRole("button", { name: "건축물대장 조회" })).toBeEnabled();
  cleanup();
});
test("address search uses registered address and can reopen with an already loaded script", async () => {
  const embeds = [];
  const constructors = [];
  window.kakao = { Postcode: class {
    constructor(options) { constructors.push(options); }
    embed(element, options) { expect(element).toBeInstanceOf(HTMLElement); embeds.push(options); }
  } };
  mocks.searchOfficial.mockResolvedValueOnce({ searchId: "s", buildings: [], units: [], message: "자료 없음" });
  render(<OfficialLookup address="서울특별시 강남구 삼성로 212, 26동 808호" onConfirm={vi.fn()} onSkip={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "등록 주소로 검색" }));
  await waitFor(() => expect(embeds).toHaveLength(1));
  expect(embeds[0].q).toBe("서울특별시 강남구 삼성로 212");
  fireEvent.click(screen.getByRole("button", { name: "주소 검색 닫기" }));
  fireEvent.click(screen.getByRole("button", { name: "등록 주소로 검색" }));
  await waitFor(() => expect(embeds).toHaveLength(2));
  const { act } = await import("@testing-library/react");
  act(() => constructors[1].oncomplete({ bcode: "1168010600", jibunAddress: "서울 강남구 대치동 316", roadAddress: "서울 강남구 삼성로 212" }));
  fireEvent.click(screen.getByRole("button", { name: "건축물대장 조회" }));
  await screen.findByText("자료 없음");
  expect(mocks.searchOfficial).toHaveBeenLastCalledWith({ legalCode: "1168010600", bun: "316", ji: "0", landType: "0" });
  delete window.kakao;
  cleanup();
});

test("a neighborhood-commercial unit is flagged and building age is computed from the approval date", () => {
  const room = { address: "부산진구 대학로 46번길 39 301호", area: 20, areaType: "전용", floor: 3,
    official: { buildingId: "b", address: "부산광역시 부산진구 대학로46번길 39", addressMatch: true, scope: "호실", ho: "301호",
      area: 20, areaType: "전용", floor: 3, unitUse: "제2종근린생활시설", unitUseDetail: "사무소", approvedOn: "20130214",
      elevators: 0, parking: 5, households: 0, structure: "철근콘크리트구조", seismicDesign: false, source: "건축물대장", date: "2026-11-30T00:00:00Z" } };
  expect(audit(room).rows.some(r => r.label === "호실 용도")).toBe(false);
  expect(safetyCheck(room)).toMatchObject({ use: "제2종근린생활시설", warn: true });
  expect(verdict(room)).toMatchObject({ tone: "danger", badge: "주거용 아님 주의" });
  expect(buildingAge("20130214", new Date("2026-11-30"))).toBe(13);
  expect(buildingAge("20130214", new Date("2026-02-13"))).toBe(12);
  expect(formatApprovedOn("20130214")).toBe("2013.02.14");
  render(<OfficialSummary room={room} />);
  expect(screen.getByRole("alert")).toHaveTextContent("주거용이 아닐 수 있는 방이에요");
  expect(screen.getByText("없음")).toBeInTheDocument();
  expect(screen.getByText("미적용")).toBeInTheDocument();
  cleanup();
});
test("a listing without a register check shows only an unverified result and no lookup", () => {
  render(<OfficialSummary room={{ address: "주소", official: null }} missingHint="정보 수정에서 확인할 수 있어요." />);
  expect(screen.getByText("건축물대장으로 확인하지 않은 매물이에요")).toBeInTheDocument();
  expect(screen.queryByText("비교 불가")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /건축물대장 조회/ })).not.toBeInTheDocument();
  cleanup();
});

test("only compared items are judged and missing ad information is collected in one line", () => {
  const room = { address: "부산진구 대학로 45번길", area: null, areaType: "미상", floor: null,
    official: { buildingId: "b", address: "부산광역시 부산진구 대학로46번길 41", addressMatch: false, scope: "호실", ho: "302호",
      area: 18.13, areaType: "전용", floor: 3, unitUse: "다세대주택", source: "건축물대장", date: "2026-11-30T00:00:00Z" } };
  expect(audit(room).missing.map(m => m.label)).toEqual(["호실", "면적", "층"]);
  expect(verdict(room)).toMatchObject({ tone: "warning", title: "주소가 대장과 달라요", subtitle: "광고 정보가 부족해 검증이 약해요." });
  render(<OfficialSummary room={room} />);
  expect(screen.queryByText("비교 불가")).not.toBeInTheDocument();
  expect(screen.getAllByRole("row")).toHaveLength(2);
  expect(screen.getByText(/광고에 없던 정보/).closest("p")).toHaveTextContent("호실 · 면적 · 층");
  expect(screen.getByText(/대장 기록:/)).toHaveTextContent("302호 · 전용 18.13㎡ · 3층");
  expect(screen.getByText(/주거용 호실이에요/)).toBeInTheDocument();
  cleanup();
});
