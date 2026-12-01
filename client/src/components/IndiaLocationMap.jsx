import React, { useMemo, useState } from 'react';
import { MapPin, X } from 'lucide-react';

// Geographically proportioned interactive SVG map of Indian States & Union Territories
const INDIA_REGIONS = [
  { name: 'Ladakh', abbr: 'LA', lx: 215, ly: 66, d: 'M182,36 L240,34 L268,68 L244,96 L194,94 L168,68 Z' },
  { name: 'Jammu and Kashmir', abbr: 'JK', lx: 158, ly: 86, d: 'M130,58 L168,68 L194,94 L172,118 L128,108 L120,82 Z' },
  { name: 'Himachal Pradesh', abbr: 'HP', lx: 184, ly: 124, d: 'M162,114 L204,106 L216,138 L184,148 L158,136 Z' },
  { name: 'Punjab', abbr: 'PB', lx: 146, ly: 136, d: 'M122,114 L162,114 L168,148 L142,162 L114,148 Z' },
  { name: 'Chandigarh', abbr: 'CH', lx: 168, ly: 151, isDot: true, r: 6 },
  { name: 'Uttarakhand', abbr: 'UK', lx: 222, ly: 148, d: 'M198,140 L242,136 L254,164 L216,174 L196,156 Z' },
  { name: 'Haryana', abbr: 'HR', lx: 158, ly: 174, d: 'M140,160 L180,154 L188,194 L152,202 L134,182 Z' },
  { name: 'Delhi', abbr: 'DL', lx: 179, ly: 185, isDot: true, r: 7 },
  { name: 'Rajasthan', abbr: 'RJ', lx: 118, ly: 228, d: 'M72,188 L138,168 L156,204 L178,244 L144,284 L82,272 L52,232 Z' },
  { name: 'Uttar Pradesh', abbr: 'UP', lx: 242, ly: 204, d: 'M184,168 L234,174 L298,198 L306,236 L258,248 L206,240 L182,202 Z' },
  { name: 'Bihar', abbr: 'BR', lx: 334, ly: 222, d: 'M302,198 L368,200 L372,240 L306,244 Z' },
  { name: 'Sikkim', abbr: 'SK', lx: 382, ly: 186, d: 'M372,172 L392,172 L392,200 L372,200 Z' },
  { name: 'Arunachal Pradesh', abbr: 'AR', lx: 468, ly: 164, d: 'M424,158 L478,136 L526,158 L508,184 L444,182 Z' },
  { name: 'Assam', abbr: 'AS', lx: 446, ly: 198, d: 'M402,192 L468,180 L498,192 L486,216 L444,218 L402,216 Z' },
  { name: 'Nagaland', abbr: 'NL', lx: 500, ly: 208, d: 'M486,192 L516,194 L512,222 L484,218 Z' },
  { name: 'Manipur', abbr: 'MN', lx: 494, ly: 234, d: 'M480,220 L508,224 L502,250 L476,246 Z' },
  { name: 'Mizoram', abbr: 'MZ', lx: 478, ly: 264, d: 'M466,246 L490,250 L482,286 L464,280 Z' },
  { name: 'Tripura', abbr: 'TR', lx: 452, ly: 256, d: 'M442,244 L462,244 L460,272 L440,266 Z' },
  { name: 'Meghalaya', abbr: 'ML', lx: 432, ly: 220, d: 'M408,216 L456,216 L454,232 L408,230 Z' },
  { name: 'West Bengal', abbr: 'WB', lx: 374, ly: 266, d: 'M368,200 L398,198 L402,224 L390,260 L394,304 L356,300 L358,256 Z' },
  { name: 'Jharkhand', abbr: 'JH', lx: 330, ly: 264, d: 'M304,244 L360,244 L356,292 L302,288 Z' },
  { name: 'Odisha', abbr: 'OD', lx: 326, ly: 326, d: 'M300,292 L362,298 L354,344 L300,368 L278,342 L286,308 Z' },
  { name: 'Chhattisgarh', abbr: 'CG', lx: 272, ly: 298, d: 'M256,252 L302,248 L300,294 L276,342 L250,336 L248,284 Z' },
  { name: 'Madhya Pradesh', abbr: 'MP', lx: 196, ly: 266, d: 'M144,246 L208,240 L256,252 L248,298 L164,302 L142,276 Z' },
  { name: 'Gujarat', abbr: 'GJ', lx: 90, ly: 292, d: 'M46,270 L118,274 L142,284 L138,328 L94,334 L62,318 L40,298 Z' },
  { name: 'Dadra and Nagar Haveli and Daman and Diu', abbr: 'DN', lx: 112, ly: 338, isDot: true, r: 6 },
  { name: 'Maharashtra', abbr: 'MH', lx: 164, ly: 356, d: 'M116,326 L168,304 L248,302 L248,354 L196,388 L130,398 L112,362 Z' },
  { name: 'Telangana', abbr: 'TS', lx: 232, ly: 392, d: 'M200,362 L262,354 L272,398 L224,424 L196,396 Z' },
  { name: 'Andhra Pradesh', abbr: 'AP', lx: 254, ly: 438, d: 'M224,424 L274,398 L306,374 L288,434 L256,484 L214,478 L206,442 Z' },
  { name: 'Goa', abbr: 'GA', lx: 132, ly: 414, isDot: true, r: 7 },
  { name: 'Karnataka', abbr: 'KA', lx: 170, ly: 448, d: 'M134,402 L198,392 L214,444 L196,496 L150,492 L132,438 Z' },
  { name: 'Kerala', abbr: 'KL', lx: 162, ly: 538, d: 'M148,496 L180,502 L192,566 L174,584 L154,552 Z' },
  { name: 'Tamil Nadu', abbr: 'TN', lx: 214, ly: 532, d: 'M196,486 L252,486 L248,540 L204,588 L184,568 L182,512 Z' },
  { name: 'Puducherry', abbr: 'PY', lx: 248, ly: 522, isDot: true, r: 6 },
  { name: 'Lakshadweep', abbr: 'LD', lx: 92, ly: 550, isDot: true, r: 7 },
  { name: 'Andaman and Nicobar', abbr: 'AN', lx: 436, ly: 518, d: 'M424,458 L448,458 L452,542 L430,542 Z' },
];

