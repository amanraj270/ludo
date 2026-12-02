import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { feature } from 'topojson-client';
import worldAtlas from 'world-atlas/countries-110m.json';
import {
  Globe,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Play,
  Pause,
  Compass,
  Map as MapIcon,
  Radio,
} from 'lucide-react';
import { resolveCountryMeta } from '@shared/geoCountries';

// Precompute static Natural Earth world country polygons once
const BASE_WORLD_GEOJSON = (() => {
  const fc = feature(worldAtlas, worldAtlas.objects.countries);
  return {
    type: 'FeatureCollection',
    features: fc.features.map((f, idx) => {
      const meta = resolveCountryMeta({
        numericId: f.id,
        country: f.properties?.name,
      });
      const canonicalName = meta?.name || f.properties?.name || `Region-${idx}`;
      return {
        ...f,
        id: idx + 1,
        properties: {
          ...f.properties,
          canonicalName,
          countryCode: meta?.countryCode || '',
          continent: meta?.continent || 'Unknown',
          visitorCount: 0,
          activeCount: 0,
          visitCount: 0,
          isSelected: false,
        },
      };
    }),
  };
})();

export default function GlobalWorldMap({
  countries = [],
  markers = [],
  selectedCountry = 'all',
  lastArrival = null,
  onSelectCountry,
  onSelectMarker,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const pulseAnimRef = useRef(null);
  const spinAnimRef = useRef(null);
  const isInteractingRef = useRef(false);
  const callbacksRef = useRef({ onSelectCountry, onSelectMarker });
  callbacksRef.current = { onSelectCountry, onSelectMarker };

  const [projectionMode, setProjectionMode] = useState('globe'); // 'globe' | 'mercator'
  const [autoRotate, setAutoRotate] = useState(true);
  const [hoveredCountry, setHoveredCountry] = useState(null);
  const [hoveredMarker, setHoveredMarker] = useState(null);
  const [webglError, setWebglError] = useState('');

  // Enrich country polygons with real database counts
  const countriesGeoJson = useMemo(() => {
    const byName = new Map();
    const byCode = new Map();
    for (const c of countries) {
      byName.set(c.country.toLowerCase(), c);
      if (c.countryCode) byCode.set(c.countryCode.toUpperCase(), c);
    }

    return {
      type: 'FeatureCollection',
      features: BASE_WORLD_GEOJSON.features.map((f) => {
        const nameLower = String(f.properties.canonicalName || '').toLowerCase();
        const codeUpper = String(f.properties.countryCode || '').toUpperCase();
        const stat = byName.get(nameLower) || (codeUpper ? byCode.get(codeUpper) : null);
        const isSelected =
          selectedCountry !== 'all' &&
          nameLower === String(selectedCountry).trim().toLowerCase();

        return {
          ...f,
          properties: {
            ...f.properties,
            visitorCount: stat?.totalVisitors || 0,
            activeCount: stat?.currentlyActiveVisitors || 0,
            visitCount: stat?.totalVisits || 0,
            isSelected,
          },
        };
      }),
    };
  }, [countries, selectedCountry]);

  // Real IP-based markers GeoJSON
  const markersGeoJson = useMemo(() => {
    return {
      type: 'FeatureCollection',
      features: markers
        .filter((m) => typeof m.latitude === 'number' && typeof m.longitude === 'number')
        .map((m, i) => ({
          type: 'Feature',
          id: i + 1,
          geometry: {
            type: 'Point',
            coordinates: [m.longitude, m.latitude],
          },
          properties: {
            id: m.id,
            city: m.city,
            state: m.state,
            country: m.country,
            countryCode: m.countryCode,
            visitorCount: m.visitorCount || 0,
            activeCount: m.activeCount || 0,
            visitCount: m.visitCount || 0,
            isActive: m.activeCount > 0 ? 1 : 0,
          },
        })),
    };
  }, [markers]);

  // Initialize interactive MapLibre GL JS 3D Globe
  useEffect(() => {
    if (!containerRef.current) return undefined;

    let map;
    try {
      map = new MapLibreMap({
        container: containerRef.current,
        style: {
          version: 8,
          projection: { type: 'globe' },
          sky: {
            'sky-color': '#020617',
            'sky-horizon-blend': 0.55,
            'horizon-color': '#0f274e',
            'horizon-fog-blend': 0.45,
            'fog-color': '#020617',
            'fog-ground-blend': 0.15,
            'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.85, 5, 0.45, 7, 0],
          },
          sources: {
            countries: {
              type: 'geojson',
              data: countriesGeoJson,
              generateId: true,
            },
            markers: {
              type: 'geojson',
              data: markersGeoJson,
            },
          },
          layers: [
            {
              id: 'space-bg',
              type: 'background',
              paint: {
                'background-color': '#030816',
              },
            },
            {
              id: 'countries-fill',
              type: 'fill',
              source: 'countries',
              paint: {
                'fill-color': [
                  'case',
                  ['==', ['get', 'isSelected'], true],
                  '#f59e0b',
                  ['>=', ['get', 'visitorCount'], 25],
                  '#ea580c',
                  ['>=', ['get', 'visitorCount'], 10],
                  '#10b981',
                  ['>=', ['get', 'visitorCount'], 3],
                  '#0ea5e9',
                  ['>=', ['get', 'visitorCount'], 1],
                  '#0369a1',
                  '#17253d',
                ],
                'fill-opacity': [
                  'case',
                  ['==', ['get', 'isSelected'], true],
                  0.92,
                  ['>', ['get', 'activeCount'], 0],
                  0.88,
                  ['>', ['get', 'visitorCount'], 0],
                  0.82,
                  0.75,
                ],
              },
            },
            {
              id: 'countries-outline',
              type: 'line',
              source: 'countries',
              paint: {
                'line-color': [
                  'case',
                  ['==', ['get', 'isSelected'], true],
                  '#fef08a',
                  ['>', ['get', 'activeCount'], 0],
                  '#34d399',
                  ['>', ['get', 'visitorCount'], 0],
                  '#38bdf8',
                  '#334155',
                ],
                'line-width': [
                  'case',
                  ['==', ['get', 'isSelected'], true],
                  2.4,
                  ['>', ['get', 'activeCount'], 0],
                  1.9,
                  ['>', ['get', 'visitorCount'], 0],
                  1.3,
                  0.7,
                ],
              },
            },
            {
              id: 'visitor-markers-pulse',
              type: 'circle',
              source: 'markers',
              paint: {
                'circle-radius': [
                  'case',
                  ['==', ['get', 'isActive'], 1],
                  14,
                  8,
                ],
                'circle-color': [
                  'case',
                  ['==', ['get', 'isActive'], 1],
                  '#34d399',
                  '#38bdf8',
                ],
                'circle-opacity': [
                  'case',
                  ['==', ['get', 'isActive'], 1],
                  0.38,
                  0.16,
                ],
              },
            },
            {
              id: 'visitor-markers-core',
              type: 'circle',
              source: 'markers',
              paint: {
                'circle-radius': [
                  'interpolate',
                  ['linear'],
                  ['get', 'visitorCount'],
                  1,
                  5.5,
                  10,
                  8.5,
                  50,
                  12,
                ],
                'circle-color': [
                  'case',
                  ['==', ['get', 'isActive'], 1],
                  '#34d399',
                  '#fbbf24',
                ],
                'circle-stroke-width': 1.8,
                'circle-stroke-color': '#ffffff',
              },
            },
          ],
        },
        center: [55, 22],
        zoom: 1.55,
        minZoom: 0.85,
        maxZoom: 8,
        pitch: 12,
        dragRotate: true,
        touchZoomRotate: true,
        attributionControl: false,
      });
    } catch (err) {
      setWebglError(err?.message || 'Interactive WebGL globe could not initialize on this device.');
      return undefined;
    }

    mapRef.current = map;

    const pauseRotate = () => {
      isInteractingRef.current = true;
    };
    const resumeRotate = () => {
      isInteractingRef.current = false;
    };
    map.on('mousedown', pauseRotate);
    map.on('touchstart', pauseRotate);
    map.on('dragstart', pauseRotate);
    map.on('mouseup', resumeRotate);
    map.on('touchend', resumeRotate);
    map.on('dragend', resumeRotate);

    map.on('mousemove', 'countries-fill', (e) => {
      map.getCanvas().style.cursor = 'pointer';
      const feat = e.features?.[0];
      if (feat?.properties) {
        setHoveredCountry({
          name: feat.properties.canonicalName,
          continent: feat.properties.continent,
          visitorCount: Number(feat.properties.visitorCount || 0),
          activeCount: Number(feat.properties.activeCount || 0),
          visitCount: Number(feat.properties.visitCount || 0),
        });
      }
    });

    map.on('mouseleave', 'countries-fill', () => {
      map.getCanvas().style.cursor = '';
      setHoveredCountry(null);
    });

    map.on('mousemove', 'visitor-markers-core', (e) => {
      map.getCanvas().style.cursor = 'pointer';
      const feat = e.features?.[0];
      if (feat?.properties) {
        setHoveredMarker({
          city: feat.properties.city,
          state: feat.properties.state,
          country: feat.properties.country,
          visitorCount: Number(feat.properties.visitorCount || 0),
          activeCount: Number(feat.properties.activeCount || 0),
        });
      }
    });

    map.on('mouseleave', 'visitor-markers-core', () => {
      setHoveredMarker(null);
    });

    map.on('click', 'visitor-markers-core', (e) => {
      const feat = e.features?.[0];
      if (feat?.properties) {
        e.originalEvent?.stopPropagation?.();
        if (callbacksRef.current.onSelectMarker) {
          callbacksRef.current.onSelectMarker(feat.properties);
        } else if (callbacksRef.current.onSelectCountry && feat.properties.country) {
          callbacksRef.current.onSelectCountry(feat.properties.country);
        }
      }
    });

    map.on('click', 'countries-fill', (e) => {
      const markerHit = map.queryRenderedFeatures(e.point, { layers: ['visitor-markers-core'] });
      if (markerHit.length > 0) return;
      const feat = e.features?.[0];
      if (feat?.properties?.canonicalName) {
        callbacksRef.current.onSelectCountry?.(feat.properties.canonicalName);
      }
    });

    // Smooth animated pulse ring on live visitor markers
    let startTs = performance.now();
    const animateMarkers = (now) => {
      const t = ((now - startTs) % 1800) / 1800;
      const activeRadius = 9 + t * 18;
      const activeOpacity = Math.max(0.05, 0.52 * (1 - t));
      if (map.isStyleLoaded() && map.getLayer('visitor-markers-pulse')) {
        map.setPaintProperty('visitor-markers-pulse', 'circle-radius', [
          'case',
          ['==', ['get', 'isActive'], 1],
          activeRadius,
          8,
        ]);
        map.setPaintProperty('visitor-markers-pulse', 'circle-opacity', [
          'case',
          ['==', ['get', 'isActive'], 1],
          activeOpacity,
          0.16,
        ]);
      }
      pulseAnimRef.current = requestAnimationFrame(animateMarkers);
    };
    pulseAnimRef.current = requestAnimationFrame(animateMarkers);

    return () => {
      if (pulseAnimRef.current) cancelAnimationFrame(pulseAnimRef.current);
      if (spinAnimRef.current) cancelAnimationFrame(spinAnimRef.current);
      map.remove();
      mapRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Update GeoJSON sources dynamically when DB analytics update
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const applySources = () => {
      const cSrc = map.getSource('countries');
      if (cSrc) cSrc.setData(countriesGeoJson);
      const mSrc = map.getSource('markers');
      if (mSrc) mSrc.setData(markersGeoJson);
    };
    if (map.isStyleLoaded()) applySources();
    else map.once('load', applySources);
  }, [countriesGeoJson, markersGeoJson]);

  // Toggle 3D Globe vs 2D Flat Mercator projection
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const applyProjection = () => {
      map.setProjection({ type: projectionMode });
    };
    if (map.isStyleLoaded()) applyProjection();
    else map.once('load', applyProjection);
  }, [projectionMode]);

  // Gentle auto-rotation in 3D Globe mode
  useEffect(() => {
    if (spinAnimRef.current) {
      cancelAnimationFrame(spinAnimRef.current);
      spinAnimRef.current = null;
    }
    if (!autoRotate || projectionMode !== 'globe') return undefined;

    let last = performance.now();
    const spin = (now) => {
      const dt = Math.min(80, now - last);
      last = now;
      const map = mapRef.current;
      if (map && !isInteractingRef.current && map.getZoom() < 2.8) {
        const center = map.getCenter();
        center.lng += dt * 0.006;
        map.setCenter(center);
      }
      spinAnimRef.current = requestAnimationFrame(spin);
    };
    spinAnimRef.current = requestAnimationFrame(spin);

    return () => {
      if (spinAnimRef.current) {
        cancelAnimationFrame(spinAnimRef.current);
        spinAnimRef.current = null;
      }
    };
  }, [autoRotate, projectionMode]);

  const handleResetView = () => {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo({
      center: [55, 22],
      zoom: 1.55,
      pitch: projectionMode === 'globe' ? 12 : 0,
      bearing: 0,
      duration: 900,
    });
  };

  return (
    <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 sm:p-5 shadow-xl space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-sky-400" />
            <h3 className="font-display text-base sm:text-lg font-black text-white">
              Interactive 3D Global Visitor Map
            </h3>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-extrabold text-emerald-300">
              <Radio className="w-3 h-3 animate-pulse" /> Live
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Drag to rotate or pan, scroll to zoom, and click any country or glowing marker for live analytics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setProjectionMode((p) => (p === 'globe' ? 'mercator' : 'globe'))}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition ${
              projectionMode === 'globe'
                ? 'bg-sky-500/20 border-sky-400/50 text-sky-300'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            {projectionMode === 'globe' ? <Globe className="w-3.5 h-3.5" /> : <MapIcon className="w-3.5 h-3.5" />}
            {projectionMode === 'globe' ? '3D Globe' : '2D World'}
          </button>

          {projectionMode === 'globe' && (
            <button
              type="button"
              onClick={() => setAutoRotate((r) => !r)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
              title={autoRotate ? 'Pause auto-rotation' : 'Resume auto-rotation'}
            >
              {autoRotate ? <Pause className="w-3.5 h-3.5 text-amber-400" /> : <Play className="w-3.5 h-3.5 text-emerald-400" />}
              {autoRotate ? 'Spinning' : 'Paused'}
            </button>
          )}

          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn({ duration: 300 })}
            className="p-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut({ duration: 300 })}
            className="p-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetView}
            className="p-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            title="Reset map camera"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Map Container */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-[#030816]">
        {webglError ? (
          <div className="h-[420px] sm:h-[490px] flex flex-col items-center justify-center p-6 text-center space-y-2">
            <Compass className="w-8 h-8 text-amber-400" />
            <div className="font-bold text-sm text-white">Interactive Globe Unavailable</div>
            <p className="text-xs text-slate-400 max-w-md">{webglError}</p>
          </div>
        ) : (
          <div ref={containerRef} className="w-full h-[380px] sm:h-[470px] lg:h-[520px]" />
        )}

        {/* Live Arrival Toast Overlay */}
        {lastArrival && lastArrival.country && lastArrival.country !== 'Local Network' && (
          <div className="pointer-events-none absolute top-3 left-3 max-w-xs px-3 py-2 rounded-2xl bg-slate-950/85 backdrop-blur-md border border-emerald-500/40 text-xs text-white shadow-lg flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping shrink-0" />
            <div className="truncate">
              <span className="font-bold text-emerald-400">Live Arrival:</span>{' '}
              {lastArrival.city ? `${lastArrival.city}, ` : ''}
              {lastArrival.country}
            </div>
          </div>
        )}

        {/* Hover Status Readout Overlay */}
        <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
          <div className="px-3.5 py-2 rounded-2xl bg-slate-950/85 backdrop-blur-md border border-slate-800 text-xs text-white shadow-lg">
            {hoveredMarker ? (
              <span>
                <strong className="text-emerald-400">{hoveredMarker.city}</strong>, {hoveredMarker.country} •{' '}
                <strong>{hoveredMarker.visitorCount}</strong> visitor{hoveredMarker.visitorCount === 1 ? '' : 's'}
                {hoveredMarker.activeCount > 0 ? ` (${hoveredMarker.activeCount} active)` : ''}
              </span>
            ) : hoveredCountry ? (
              <span>
                <strong className="text-amber-400">{hoveredCountry.name}</strong>{' '}
                <span className="text-slate-400">({hoveredCountry.continent})</span> •{' '}
                <strong>{hoveredCountry.visitorCount}</strong> visitor{hoveredCountry.visitorCount === 1 ? '' : 's'} •{' '}
                <strong>{hoveredCountry.visitCount}</strong> visits
                {hoveredCountry.activeCount > 0 && (
                  <span className="text-emerald-400 font-bold"> • {hoveredCountry.activeCount} Active Now</span>
                )}
              </span>
            ) : (
              <span className="text-slate-400">Hover or click any country on the globe to inspect traffic & cities</span>
            )}
          </div>

          <div className="px-3 py-1.5 rounded-2xl bg-slate-950/85 backdrop-blur-md border border-slate-800 text-[10px] text-slate-300 flex items-center gap-3">
            {[
              { label: '0', color: '#17253d' },
              { label: '1–2', color: '#0369a1' },
              { label: '3–9', color: '#0ea5e9' },
              { label: '10–24', color: '#10b981' },
              { label: '25+', color: '#ea580c' },
            ].map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1">
                <span
                  className="w-2.5 h-2.5 rounded-sm border border-white/20"
                  style={{ backgroundColor: item.color }}
                />
                <span>{item.label}</span>
              </span>
            ))}
            <span className="inline-flex items-center gap-1 border-l border-slate-700 pl-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              <span>Active</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
