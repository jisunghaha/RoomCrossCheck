package com.roomcrosscheck.visit.repository;

import com.roomcrosscheck.visit.domain.ListingVisit;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

/** 회원별 방문 기록 저장소. 조회는 항상 회원 번호 조건을 붙인다. */
public interface ListingVisitRepository extends JpaRepository<ListingVisit, String> {
    List<ListingVisit> findAllByOwnerId(Long ownerId);
    Optional<ListingVisit> findByListingIdAndOwnerId(String listingId, Long ownerId);

    @Modifying
    @Query("delete from ListingVisit v where v.listingId = :listingId")
    int deleteAllForListing(String listingId);
}
