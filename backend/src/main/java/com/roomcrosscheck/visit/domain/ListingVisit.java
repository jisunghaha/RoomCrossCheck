package com.roomcrosscheck.visit.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * SFR-010 회원 한 명이 매물 한 곳에 남긴 개인 방문 기록을 listing_visits 테이블에 매핑한다.
 * <p>매물이 전체 공개되므로 같은 매물에 여러 회원이 각자 기록을 남긴다. (매물, 회원) 쌍마다 한 건이며
 * 고유 제약과 외래키는 common.SchemaConstraints가 적용한다. 이전 visit_records 자료는 시작할 때 옮겨 온다.
 * 체크 결과의 키는 회원 체크리스트 항목 ID이고, 공개 후기와 공유하지 않는다.
 */
@Entity
@Table(name = "listing_visits", indexes = @Index(name = "idx_listing_visits_owner", columnList = "owner_id"))
public class ListingVisit {
    @Id
    @Column(length = 36, nullable = false, updatable = false)
    public String id = UUID.randomUUID().toString();

    @Column(name = "listing_id", length = 36, nullable = false, updatable = false)
    public String listingId;

    /** 기록을 남긴 회원의 users.id. 매물 등록자와 다를 수 있다. */
    @Column(name = "owner_id", nullable = false, updatable = false, columnDefinition = "bigint unsigned")
    public Long ownerId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "json")
    public Map<String, Boolean> checks = new LinkedHashMap<>();

    @Column(length = 2000)
    public String note;

    @Column(name = "visited_on")
    public LocalDate visitedOn;

    @Column(name = "updated_at", nullable = false)
    public Instant updatedAt;

    @Version
    public long version;

    protected ListingVisit() {}

    public ListingVisit(String listingId, Long ownerId) {
        this.listingId = listingId;
        this.ownerId = ownerId;
    }

    @PrePersist @PreUpdate
    protected void touch() { updatedAt = Instant.now(); }
}
