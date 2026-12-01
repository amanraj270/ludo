const VISITOR_ID_KEY = 'ludo_royale_visitor_id';

export function getOrCreateVisitorId() {
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
  } catch {
    // ignore storage errors
  }
  const randomPart =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  const id = `vis-${randomPart}`;
  try {
    localStorage.setItem(VISITOR_ID_KEY, id);
  } catch {
    // ignore
  }
  return id;
}

function inferBrandFromModelAndUA(model, ua) {
  const src = `${model || ''} ${ua || ''}`;
  if (/iphone|ipad|macintosh|mac os x/i.test(src)) return 'Apple';
  if (/\bsm-[a-z0-9]+|\bsamsung\b|\bgalaxy\b/i.test(src)) return 'Samsung';
  if (/\brmx[0-9]+|\brealme\b/i.test(src)) return 'Realme';
  if (/\boneplus\b|\ble2[0-9]{3}|\bne2[0-9]{3}|\bbe2[0-9]{3}|\bgm19[0-9]{2}|\bin20[0-9]{2}|\bcph24[0-9]{2}|\bcph25[0-9]{2}/i.test(src)) {
    return 'OnePlus';
  }
  if (/\bvivo\b|\bv2[0-9]{3}[a-z]?\b/i.test(src)) return 'Vivo';
  if (/\bxiaomi\b|\bredmi\b|\bpoco\b|\bmi [a-z0-9]+|\bm2[0-9]{3}[a-z0-9]*|\b2[2-5][0-9]{2}[0-9a-z]{4,}/i.test(src)) {
    return 'Xiaomi';
  }
  if (/\bmotorola\b|\bmoto [a-z0-9]+|\bxt2[0-9]{3}/i.test(src)) return 'Motorola';
  if (/\bpixel\b/i.test(src)) return 'Google';
  if (/\boppo\b|\bcph[0-9]{4}/i.test(src)) return 'OPPO';
  if (/\bnothing\b|\ba06[35]\b/i.test(src)) return 'Nothing';
  if (/\bhuawei\b/i.test(src)) return 'Huawei';
  if (/\bnokia\b/i.test(src)) return 'Nokia';
  return 'Unknown Brand';
}

function parseBrowser(ua, uaDataBrands) {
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
      const name = preferred.brand.replace('Google ', '').replace('Microsoft ', '');
      return { browserName: name, browserVersion: preferred.version || '' };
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
  return { browserName: 'Unknown Browser', browserVersion: '' };
}

function parseOS(ua, platformHint, platformVersionHint) {
  if (/android/i.test(ua) || /android/i.test(platformHint || '')) {
    const m = ua.match(/Android\s+([\d.]+)/i);
    return {
      osName: 'Android',
      osVersion: platformVersionHint || (m ? m[1] : ''),
    };
  }
  const isIPadOS = /Macintosh/i.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/i.test(ua) || isIPadOS || /iOS/i.test(platformHint || '')) {
    const m = ua.match(/OS\s+([\d_]+)/i);
    return {
      osName: 'iOS',
      osVersion: m ? m[1].replace(/_/g, '.') : '',
    };
  }
  if (/Windows/i.test(ua) || /Windows/i.test(platformHint || '')) {
    let ver = '';
    if (platformVersionHint) {
      const major = parseInt(platformVersionHint.split('.')[0], 10);
      ver = major >= 13 ? '11' : major >= 1 ? '10' : platformVersionHint;
    } else {
      const m = ua.match(/Windows NT\s+([\d.]+)/i);
      if (m) ver = m[1] === '10.0' ? '10/11' : m[1];
    }
    return { osName: 'Windows', osVersion: ver };
  }
  if (/Macintosh|Mac OS X/i.test(ua) || /macOS/i.test(platformHint || '')) {
    const m = ua.match(/Mac OS X\s+([\d_]+)/i);
    return {
      osName: 'macOS',
      osVersion: platformVersionHint || (m ? m[1].replace(/_/g, '.') : ''),
    };
  }
  if (/CrOS/i.test(ua) || /Chrome OS/i.test(platformHint || '')) {
    return { osName: 'ChromeOS', osVersion: platformVersionHint || '' };
  }
  if (/Linux/i.test(ua) || /Linux/i.test(platformHint || '')) {
    return { osName: 'Linux', osVersion: '' };
  }
  return { osName: 'Unknown OS', osVersion: '' };
}

