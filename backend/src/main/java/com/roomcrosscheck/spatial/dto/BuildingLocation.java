package com.roomcrosscheck.spatial.dto;

/**
 * 3D 지도의 카메라 이동에 사용할 건물 주소의 좌표다. 매물의 광고 입력값은 변경하지 않는다.
 * <p>주소 대표 위치이므로 특정 동의 중심·호실·창문의 정확한 위치나 높이를 보장하지 않는다.
 *
 * @param address 지오코더 조회에 사용한 공식 주소
 * @param addressType road는 도로명주소, parcel은 지번주소
 * @param longitude 경도(x), 도 단위
 * @param latitude 위도(y), 도 단위
 * @param crs 좌표계 EPSG:4326
 */
public record BuildingLocation(String listingId, String buildingId, String address, String addressType,
    double longitude, double latitude, String crs, String source) {}
