// Verified hardware model database & deterministic browser/UA detection helpers.
// Never guesses ambiguous models; falls back to "Exact Model Not Available" or "Unknown".

export const MODEL_CATALOG = new Map([
  // Samsung Galaxy Flagships & Midrange
  ['SM-S928B', { brand: 'Samsung', marketingName: 'Galaxy S24 Ultra' }],
  ['SM-S928U', { brand: 'Samsung', marketingName: 'Galaxy S24 Ultra' }],
  ['SM-S928W', { brand: 'Samsung', marketingName: 'Galaxy S24 Ultra' }],
  ['SM-S926B', { brand: 'Samsung', marketingName: 'Galaxy S24+' }],
  ['SM-S921B', { brand: 'Samsung', marketingName: 'Galaxy S24' }],
  ['SM-S918B', { brand: 'Samsung', marketingName: 'Galaxy S23 Ultra' }],
  ['SM-S918U', { brand: 'Samsung', marketingName: 'Galaxy S23 Ultra' }],
  ['SM-S916B', { brand: 'Samsung', marketingName: 'Galaxy S23+' }],
  ['SM-S911B', { brand: 'Samsung', marketingName: 'Galaxy S23' }],
  ['SM-S908B', { brand: 'Samsung', marketingName: 'Galaxy S22 Ultra' }],
  ['SM-A556E', { brand: 'Samsung', marketingName: 'Galaxy A55 5G' }],
  ['SM-A546E', { brand: 'Samsung', marketingName: 'Galaxy A54 5G' }],
  ['SM-A356E', { brand: 'Samsung', marketingName: 'Galaxy A35 5G' }],
  ['SM-A156E', { brand: 'Samsung', marketingName: 'Galaxy A15 5G' }],
  ['SM-M346B', { brand: 'Samsung', marketingName: 'Galaxy M34 5G' }],
  ['SM-F946B', { brand: 'Samsung', marketingName: 'Galaxy Z Fold5' }],
  ['SM-F731B', { brand: 'Samsung', marketingName: 'Galaxy Z Flip5' }],

  // OnePlus
  ['CPH2581', { brand: 'OnePlus', marketingName: 'OnePlus 12' }],
  ['CPH2583', { brand: 'OnePlus', marketingName: 'OnePlus 12' }],
  ['CPH2609', { brand: 'OnePlus', marketingName: 'OnePlus 12R' }],
  ['CPH2449', { brand: 'OnePlus', marketingName: 'OnePlus 11' }],
  ['CPH2491', { brand: 'OnePlus', marketingName: 'OnePlus Nord 3' }],
  ['CPH2493', { brand: 'OnePlus', marketingName: 'OnePlus Nord 3' }],
  ['NE2215', { brand: 'OnePlus', marketingName: 'OnePlus 10 Pro' }],
  ['LE2125', { brand: 'OnePlus', marketingName: 'OnePlus 9 Pro' }],

  // Realme
  ['RMX3700', { brand: 'Realme', marketingName: 'Realme Narzo N55' }],
  ['RMX3840', { brand: 'Realme', marketingName: 'Realme 12 Pro+' }],
  ['RMX3890', { brand: 'Realme', marketingName: 'Realme GT 6T' }],
  ['RMX3741', { brand: 'Realme', marketingName: 'Realme 11 Pro+' }],
  ['RMX3771', { brand: 'Realme', marketingName: 'Realme 11 Pro' }],
  ['RMX3686', { brand: 'Realme', marketingName: 'Realme 10 Pro+' }],
  ['RMX3370', { brand: 'Realme', marketingName: 'Realme GT Neo 2' }],

  // Xiaomi / Redmi / POCO
  ['24030PN60G', { brand: 'Xiaomi', marketingName: 'Xiaomi 14' }],
  ['2312DRA50G', { brand: 'Xiaomi', marketingName: 'Redmi Note 13 Pro' }],
  ['23117RK66C', { brand: 'Xiaomi', marketingName: 'Redmi K70' }],
  ['23049PCD8G', { brand: 'Xiaomi', marketingName: 'POCO F5' }],
  ['23013PC75G', { brand: 'Xiaomi', marketingName: 'POCO F5 Pro' }],
  ['22101316G', { brand: 'Xiaomi', marketingName: 'Redmi Note 12 Pro' }],
  ['2201116PG', { brand: 'Xiaomi', marketingName: 'POCO X4 Pro' }],
  ['M2101K6G', { brand: 'Xiaomi', marketingName: 'Redmi Note 10 Pro' }],

  // Vivo / iQOO
  ['V2324A', { brand: 'Vivo', marketingName: 'Vivo X100 Pro' }],
  ['V2308', { brand: 'Vivo', marketingName: 'Vivo V29 Pro' }],
  ['V2250', { brand: 'Vivo', marketingName: 'Vivo X90 Pro' }],
  ['V2244', { brand: 'Vivo', marketingName: 'Vivo T2' }],
  ['I2218', { brand: 'Vivo', marketingName: 'iQOO Neo 7 Pro' }],

  // OPPO
  ['CPH2525', { brand: 'OPPO', marketingName: 'OPPO Find N3' }],
  ['CPH2599', { brand: 'OPPO', marketingName: 'OPPO F25 Pro' }],
  ['CPH2557', { brand: 'OPPO', marketingName: 'OPPO Reno10 Pro' }],
  ['CPH2415', { brand: 'OPPO', marketingName: 'OPPO Reno8 Pro' }],

  // Google Pixel
  ['PIXEL 9 PRO', { brand: 'Google', marketingName: 'Google Pixel 9 Pro' }],
  ['PIXEL 9', { brand: 'Google', marketingName: 'Google Pixel 9' }],
  ['PIXEL 8 PRO', { brand: 'Google', marketingName: 'Google Pixel 8 Pro' }],
  ['PIXEL 8', { brand: 'Google', marketingName: 'Google Pixel 8' }],
  ['PIXEL 7 PRO', { brand: 'Google', marketingName: 'Google Pixel 7 Pro' }],
  ['PIXEL 7', { brand: 'Google', marketingName: 'Google Pixel 7' }],
  ['PIXEL 6A', { brand: 'Google', marketingName: 'Google Pixel 6a' }],

  // Motorola
  ['XT2301-4', { brand: 'Motorola', marketingName: 'Motorola Edge 40 Pro' }],
  ['XT2343-2', { brand: 'Motorola', marketingName: 'Moto G54 5G' }],
  ['XT2317-3', { brand: 'Motorola', marketingName: 'Motorola Edge 40' }],
  ['XT2241-2', { brand: 'Motorola', marketingName: 'Moto G72' }],

  // Nothing
  ['A063', { brand: 'Nothing', marketingName: 'Nothing Phone (1)' }],
  ['A065', { brand: 'Nothing', marketingName: 'Nothing Phone (2)' }],
  ['A142', { brand: 'Nothing', marketingName: 'Nothing Phone (2a)' }],
]);

