package com.roomcrosscheck.listing.controller;

import com.roomcrosscheck.auth.service.CurrentMember;
import com.roomcrosscheck.auth.service.MemberPrincipal;
import com.roomcrosscheck.building.BuildingLedgerService;
import com.roomcrosscheck.building.OfficialRecord;
import com.roomcrosscheck.favorite.domain.ListingFavorite;
import com.roomcrosscheck.favorite.repository.ListingFavoriteRepository;
import com.roomcrosscheck.listing.domain.Advertisement;
import com.roomcrosscheck.listing.domain.BuildingKey;
import com.roomcrosscheck.listing.domain.Listing;
import com.roomcrosscheck.listing.dto.ListingRequest;
import com.roomcrosscheck.listing.dto.ListingView;
import com.roomcrosscheck.listing.repository.AdvertisementRepository;
import com.roomcrosscheck.listing.repository.ListingRepository;
import com.roomcrosscheck.listing.service.ListingAccess;
import com.roomcrosscheck.visit.repository.ListingVisitRepository;

import jakarta.validation.Valid;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * SFR-008 저장 매물과 SFR-011 관심 매물(찜) API.
 * <p>매물은 로그인한 모든 회원에게 공개된다. 수정·삭제는 등록한 회원과 관리자만 할 수 있다.
 * 같은 주소(동·호 포함)는 전체에서 한 건만 등록할 수 있고, 한 광고로는 매물을 하나만 만든다.
 * DB 고유 제약도 같은 규칙을 강제하므로 동시 요청도 막힌다. 매물을 등록하면 등록자의 관심 매물에 자동으로 들어간다.
 * 건축물대장 확인은 등록·수정 요청에 조회 결과(조회 ID·건물·호실)를 함께 보내 저장과 동시에 붙인다.
 */
@RestController
@RequestMapping("/api/listings")
public class ListingController {
    private final ListingRepository repository;
    private final ListingAccess access;
    private final CurrentMember member;
    private final ListingVisitRepository visits;
    private final ListingFavoriteRepository favorites;
    private final AdvertisementRepository advertisements;
    private final BuildingLedgerService ledger;

    public ListingController(ListingRepository repository, ListingAccess access, CurrentMember member,
            ListingVisitRepository visits, ListingFavoriteRepository favorites, AdvertisementRepository advertisements,
            BuildingLedgerService ledger) {
        this.ledger = ledger;
        this.repository = repository;
        this.access = access;
        this.member = member;
        this.visits = visits;
        this.favorites = favorites;
        this.advertisements = advertisements;
    }

    /** 전체 매물을 최신순으로 반환한다. 각 매물에 본인 여부·관리 가능 여부·찜 상태·찜 수를 붙인다. */
    @GetMapping public List<ListingView> all() {
        MemberPrincipal actor = member.require();
        Set<String> mine = favorites.findAllByUserId(actor.userId()).stream()
            .map(favorite -> favorite.listingId).collect(Collectors.toSet());
        Map<String, Long> counts = counts();
        return repository.findAllByOrderByCreatedAtDescIdDesc().stream()
            .map(listing -> view(listing, actor, mine.contains(listing.id), counts.getOrDefault(listing.id, 0L)))
            .toList();
    }

