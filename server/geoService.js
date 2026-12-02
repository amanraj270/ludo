import crypto from 'node:crypto';
import { getCachedGeoByIpHash, saveCachedGeoByIpHash } from './db.js';
import { normalizeCountryName, resolveContinent } from '../shared/geoCountries.js';

const GEO_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const INDIA_STATE_ALIASES = new Map([
  ['andaman and nicobar islands', 'Andaman and Nicobar'],
  ['andaman & nicobar islands', 'Andaman and Nicobar'],
  ['andaman and nicobar', 'Andaman and Nicobar'],
  ['andhra pradesh', 'Andhra Pradesh'],
  ['arunachal pradesh', 'Arunachal Pradesh'],
  ['assam', 'Assam'],
  ['bihar', 'Bihar'],
  ['chandigarh', 'Chandigarh'],
  ['chhattisgarh', 'Chhattisgarh'],
  ['chattisgarh', 'Chhattisgarh'],
  ['dadra and nagar haveli and daman and diu', 'Dadra and Nagar Haveli and Daman and Diu'],
  ['dadra & nagar haveli', 'Dadra and Nagar Haveli and Daman and Diu'],
  ['daman and diu', 'Dadra and Nagar Haveli and Daman and Diu'],
  ['delhi', 'Delhi'],
  ['nct of delhi', 'Delhi'],
  ['national capital territory of delhi', 'Delhi'],
  ['new delhi', 'Delhi'],
  ['goa', 'Goa'],
  ['gujarat', 'Gujarat'],
  ['haryana', 'Haryana'],
  ['himachal pradesh', 'Himachal Pradesh'],
  ['jammu and kashmir', 'Jammu and Kashmir'],
  ['jammu & kashmir', 'Jammu and Kashmir'],
  ['jharkhand', 'Jharkhand'],
  ['karnataka', 'Karnataka'],
  ['kerala', 'Kerala'],
  ['ladakh', 'Ladakh'],
  ['lakshadweep', 'Lakshadweep'],
  ['madhya pradesh', 'Madhya Pradesh'],
  ['maharashtra', 'Maharashtra'],
  ['manipur', 'Manipur'],
  ['meghalaya', 'Meghalaya'],
  ['mizoram', 'Mizoram'],
  ['nagaland', 'Nagaland'],
  ['odisha', 'Odisha'],
  ['orissa', 'Odisha'],
  ['puducherry', 'Puducherry'],
  ['pondicherry', 'Puducherry'],
  ['punjab', 'Punjab'],
  ['rajasthan', 'Rajasthan'],
  ['sikkim', 'Sikkim'],
  ['tamil nadu', 'Tamil Nadu'],
  ['tamilnadu', 'Tamil Nadu'],
  ['telangana', 'Telangana'],
  ['tripura', 'Tripura'],
  ['uttar pradesh', 'Uttar Pradesh'],
  ['uttarakhand', 'Uttarakhand'],
  ['uttaranchal', 'Uttarakhand'],
  ['west bengal', 'West Bengal'],
]);

export function normalizeIndianStateName(countryCode, rawState) {
  const clean = String(rawState || '').trim();
  if (!clean) return 'Unknown';
  if (String(countryCode || '').toUpperCase() !== 'IN') return clean;
  const canonical = INDIA_STATE_ALIASES.get(clean.toLowerCase());
  return canonical || clean;
}

export function extractClientIp(req) {
  const cfIp = req.headers['cf-connecting-ip'];
  const realIp = req.headers['x-real-ip'];
  const fwd = req.headers['x-forwarded-for'];
  const candidate =
    (typeof cfIp === 'string' && cfIp.trim()) ||
    (typeof realIp === 'string' && realIp.trim()) ||
    (Array.isArray(fwd) ? fwd[0] : String(fwd || '')).split(',')[0].trim() ||
    req.ip ||
    req.socket?.remoteAddress ||
    '';

  let clean = String(candidate).trim().replace(/^::ffff:/i, '');
  // Strip IPv4 port suffix if present (e.g. "203.0.113.10:54321")
  if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(clean)) {
    clean = clean.split(':')[0];
  }
  // Handle bracketed IPv6 with optional port
  if (clean.startsWith('[')) {
    const endIdx = clean.indexOf(']');
    if (endIdx !== -1) clean = clean.slice(1, endIdx);
  }
  return clean || '127.0.0.1';
}

