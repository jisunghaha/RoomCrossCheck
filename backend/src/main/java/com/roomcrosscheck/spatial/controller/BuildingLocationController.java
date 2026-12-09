package com.roomcrosscheck.spatial.controller;

import com.roomcrosscheck.spatial.dto.BuildingAddress;
import com.roomcrosscheck.spatial.dto.BuildingLocation;
import com.roomcrosscheck.spatial.dto.VWorldMapConfig;
import com.roomcrosscheck.spatial.service.BuildingLocationService;
import com.roomcrosscheck.listing.service.ListingAccess;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** SFR-012의 건물 위치 조회 API. 기존 매물 경로의 로그인 정책과 Service의 조회 권한 검사를 적용한다. */
@RestController
public class BuildingLocationController {
    private final BuildingLocationService locations;
    private final ListingAccess access;
    private final String mapKey;
    private final String mapDomain;

    public BuildingLocationController(BuildingLocationService locations, ListingAccess access,
            @Value("${vworld.api-key:}") String mapKey, @Value("${vworld.domain:}") String mapDomain) {
        this.locations = locations;
        this.access = access;
        this.mapKey = mapKey.strip();
        this.mapDomain = mapDomain.strip();
    }

    /** 브라우저가 VWorld 좌표 조회에 쓸 공식 주소. 좌표 변환은 국내 사용자의 브라우저에서 한다. */
    @GetMapping("/api/listings/{id}/map-address")
    public BuildingAddress mapAddress(@PathVariable String id) { return locations.address(id); }

    /** 서버 지오코딩. 국내 서버에서만 동작하며 현재 화면은 사용하지 않는다. */
    @GetMapping("/api/listings/{id}/location")
    public BuildingLocation location(@PathVariable String id) { return locations.locate(id); }

    /** 조회 가능한 매물에 한해 지도 공개 설정을 전달하며 브라우저·공유 캐시에 보관하지 않는다. */
    @GetMapping("/api/listings/{id}/map-config")
    public ResponseEntity<VWorldMapConfig> mapConfig(@PathVariable String id) {
        access.requireVisible(id);
        if (mapKey.isBlank() || mapDomain.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "VWorld 지도 설정을 확인해 주세요.");
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new VWorldMapConfig(mapKey, mapDomain));
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> error(ResponseStatusException error) {
        return ResponseEntity.status(error.getStatusCode()).body(Map.of("message",
            error.getReason() == null ? "건물 위치 조회에 실패했습니다." : error.getReason()));
    }
}
