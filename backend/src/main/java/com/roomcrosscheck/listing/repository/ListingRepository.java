package com.roomcrosscheck.listing.repository;

import com.roomcrosscheck.listing.domain.Listing;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

/** 매물 저장소. 매물은 회원 전체에 공개되며, 같은 주소(동·호 포함)는 전체에서 한 건만 저장한다. */
public interface ListingRepository extends JpaRepository<Listing, String> {
    List<Listing> findAllByOrderByCreatedAtDescIdDesc();
    boolean existsByAddressKey(String addressKey);
    boolean existsByAddressKeyAndIdNot(String addressKey, String id);
    boolean existsByBuilding(String building);
    Optional<Listing> findFirstByBuildingOrderByCreatedAtDesc(String building);
    boolean existsByAdvertisementId(String advertisementId);
    List<Listing> findAllByAddressKeyIsNull();
}
