package com.roomcrosscheck.spatial.controller;

import com.roomcrosscheck.spatial.dto.BuildingLocation;
import com.roomcrosscheck.spatial.service.BuildingLocationService;
import java.util.Map;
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

    public BuildingLocationController(BuildingLocationService locations) { this.locations = locations; }

    @GetMapping("/api/listings/{id}/location")
    public BuildingLocation location(@PathVariable String id) { return locations.locate(id); }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> error(ResponseStatusException error) {
        return ResponseEntity.status(error.getStatusCode()).body(Map.of("message",
            error.getReason() == null ? "건물 위치 조회에 실패했습니다." : error.getReason()));
    }
}