    @GetMapping("/{id}") public ListingView one(@PathVariable String id) {
        Listing listing = access.requireVisible(id);
        return view(listing, member.require());
    }

    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public ListingView create(@Valid @RequestBody ListingRequest request) {
        MemberPrincipal actor = member.require();
        String advertisementId = request.advertisementId() == null || request.advertisementId().isBlank()
            ? null : request.advertisementId();
        if (advertisementId != null) {
            Advertisement ad = advertisements.findById(advertisementId)
                .filter(found -> Objects.equals(found.ownerId, actor.userId()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "광고 원본을 찾지 못했습니다."));
            if (ad.status != Advertisement.Status.REVIEWED) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "추출 값을 확인·저장한 광고만 매물로 등록할 수 있습니다.");
            }
            if (repository.existsByAdvertisementId(advertisementId)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "이 광고로 이미 등록한 매물이 있습니다.");
            }
        }
        if (repository.existsByAddressKey(BuildingKey.ofFullAddress(request.address()))) throw duplicateAddress();
        OfficialRecord official = official(request, actor.userId());
        Listing listing = new Listing(request, actor.userId(), advertisementId);
        listing.attachOfficial(official);
        Listing saved = repository.saveAndFlush(listing);
        favorites.saveAndFlush(new ListingFavorite(saved.id, actor.userId()));
        return view(saved, actor);
    }

    /** 수정 요청의 광고 ID는 무시한다. 주소를 바꿔 다른 매물과 겹치면 409다. */
    @PatchMapping("/{id}") public ListingView update(@PathVariable String id, @Valid @RequestBody ListingRequest request) {
        Listing listing = access.requireManageable(id);
        if (repository.existsByAddressKeyAndIdNot(BuildingKey.ofFullAddress(request.address()), listing.id)) {
            throw duplicateAddress();
        }
        listing.edit(request, official(request, member.requireId()));
        return view(repository.saveAndFlush(listing), member.require());
    }

    /** 매물과 그 매물의 찜·방문 기록을 함께 삭제한다. 건물 단위 공개 후기는 유지한다. */
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@PathVariable String id) {
        Listing listing = access.requireManageable(id);
        visits.deleteAllForListing(listing.id);
        favorites.deleteAllForListing(listing.id);
        repository.delete(listing);
    }

    /** 관심 매물로 찜한다. 이미 찜했으면 그대로 둔다. */
    @PutMapping("/{id}/favorite")
    @Transactional
    public ListingView favorite(@PathVariable String id) {
        Listing listing = access.requireVisible(id);
        Long userId = member.requireId();
        if (!favorites.existsByListingIdAndUserId(listing.id, userId)) {
            favorites.saveAndFlush(new ListingFavorite(listing.id, userId));
        }
        return view(listing, member.require());
    }

    /** 찜을 해제한다. 찜하지 않았어도 성공으로 처리한다. */
    @DeleteMapping("/{id}/favorite")
    @Transactional
    public ListingView unfavorite(@PathVariable String id) {
        Listing listing = access.requireVisible(id);
        favorites.deleteFavorite(listing.id, member.requireId());
        return view(listing, member.require());
    }

    /** 요청에 조회 결과가 있으면 서버 보관 결과로 공식 기록을 만든다. 없으면 null(확인 건너뜀)이다. */
    private OfficialRecord official(ListingRequest request, Long ownerId) {
        if (request.officialSearchId() == null || request.officialSearchId().isBlank()) return null;
        return ledger.resolve(ownerId, request.officialSearchId(), request.officialBuildingId(), request.officialUnitId(),
            request.address().trim());
    }

    private ListingView view(Listing listing, MemberPrincipal actor) {
        boolean favorite = favorites.existsByListingIdAndUserId(listing.id, actor.userId());
        return view(listing, actor, favorite, counts().getOrDefault(listing.id, 0L));
    }

    private static ListingView view(Listing listing, MemberPrincipal actor, boolean favorite, long count) {
        return new ListingView(listing, Objects.equals(listing.ownerId, actor.userId()),
            ListingAccess.canManage(listing, actor), favorite, count);
    }

    private Map<String, Long> counts() {
        Map<String, Long> counts = new HashMap<>();
        for (Object[] row : favorites.countByListing()) counts.put((String) row[0], (Long) row[1]);
        return counts;
    }

    private static ResponseStatusException duplicateAddress() {
        return new ResponseStatusException(HttpStatus.CONFLICT,
            "같은 주소·호실의 매물이 이미 등록돼 있습니다. 매물 둘러보기에서 찾아 관심 매물로 찜해 주세요.");
    }
}