const GENERIC_PLACEHOLDER_MODELS = new Set([
  '',
  'k',
  'wv',
  'linux',
  'mobile',
  'unknown',
  'unknown model',
  'exact model not available',
]);

export function lookupCatalogModel(rawModel) {
  const clean = String(rawModel || '').trim();
  if (!clean) return null;
  if (GENERIC_PLACEHOLDER_MODELS.has(clean.toLowerCase())) return null;
  const hit = MODEL_CATALOG.get(clean.toUpperCase());
  if (hit) {
    return {
      code: clean,
      brand: hit.brand,
      marketingName: hit.marketingName,
      displayModel: `${hit.marketingName} (${clean})`,
    };
  }
  return null;
}

export function inferBrandFromSignals(rawModel, ua) {
  const catalogHit = lookupCatalogModel(rawModel);
  if (catalogHit) return catalogHit.brand;

  const src = `${rawModel || ''} ${ua || ''}`;
  if (/iphone|ipad|ipod|macintosh|mac os x/i.test(src)) return 'Apple';
  if (/\bsm-[a-z0-9]+|\bsamsung\b|\bgalaxy\b/i.test(src)) return 'Samsung';
  if (/\brmx[0-9]+|\brealme\b/i.test(src)) return 'Realme';
  if (/\boneplus\b|\ble2[0-9]{3}|\bne2[0-9]{3}|\bbe2[0-9]{3}|\bgm19[0-9]{2}|\bin20[0-9]{2}/i.test(src)) {
    return 'OnePlus';
  }
  if (/\bvivo\b|\biqoo\b|\bv2[0-9]{3}[a-z]?\b/i.test(src)) return 'Vivo';
  if (/\bxiaomi\b|\bredmi\b|\bpoco\b|\bmi [a-z0-9]+|\bm2[0-9]{3}[a-z0-9]*|\b2[2-5][0-9]{2}[0-9a-z]{4,}/i.test(src)) {
    return 'Xiaomi';
  }
  if (/\bmotorola\b|\bmoto [a-z0-9]+|\bxt2[0-9]{3}/i.test(src)) return 'Motorola';
  if (/\bpixel\b/i.test(src)) return 'Google';
  if (/\boppo\b|\bcph[0-9]{4}/i.test(src)) return 'OPPO';
  if (/\bnothing\b|\ba06[35]\b|\ba142\b/i.test(src)) return 'Nothing';
  if (/\bhuawei\b/i.test(src)) return 'Huawei';
  if (/\bnokia\b/i.test(src)) return 'Nokia';
  return 'Unknown';
}

