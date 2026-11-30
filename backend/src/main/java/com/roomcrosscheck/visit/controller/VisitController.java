package com.roomcrosscheck.visit.controller;

import com.roomcrosscheck.auth.service.CurrentMember;
import com.roomcrosscheck.listing.repository.ListingRepository;
import com.roomcrosscheck.listing.service.ListingAccess;
import com.roomcrosscheck.visit.domain.ListingVisit;
import com.roomcrosscheck.visit.dto.VisitDto.VisitRequest;
import com.roomcrosscheck.visit.dto.VisitDto.VisitResponse;
import com.roomcrosscheck.visit.repository.ListingVisitRepository;
import jakarta.validation.Valid;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * SFR-010 방문 결과 기록·조회 API.
 * <p>매물은 전체 공개지만 방문 기록은 회원 개인 자료다. 어느 매물에든 기록을 남길 수 있고,
 * 조회는 본인 기록만 돌려준다. 저장은 (매물, 회원)마다 한 건을 덮어쓴다.
 */
@RestController
public class VisitController {
    private final ListingVisitRepository visits;
    private final ListingRepository listings;
    private final ListingAccess access;
    private final CurrentMember member;

    public VisitController(ListingVisitRepository visits, ListingRepository listings, ListingAccess access,
            CurrentMember member) {
        this.visits = visits;
        this.listings = listings;
        this.access = access;
        this.member = member;
    }

    /**
     * 회원 본인의 방문 기록 전체를 매물 ID별로 반환한다.
     *
     * @return 매물 ID → 방문 기록. 아직 남아 있는 매물의 기록만 포함한다.
     */
    @GetMapping("/api/visits")
    public Map<String, VisitResponse> all() {
        Long ownerId = member.requireId();
        var rows = visits.findAllByOwnerId(ownerId);
        Set<String> existing = listings.findAllById(rows.stream().map(row -> row.listingId).toList()).stream()
            .map(listing -> listing.id).collect(Collectors.toSet());
        var result = new LinkedHashMap<String, VisitResponse>();
        for (ListingVisit row : rows) {
            if (existing.contains(row.listingId)) result.put(row.listingId, VisitResponse.from(row));
        }
        return result;
    }

    /** 매물에 대한 본인 방문 기록을 만들거나 덮어쓴다. */
    @PutMapping("/api/listings/{id}/visit")
    @Transactional
    public VisitResponse save(@PathVariable String id, @Valid @RequestBody VisitRequest request) {
        var listing = access.requireVisible(id);
        Long ownerId = member.requireId();
        ListingVisit record = visits.findByListingIdAndOwnerId(listing.id, ownerId)
            .orElseGet(() -> new ListingVisit(listing.id, ownerId));
        record.checks = new LinkedHashMap<>(request.checks());
        record.note = request.note() == null ? null : request.note().strip();
        record.visitedOn = request.visitedOn();
        return VisitResponse.from(visits.saveAndFlush(record));
    }
}