export function maskIpValue(ip) {
  const clean = String(ip || '').trim().replace(/^::ffff:/i, '');
  if (!clean) return 'Unknown';
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean)) {
    const parts = clean.split('.');
    return `${parts[0]}.${parts[1]}.${parts[2]}.xxx`;
  }
  if (clean.includes(':')) {
    if (clean === '::1') return '::1 (Local)';
    const segs = clean.split(':').filter(Boolean).slice(0, 3);
    return `${segs.join(':')}::/48`;
  }
  return 'Masked';
}

export function hashIpAddress(ip) {
  return crypto.createHash('sha256').update(String(ip || '')).digest('hex');
}

export function isPrivateOrLocalIp(ip) {
  const clean = String(ip || '').trim().replace(/^::ffff:/i, '').toLowerCase();
  if (!clean || clean === '::1' || clean === 'localhost') return true;
  if (/^127\./.test(clean)) return true;
  if (/^10\./.test(clean)) return true;
  if (/^192\.168\./.test(clean)) return true;
  if (/^169\.254\./.test(clean)) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(clean)) return true; // CGNAT
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(clean)) return true;
  if (/^(fc|fd)[0-9a-f]{2}:/.test(clean) || /^fe80:/.test(clean)) return true;
  return false;
}

async function fetchJsonWithTimeout(url, timeoutMs = 2200) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'LudoRoyale-GeoTracker/1.0' },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function queryIpWhoIs(ip) {
  const data = await fetchJsonWithTimeout(`https://ipwho.is/${encodeURIComponent(ip)}`);
  if (!data || data.success === false) return null;
  const countryCode = String(data.country_code || '').toUpperCase();
  const country = normalizeCountryName({ countryCode, country: data.country });
  return {
    country,
    countryCode,
    continent: resolveContinent({ countryCode, country, rawContinent: data.continent }),
    state: normalizeIndianStateName(countryCode, data.region || 'Unknown'),
    region: String(data.region || '').trim(),
    city: String(data.city || 'Unknown').trim() || 'Unknown',
    latitude: typeof data.latitude === 'number' ? data.latitude : null,
    longitude: typeof data.longitude === 'number' ? data.longitude : null,
    isp: String(data.connection?.isp || data.connection?.org || 'Unknown').trim() || 'Unknown',
    timezone: String(data.timezone?.id || '').trim(),
    isProxy: Boolean(data.security?.vpn || data.security?.proxy || data.security?.tor || data.security?.hosting),
    provider: 'ipwho.is',
    geoStatus: 'resolved',
  };
}

async function queryIpApiCo(ip) {
  const data = await fetchJsonWithTimeout(`https://ipapi.co/${encodeURIComponent(ip)}/json/`);
  if (!data || data.error) return null;
  const countryCode = String(data.country_code || '').toUpperCase();
  const country = normalizeCountryName({ countryCode, country: data.country_name });
  return {
    country,
    countryCode,
    continent: resolveContinent({ countryCode, country, rawContinent: data.continent_code }),
    state: normalizeIndianStateName(countryCode, data.region || 'Unknown'),
    region: String(data.region || '').trim(),
    city: String(data.city || 'Unknown').trim() || 'Unknown',
    latitude: typeof data.latitude === 'number' ? data.latitude : null,
    longitude: typeof data.longitude === 'number' ? data.longitude : null,
    isp: String(data.org || 'Unknown').trim() || 'Unknown',
    timezone: String(data.timezone || '').trim(),
    isProxy: false,
    provider: 'ipapi.co',
    geoStatus: 'resolved',
  };
}

