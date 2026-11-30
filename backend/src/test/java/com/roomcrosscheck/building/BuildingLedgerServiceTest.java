package com.roomcrosscheck.building;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.roomcrosscheck.listing.domain.Listing;
import com.roomcrosscheck.listing.dto.ListingRequest;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class BuildingLedgerServiceTest {
    final ObjectMapper mapper=new ObjectMapper();
    @Test void comparesEquivalentBaseAddressesButNotDifferentBuildingNumbers() {
        assertTrue(BuildingLedgerService.addressMatches("서울 강남구 삼성로 212, 26동 808호","서울특별시 강남구 삼성로 212 (대치동)","서울특별시 강남구 대치동 316번지"));
        assertFalse(BuildingLedgerService.addressMatches("서울 강남구 삼성로 2120","서울특별시 강남구 삼성로 212 (대치동)",""));
        assertFalse(BuildingLedgerService.addressMatches("서울 강남구 삼성로 213","서울특별시 강남구 삼성로 212 (대치동)",""));
        assertTrue(BuildingLedgerService.addressMatches("서울 강남구 대치동 316","","서울특별시 강남구 대치동 316번지"));
    }
    @Test void excludesCommonAreaAndOtherUnitsAndPreservesBasement() throws Exception {
        var rows=mapper.readTree("""
        [{"mgmBldrgstPk":"u1","dongNm":"A동","hoNm":"101호","exposPubuseGbCd":"1","area":20.5,"flrGbCd":"10","flrNo":1},
         {"mgmBldrgstPk":"u1","dongNm":"A동","hoNm":"101호","exposPubuseGbCd":"2","area":8,"flrGbCd":"20","flrNo":1},
         {"mgmBldrgstPk":"u2","dongNm":"B동","hoNm":"101호","exposPubuseGbCd":"1","area":99,"flrGbCd":"20","flrNo":1}]
        """);
        var list=new ArrayList<com.fasterxml.jackson.databind.JsonNode>(); rows.forEach(list::add);
        var units=BuildingLedgerService.units(list,"A","101");
        assertEquals(1,units.size()); assertEquals(new BigDecimal("20.5"),units.get(0).area()); assertEquals(-1,units.get(0).floor());
    }
    @Test void splitLevelUnitDoesNotInventOneFloorAndMissingAreaIsNotZero() throws Exception {
        var rows=mapper.readTree("""
        [{"mgmBldrgstPk":"u","dongNm":"1","hoNm":"201호","exposPubuseGbCd":"1","area":12,"flrGbCd":"20","flrNo":2},
         {"mgmBldrgstPk":"u","dongNm":"1","hoNm":"201호","exposPubuseGbCd":"1","area":"","flrGbCd":"20","flrNo":3}]
        """);
        var list=new ArrayList<com.fasterxml.jackson.databind.JsonNode>(); rows.forEach(list::add);
        var unit=BuildingLedgerService.units(list,"1","201").get(0);
        assertNull(unit.area()); assertNull(unit.floor());
    }
    @Test void addressMatchIgnoresProvinceNameSpacingButNotDistrictPrefix() {
        assertTrue(BuildingLedgerService.addressMatches("부산진구 대학로 46번길 39","부산광역시 부산진구 대학로46번길 39 (가야동)",""));
        assertTrue(BuildingLedgerService.addressMatches("부산 부산진구 대학로46번길 39 602호","부산광역시 부산진구 대학로46번길 39",""));
        assertTrue(BuildingLedgerService.addressMatches("강남구 삼성로 212","서울특별시 강남구 삼성로 212",""));
        assertFalse(BuildingLedgerService.addressMatches("진구 대학로 46번길 39","부산광역시 부산진구 대학로46번길 39",""));
        assertFalse(BuildingLedgerService.addressMatches("부산진구 대학로 46번길 40","부산광역시 부산진구 대학로46번길 39",""));
    }
    @Test void searchIsBoundToMemberAndForgedSelectionsAreRejected() throws Exception {
        var client=mock(BuildingLedgerClient.class);
        when(client.lookup(anyString(),any(),isNull(),isNull())).thenReturn(new BuildingLedgerClient.Lookup(List.of(mapper.readTree(
            "{\"mgmBldrgstPk\":\"b\",\"newPlatPlc\":\"서울특별시 강남구 테헤란로 152\",\"mainPurpsCdNm\":\"공동주택\",\"hhldCnt\":\"12\",\"rideUseElvtCnt\":\"1\",\"emgenUseElvtCnt\":\"1\",\"indrAutoUtcnt\":\"3\",\"oudrAutoUtcnt\":\"2\",\"strctCdNm\":\"철근콘크리트구조\",\"rserthqkDsgnApplyYn\":\"1\",\"useAprDay\":\"20130214\"}")),
            java.time.Instant.parse("2026-11-03T00:00:00Z"),false));
        var service=new BuildingLedgerService(client);
        var result=service.search(1L,new LedgerQuery("1168010100","737","0","0",null,null));
        var b=result.buildings().get(0);
        assertEquals(12,b.households()); assertEquals(2,b.elevators()); assertEquals(5,b.parking()); assertEquals(Boolean.TRUE,b.seismicDesign());
        assertThrows(ResponseStatusException.class,()->service.resolve(2L,result.searchId(),"b",null,"서울 강남구 테헤란로 152"));
        assertThrows(ResponseStatusException.class,()->service.resolve(1L,result.searchId(),"forged",null,"서울 강남구 테헤란로 152"));
        assertThrows(ResponseStatusException.class,()->service.resolve(1L,result.searchId(),"b","forged","서울 강남구 테헤란로 152"));
        var record=service.resolve(1L,result.searchId(),"b",null,"서울 강남구 테헤란로 152");
        assertTrue(record.addressMatch()); assertEquals("건물",record.scope()); assertEquals(2,record.elevators()); assertEquals("철근콘크리트구조",record.structure());
        assertThrows(ResponseStatusException.class,()->service.resolve(1L,result.searchId(),"b",null,"서울 강남구 테헤란로 152"));
    }
    @Test void unitUseIsTakenFromTheExclusiveArea() throws Exception {
        var rows=mapper.readTree("""
        [{"mgmBldrgstPk":"u","dongNm":"","hoNm":"301호","exposPubuseGbCd":"1","area":19.8,"flrGbCd":"20","flrNo":3,"mainPurpsCdNm":"제2종근린생활시설","etcPurps":"사무소"}]
        """);
        var list=new ArrayList<com.fasterxml.jackson.databind.JsonNode>(); rows.forEach(list::add);
        var unit=BuildingLedgerService.units(list,"","301").get(0);
        assertEquals("제2종근린생활시설",unit.use()); assertEquals("사무소",unit.useDetail());
    }
    @Test void editingKeepsOfficialUnlessTheAddressChanges() {
        var r=new ListingRequest("테스트","서울 테헤란로 1 301호",null,null,null,null,"미상",null,null,null,null,null,null);
        Listing listing=new Listing(r, 1L, null);
        var record=new OfficialRecord("공식","날짜","id","주소","","","","","","",1,0,"건물",null,"전용",null,true,null,null,null,null,null,null,null);
        listing.attachOfficial(record);
        assertEquals("ledger:id",listing.building);
        listing.edit(new ListingRequest("이름만 변경","서울  테헤란로 1, 301호",500L,null,null,null,"미상",null,null,null,null,null,null),null);
        assertSame(record,listing.official);
        listing.edit(new ListingRequest("이사","서울 테헤란로 2 301호",null,null,null,null,"미상",null,null,null,null,null,null),null);
        assertNull(listing.official); assertTrue(listing.building.startsWith("addr:"));
    }
}
