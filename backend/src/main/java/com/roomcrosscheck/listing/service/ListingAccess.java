package com.roomcrosscheck.listing.service;

import com.roomcrosscheck.auth.service.CurrentMember;
import com.roomcrosscheck.auth.service.MemberPrincipal;
import com.roomcrosscheck.listing.domain.Listing;
import com.roomcrosscheck.listing.repository.ListingRepository;
import java.util.Objects;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/**
 * 매물 ID로 접근하는 기능의 권한을 확인한다.
 * <p>매물은 로그인한 모든 회원에게 공개된다. 수정·삭제·건축물대장 저장은 등록한 회원과 관리자만 할 수 있다.
 */
@Component
public class ListingAccess {
    private final ListingRepository listings;
    private final CurrentMember member;

    public ListingAccess(ListingRepository listings, CurrentMember member) {
        this.listings = listings;
        this.member = member;
    }

    /**
     * 로그인 회원이 볼 수 있는 매물을 반환한다.
     *
     * @throws ResponseStatusException 비로그인이면 401, 없으면 404
     */
    public Listing requireVisible(String listingId) {
        member.require();
        return listings.findById(listingId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "매물을 찾지 못했습니다."));
    }

    /**
     * 로그인 회원이 관리(수정·삭제·공식 기록 저장)할 수 있는 매물을 반환한다.
     *
     * @throws ResponseStatusException 비로그인이면 401, 없으면 404, 등록자·관리자가 아니면 403
     */
    public Listing requireManageable(String listingId) {
        Listing listing = requireVisible(listingId);
        if (!canManage(listing, member.require())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "등록한 회원이나 관리자만 바꿀 수 있습니다.");
        }
        return listing;
    }

    /** 등록한 회원이거나 관리자면 true. */
    public static boolean canManage(Listing listing, MemberPrincipal actor) {
        return actor.administrator() || Objects.equals(listing.ownerId, actor.userId());
    }
}