async function queryIpApiCom(ip) {
  const data = await fetchJsonWithTimeout(
    `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,continent,country,countryCode,regionName,city,lat,lon,timezone,isp,org,proxy,hosting`
  );
  if (!data || data.status !== 'success') return null;
  const countryCode = String(data.countryCode || '').toUpperCase();
  const country = normalizeCountryName({ countryCode, country: data.country });
  return {
    country,
    countryCode,
    continent: resolveContinent({ countryCode, country, rawContinent: data.continent }),
    state: normalizeIndianStateName(countryCode, data.regionName || 'Unknown'),
    region: String(data.regionName || '').trim(),
    city: String(data.city || 'Unknown').trim() || 'Unknown',
    latitude: typeof data.lat === 'number' ? data.lat : null,
    longitude: typeof data.lon === 'number' ? data.lon : null,
    isp: String(data.isp || data.org || 'Unknown').trim() || 'Unknown',
    timezone: String(data.timezone || '').trim(),
    isProxy: Boolean(data.proxy || data.hosting),
    provider: 'ip-api.com',
    geoStatus: data.proxy || data.hosting ? 'proxy' : 'resolved',
  };
}

const inflightLookups = new Map();

/**
 * Resolve approximate IP-based geolocation on the backend with persistent caching.
 * Never requests GPS/location permissions and avoids persisting raw IPs in cache.
 */
export async function resolveIpLocation(rawIp) {
  const ip = String(rawIp || '').trim();
  const ipMasked = maskIpValue(ip);

  if (isPrivateOrLocalIp(ip)) {
    return {
      ipMasked,
      country: 'Local Network',
      countryCode: 'LOCAL',
      continent: 'Local Network',
      state: 'Localhost',
      region: 'Private Network',
      city: 'Local Development',
      latitude: null,
      longitude: null,
      isp: 'Local Loopback / LAN',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      isProxy: false,
      isLocal: true,
      provider: 'local',
      geoStatus: 'local',
      fromCache: false,
    };
  }

  const ipHash = hashIpAddress(ip);
  const cached = getCachedGeoByIpHash(ipHash, GEO_CACHE_TTL_MS);
  if (cached) {
    const country = normalizeCountryName({ countryCode: cached.countryCode, country: cached.country });
    return {
      ipMasked,
      country,
      countryCode: cached.countryCode,
      continent: resolveContinent({ countryCode: cached.countryCode, country, rawContinent: cached.continent }),
      state: normalizeIndianStateName(cached.countryCode, cached.state),
      region: cached.region,
      city: cached.city,
      latitude: cached.latitude,
      longitude: cached.longitude,
      isp: cached.isp,
      timezone: cached.timezone,
      isProxy: cached.isProxy,
      isLocal: cached.isLocal,
      provider: cached.provider,
      geoStatus: cached.isProxy ? 'proxy' : cached.geoStatus,
      fromCache: true,
    };
  }

  if (inflightLookups.has(ipHash)) {
    const shared = await inflightLookups.get(ipHash);
    return { ...shared, ipMasked };
  }

  const lookupPromise = (async () => {
    const result =
      (await queryIpWhoIs(ip)) ||
      (await queryIpApiCom(ip)) ||
      (await queryIpApiCo(ip));

    if (result) {
      saveCachedGeoByIpHash(ipHash, {
        ...result,
        isLocal: false,
      });
      return {
        ipMasked,
        ...result,
        isLocal: false,
        fromCache: false,
      };
    }

    return {
      ipMasked,
      country: 'Unknown',
      countryCode: '',
      continent: 'Unknown',
      state: 'Unknown',
      region: '',
      city: 'Unknown',
      latitude: null,
      longitude: null,
      isp: 'Unavailable',
      timezone: '',
      isProxy: false,
      isLocal: false,
      provider: 'none',
      geoStatus: 'unavailable',
      fromCache: false,
    };
  })();

  inflightLookups.set(ipHash, lookupPromise);
  try {
    return await lookupPromise;
  } finally {
    inflightLookups.delete(ipHash);
  }
}
