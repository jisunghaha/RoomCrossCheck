package com.roomcrosscheck.spatial.controller;

import com.roomcrosscheck.auth.config.SecurityConfiguration;
import com.roomcrosscheck.spatial.dto.BuildingAddress;
import com.roomcrosscheck.spatial.dto.BuildingLocation;
import com.roomcrosscheck.spatial.service.BuildingLocationService;
import com.roomcrosscheck.listing.service.ListingAccess;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** 기존 보안 필터로 비로그인 좌표 조회를 차단하고 로그인 응답과 오류 계약을 확인한다. */
@WebMvcTest(value = BuildingLocationController.class, properties = {"vworld.api-key=test-map-key", "vworld.domain=http://example.test"})
@Import(SecurityConfiguration.class)
class BuildingLocationControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean BuildingLocationService locations;
    @MockitoBean ListingAccess access;

    private MockHttpSession memberSession() {
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated("member", null,
            List.of(new SimpleGrantedAuthority("ROLE_USER"))));
        var session = new MockHttpSession();
        session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, context);
        return session;
    }

    @Test void guestCannotQueryCoordinates() throws Exception {
        mvc.perform(get("/api/listings/listing-1/location")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/listings/listing-1/map-config")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/listings/listing-1/map-address")).andExpect(status().isUnauthorized());
        verifyNoInteractions(locations);
        verifyNoInteractions(access);
    }

    @Test void memberReceivesCoordinatesWithoutApiKey() throws Exception {
        when(locations.locate("listing-1")).thenReturn(new BuildingLocation("listing-1", "building-1", "공식 주소", "road",
            129.01, 35.19, "EPSG:4326", "VWorld"));
        mvc.perform(get("/api/listings/listing-1/location").session(memberSession()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.longitude").value(129.01))
            .andExpect(jsonPath("$.latitude").value(35.19)).andExpect(jsonPath("$.apiKey").doesNotExist());
    }

    @Test void unconfirmedAddressIsReportedAsConflict() throws Exception {
        when(locations.locate("listing-1")).thenThrow(new ResponseStatusException(HttpStatus.CONFLICT, "공식 주소 확인 필요"));
        mvc.perform(get("/api/listings/listing-1/location").session(memberSession()))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.message").value("공식 주소 확인 필요"));
    }

    @Test void mapSettingsRequireListingAccessAndAreNotCached() throws Exception {
        mvc.perform(get("/api/listings/listing-1/map-config").session(memberSession()))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(jsonPath("$.apiKey").value("test-map-key"))
            .andExpect(jsonPath("$.domain").value("http://example.test"));
        verify(access).requireVisible("listing-1");
        verifyNoInteractions(locations);
    }

    @Test void missingListingDoesNotExposeMapSettings() throws Exception {
        when(access.requireVisible("absent")).thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND, "매물 없음"));
        mvc.perform(get("/api/listings/absent/map-config").session(memberSession()))
            .andExpect(status().isNotFound()).andExpect(jsonPath("$.apiKey").doesNotExist());
    }

    @Test void missingSettingsAreUnavailableAfterAccessCheck() {
        var controller = new BuildingLocationController(locations, access, "", "");
        var error = org.junit.jupiter.api.Assertions.assertThrows(ResponseStatusException.class, () -> controller.mapConfig("listing-1"));
        org.junit.jupiter.api.Assertions.assertEquals(HttpStatus.SERVICE_UNAVAILABLE, error.getStatusCode());
        verify(access).requireVisible("listing-1");
    }

    @Test void memberReceivesOfficialAddressForBrowserGeocoding() throws Exception {
        when(locations.address("listing-1")).thenReturn(new BuildingAddress("listing-1", "building-1", "공식 주소", "road"));
        mvc.perform(get("/api/listings/listing-1/map-address").session(memberSession()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.address").value("공식 주소"))
            .andExpect(jsonPath("$.addressType").value("road")).andExpect(jsonPath("$.apiKey").doesNotExist());
        verify(locations, never()).locate(anyString());
    }
}
