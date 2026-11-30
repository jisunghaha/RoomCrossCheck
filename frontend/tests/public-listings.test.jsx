import React from "react";
import { render, screen, within } from "@testing-library/react";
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
