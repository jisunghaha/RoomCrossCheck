import React from "react";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { RoomProvider } from "../src/app/state/RoomContext.jsx";
import App from "../src/app/App.jsx";

const base = { address: "부산진구 대학로 1", tags: [], theme: "sage", areaType: "미상", createdAt: "2026-11-30", source: "server", official: null };
const mineRoom = { ...base, id: "m1", name: "내가 올린 방", building: "addr:a", mine: true, editable: true, favorite: true, favoriteCount: 1 };
const otherRoom = { ...base, id: "o1", name: "다른 회원 방", address: "부산진구 대학로 2", building: "addr:b", mine: false, editable: false, favorite: false, favoriteCount: 2 };

function setup() {
  const repo = {
    mode: "listing-api",
    initialState: () => ({ rooms: [], reviews: [], visits: {}, reviewStats: {}, checklist: null, comparison: [] }),
    load: vi.fn().mockResolvedValue({ rooms: [mineRoom, otherRoom], reviews: [], visits: {}, reviewStats: {}, checklist: null, comparison: [] }),
    saveFavorite: vi.fn(async (id, on) => ({ ...otherRoom, favorite: on, favoriteCount: on ? 3 : 2 })),
    saveComparison: vi.fn().mockResolvedValue([]),
    deleteRoom: vi.fn().mockResolvedValue(undefined),
  };
  render(<RoomProvider repository={repo}><App /></RoomProvider>);
  return { repo, user: userEvent.setup() };
}

test("main shows only liked listings and browse shows every public listing", async () => {
  const { repo, user } = setup();
  expect(await screen.findByText("내가 올린 방")).toBeInTheDocument();
  expect(screen.queryByText("다른 회원 방")).not.toBeInTheDocument();

  await user.click(screen.getByRole("link", { name: /매물 둘러보기/ }));
  expect(await screen.findByText("다른 회원 방")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "다른 회원 방 관심 매물에 담기" }));
  expect(repo.saveFavorite).toHaveBeenCalledWith("o1", true);
  expect(await screen.findByRole("button", { name: "다른 회원 방 관심 매물에서 빼기" })).toHaveTextContent("3");

  await user.click(screen.getByRole("link", { name: /관심 매물/ }));
  expect(await screen.findByText("다른 회원 방")).toBeInTheDocument();
});

test("another member's listing hides edit, delete and the building-register lookup", async () => {
  const { user } = setup();
  await screen.findByText("내가 올린 방");
  await user.click(screen.getByRole("link", { name: /매물 둘러보기/ }));
  await user.click((await screen.findAllByRole("button", { name: /^다른 회원 방/ })).find(b => b.className === "card-title"));
  const dialog = within(screen.getByRole("dialog", { name: "매물 상세" }));
  expect(dialog.queryByRole("button", { name: "정보 수정" })).not.toBeInTheDocument();
  expect(dialog.queryByRole("button", { name: "매물 삭제" })).not.toBeInTheDocument();
  expect(dialog.queryByLabelText("건축물대장 조회")).not.toBeInTheDocument();
  expect(dialog.getByRole("button", { name: "♡ 관심 매물 담기" })).toBeInTheDocument();
  expect(dialog.getByRole("button", { name: "방문 기록하기" })).toBeInTheDocument();
});

