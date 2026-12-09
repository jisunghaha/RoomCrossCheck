package com.roomcrosscheck.spatial.dto;

/**
 * 브라우저가 VWorld에서 좌표를 조회할 때 쓰는 건축물대장 공식 주소다.
 * <p>VWorld가 해외 서버 접속을 차단하므로 좌표 변환은 국내 사용자의 브라우저에서 수행한다.
 *
 * @param address 공식 도로명주소, 없으면 공식 지번주소
 * @param addressType road는 도로명주소, parcel은 지번주소
 */
public record BuildingAddress(String listingId, String buildingId, String address, String addressType) {}
