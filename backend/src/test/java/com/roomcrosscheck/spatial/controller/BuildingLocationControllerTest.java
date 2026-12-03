package com.roomcrosscheck.spatial.controller;

import com.roomcrosscheck.auth.config.SecurityConfiguration;
import com.roomcrosscheck.spatial.dto.BuildingLocation;
import com.roomcrosscheck.spatial.service.BuildingLocationService;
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
@WebMvcTest(BuildingLocationController.class)
@Import(SecurityConfiguration.class)
class BuildingLocationControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean BuildingLocationService locations;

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
        verifyNoInteractions(locations);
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
}
