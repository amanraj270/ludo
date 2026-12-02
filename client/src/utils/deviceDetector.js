import { resolveDeviceFromSignals } from '@shared/deviceCatalog';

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

/**
 * Automatically collects non-invasive device details using User-Agent Client Hints
 * and standard browser APIs. Never requests camera, microphone, or GPS permissions
 * and never collects IMEI, serial numbers, or private identifiers.
 */
export async function detectDeviceInfo() {
  const visitorId = getOrCreateVisitorId();
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;

  let hintModel = '';
  let hintPlatform = '';
  let hintPlatformVersion = '';
  let hintBrands = null;
  let hintMobile;

  if (typeof navigator !== 'undefined' && navigator.userAgentData) {
    hintPlatform = navigator.userAgentData.platform || '';
    hintMobile = navigator.userAgentData.mobile;
    hintBrands = navigator.userAgentData.brands || null;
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
          hintBrands = high.fullVersionList;
        }
      } catch {
        // Fallback cleanly to User-Agent string
      }
    }
  }

  const resolved = resolveDeviceFromSignals({
    ua,
    hintModel,
    hintPlatform,
    hintPlatformVersion,
    hintBrands,
    hintMobile,
    maxTouchPoints,
  });

  const screenResolution =
    typeof window !== 'undefined' && window.screen && window.screen.width && window.screen.height
      ? `${window.screen.width} x ${window.screen.height}`
      : 'Unknown';

  return {
    visitorId,
    brand: resolved.brand,
    phoneModel: resolved.phoneModel,
    exactModel: resolved.exactModel,
    osName: resolved.osName,
    osVersion: resolved.osVersion,
    browserName: resolved.browserName,
    browserVersion: resolved.browserVersion,
    screenResolution,
    deviceType: resolved.deviceType,
    userAgent: ua.slice(0, 512),
  };
}
