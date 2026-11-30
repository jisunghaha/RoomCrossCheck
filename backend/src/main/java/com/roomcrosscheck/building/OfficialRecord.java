package com.roomcrosscheck.building;

import java.math.BigDecimal;

/**
 * 매물에 붙인 건축물대장 공식 기록. listings.official JSON 컬럼에 저장한다.
 * <p>건물(표제부) 정보와, 호실을 고른 경우 그 호실(전유부)의 면적·층·용도를 담는다. 이 필드들이 생기기 전에
 * 저장한 기록은 새 필드가 null이다. 승강기는 승용·비상용 합계, 주차는 옥내외 기계식·자주식 대수 합계다.
 *
 * @param unitUse 호실 주용도(예: 다세대주택, 제2종근린생활시설). 근린생활시설이면 주거용이 아닐 수 있다.
 * @param seismicDesign 내진설계 적용 여부, 자료가 없으면 null
 */
public record OfficialRecord(String source, String date, String buildingId,
    String address, String jibunAddress, String buildingName, String dong, String ho,
    String use, String approvedOn, Integer aboveGroundFloors, Integer undergroundFloors,
    String scope, BigDecimal area, String areaType, Integer floor, boolean addressMatch,
    String unitUse, String unitUseDetail, Integer households, Integer elevators, Integer parking,
    String structure, Boolean seismicDesign) {}
