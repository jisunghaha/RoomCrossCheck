package com.roomcrosscheck.building;

import com.roomcrosscheck.auth.service.CurrentMember;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * SFR-006 매물 등록·수정 중에 쓰는 건축물대장 조회 API.
 * <p>매물이 없어도 로그인 회원이면 조회할 수 있다. 결과의 조회 ID는 그 회원만 10분 안에 매물 저장에 쓸 수 있다.
 * 저장된 매물의 상세 화면에서는 조회하지 않고 결과만 보여 준다.
 */
@RestController
public class OfficialSearchController {
    private final BuildingLedgerService service;
    private final CurrentMember member;

    public OfficialSearchController(BuildingLedgerService service, CurrentMember member) {
        this.service = service;
        this.member = member;
    }

    @PostMapping("/api/official/search")
    public BuildingLedgerService.SearchResult search(@Valid @RequestBody LedgerQuery query) {
        return service.search(member.requireId(), query);
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> error(ResponseStatusException e) {
        return ResponseEntity.status(e.getStatusCode()).body(Map.of("message",
            e.getReason() == null ? "공식 조회에 실패했습니다." : e.getReason()));
    }
}