function parseDeviceModelFromUA(ua, osName) {
  if (osName === 'iOS') {
    if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
    if (/iPhone/i.test(ua)) return 'iPhone';
    if (/iPod/i.test(ua)) return 'iPod';
  }
  if (osName === 'Android') {
    // Standard Android UA: Android <ver>; <Model> Build/<id> or Android <ver>; <Model>)
    const buildMatch = ua.match(/Android[^;]*;\s*(?:[^;]*;\s*)?([^;)]+?)\s+Build\//i);
    if (buildMatch && buildMatch[1]) {
      const candidate = buildMatch[1].trim();
      if (candidate && candidate !== 'K' && !/^wv$/i.test(candidate)) {
        return candidate;
      }
    }
    const parenMatch = ua.match(/Android\s+[\d.]+;\s*([^;)]+)\)/i);
    if (parenMatch && parenMatch[1]) {
      const candidate = parenMatch[1].trim();
      if (candidate && candidate !== 'K' && !/^(Mobile|Linux|wv)$/i.test(candidate)) {
        return candidate;
      }
    }
  }
  return '';
}

function detectDeviceType(ua, osName, uaDataMobile) {
  const isIPadOS = /Macintosh/i.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1;
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || isIPadOS || (osName === 'Android' && !/Mobile/i.test(ua) && uaDataMobile === false)) {
    return 'Tablet';
  }
  if (uaDataMobile === true || /Mobi|iPhone|iPod|Android.*Mobile|Windows Phone/i.test(ua)) {
    return 'Mobile';
  }
  if (osName === 'Android') {
    return 'Mobile';
  }
  return 'Desktop';
}

/**
 * Collects non-invasive device details using User-Agent Client Hints & standard browser APIs.
 * Never requests camera, microphone, or GPS permissions.
 */
export async function detectDeviceInfo() {
  const visitorId = getOrCreateVisitorId();
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';

  let hintModel = '';
  let hintPlatform = '';
  let hintPlatformVersion = '';
  let hintFullVersionList = null;
  let hintMobile;

  if (typeof navigator !== 'undefined' && navigator.userAgentData) {
    hintPlatform = navigator.userAgentData.platform || '';
    hintMobile = navigator.userAgentData.mobile;
    hintFullVersionList = navigator.userAgentData.brands || null;
    if (typeof navigator.userAgentData.getHighEntropyValues === 'function') {
      try {
        const high = await navigator.userAgentData.getHighEntropyValues([
          'model',
          'platform',
          'platformVersion',
          'fullVersionList',
        ]);
        if (high.model) hintModel = String(high.model).trim();
        if (high.platform) hintPlatform = high.platform;
        if (high.platformVersion) hintPlatformVersion = String(high.platformVersion).trim();
        if (Array.isArray(high.fullVersionList) && high.fullVersionList.length > 0) {
          hintFullVersionList = high.fullVersionList;
        }
      } catch {
        // Fallback smoothly to UA parsing
      }
    }
  }

  const { osName, osVersion } = parseOS(ua, hintPlatform, hintPlatformVersion);
  const { browserName, browserVersion } = parseBrowser(ua, hintFullVersionList);
  const uaModel = parseDeviceModelFromUA(ua, osName);
  const rawModel = hintModel || uaModel;
  const phoneModel = rawModel ? rawModel : 'Unknown Model';
  const brand = inferBrandFromModelAndUA(rawModel, ua);
  const deviceType = detectDeviceType(ua, osName, hintMobile);
  const screenResolution =
    typeof window !== 'undefined' && window.screen
      ? `${window.screen.width} x ${window.screen.height}`
      : '';

  return {
    visitorId,
    brand,
    phoneModel,
    osName,
    osVersion,
    browserName,
    browserVersion,
    screenResolution,
    deviceType,
  };
}
