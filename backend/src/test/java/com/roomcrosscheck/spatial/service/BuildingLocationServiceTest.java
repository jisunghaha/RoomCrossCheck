package com.roomcrosscheck.spatial.service;

import com.roomcrosscheck.building.OfficialRecord;
import com.roomcrosscheck.listing.domain.Listing;
import com.roomcrosscheck.listing.service.ListingAccess;
import com.roomcrosscheck.spatial.client.VWorldGeocoderClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** 공식 주소만 좌표 조회에 사용하고, 주소 미확인·권한 거절 시 외부 호출을 하지 않는지 검증한다. */
class BuildingLocationServiceTest {
    private final ListingAccess access = mock(ListingAccess.class);
    private final VWorldGeocoderClient geocoder = mock(VWorldGeocoderClient.class);
    private final BuildingLocationService service = new BuildingLocationService(access, geocoder);
    private Listing listing;
    private OfficialRecord official;

    @BeforeEach void setup() {
        listing = mock(Listing.class);
        listing.id = "listing-1";
        listing.address = "광고의 다른 주소";
        official = mock(OfficialRecord.class);
        when(official.buildingId()).thenReturn("building-1");
        listing.official = official;
        when(access.requireVisible("listing-1")).thenReturn(listing);
    }

    @Test void officialRoadAddressIsUsedAndAdvertisementIsUnchanged() {
        when(official.address()).thenReturn(" 공식 도로명주소 ");
        when(geocoder.geocode("공식 도로명주소", "road")).thenReturn(new VWorldGeocoderClient.Point(129.01, 35.19));
        var result = service.locate("listing-1");
        assertEquals("공식 도로명주소", result.address());
        assertEquals("building-1", result.buildingId());
        assertEquals("EPSG:4326", result.crs());
        assertEquals(129.01, result.longitude());
        assertEquals("광고의 다른 주소", listing.address);
        verify(geocoder).geocode("공식 도로명주소", "road");
        verifyNoMoreInteractions(geocoder);
    }

    @Test void missingRoadAddressUsesOfficialParcelAddress() {
        when(official.jibunAddress()).thenReturn("공식 지번주소");
        when(geocoder.geocode("공식 지번주소", "parcel")).thenReturn(new VWorldGeocoderClient.Point(129.01, 35.19));
        assertEquals("parcel", service.locate("listing-1").addressType());
        verify(geocoder).geocode("공식 지번주소", "parcel");
    }

    @Test void unconfirmedOfficialRecordNeverFallsBackToAdvertisementAddress() {
        assertEquals(409, assertThrows(ResponseStatusException.class, () -> service.locate("listing-1")).getStatusCode().value());
        when(official.address()).thenReturn("공식 주소");
        when(official.buildingId()).thenReturn("");
        assertEquals(409, assertThrows(ResponseStatusException.class, () -> service.locate("listing-1")).getStatusCode().value());
        listing.official = null;
        assertEquals(409, assertThrows(ResponseStatusException.class, () -> service.locate("listing-1")).getStatusCode().value());
        verifyNoInteractions(geocoder);
    }

    @Test void accessFailureStopsBeforeGeocoding() {
        for (HttpStatus status : new HttpStatus[] {HttpStatus.UNAUTHORIZED, HttpStatus.NOT_FOUND}) {
            doThrow(new ResponseStatusException(status)).when(access).requireVisible("listing-1");
            assertEquals(status, assertThrows(ResponseStatusException.class, () -> service.locate("listing-1")).getStatusCode());
        }
        verifyNoInteractions(geocoder);
    }

    @Test void mapAddressReturnsOfficialAddressWithoutServerGeocoding() {
        when(official.address()).thenReturn(" 공식 도로명주소 ");
        var road = service.address("listing-1");
        assertEquals("listing-1", road.listingId());
        assertEquals("building-1", road.buildingId());
        assertEquals("공식 도로명주소", road.address());
        assertEquals("road", road.addressType());
        when(official.address()).thenReturn(" ");
        when(official.jibunAddress()).thenReturn("공식 지번주소");
        assertEquals("parcel", service.address("listing-1").addressType());
        listing.official = null;
        assertEquals(409, assertThrows(ResponseStatusException.class, () -> service.address("listing-1")).getStatusCode().value());
        verifyNoInteractions(geocoder);
    }
}