export function parseOSFromSignals({ ua = '', platformHint = '', platformVersionHint = '', maxTouchPoints = 0 } = {}) {
  if (/android/i.test(ua) || /android/i.test(platformHint)) {
    const m = ua.match(/Android\s+([\d.]+)/i);
    return {
      osName: 'Android',
      osVersion: platformVersionHint || (m ? m[1] : ''),
    };
  }
  const isIPadOS = /Macintosh/i.test(ua) && maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/i.test(ua) || isIPadOS || /iOS/i.test(platformHint)) {
    const m = ua.match(/OS\s+([\d_]+)/i);
    return {
      osName: 'iOS',
      osVersion: m ? m[1].replace(/_/g, '.') : '',
    };
  }
  if (/Windows/i.test(ua) || /Windows/i.test(platformHint)) {
    let ver = '';
    if (platformVersionHint) {
      const major = parseInt(String(platformVersionHint).split('.')[0], 10);
      ver = major >= 13 ? '11' : major >= 1 ? '10' : String(platformVersionHint);
    } else {
      const m = ua.match(/Windows NT\s+([\d.]+)/i);
      if (m) ver = m[1] === '10.0' ? '10/11' : m[1];
    }
    return { osName: 'Windows', osVersion: ver };
  }
  if (/Macintosh|Mac OS X/i.test(ua) || /macOS/i.test(platformHint)) {
    const m = ua.match(/Mac OS X\s+([\d_]+)/i);
    return {
      osName: 'macOS',
      osVersion: platformVersionHint || (m ? m[1].replace(/_/g, '.') : ''),
    };
  }
  if (/CrOS/i.test(ua) || /Chrome OS/i.test(platformHint)) {
    return { osName: 'ChromeOS', osVersion: platformVersionHint || '' };
  }
  if (/Linux/i.test(ua) || /Linux/i.test(platformHint)) {
    return { osName: 'Linux', osVersion: '' };
  }
  return { osName: 'Unknown', osVersion: '' };
}

export function parseBrowserFromSignals({ ua = '', uaDataBrands = null } = {}) {
  if (Array.isArray(uaDataBrands) && uaDataBrands.length > 0) {
    const preferred =
      uaDataBrands.find((b) => /Microsoft Edge/i.test(b.brand)) ||
      uaDataBrands.find((b) => /Opera/i.test(b.brand)) ||
      uaDataBrands.find((b) => /Samsung Internet/i.test(b.brand)) ||
      uaDataBrands.find((b) => /Brave/i.test(b.brand)) ||
      uaDataBrands.find((b) => /Google Chrome/i.test(b.brand)) ||
      uaDataBrands.find((b) => !/Not.?A.?Brand|Chromium/i.test(b.brand)) ||
      uaDataBrands[0];
    if (preferred) {
      const name = String(preferred.brand || '')
        .replace('Google ', '')
        .replace('Microsoft ', '')
        .trim();
      return { browserName: name || 'Unknown', browserVersion: String(preferred.version || '') };
    }
  }

  const patterns = [
    ['Edge', /Edg(?:A|iOS)?\/([\d.]+)/],
    ['Samsung Internet', /SamsungBrowser\/([\d.]+)/],
    ['Opera', /(?:OPR|Opera)\/([\d.]+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/],
    ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/],
    ['Safari', /Version\/([\d.]+).*Safari/],
  ];
  for (const [name, regex] of patterns) {
    const m = ua.match(regex);
    if (m) return { browserName: name, browserVersion: m[1] || '' };
  }
  if (/Safari/i.test(ua)) return { browserName: 'Safari', browserVersion: '' };
  return { browserName: 'Unknown', browserVersion: '' };
}

