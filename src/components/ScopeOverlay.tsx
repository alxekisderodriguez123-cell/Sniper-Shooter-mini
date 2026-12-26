import type { HudSnapshot } from '../types/game';

interface ScopeOverlayProps {
  visible: boolean;
  zoomLevel: number;
  hitFeedback: HudSnapshot['hitFeedback'];
}

export function ScopeOverlay({ visible, zoomLevel, hitFeedback }: ScopeOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Telescopic Scope View */}
      {visible && (
        <div className="absolute inset-0 flex items-center justify-center">
          {/* Outer dark vignette mask around circular lens */}
          <svg
            viewBox="0 0 1000 1000"
            preserveAspectRatio="xMidYMid slice"
            className="w-full h-full"
          >
            <defs>
              <radialGradient id="scopeGlassVignette" cx="50%" cy="50%" r="50%">
                <stop offset="76%" stopColor="rgba(0,0,0,0)" />
                <stop offset="93%" stopColor="rgba(0,0,0,0.42)" />
                <stop offset="100%" stopColor="rgba(0,0,0,0.88)" />
              </radialGradient>
              <mask id="scopeHoleMask">
                <rect width="1000" height="1000" fill="white" />
                <circle cx="500" cy="500" r="360" fill="black" />
              </mask>
            </defs>

            {/* Dark housing outside the lens */}
            <rect width="1000" height="1000" fill="rgba(7, 9, 12, 0.94)" mask="url(#scopeHoleMask)" />

            {/* Scope outer metallic bezel + side windage turrets */}
            <rect x="92" y="425" width="46" height="150" rx="10" fill="#1b1f25" stroke="#363c46" strokeWidth="3" />
            <rect x="862" y="425" width="46" height="150" rx="10" fill="#1b1f25" stroke="#363c46" strokeWidth="3" />
            <circle cx="500" cy="500" r="372" fill="none" stroke="#181c22" strokeWidth="26" />
            <circle cx="500" cy="500" r="360" fill="url(#scopeGlassVignette)" stroke="#333b47" strokeWidth="4" />

            {/* Heavy outer posts */}
            <line x1="140" y1="500" x2="365" y2="500" stroke="#090b0e" strokeWidth="8" />
            <line x1="635" y1="500" x2="860" y2="500" stroke="#090b0e" strokeWidth="8" />
            <line x1="500" y1="140" x2="500" y2="365" stroke="#090b0e" strokeWidth="8" />
            <line x1="500" y1="635" x2="500" y2="860" stroke="#090b0e" strokeWidth="8" />

            {/* Fine crosshairs */}
            <line x1="365" y1="500" x2="635" y2="500" stroke="#0b0e12" strokeWidth="2.2" />
            <line x1="500" y1="365" x2="500" y2="635" stroke="#0b0e12" strokeWidth="2.2" />

            {/* Mil-dot tick marks */}
            {[-120, -90, -60, -30, 30, 60, 90, 120].map((offset) => (
              <g key={offset}>
                <line
                  x1={500 + offset}
                  y1="493"
                  x2={500 + offset}
                  y2="507"
                  stroke="#0b0e12"
                  strokeWidth="2"
                />
                <line
                  x1="493"
                  y1={500 + offset}
                  x2="507"
                  y2={500 + offset}
                  stroke="#0b0e12"
                  strokeWidth="2"
                />
              </g>
            ))}

            {/* Illuminated red center ring & precision dot */}
            <circle
              cx="500"
              cy="500"
              r="34"
              fill="none"
              stroke="rgba(239, 68, 68, 0.85)"
              strokeWidth="2.5"
            />
            <circle cx="500" cy="500" r="3.5" fill="#ef4444" />
          </svg>

          {/* Zoom readout inside scope */}
          <div className="absolute bottom-[16%] left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded bg-black/70 text-emerald-400 font-mono-num text-xs font-bold tracking-wider">
            ZOOM x{zoomLevel}
          </div>
        </div>
      )}

      {/* Subtle hip-fire center crosshair */}
      {!visible && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="relative w-7 h-7">
            <span className="absolute left-1/2 top-0 -translate-x-1/2 w-[2px] h-2 bg-white/80 rounded-full" />
            <span className="absolute left-1/2 bottom-0 -translate-x-1/2 w-[2px] h-2 bg-white/80 rounded-full" />
            <span className="absolute top-1/2 left-0 -translate-y-1/2 h-[2px] w-2 bg-white/80 rounded-full" />
            <span className="absolute top-1/2 right-0 -translate-y-1/2 h-[2px] w-2 bg-white/80 rounded-full" />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-red-500" />
          </div>
        </div>
      )}

      {/* Hit / Elimination marker feedback */}
      {hitFeedback && (
        <div
          key={hitFeedback.id}
          className="animate-hit-marker absolute left-1/2 top-1/2 flex flex-col items-center"
        >
          <svg width="46" height="46" viewBox="0 0 46 46">
            <line
              x1="8"
              y1="8"
              x2="17"
              y2="17"
              stroke={hitFeedback.isHeadshot ? '#ef4444' : '#ffffff'}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <line
              x1="38"
              y1="8"
              x2="29"
              y2="17"
              stroke={hitFeedback.isHeadshot ? '#ef4444' : '#ffffff'}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <line
              x1="8"
              y1="38"
              x2="17"
              y2="29"
              stroke={hitFeedback.isHeadshot ? '#ef4444' : '#ffffff'}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <line
              x1="38"
              y1="38"
              x2="29"
              y2="29"
              stroke={hitFeedback.isHeadshot ? '#ef4444' : '#ffffff'}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          </svg>
          {(hitFeedback.isHeadshot || hitFeedback.isPrimary) && (
            <span className="mt-1 px-2 py-0.5 rounded bg-black/80 text-[11px] font-bold tracking-wide text-red-400 whitespace-nowrap">
              {hitFeedback.isPrimary
                ? '¡OBJETIVO PRINCIPAL!'
                : '¡TIRO EN LA CABEZA!'}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
