package com.roomcrosscheck.spatial.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/** VWorld 지오코더로 주소를 WGS84 경도·위도로 변환한다. 키와 외부 오류 원문은 응답·로그에 남기지 않는다. */
@Component
public class VWorldGeocoderClient {
    private final ObjectMapper mapper;
    private final HttpClient http;
    private final String key;
    private final String domain;

    @Autowired
    public VWorldGeocoderClient(ObjectMapper mapper,
            @Value("${vworld.api-key:}") String key, @Value("${vworld.domain:}") String domain) {
        this(mapper, key, domain, HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
    }

    VWorldGeocoderClient(ObjectMapper mapper, String key, String domain, HttpClient http) {
        this.mapper = mapper;
        this.key = key.strip();
        this.domain = domain.strip();
        this.http = http;
    }

    /** 주소 유형을 명시해 조회한다. 도로명 검색 실패를 임의의 인근 위치로 대체하지 않는다. */
    public Point geocode(String address, String type) {
        if (address == null || address.isBlank() || !("road".equals(type) || "parcel".equals(type))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "주소와 주소 유형을 확인해 주세요.");
        }
        if (key.isBlank() || !validDomain()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "VWorld 인증키와 등록한 서비스 URL 설정을 확인해 주세요.");
        }
        Map<String, String> params = new LinkedHashMap<>();
        params.put("service", "address");
        params.put("request", "getcoord");
        params.put("version", "2.0");
        params.put("crs", "EPSG:4326");
        params.put("format", "json");
        params.put("type", type);
        params.put("address", address.strip());
        params.put("key", key);
        params.put("domain", domain);
        String query = params.entrySet().stream()
            .map(e -> encode(e.getKey()) + "=" + encode(e.getValue())).collect(Collectors.joining("&"));
        HttpRequest request = HttpRequest.newBuilder(URI.create("https://api.vworld.kr/req/address?" + query))
            .timeout(Duration.ofSeconds(10)).header("Accept", "application/json").GET().build();
        try {
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() == 429) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "VWorld 조회 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.");
            }
            if (response.statusCode() != 200) throw upstream();
            JsonNode root = mapper.readTree(response.body());
            JsonNode result = root == null ? mapper.createObjectNode() : root.path("response");
            String status = result.path("status").asText();
            if ("NOT_FOUND".equals(status)) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "공식 주소에 해당하는 좌표를 찾지 못했습니다.");
            }
            if (!"OK".equals(status)) throw upstream();
            JsonNode point = result.path("result").path("point");
            double longitude = Double.parseDouble(point.path("x").asText());
            double latitude = Double.parseDouble(point.path("y").asText());
            if (!Double.isFinite(longitude) || !Double.isFinite(latitude)
                    || longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) throw upstream();
            return new Point(longitude, latitude);
        } catch (HttpTimeoutException error) {
            throw new ResponseStatusException(HttpStatus.GATEWAY_TIMEOUT, "VWorld 좌표 조회 시간이 초과되었습니다.");
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "좌표 조회가 중단되었습니다.");
        } catch (IOException | IllegalArgumentException error) {
            throw upstream();
        }
    }

    private boolean validDomain() {
        try {
            URI value = URI.create(domain);
            return ("http".equals(value.getScheme()) || "https".equals(value.getScheme()))
                && value.getHost() != null && value.getUserInfo() == null
                && value.getQuery() == null && value.getFragment() == null
                && (value.getPath().isEmpty() || "/".equals(value.getPath()));
        } catch (IllegalArgumentException error) { return false; }
    }

    private static String encode(String value) { return URLEncoder.encode(value, StandardCharsets.UTF_8); }

    private static ResponseStatusException upstream() {
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY,
            "VWorld 좌표 조회에 실패했습니다. 인증키·서비스 URL 설정과 주소를 확인해 주세요.");
    }

    /** x는 경도, y는 위도다. 높이와 호실의 창문 위치는 포함하지 않는다. */
    public record Point(double longitude, double latitude) {}
}
