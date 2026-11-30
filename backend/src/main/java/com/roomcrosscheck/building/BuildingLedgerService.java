package com.roomcrosscheck.building;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * SFR-006 건축물대장 조회와 SFR-007 공식 기록 생성을 담당한다.
 * <p>매물을 저장하기 전에 조회하고, 저장할 때 조회 결과를 붙인다. 조회 결과는 조회한 회원 번호와 함께 서버 메모리에
 * 10분간 보관하며, 저장 요청은 그 결과 안의 건물·호실 ID만 고를 수 있다. 공식 값 자체는 클라이언트에서 받지 않는다.
 */
@Service
public class BuildingLedgerService {
    /**
     * 표제부(동) 정보. 승강기는 승용·비상용 합계, 주차는 옥내외 기계식·자주식 대수 합계다. 자료가 없으면 null이다.
     */
    public record Building(String id,String address,String jibunAddress,String name,String dong,String use,String approvedOn,
        Integer aboveGroundFloors,Integer undergroundFloors,Integer households,Integer elevators,Integer parking,
        String structure,Boolean seismicDesign) {}
    /** 전유부(호실) 정보. use는 호실의 주용도(예: 다세대주택, 제2종근린생활시설)다. */
    public record Unit(String id,String dong,String ho,BigDecimal area,Integer floor,String reason,String use,String useDetail) {}
    public record SearchResult(String searchId,List<Building> buildings,List<Unit> units,String message,String fetchedAt,boolean cached) {}
    private record Search(Long ownerId,Instant expires,List<Building> buildings,List<Unit> units,Instant fetchedAt) {}
    private final Map<String,Search> searches=new ConcurrentHashMap<>();
    private final BuildingLedgerClient client;
    public BuildingLedgerService(BuildingLedgerClient client) { this.client=client; }