export function extractRawModelFromUA(ua, osName) {
  if (osName === 'Android') {
    const buildMatch = ua.match(/Android[^;]*;\s*(?:[^;]*;\s*)?([^;)]+?)\s+Build\//i);
    if (buildMatch && buildMatch[1]) {
      const candidate = buildMatch[1].trim();
      if (!GENERIC_PLACEHOLDER_MODELS.has(candidate.toLowerCase())) {
        return candidate;
      }
    }
    const parenMatch = ua.match(/Android\s+[\d.]+;\s*([^;)]+)\)/i);
    if (parenMatch && parenMatch[1]) {
      const candidate = parenMatch[1].trim();
      if (!GENERIC_PLACEHOLDER_MODELS.has(candidate.toLowerCase())) {
        return candidate;
      }
    }
  }
  return '';
}

export function classifyDetailedDeviceType({ ua = '', osName = '', uaDataMobile, maxTouchPoints = 0 } = {}) {
  const isIPadOS = /Macintosh/i.test(ua) && maxTouchPoints > 1;
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || isIPadOS || (osName === 'Android' && !/Mobile/i.test(ua) && uaDataMobile === false)) {
    return 'Tablet';
  }
  if (/iPhone|iPod/i.test(ua)) {
    return 'iPhone';
  }
  if (osName === 'Android' && (uaDataMobile === true || /Mobi|Android/i.test(ua))) {
    return 'Android Phone';
  }
  if (uaDataMobile === true || /Mobi|Windows Phone/i.test(ua)) {
    return 'Android Phone';
  }
  if (osName === 'macOS' || osName === 'Windows' || osName === 'ChromeOS' || osName === 'Linux') {
    return 'Desktop / Laptop';
  }
  return 'Unknown';
}

export function resolveDeviceFromSignals({
  ua = '',
  hintModel = '',
  hintPlatform = '',
  hintPlatformVersion = '',
  hintBrands = null,
  hintMobile,
  maxTouchPoints = 0,
} = {}) {
  const { osName, osVersion } = parseOSFromSignals({
    ua,
    platformHint: hintPlatform,
    platformVersionHint: hintPlatformVersion,
    maxTouchPoints,
  });
  const { browserName, browserVersion } = parseBrowserFromSignals({ ua, uaDataBrands: hintBrands });
  const deviceType = classifyDetailedDeviceType({
    ua,
    osName,
    uaDataMobile: hintMobile,
    maxTouchPoints,
  });

  const cleanHintModel = GENERIC_PLACEHOLDER_MODELS.has(String(hintModel || '').trim().toLowerCase())
    ? ''
    : String(hintModel || '').trim();
  const uaModel = extractRawModelFromUA(ua, osName);
  const detectedCode = cleanHintModel || uaModel;
  const catalogHit = lookupCatalogModel(detectedCode);

  const brand = inferBrandFromSignals(detectedCode, ua);

  let phoneModel = 'Exact Model Not Available';
  let exactModel = 'Exact Model Not Available';

  if (catalogHit) {
    phoneModel = catalogHit.code;
    exactModel = catalogHit.displayModel;
  } else if (detectedCode) {
    phoneModel = detectedCode;
    exactModel = detectedCode;
  } else if (deviceType === 'iPhone') {
    // Apple hides specific model generation in Safari/iOS User-Agent
    phoneModel = 'Exact Model Not Available';
    exactModel = 'iPhone (Exact Model Not Available)';
  } else if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1)) {
    phoneModel = 'Exact Model Not Available';
    exactModel = 'iPad (Exact Model Not Available)';
  }

  return {
    brand,
    phoneModel,
    exactModel,
    osName,
    osVersion,
    browserName,
    browserVersion,
    deviceType,
  };
}
