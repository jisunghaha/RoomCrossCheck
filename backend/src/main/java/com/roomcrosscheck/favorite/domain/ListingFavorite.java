package com.roomcrosscheck.favorite.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

/**
 * 회원이 찜한 매물(관심 매물)을 listing_favorites 테이블에 매핑한다.
 * <p>한 회원은 같은 매물을 한 번만 찜할 수 있다. 매물이나 회원이 지워지면 함께 삭제된다
 * (외래키는 common.SchemaConstraints가 적용).
 */
@Entity
@Table(name = "listing_favorites", indexes = @Index(name = "idx_listing_favorites_user", columnList = "user_id"))
public class ListingFavorite {
    @Id
    @Column(length = 36, nullable = false, updatable = false)
    public String id = UUID.randomUUID().toString();

    @Column(name = "listing_id", length = 36, nullable = false, updatable = false)
    public String listingId;

    @Column(name = "user_id", nullable = false, updatable = false, columnDefinition = "bigint unsigned")
    public Long userId;

    @Column(name = "created_at", nullable = false, updatable = false)
    public Instant createdAt;

    protected ListingFavorite() {}

    public ListingFavorite(String listingId, Long userId) {
        this.listingId = listingId;
        this.userId = userId;
    }

    @PrePersist
    protected void initialize() { createdAt = Instant.now(); }
}
