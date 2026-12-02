import { getCachedGpsEnrichment, saveCachedGpsEnrichment } from './db.js';
import { normalizeCountryName } from '../shared/geoCountries.js';

const GPS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const NOMINATIM_MIN_INTERVAL_MS = 1100;

let lastNominatimCallAt = 0;
let nominatimQueue = Promise.resolve();

export function calculateHaversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000; // Earth mean radius in metres
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function classifyGpsAccuracy(accuracyMeters) {
  if (typeof accuracyMeters !== 'number' || Number.isNaN(accuracyMeters) || accuracyMeters < 0) {
    return 'Accuracy Unreported';
  }
  if (accuracyMeters <= 25) return 'High Accuracy GPS';
  if (accuracyMeters <= 100) return 'Good GPS';
  if (accuracyMeters <= 500) return 'Moderate Accuracy (Wi-Fi / Cell)';
  return 'Poor Accuracy (Coarse Estimate — Not Exact)';
}

export function parseNominatimResponse(data) {
  if (!data || data.error || !data.address) {
    return null;
  }
  const a = data.address || {};
  const countryCode = String(a.country_code || '').toUpperCase();
  const country = normalizeCountryName({ countryCode, country: a.country || 'Unknown' });
  const state = String(a.state || a.region || 'Unknown').trim() || 'Unknown';
  const district = String(a.state_district || a.county || a.district || '').trim();
  const city = String(
    a.city || a.town || a.municipality || a.village || a.state_district || 'Unknown'
  ).trim() || 'Unknown';
  const locality = String(
    a.city_district || a.borough || a.town || a.village || ''
  ).trim();
  const subLocality = String(a.suburb || a.quarter || a.city_block || '').trim();
  const neighbourhood = String(a.neighbourhood || a.residential || a.hamlet || a.isolated_dwelling || '').trim();
  const road = String(a.road || a.pedestrian || a.street || a.footway || '').trim();
  const pinCode = String(a.postcode || '').trim();

  // Pick the most specific real area returned by Nominatim
  const exactAreaName =
    neighbourhood ||
    subLocality ||
    locality ||
    road ||
    String(data.name || '').trim() ||
    district ||
    (city !== 'Unknown' ? city : '');

  return {
    country,
    countryCode,
    state,
    district,
    city,
    locality,
    subLocality,
    neighbourhood,
    road,
    pinCode,
    exactAreaName,
    displayName: String(data.display_name || '').trim(),
  };
}

function categorizeOsmTags(tags = {}) {
  const amenity = String(tags.amenity || '').toLowerCase();
  const tourism = String(tags.tourism || '').toLowerCase();
  const shop = String(tags.shop || '').toLowerCase();
  const railway = String(tags.railway || '').toLowerCase();
  const highway = String(tags.highway || '').toLowerCase();
  const leisure = String(tags.leisure || '').toLowerCase();
  const office = String(tags.office || '').toLowerCase();
  const religion = String(tags.religion || '').toLowerCase();

  if (amenity === 'school' || amenity === 'kindergarten') return 'School';
  if (amenity === 'college') return 'College';
  if (amenity === 'university') return 'University';
  if (amenity === 'hospital' || amenity === 'clinic' || amenity === 'doctors') return 'Hospital';
  if (tourism === 'hotel' || tourism === 'guest_house' || tourism === 'hostel' || tourism === 'motel') return 'Hotel';
  if (amenity === 'restaurant' || amenity === 'cafe' || amenity === 'fast_food') return 'Restaurant';
  if (amenity === 'place_of_worship') {
    if (religion === 'hindu') return 'Temple';
    if (religion === 'muslim') return 'Mosque';
    if (religion === 'christian') return 'Church';
    return 'Place of Worship';
  }
  if (shop === 'mall' || shop === 'department_store') return 'Shopping Mall';
  if (amenity === 'marketplace' || shop === 'supermarket') return 'Market';
  if (railway === 'station' || railway === 'halt' || railway === 'subway_entrance') return 'Railway Station';
  if (highway === 'bus_stop' || amenity === 'bus_station') return 'Bus Stop';
  if (leisure === 'park' || leisure === 'garden' || leisure === 'playground' || leisure === 'stadium') return 'Park';
  if (office === 'government' || amenity === 'townhall' || amenity === 'courthouse' || amenity === 'police' || amenity === 'post_office') {
    return 'Government Office';
  }
  return 'Public Landmark';
}

function buildOsmAddress(tags = {}) {
  const parts = [
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'] || tags['addr:neighbourhood'],
    tags['addr:city'],
    tags['addr:postcode'],
  ].filter(Boolean);
  return parts.join(', ');
}

