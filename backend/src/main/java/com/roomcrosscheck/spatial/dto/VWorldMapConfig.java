package com.roomcrosscheck.spatial.dto;

/**
 * 브라우저의 VWorld 3D 지도 로딩에 필요한 공개 설정이다.
 * <p>지도용 키는 브라우저 요청에 노출된다. 비밀 키로 취급하지 않으며 VWorld의 등록 URL 제한을 적용한다.
 */
public record VWorldMapConfig(String apiKey, String domain) {}