test("registration checks the building register before saving and sends only the chosen result", async () => {
  const saveRoom = vi.fn(async values => ({ ...base, ...values, id: "n1", building: "ledger:b1", mine: true, editable: true, favorite: true, favoriteCount: 1 }));
  const building = { id: "b1", name: "성주원룸", address: "부산광역시 부산진구 대학로46번길 39", jibunAddress: "가야동 444-31", use: "공동주택", approvedOn: "20130214", elevators: 1, parking: 4 };
  const searchOfficial = vi.fn()
    .mockResolvedValueOnce({ searchId: "s1", buildings: [building], units: [], message: "건물 선택", fetchedAt: "2026-11-30T00:00:00Z" })
    .mockResolvedValueOnce({ searchId: "s2", buildings: [building], units: [{ id: "u1", dong: "", ho: "602호", area: 23.92, floor: 6, use: "제2종근린생활시설" }],
      message: "호실 선택", fetchedAt: "2026-11-30T00:00:00Z" });
  const repo = {
    mode: "listing-api",
    initialState: () => ({ rooms: [], reviews: [], visits: {}, reviewStats: {}, checklist: null, comparison: [] }),
    load: vi.fn().mockResolvedValue({ rooms: [], reviews: [], visits: {}, reviewStats: {}, checklist: null, comparison: [] }),
    saveRoom, searchOfficial,
  };
  vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, status: 200, json: async () => [] });
  history.replaceState(null, "", "/#register");
  const user = userEvent.setup();
  render(<RoomProvider repository={repo}><App /></RoomProvider>);
  await user.type(await screen.findByLabelText("주소 / 건물명 *"), "부산진구 대학로 46번길 39 602호");
  await user.click(screen.getByRole("button", { name: "값 확인으로 이동" }));
  await user.type(screen.getByLabelText("매물 이름 *"), "근생 의심 방");
  await user.click(screen.getByRole("button", { name: "건물 확인으로 이동" }));
  await user.type(screen.getByLabelText("법정동코드 10자리"), "2623010500");
  await user.type(screen.getByLabelText("지번 본번"), "444");
  await user.clear(screen.getByLabelText("지번 부번"));
  await user.type(screen.getByLabelText("지번 부번"), "31");
  await user.click(screen.getByRole("button", { name: "건축물대장 조회" }));
  await screen.findByText("건물 선택");
  await user.click(screen.getByRole("button", { name: "선택한 건물의 호실 조회" }));
  await user.click(await screen.findByRole("button", { name: "이 호실로 확인" }));
  expect(screen.getByText("주거용이 아닐 수 있는 방이에요.")).toBeInTheDocument();
  expect(saveRoom).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "확정 저장" }));
  expect(saveRoom.mock.calls[0][0]).toMatchObject({ name: "근생 의심 방", officialSearchId: "s2", officialBuildingId: "b1", officialUnitId: "u1" });
  expect(saveRoom.mock.calls[0][0]).not.toHaveProperty("official");
});

test("my listing card has a manage menu that deletes after confirmation; others' cards have none", async () => {
  const { repo, user } = setup();
  await screen.findByText("내가 올린 방");
  await user.click(screen.getByRole("link", { name: /매물 둘러보기/ }));
  await screen.findByText("다른 회원 방");
  expect(screen.queryByRole("button", { name: "다른 회원 방 관리 메뉴" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "내가 올린 방 관리 메뉴" }));
  await user.click(screen.getByRole("menuitem", { name: "매물 삭제" }));
  const dialog = within(screen.getByRole("dialog", { name: "매물 삭제 확인" }));
  expect(repo.deleteRoom).not.toHaveBeenCalled();
  await user.click(dialog.getByRole("button", { name: "삭제하기" }));
  expect(repo.deleteRoom).toHaveBeenCalledWith("m1");
  await waitFor(() => expect(screen.queryByText("내가 올린 방")).not.toBeInTheDocument());
});

test("listing detail shows edit and delete at the top for the owner", async () => {
  const { user } = setup();
  await user.click((await screen.findAllByRole("button", { name: /^내가 올린 방/ })).find(b => b.className === "card-title"));
  const manage = within(screen.getByRole("group", { name: "매물 관리" }));
  expect(manage.getByRole("button", { name: "정보 수정" })).toBeInTheDocument();
  await user.click(manage.getByRole("button", { name: "매물 삭제" }));
  expect(screen.getByRole("dialog", { name: "매물 삭제 확인" })).toBeInTheDocument();
});
