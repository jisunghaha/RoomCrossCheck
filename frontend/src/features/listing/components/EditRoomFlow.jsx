import { useState } from "react";
import { useRooms } from "../../../app/state/RoomContext.jsx";
import RoomForm from "./RoomForm.jsx";
import OfficialLookup from "./OfficialLookup.jsx";

/**
 * 매물 정보 수정: 값 수정 → 건축물대장 확인 → 저장.
 * 주소가 그대로면 기존 확인 결과를 유지할 수 있고, 주소를 바꾸면 다시 확인하거나 미확인으로 저장한다
 * (서버도 주소가 바뀌었는데 새 확인 결과가 없으면 기존 기록을 해제한다).
 */
export default function EditRoomFlow({ room, onCancel, onDone }) {
  const { saveRoom } = useRooms();
  const [values, setValues] = useState(null);
  // 건축물대장 단계에서 이전으로 돌아와도 고친 값을 유지한다.
  const [draft, setDraft] = useState(null);
  const sameAddress = values && values.address.trim() === room.address.trim();
  async function save(selection) {
    if (await saveRoom({ ...values, ...(selection || {}) }, room.id)) onDone();
  }
  if (!values) {
    return <RoomForm initialValues={draft || room} heading="매물 정보 수정" onCancel={onCancel} onPreview={setValues} />;
  }
  return <>
    <h2>건축물대장 확인</h2>
    <p className="helper">{sameAddress ? "주소가 그대로예요. 기존 확인 결과를 유지하거나 다시 확인할 수 있어요."
      : "주소가 바뀌었어요. 새 주소의 건물·호실을 확인하지 않으면 미확인 매물로 저장돼요."}</p>
    <OfficialLookup address={values.address} current={sameAddress ? room.official : null}
      onKeep={() => save(null)} onConfirm={selection => save(selection)}
      onSkip={sameAddress && room.official?.buildingId ? undefined : () => save(null)} />
    <div className="modal-actions"><button className="secondary" onClick={() => { setDraft(values); setValues(null); }}>이전 단계</button></div>
  </>;
}
