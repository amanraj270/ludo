import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin,
  ZoomIn,
  ZoomOut,
  Crosshair,
  ExternalLink,
  Navigation,
} from 'lucide-react';

function getCategoryColor(category = '') {
  const c = String(category).toLowerCase();
  if (c.includes('school') || c.includes('college') || c.includes('university')) return '#22d3ee';
  if (c.includes('hospital')) return '#fb7185';
  if (c.includes('temple') || c.includes('mosque') || c.includes('church') || c.includes('worship')) return '#fbbf24';
  if (c.includes('hotel') || c.includes('restaurant')) return '#c084fc';
  if (c.includes('station') || c.includes('bus')) return '#34d399';
  return '#38bdf8';
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function GpsPrecisionMap({
  latitude,
  longitude,
  accuracyMeters = null,
  accuracyQuality = '',
  exactAreaName = '',
  city = '',
  nearbyPlaces = [],
  focusedPlaceId = null,
  onSelectPlace,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerByIdRef = useRef(new Map());
  const callbacksRef = useRef({ onSelectPlace });
  callbacksRef.current = { onSelectPlace };
  const [selectedPlace, setSelectedPlace] = useState(null);

  const hasCoords =
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    !Number.isNaN(latitude) &&
    !Number.isNaN(longitude);

  useEffect(() => {
    if (!hasCoords || !containerRef.current) return undefined;

    const map = L.map(containerRef.current, {
      center: [latitude, longitude],
      zoom: 17,
      zoomControl: false,
      attributionControl: true,
    });
    mapRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    markerByIdRef.current.clear();

    // 500-metre perimeter circle
    L.circle([latitude, longitude], {
      radius: 500,
      color: '#f59e0b',
      weight: 2,
      fillColor: '#f59e0b',
      fillOpacity: 0.08,
    }).addTo(layerGroup);

    // Device-reported GPS accuracy circle (honest visual indicator)
    if (typeof accuracyMeters === 'number' && accuracyMeters > 0) {
      L.circle([latitude, longitude], {
        radius: accuracyMeters,
        color: '#38bdf8',
        weight: 1.5,
        dashArray: '4 4',
        fillColor: '#38bdf8',
        fillOpacity: 0.14,
      }).addTo(layerGroup);
    }

    // Nearby real landmarks within 500m
    for (const p of nearbyPlaces || []) {
      if (typeof p.latitude !== 'number' || typeof p.longitude !== 'number') continue;
      const color = getCategoryColor(p.category);

      L.polyline(
        [
          [latitude, longitude],
          [p.latitude, p.longitude],
        ],
        {
          color,
          weight: 1.3,
          opacity: 0.5,
          dashArray: '3 5',
        }
      ).addTo(layerGroup);

      const m = L.circleMarker([p.latitude, p.longitude], {
        radius: 7,
        color: '#ffffff',
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.95,
      }).addTo(layerGroup);

      const osmPlaceUrl = `https://www.openstreetmap.org/?mlat=${p.latitude}&mlon=${p.longitude}#map=18/${p.latitude}/${p.longitude}`;
      m.bindPopup(
        `<div style="font-family:sans-serif;font-size:12px;line-height:1.4;min-width:170px">
          <div style="font-weight:800;color:#0f172a">${escapeHtml(p.name)}</div>
          <div style="color:#0369a1;font-weight:700;font-size:11px">${escapeHtml(p.category)} • ${p.distanceMeters} m away</div>
          ${p.address ? `<div style="color:#475569;font-size:11px;margin-top:2px">${escapeHtml(p.address)}</div>` : ''}
          <a href="${osmPlaceUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:4px;font-size:11px;font-weight:700;color:#d97706">Open in OpenStreetMap ↗</a>
        </div>`
      );

      m.on('click', () => {
        setSelectedPlace(p);
        callbacksRef.current.onSelectPlace?.(p);
      });

      markerByIdRef.current.set(p.id, m);
    }

    // Visitor GPS coordinates marker (plotted on top)
    const visitorMarker = L.circleMarker([latitude, longitude], {
      radius: 10,
      color: '#ffffff',
      weight: 2.5,
      fillColor: '#10b981',
      fillOpacity: 1,
    }).addTo(layerGroup);

    visitorMarker.bindPopup(
      `<div style="font-family:sans-serif;font-size:12px;line-height:1.45">
        <div style="font-weight:800;color:#065f46">Shared Visitor GPS</div>
        <div style="font-family:monospace;font-size:11px">${latitude.toFixed(6)}, ${longitude.toFixed(6)}</div>
        ${accuracyMeters !== null ? `<div style="font-size:11px">Accuracy: ±${accuracyMeters} m (${escapeHtml(accuracyQuality)})</div>` : ''}
        ${exactAreaName || city ? `<div style="font-size:11px;color:#334155">${escapeHtml(exactAreaName || city)}</div>` : ''}
      </div>`
    );

    return () => {
      markerByIdRef.current.clear();
      map.remove();
      mapRef.current = null;
    };
  }, [hasCoords, latitude, longitude, accuracyMeters, accuracyQuality, exactAreaName, city, nearbyPlaces]);

  // Focus selected landmark cleanly
  useEffect(() => {
    if (!focusedPlaceId || !mapRef.current) return;
    const marker = markerByIdRef.current.get(focusedPlaceId);
    const placeObj = (nearbyPlaces || []).find((p) => p.id === focusedPlaceId);
    if (marker && placeObj) {
      setSelectedPlace(placeObj);
      mapRef.current.setView([placeObj.latitude, placeObj.longitude], 18, { animate: true });
      marker.openPopup();
    }
  }, [focusedPlaceId, nearbyPlaces]);

  if (!hasCoords) {
    return (
      <div className="rounded-2xl bg-slate-950 border border-slate-800 p-8 text-center text-xs text-slate-400">
        Location Not Shared — GPS coordinates are only available when the visitor grants location permission.
      </div>
    );
  }

  const googleMapsUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;
  const osmUrl = `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=18/${latitude}/${longitude}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <MapPin className="w-4 h-4 text-emerald-400" />
          <span className="font-mono font-bold text-white">
            {latitude.toFixed(6)}, {longitude.toFixed(6)}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[10px] font-bold border border-amber-500/30">
            500m Landmark Radius
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.setView([latitude, longitude], 17, { animate: true })}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            title="Center on visitor GPS"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>

          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-[11px] font-bold border border-sky-500/30"
          >
            <Navigation className="w-3 h-3" /> Google Maps <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href={osmUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[11px] font-bold border border-emerald-500/30"
          >
            OpenStreetMap <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-950">
        <div ref={containerRef} className="w-full h-[340px] sm:h-[390px] z-0" />
      </div>

      {selectedPlace && (
        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="font-bold text-white">{selectedPlace.name}</span>{' '}
            <span className="text-sky-400 font-semibold">({selectedPlace.category})</span>
            {selectedPlace.address && (
              <div className="text-[11px] text-slate-400">{selectedPlace.address}</div>
            )}
          </div>
          <span className="font-mono font-bold text-amber-400">{selectedPlace.distanceMeters} m away</span>
        </div>
      )}
    </div>
  );
}
