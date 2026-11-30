package com.roomcrosscheck.favorite.repository;

import com.roomcrosscheck.favorite.domain.ListingFavorite;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

/** 관심 매물 저장소. */
public interface ListingFavoriteRepository extends JpaRepository<ListingFavorite, String> {
    List<ListingFavorite> findAllByUserId(Long userId);
    boolean existsByListingIdAndUserId(String listingId, Long userId);

    @Modifying
    @Query("delete from ListingFavorite f where f.listingId = :listingId and f.userId = :userId")
    int deleteFavorite(String listingId, Long userId);

    @Modifying
    @Query("delete from ListingFavorite f where f.listingId = :listingId")
    int deleteAllForListing(String listingId);

    /** 매물별 찜 수. 결과 행은 [매물 ID, 개수]. */
    @Query("select f.listingId, count(f) from ListingFavorite f group by f.listingId")
    List<Object[]> countByListing();
}