export function parseOverpassElements(elements, userLat, userLon, maxRadiusMeters = 500) {
  if (!Array.isArray(elements)) return [];
  const seen = new Set();
  const places = [];

  for (const el of elements) {
    const tags = el?.tags || {};
    const name = String(tags.name || tags['name:en'] || '').trim();
    if (!name) continue; // Never invent unnamed landmarks

    const pLat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
    const pLon = typeof el.lon === 'number' ? el.lon : el.center?.lon;
    if (typeof pLat !== 'number' || typeof pLon !== 'number') continue;

    const distanceMeters = calculateHaversineDistanceMeters(userLat, userLon, pLat, pLon);
    if (distanceMeters > maxRadiusMeters) continue;

    const category = categorizeOsmTags(tags);
    const dedupeKey = `${name.toLowerCase()}|${category}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    places.push({
      id: `${el.type || 'node'}-${el.id}`,
      name,
      category,
      distanceMeters,
      address: buildOsmAddress(tags),
      latitude: pLat,
      longitude: pLon,
    });
  }

  places.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return places.slice(0, 35);
}

async function scheduleNominatimRequest(fn) {
  const next = nominatimQueue.then(async () => {
    const wait = Math.max(0, NOMINATIM_MIN_INTERVAL_MS - (Date.now() - lastNominatimCallAt));
    if (wait > 0) {
      await new Promise((r) => setTimeout(r, wait));
    }
    lastNominatimCallAt = Date.now();
    return fn();
  });
  nominatimQueue = next.catch(() => {});
  return next;
}

export async function reverseGeocodeNominatim(lat, lon) {
  return scheduleNominatimRequest(async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&addressdetails=1&zoom=18`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'en',
          'User-Agent': 'LudoRoyale-SecurityMonitor/1.0 (https://ludoroyale.local)',
        },
      });
      if (!res.ok) return null;
      const json = await res.json();
      return parseNominatimResponse(json);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  });
}

export async function fetchNearbyPlacesOverpass(lat, lon, radiusMeters = 500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const r = Math.min(500, Math.max(50, Math.round(radiusMeters)));
    const query = `
      [out:json][timeout:10];
      (
        nwr["amenity"~"^(school|kindergarten|college|university|hospital|clinic|restaurant|cafe|place_of_worship|bus_station|marketplace|townhall|courthouse|police|post_office)$"](around:${r},${lat},${lon});
        nwr["tourism"~"^(hotel|guest_house|hostel|attraction)$"](around:${r},${lat},${lon});
        nwr["shop"~"^(mall|department_store|supermarket)$"](around:${r},${lat},${lon});
        nwr["railway"~"^(station|halt|subway_entrance)$"](around:${r},${lat},${lon});
        node["highway"="bus_stop"](around:${r},${lat},${lon});
        nwr["leisure"~"^(park|garden|playground|stadium)$"](around:${r},${lat},${lon});
        nwr["office"="government"](around:${r},${lat},${lon});
      );
      out center tags;
    `;
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        Accept: 'application/json',
        'User-Agent': 'LudoRoyale-SecurityMonitor/1.0 (https://ludoroyale.local)',
      },
      body: `data=${encodeURIComponent(query)}`,
    });
    if (!res.ok) return [];
    const json = await res.json();
    return parseOverpassElements(json?.elements || [], lat, lon, r);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export function formatGpsCacheCell(lat, lon) {
  return `${Number(lat).toFixed(4)},${Number(lon).toFixed(4)}`;
}

/**
 * Resolve human-readable address (Nominatim) + real nearby landmarks within 500m (Overpass),
 * using persistent DB cache first and recomputing exact distances against the shared point.
 */
export async function resolveGpsLocationEnrichment(lat, lon) {
  const cellKey = formatGpsCacheCell(lat, lon);
  const cached = getCachedGpsEnrichment(cellKey, GPS_CACHE_TTL_MS);
  if (cached) {
    const recomputedPlaces = (cached.nearbyPlaces || [])
      .map((p) => ({
        ...p,
        distanceMeters: calculateHaversineDistanceMeters(lat, lon, p.latitude, p.longitude),
      }))
      .filter((p) => p.distanceMeters <= 500)
      .sort((a, b) => a.distanceMeters - b.distanceMeters);

    return {
      geocode: cached.geocode || {},
      nearbyPlaces: recomputedPlaces,
      fromCache: true,
    };
  }

  const geocode = (await reverseGeocodeNominatim(lat, lon)) || {
    country: 'Unknown',
    countryCode: '',
    state: 'Unknown',
    district: '',
    city: 'Unknown',
    locality: '',
    subLocality: '',
    neighbourhood: '',
    road: '',
    pinCode: '',
    exactAreaName: '',
    displayName: '',
  };

  // Search Overpass for real identifiable places within 500m
  const nearbyPlaces = await fetchNearbyPlacesOverpass(lat, lon, 500);

  if (geocode.country !== 'Unknown' || nearbyPlaces.length > 0) {
    saveCachedGpsEnrichment(cellKey, geocode, nearbyPlaces);
  }

  return {
    geocode,
    nearbyPlaces,
    fromCache: false,
  };
}
