package com.roomcrosscheck.listing.dto;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;

public record ListingRequest(
    @NotBlank @Size(max = 60) String name,
    @NotBlank @Size(max = 160) String address,
    @PositiveOrZero Long deposit,
    @PositiveOrZero Long rent,
    @PositiveOrZero Long fee,
    @DecimalMin("0.0") BigDecimal area,
    @Pattern(regexp = "전용|공급|미상") String areaType,
    @Min(-20) @Max(200) Integer floor,
    @Size(max = 10000) String original,
    /** 광고에서 시작한 등록이면 그 광고 ID. 생성할 때만 쓰고 수정 요청에서는 무시한다. */
    @Size(max = 36) String advertisementId,
    /** 등록·수정 중에 한 건축물대장 조회의 ID. 없으면 확인을 건너뛴 것이다. */
    @Size(max = 36) String officialSearchId,
    /** 조회 결과에서 고른 건물 ID. */
    @Size(max = 80) String officialBuildingId,
    /** 조회 결과에서 고른 호실 ID. 건물 정보만 확인하면 null이다. */
    @Size(max = 80) String officialUnitId
) {}