function getHeatFill(count, maxCount, isSelected) {
  if (isSelected) return '#f59e0b';
  if (!count || count <= 0) return '#1e293b';
  const ratio = maxCount > 0 ? count / maxCount : 0;
  if (ratio >= 0.75) return '#ea580c'; // Peak
  if (ratio >= 0.45) return '#10b981'; // High
  if (ratio >= 0.2) return '#0ea5e9';  // Medium
  return '#38bdf8';                    // Low
}

export default function IndiaLocationMap({
  indiaStateStats = [],
  selectedState = 'all',
  onSelectState,
}) {
  const [hoveredName, setHoveredName] = useState(null);

  const { countMap, maxCount } = useMemo(() => {
    const map = new Map();
    let max = 0;
    for (const row of indiaStateStats) {
      map.set(row.state, row);
      if (row.visitorCount > max) max = row.visitorCount;
    }
    return { countMap: map, maxCount: max };
  }, [indiaStateStats]);

  const activeInspectName = hoveredName || (selectedState !== 'all' ? selectedState : null);
  const activeInspectData = activeInspectName ? countMap.get(activeInspectName) : null;

  return (
    <div className="rounded-3xl bg-slate-950/70 border border-slate-800 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-amber-400" />
            <h3 className="font-display font-extrabold text-sm sm:text-base text-white">
              Interactive India Visitor Map
            </h3>
          </div>
          <p className="text-[11px] text-slate-400">
            Click any state or UT to filter visitors and inspect city distribution.
          </p>
        </div>

        {selectedState !== 'all' && (
          <button
            type="button"
            onClick={() => onSelectState?.('all')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[11px] font-bold hover:bg-amber-500/30 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" /> Clear: {selectedState}
          </button>
        )}
      </div>

      {/* Live Hover / Selected Banner */}
      <div className="px-3.5 py-2 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between text-xs">
        {activeInspectName ? (
          <>
            <span className="font-bold text-white">{activeInspectName}</span>
            <span className="font-mono font-bold text-amber-400">
              {activeInspectData ? `${activeInspectData.visitorCount} visitors (${activeInspectData.visitCount} visits)` : '0 visitors'}
            </span>
          </>
        ) : (
          <span className="text-slate-400">Hover or click any Indian state below to inspect visitor counts</span>
        )}
      </div>

      {/* Interactive SVG Map */}
      <div className="relative w-full max-w-[500px] mx-auto select-none">
        <svg viewBox="0 0 560 610" className="w-full h-auto drop-shadow-xl">
          <rect x="0" y="0" width="560" height="610" rx="24" fill="#090f1e" />

          {INDIA_REGIONS.map((region) => {
            const stat = countMap.get(region.name);
            const count = stat?.visitorCount || 0;
            const isSelected = selectedState === region.name;
            const isHovered = hoveredName === region.name;
            const fill = getHeatFill(count, maxCount, isSelected);
            const stroke = isSelected || isHovered ? '#fbbf24' : '#334155';
            const strokeWidth = isSelected ? 2.5 : isHovered ? 2 : 1.1;

            return (
              <g
                key={region.name}
                onMouseEnter={() => setHoveredName(region.name)}
                onMouseLeave={() => setHoveredName(null)}
                onClick={() => onSelectState?.(isSelected ? 'all' : region.name)}
                className="cursor-pointer transition-all"
              >
                <title>
                  {region.name}: {count} visitor{count === 1 ? '' : 's'}
                </title>
                {region.isDot ? (
                  <circle
                    cx={region.lx}
                    cy={region.ly}
                    r={region.r + (isHovered || isSelected ? 2 : 0)}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                  />
                ) : (
                  <path
                    d={region.d}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                    strokeLinejoin="round"
                  />
                )}
                <text
                  x={region.lx}
                  y={region.isDot ? region.ly + region.r + 9 : region.ly}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={count > 0 || isSelected ? '#ffffff' : '#94a3b8'}
                  fontSize={region.isDot ? '8' : '9.5'}
                  fontWeight="800"
                  pointerEvents="none"
                >
                  {count > 0 ? `${region.abbr} (${count})` : region.abbr}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Heatmap Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400 pt-1">
        <span>Visitor Density:</span>
        <div className="flex items-center gap-3">
          {[
            { label: '0', color: '#1e293b' },
            { label: 'Low', color: '#38bdf8' },
            { label: 'Medium', color: '#0ea5e9' },
            { label: 'High', color: '#10b981' },
            { label: 'Peak', color: '#ea580c' },
          ].map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1">
              <span
                className="w-2.5 h-2.5 rounded-sm border border-slate-700"
                style={{ backgroundColor: item.color }}
              />
              <span>{item.label}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
