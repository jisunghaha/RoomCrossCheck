import { expect, test, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BuildingMap from "../src/features/spatial/BuildingMap.jsx";
import { fetchBuildingMap } from "../src/features/spatial/api.js";
vi.mock("../src/features/spatial/api.js", () => ({ fetchBuildingMap: vi.fn() }));
const room = { id: "listing-1", official: { buildingId: "building-1" } };
const data = { location: { listingId: room.id, address: "공식 주소", longitude: 128.99, latitude: 35.19, crs: "EPSG:4326" },
  config: { apiKey: "test-map-key", domain: "http://example.test" } };

test("local and unconfirmed listings never call the map API", async () => {
  fetchBuildingMap.mockReset();
  const { rerender } = render(<BuildingMap room={room} dataMode="local" />);
  expect(screen.getByRole("button", { name: "3D로 보기" })).toBeDisabled();
  rerender(<BuildingMap room={{ id: room.id }} dataMode="listing-api" />);
  expect(screen.getByRole("button", { name: "3D로 보기" })).toBeDisabled();
  expect(fetchBuildingMap).not.toHaveBeenCalled();
});

test("loads on click, accepts messages only from its own frame and removes the frame on close", async () => {
  fetchBuildingMap.mockReset().mockResolvedValue(data);
  vi.spyOn(crypto, "randomUUID").mockImplementation(() => { throw new Error("HTTP 환경에서는 사용할 수 없음"); });
  const user = userEvent.setup();
  render(<BuildingMap room={room} dataMode="listing-api" />);
  expect(fetchBuildingMap).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "3D로 보기" }));
  const frame = await screen.findByTitle("대상 및 주변 건물 3D 지도");
  const channel = JSON.parse(frame.getAttribute("srcdoc").match(/const settings=(.*);/)[1]).channel;
  act(() => window.dispatchEvent(new MessageEvent("message", { origin: window.location.origin, source: window,
    data: { channel, type: "vworld-ready" } })));
  expect(screen.getByRole("status")).toHaveTextContent("불러오고");
  act(() => window.dispatchEvent(new MessageEvent("message", { origin: window.location.origin, source: frame.contentWindow,
    data: { channel, type: "vworld-ready" } })));
  await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
  expect(screen.getByText("선택한 공식 주소: 공식 주소")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "3D 지도 닫기" }));
  expect(screen.queryByTitle("대상 및 주변 건물 3D 지도")).not.toBeInTheDocument();
  expect(fetchBuildingMap.mock.calls[0][1].signal.aborted).toBe(true);
});

test("failed lookup can be retried and SDK failure removes the unusable frame", async () => {
  fetchBuildingMap.mockReset().mockRejectedValueOnce(new Error("공식 주소 확인 필요")).mockResolvedValue(data);
  const user = userEvent.setup();
  render(<BuildingMap room={room} dataMode="listing-api" />);
  await user.click(screen.getByRole("button", { name: "3D로 보기" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("공식 주소 확인 필요");
  await user.click(screen.getByRole("button", { name: "3D 지도 다시 불러오기" }));
  const frame = await screen.findByTitle("대상 및 주변 건물 3D 지도");
  const channel = JSON.parse(frame.getAttribute("srcdoc").match(/const settings=(.*);/)[1]).channel;
  act(() => window.dispatchEvent(new MessageEvent("message", { origin: window.location.origin, source: frame.contentWindow,
    data: { channel, type: "vworld-error" } })));
  expect(await screen.findByRole("alert")).toHaveTextContent("등록 URL");
  expect(screen.queryByTitle("대상 및 주변 건물 3D 지도")).not.toBeInTheDocument();
});

test("closing during lookup prevents a late response from reopening the map", async () => {
  let complete;
  fetchBuildingMap.mockReset().mockImplementation(() => new Promise(resolve => { complete = resolve; }));
  const user = userEvent.setup();
  render(<BuildingMap room={room} dataMode="listing-api" />);
  await user.click(screen.getByRole("button", { name: "3D로 보기" }));
  await user.click(screen.getByRole("button", { name: "3D 지도 닫기" }));
  await act(async () => complete(data));
  expect(screen.queryByTitle("대상 및 주변 건물 3D 지도")).not.toBeInTheDocument();
});