    /**
     * 지번으로 건물(과 선택한 건물의 호실)을 조회한다. 매물이 없어도 조회할 수 있다.
     *
     * @param ownerId 조회한 회원 번호. 저장 때 같은 회원인지 확인한다.
     * @return 조회 ID와 건물·호실 목록
     */
    public SearchResult search(Long ownerId,LedgerQuery query) {
        var titleResult=client.lookup("getBrTitleInfo",query,null,null);
        Instant fetchedAt=titleResult.fetchedAt();
        boolean cached=titleResult.cached();
        var buildings=titleResult.items().stream().map(n -> new Building(
            text(n,"mgmBldrgstPk"),text(n,"newPlatPlc"),text(n,"platPlc"),text(n,"bldNm"),text(n,"dongNm"),
            text(n,"mainPurpsCdNm"),text(n,"useAprDay"),integer(n,"grndFlrCnt"),integer(n,"ugrndFlrCnt"),
            integer(n,"hhldCnt"),sum(n,"rideUseElvtCnt","emgenUseElvtCnt"),
            sum(n,"indrMechUtcnt","oudrMechUtcnt","indrAutoUtcnt","oudrAutoUtcnt"),text(n,"strctCdNm"),
            "1".equals(text(n,"rserthqkDsgnApplyYn"))?Boolean.TRUE:"0".equals(text(n,"rserthqkDsgnApplyYn"))?Boolean.FALSE:null)).toList();
        List<Unit> units=List.of();
        String message=buildings.isEmpty()?"해당 지번의 건축물대장 자료가 없습니다. 선택한 주소와 지번을 확인해 주세요.":"공식 주소와 건물 동을 확인하고 선택해 주세요.";
        if (query.buildingId()!=null && !query.buildingId().isBlank()) {
            Building selected=buildings.stream().filter(b -> b.id().equals(query.buildingId())).findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,"선택한 건물이 조회 지번에 없습니다."));
            buildings=List.of(selected);
            if (query.ho()!=null && !query.ho().isBlank()) {
                String ho=query.ho().trim();
                if (ho.matches("[0-9]+")) ho+="호";
                var unitResult=client.lookup("getBrExposPubuseAreaInfo",query,selected.dong(),ho);
                // 대장에 따라 호실 이름에 '호'를 붙이지 않고 저장한 경우가 있다.
                if (unitResult.items().isEmpty() && ho.endsWith("호")) unitResult=client.lookup("getBrExposPubuseAreaInfo",query,selected.dong(),ho.substring(0,ho.length()-1));
                if (unitResult.fetchedAt().isBefore(fetchedAt)) fetchedAt=unitResult.fetchedAt();
                cached=cached || unitResult.cached();
                units=units(unitResult.items(),selected.dong(),query.ho());
                message=units.isEmpty()?"이 동·호실의 전유면적 자료가 없습니다. 건물 정보만 확인할 수 있으며 호실 면적·층수는 비교 불가로 표시됩니다.":"조회된 호실을 선택하세요. 면적과 층수는 선택한 호실의 전유 자료로만 비교합니다.";
            } else message="건물 자료를 확인했습니다. 호실을 입력해 조회하거나 건물 정보만 확인할 수 있습니다.";
        }
        searches.entrySet().removeIf(e -> e.getValue().expires().isBefore(Instant.now()));
        if (searches.size()>=500) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"조회 요청이 많습니다. 잠시 후 다시 시도해 주세요.");
        String id=UUID.randomUUID().toString();
        searches.put(id,new Search(ownerId,Instant.now().plusSeconds(600),buildings,units,fetchedAt));
        return new SearchResult(id,buildings,units,message,fetchedAt.toString(),cached);
    }

    /**
     * 조회 결과에서 고른 건물·호실로 공식 기록을 만든다. 한 번 쓴 조회 결과는 지운다.
     *
     * @param ownerId 저장하는 회원 번호. 조회한 회원과 같아야 한다.
     * @param address 매물의 등록 주소. 공식 주소와 같은지 비교한다.
     * @return 매물에 붙일 공식 기록
     * @throws ResponseStatusException 만료·다른 회원의 조회면 409, 조회하지 않은 건물·호실이면 400
     */
    public OfficialRecord resolve(Long ownerId,String searchId,String buildingId,String unitId,String address) {
        Search search=searchId==null?null:searches.get(searchId);
        if (search==null || !Objects.equals(search.ownerId(),ownerId) || search.expires().isBefore(Instant.now()))
            throw new ResponseStatusException(HttpStatus.CONFLICT,"건축물대장 조회 결과가 만료되었습니다. 다시 조회해 주세요.");
        Building b=search.buildings().stream().filter(x -> x.id().equals(buildingId)).findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,"조회한 건물을 선택해 주세요."));
        // 호실은 이번 조회에서 고른 한 건물에 속한 것만 쓸 수 있고, 클라이언트가 보낸 값은 쓰지 않는다.
        Unit u=unitId==null || unitId.isBlank()?null:search.units().stream().filter(x -> x.id().equals(unitId)).findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,"조회한 호실을 선택해 주세요."));
        if (u!=null && search.buildings().size()!=1) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        searches.remove(searchId);
        return new OfficialRecord("국토교통부 건축HUB 건축물대장",search.fetchedAt().toString(),b.id(),b.address(),b.jibunAddress(),b.name(),b.dong(),
            u==null?null:u.ho(),b.use(),b.approvedOn(),b.aboveGroundFloors(),b.undergroundFloors(),u==null?"건물":"호실",
            u==null?null:u.area(),"전용",u==null?null:u.floor(),addressMatches(address,b.address(),b.jibunAddress()),
            u==null?null:blankToNull(u.use()),u==null?null:blankToNull(u.useDetail()),b.households(),b.elevators(),b.parking(),
            blankToNull(b.structure()),b.seismicDesign());
    }

    static List<Unit> units(List<JsonNode> rows,String dong,String ho) {
        var grouped=new LinkedHashMap<String,List<JsonNode>>();
        for (JsonNode n:rows) {
            if (!unitName(text(n,"dongNm")).equals(unitName(dong)) || !unitName(text(n,"hoNm")).equals(unitName(ho))) continue;
            if (!"1".equals(text(n,"exposPubuseGbCd"))) continue;
            String key=text(n,"mgmBldrgstPk");
            if (key.isBlank()) continue;
            grouped.computeIfAbsent(key,k -> new ArrayList<>()).add(n);
        }
        return grouped.entrySet().stream().map(e -> {
            var list=e.getValue(); BigDecimal area=BigDecimal.ZERO; boolean valid=true;
            Set<Integer> floors=new HashSet<>();
            for (var n:list) {
                try { BigDecimal a=new BigDecimal(text(n,"area")); if(a.signum()<=0) valid=false; area=area.add(a); }
                catch (NumberFormatException ex) { valid=false; }
                Integer f=integer(n,"flrNo"); String gb=text(n,"flrGbCd");
                if (f!=null && f>0 && Set.of("10","20").contains(gb)) floors.add("10".equals(gb)?-f:f);
                else floors.add(null);
            }
            Integer floor=floors.size()==1?floors.iterator().next():null;
            JsonNode first=list.get(0);
            return new Unit(e.getKey(),text(first,"dongNm"),text(first,"hoNm"),valid?area:null,floor,
                floor==null?"층 정보가 없거나 여러 층에 걸친 호실입니다.":"동일 호실의 전유면적 합계 · 공용면적 제외",
                text(first,"mainPurpsCdNm"),text(first,"etcPurps"));
        }).toList();
    }
    /**
     * 등록 주소가 공식 도로명·지번 주소와 같은 건물인지 본다. 시·도 이름 생략, 띄어쓰기, 괄호 참고주소, '번지' 차이는 무시하고
     * 끝의 숫자·영문 동·층·호만 더 붙은 경우도 같은 건물로 본다.
     */
    static boolean addressMatches(String ad,String road,String jibun) {
        String a=withoutProvince(normalizeAddress(ad));
        for (String official:List.of(road,jibun)) {
            String o=withoutProvince(normalizeAddress(official));
            if (o.isBlank()) continue;
            if (a.equals(o)) return true;
            if (a.startsWith(o)) {
                String detail=a.substring(o.length());
                if (detail.matches("(?:[, ]*(?:지하)?[0-9A-Za-z-]+(?:동|층|호))+")) return true;
            }
        }
        return false;
    }
    private static String normalizeAddress(String s) {
        String value=s==null?"":s.trim();
        for (String[] p:SHORT_PROVINCES) value=value.replaceFirst("^"+p[0]+"\\s",p[1]+" ");
        return value.replaceAll("\\([^)]*\\)","").replaceAll("번지","").replaceAll("\\s+","");
    }
    // 띄어쓰기를 지운 뒤 맨 앞의 정식 시·도 이름만 지운다. 짧은 이름은 normalizeAddress에서 뒤에 공백이 있을 때만 정식 이름으로 바꾼다
    // ('부산진구'의 '부산'처럼 구 이름 일부를 시·도로 오인하지 않기 위해서다).
    private static final java.util.regex.Pattern PROVINCE=java.util.regex.Pattern.compile("^(서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원특별자치도|강원도|충청북도|충청남도|전북특별자치도|전라북도|전라남도|경상북도|경상남도|제주특별자치도)");
    private static final String[][] SHORT_PROVINCES={{"서울시?","서울특별시"},{"부산시?","부산광역시"},{"대구시?","대구광역시"},{"인천시?","인천광역시"},
        {"광주시?","광주광역시"},{"대전시?","대전광역시"},{"울산시?","울산광역시"},{"세종시?","세종특별자치시"},{"경기","경기도"},{"강원","강원도"},
        {"충북","충청북도"},{"충남","충청남도"},{"전북","전라북도"},{"전남","전라남도"},{"경북","경상북도"},{"경남","경상남도"},{"제주도?","제주특별자치도"}};
    private static String withoutProvince(String s) { return PROVINCE.matcher(s).replaceFirst(""); }
    private static String blankToNull(String s) { return s==null || s.isBlank()?null:s; }
    private static Integer sum(JsonNode n,String... keys) {
        Integer total=null;
        for (String key:keys) { Integer v=integer(n,key); if (v!=null) total=(total==null?0:total)+v; }
        return total;
    }
    private static String unitName(String s) { return s.trim().replaceAll("[\\s동호]",""); }
    private static String text(JsonNode n,String key) { return n.path(key).asText("").trim(); }
    private static Integer integer(JsonNode n,String key) { try { return Integer.valueOf(text(n,key)); } catch(Exception e) { return null; } }
}
