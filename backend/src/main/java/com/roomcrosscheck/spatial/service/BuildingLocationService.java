package com.roomcrosscheck.spatial.service;

import com.roomcrosscheck.listing.service.ListingAccess;
import com.roomcrosscheck.spatial.client.VWorldGeocoderClient;
import com.roomcrosscheck.spatial.dto.BuildingLocation;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/** 매물 조회 권한을 확인하고 저장된 건축물대장 공식 주소를 지도 좌표로 변환한다. DB에 좌표를 저장하지 않는다. */
@Service
public class BuildingLocationService {
    private final ListingAccess access;
    private final VWorldGeocoderClient geocoder;

    public BuildingLocationService(ListingAccess access, VWorldGeocoderClient geocoder) {
        this.access = access;
        this.geocoder = geocoder;
    }

    /**
     * 공식 도로명주소를 우선 사용하고, 도로명주소가 없는 기록만 공식 지번주소를 사용한다.
     *
     * @param listingId 로그인 회원이 조회할 매물 번호
     * @return 공식 주소의 경도·위도와 조회 출처
     * @throws ResponseStatusException 비로그인 401, 매물 없음 404, 공식 주소 미확인 409, 외부 조회 오류 502·503·504
     */
    public BuildingLocation locate(String listingId) {
        var listing = access.requireVisible(listingId);
        var official = listing.official;
        if (official == null || !hasText(official.buildingId())) throw unconfirmed();
        String address;
        String type;
        if (hasText(official.address())) {
            address = official.address().strip();
            type = "road";
        } else if (hasText(official.jibunAddress())) {
            address = official.jibunAddress().strip();
            type = "parcel";
        } else throw unconfirmed();
        var point = geocoder.geocode(address, type);
        return new BuildingLocation(listing.id, official.buildingId(), address, type,
            point.longitude(), point.latitude(), "EPSG:4326", "VWorld");
    }

    private static boolean hasText(String value) { return value != null && !value.isBlank(); }

    private static ResponseStatusException unconfirmed() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "먼저 건축물대장에서 공식 건물 주소를 확인해 주세요.");
    }
}
