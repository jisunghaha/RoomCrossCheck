package com.roomcrosscheck.listing.dto;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.roomcrosscheck.listing.domain.Listing;

/**
 * 매물 응답. 매물 필드에 요청한 회원 기준의 상태를 더한다.
 * <p>등록자 회원 번호는 노출하지 않고 본인 여부(mine)와 관리 가능 여부(editable)만 알려 준다.
 */
public final class ListingView {
    @JsonUnwrapped public final Listing listing;
    /** 요청한 회원이 등록한 매물이면 true. */
    public final boolean mine;
    /** 수정·삭제·건축물대장 저장을 할 수 있으면 true(등록자 또는 관리자). */
    public final boolean editable;
    /** 요청한 회원이 찜했으면 true. */
    public final boolean favorite;
    /** 이 매물을 찜한 회원 수. */
    public final long favoriteCount;

    public ListingView(Listing listing, boolean mine, boolean editable, boolean favorite, long favoriteCount) {
        this.listing = listing;
        this.mine = mine;
        this.editable = editable;
        this.favorite = favorite;
        this.favoriteCount = favoriteCount;
    }
}
