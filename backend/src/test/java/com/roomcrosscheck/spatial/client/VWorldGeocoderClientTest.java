package com.roomcrosscheck.spatial.client;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URLDecoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** 실제 키·외부 통신 없이 좌표 순서와 요청 인코딩, 외부 실패의 안전한 응답 변환을 검증한다. */
class VWorldGeocoderClientTest {
    private final HttpClient http = mock(HttpClient.class);
    private VWorldGeocoderClient client;

    @BeforeEach void setup() {
        client = new VWorldGeocoderClient(new ObjectMapper(), "test-key", "http://example.test", http);
    }

    @SuppressWarnings("unchecked")
    private void respond(int status, String body) throws Exception {
        HttpResponse<String> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(status);
        when(response.body()).thenReturn(body);
        when(http.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(response);
    }

    @Test void returnsLongitudeThenLatitudeAndEncodesOfficialAddressAndRegisteredDomain() throws Exception {
        respond(200, "{\"response\":{\"status\":\"OK\",\"result\":{\"point\":{\"x\":\"129.01\",\"y\":\"35.19\"}}}}");
        var point = client.geocode("부산광역시 북구 백양대로 1003", "road");
        assertEquals(129.01, point.longitude());
        assertEquals(35.19, point.latitude());
        ArgumentCaptor<HttpRequest> request = ArgumentCaptor.forClass(HttpRequest.class);
        verify(http).send(request.capture(), any());
        String query = URLDecoder.decode(request.getValue().uri().getRawQuery(), StandardCharsets.UTF_8);
        assertTrue(query.contains("address=부산광역시 북구 백양대로 1003"));
        assertTrue(query.contains("domain=http://example.test"));
        assertTrue(query.contains("type=road"));
        assertTrue(query.contains("crs=EPSG:4326"));
        assertEquals("https://api.vworld.kr/req/address", request.getValue().uri().toString().split("\\?")[0]);
        assertTrue(request.getValue().timeout().isPresent());
    }

    @Test void unconfiguredKeyOrDomainAndInvalidInputNeverCallExternalApi() {
        for (var c : new VWorldGeocoderClient[] {
            new VWorldGeocoderClient(new ObjectMapper(), "", "http://example.test", http),
            new VWorldGeocoderClient(new ObjectMapper(), "test-key", "", http),
            new VWorldGeocoderClient(new ObjectMapper(), "test-key", "http://example.test/#rooms", http)
        }) assertEquals(503, assertThrows(ResponseStatusException.class, () -> c.geocode("주소", "road")).getStatusCode().value());
        assertEquals(400, assertThrows(ResponseStatusException.class, () -> client.geocode(" ", "road")).getStatusCode().value());
        assertEquals(400, assertThrows(ResponseStatusException.class, () -> client.geocode("주소", "auto")).getStatusCode().value());
        verifyNoInteractions(http);
    }

    @Test void notFoundRemainsNotFoundWithoutFabricatingCoordinates() throws Exception {
        respond(200, "{\"response\":{\"status\":\"NOT_FOUND\"}}");
        assertEquals(404, assertThrows(ResponseStatusException.class, () -> client.geocode("없는 주소", "parcel")).getStatusCode().value());
    }

    @Test void rejectsMissingMalformedNonfiniteAndOutOfRangeCoordinates() throws Exception {
        for (String body : new String[] {"<html>gateway</html>", "null", "{}",
                "{\"response\":{\"status\":\"OK\",\"result\":{\"point\":{\"x\":\"NaN\",\"y\":\"35\"}}}}",
                "{\"response\":{\"status\":\"OK\",\"result\":{\"point\":{\"x\":\"129\",\"y\":\"91\"}}}}"}) {
            respond(200, body);
            assertEquals(502, assertThrows(ResponseStatusException.class, () -> client.geocode("주소", "road")).getStatusCode().value());
        }
    }

    @Test void upstreamErrorsNeverExposeKeyOrExternalErrorText() throws Exception {
        respond(200, "{\"response\":{\"status\":\"ERROR\",\"error\":{\"text\":\"test-key secret details\"}}}");
        var error = assertThrows(ResponseStatusException.class, () -> client.geocode("주소", "road"));
        assertEquals(502, error.getStatusCode().value());
        assertFalse(error.getReason().contains("test-key"));
        assertFalse(error.getReason().contains("secret details"));
        respond(429, "test-key");
        assertEquals(503, assertThrows(ResponseStatusException.class, () -> client.geocode("주소", "road")).getStatusCode().value());
        respond(503, "test-key");
        assertEquals(502, assertThrows(ResponseStatusException.class, () -> client.geocode("주소", "road")).getStatusCode().value());
    }

    @Test void timeoutsAndNetworkFailuresHaveDifferentSafeStatusCodes() throws Exception {
        when(http.send(any(), any())).thenThrow(new HttpTimeoutException("secret details"));
        assertEquals(504, assertThrows(ResponseStatusException.class, () -> client.geocode("주소", "road")).getStatusCode().value());
        reset(http);
        when(http.send(any(), any())).thenThrow(new IOException("secret details"));
        assertEquals(502, assertThrows(ResponseStatusException.class, () -> client.geocode("주소", "road")).getStatusCode().value());
    }

    @Test void interruptionIsPreserved() throws Exception {
        when(http.send(any(), any())).thenThrow(new InterruptedException());
        try {
            assertEquals(503, assertThrows(ResponseStatusException.class, () -> client.geocode("주소", "road")).getStatusCode().value());
            assertTrue(Thread.currentThread().isInterrupted());
        } finally { Thread.interrupted(); }
    }
}
