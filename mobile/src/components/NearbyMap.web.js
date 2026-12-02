/* Web map and distance-sorted listings. Native uses NearbyMap.js. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import 'leaflet/dist/leaflet.css';
import ListingCard from './ListingCard';
import { Button, Empty, Row, Txt, useColumn, useIsWide } from './ui';
import { formatPKR, pick, useI18n } from '../i18n';
import { colors, radius } from '../theme';
import { groupListingPoints, hasListingPoint } from '../data/listingLocations';

const OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const customUrl = process.env.EXPO_PUBLIC_MAP_TILE_URL?.trim();
const customCredit = process.env.EXPO_PUBLIC_MAP_ATTRIBUTION?.trim();

function tileOptions() {
  if (!customUrl || customUrl === OSM_URL) return { url: OSM_URL, attribution: OSM_CREDIT };
  if (!customCredit || !/^https:\/\/[^\s]+$/.test(customUrl) ||
      !['{z}', '{x}', '{y}'].every((token) => customUrl.includes(token))) {
    throw new Error('Invalid map tile configuration');
  }
  const credit = document.createElement('span');
  credit.textContent = customCredit;
  return { url: customUrl, attribution: credit.innerHTML };
}

function fitArea(L, map, lat, lng, radiusKm) {
  map.fitBounds(L.latLng(lat, lng).toBounds((radiusKm ?? 100) * 2000), { padding: [12, 12], maxZoom: 13, animate: false });
}

function popupRow(listing, lang, t) {
  const row = document.createElement('div');
  row.dataset.listingId = listing.id;
  row.style.padding = '8px 0';
  const title = document.createElement('strong');
  title.textContent = pick(listing.cropName, lang);
  const details = document.createElement('div');
  details.textContent = `${listing.quantity} ${t('maund')} · ${t('rs')} ${formatPKR(listing.askingPrice)} / ${t('maund')}`;
  const seller = document.createElement('div');
  seller.textContent = [listing.farmer?.name, pick(listing.districtName, lang)].filter(Boolean).join(' · ');
  const link = document.createElement('a');
  const href = `/listing/${encodeURIComponent(listing.id)}`;
  link.href = href;
  link.textContent = t('viewListing');
  link.onclick = (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    router.push(href);
  };
  row.append(title, details, seller, link);
  return row;
}

export default function NearbyMap({ center, userPosition, radiusKm, items, ready, onSelectLocation }) {
  const { t, lang } = useI18n();
  const column = useColumn();
  const wide = useIsWide();
  const host = useRef(null);
  const latestArea = useRef(null);
  const listingMarkers = useRef(new Map());
  const points = useMemo(() => groupListingPoints(items), [items]);
  const [instance, setInstance] = useState(null);
  const [status, setStatus] = useState('loading');
  const [attempt, setAttempt] = useState(0);
  const { lat, lng } = center;

  useEffect(() => {
    latestArea.current = { lat, lng, radiusKm };
  }, [lat, lng, radiusKm]);

  useEffect(() => {
    let active = true;
    let map;
    let observer;
    let tiles;
    let tilesLoaded = 0;
    let tileTimeout;
    import('leaflet').then((module) => {
      if (!active || !host.current) return;
      const L = module.default ?? module;
      const { lat, lng, radiusKm } = latestArea.current;
      map = L.map(host.current, { center: [lat, lng], zoom: 9, maxZoom: 19 });
      fitArea(L, map, lat, lng, radiusKm);
      observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
      observer.observe(host.current);
      setInstance({ L, map });
      const { url, attribution } = tileOptions();
      tiles = L.tileLayer(url, { attribution, maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin' });
      tiles.on('loading', () => {
        clearTimeout(tileTimeout);
        tilesLoaded = 0;
        setStatus('loading');
        tileTimeout = setTimeout(() => setStatus(tilesLoaded ? null : 'mapTilesError'), 12000);
      });
      tiles.on('tileload', () => { tilesLoaded += 1; });
      tiles.on('load', () => {
        clearTimeout(tileTimeout);
        setStatus(tilesLoaded ? null : 'mapTilesError');
      });
      tiles.addTo(map);
    }).catch(() => { if (active) setStatus('mapTilesError'); });
    return () => {
      active = false;
      clearTimeout(tileTimeout);
      observer?.disconnect();
      tiles?.off();
      map?.remove();
    };
  }, [attempt]);

  useEffect(() => {
    if (!instance) return;
    const { L, map } = instance;
    fitArea(L, map, lat, lng, radiusKm);
    if (radiusKm === null) return;
    const area = L.circle([lat, lng], { radius: radiusKm * 1000, color: colors.field, fillOpacity: 0.08, interactive: false }).addTo(map);
    return () => area.remove();
  }, [instance, lat, lng, radiusKm]);

  useEffect(() => {
    if (!instance || !ready || !points.length) return;
    const { L, map } = instance;
    map.invalidateSize({ pan: false });
    map.fitBounds(L.latLngBounds(points.map((point) => [point.lat, point.lng])),
      { padding: [34, 34], maxZoom: 13, animate: false });
  }, [instance, points, ready]);

  useEffect(() => {
    if (!instance) return;
    const { L, map } = instance;
    const markers = L.layerGroup().addTo(map);
    if (userPosition) {
      const location = document.createElement('span');
      location.textContent = t('mapYourLocation');
      L.circleMarker([userPosition.lat, userPosition.lng], { radius: 7, color: '#fff', fillColor: '#176aca', fillOpacity: 1 })
        .bindTooltip(location).addTo(markers);
    }
    const byId = new Map();
    for (const point of points) {
      const popup = document.createElement('div');
      for (const listing of point.items) popup.append(popupRow(listing, lang, t));
      const size = point.items.length > 1 ? 28 : 20;
      const label = point.items.length > 1 ? t('mapSharedLocation', { count: point.items.length }) : pick(point.items[0].cropName, lang);
      const count = point.items.length > 1 ? point.items.length : '';
      const icon = L.divIcon({
        className: '',
        html: `<span style="box-sizing:border-box;display:grid;place-items:center;width:${size}px;height:${size}px;background:${colors.field};color:white;border:2px solid white;border-radius:50%;box-shadow:0 1px 4px #0008">${count}</span>`,
        iconSize: [size, size],
      });
      const marker = L.marker([point.lat, point.lng], { title: label, alt: label, icon })
        .bindPopup(popup, { maxHeight: 190 }).addTo(markers);
      marker.getElement()?.setAttribute('aria-label', label);
      for (const listing of point.items) byId.set(listing.id, marker);
    }
    listingMarkers.current = byId;
    return () => {
      markers.remove();
      listingMarkers.current = new Map();
    };
  }, [instance, points, userPosition, lang, t]);

  function showListing(listing) {
    const marker = listingMarkers.current.get(listing.id);
    if (!marker || !instance) return;
    host.current?.scrollIntoView({ block: 'nearest' });
    instance.map.setView(marker.getLatLng(), Math.max(12, instance.map.getZoom()), { animate: false });
    marker.openPopup();
    const element = marker.getPopup().getElement();
    const row = [...(element?.querySelectorAll('[data-listing-id]') || [])].find((entry) => entry.dataset.listingId === listing.id);
    if (row) {
      const scroll = row.closest('.leaflet-popup-scrolled');
      if (scroll) scroll.scrollTop = row.offsetTop - scroll.offsetTop;
      row.querySelector('a')?.focus({ preventScroll: true });
    }
  }

  function selectArea() {
    if (!instance) return;
    const location = instance.map.getCenter().wrap();
    onSelectLocation({ lat: Math.max(-85, Math.min(85, location.lat)), lng: location.lng });
  }

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={column}>
      <View style={{ borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.rule }}>
        <div ref={host} role="region" aria-label={t('nearbyCrops')} style={{ width: '100%', height: wide ? 410 : 310, background: colors.slip, isolation: 'isolate' }} />
      </View>
      <Row style={{ flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between', marginVertical: 12 }}>
        <Button icon="map-search-outline" variant="secondary" title={t('mapSearchArea')} onPress={selectArea} disabled={!instance} />
        {status ? <Txt size={13} muted accessibilityLiveRegion="polite">{t(status === 'loading' ? 'mapLoadingTiles' : status)}</Txt> : null}
        {status === 'mapTilesError' ? <Button variant="secondary" title={t('retry')} onPress={() => {
          setInstance(null);
          setStatus('loading');
          setAttempt((value) => value + 1);
        }} /> : null}
      </Row>
      {ready && !points.length ? <Empty text={t('mapNoLocations')} icon="map-marker-off-outline" /> : null}
      {items.length ? (
        <Row style={{ flexWrap: 'wrap', alignItems: 'stretch', marginHorizontal: -5 }}>
          {items.map((listing) => (
            <View key={listing.id} style={{ width: wide ? '50%' : '100%', paddingHorizontal: 5 }}>
              <ListingCard listing={listing} />
              {hasListingPoint(listing) ? (
                <Button small variant="secondary" icon="map-marker-outline" title={t('mapShowListing')}
                  disabled={!instance} onPress={() => showListing(listing)} style={{ alignSelf: 'flex-start', marginTop: 6 }} />
              ) : <Txt muted size={13} style={{ padding: 6 }}>{t('mapListingUnavailable')}</Txt>}
            </View>
          ))}
        </Row>
      ) : null}
    </ScrollView>
  );
}

export const OVERLAY_PANEL = false;
