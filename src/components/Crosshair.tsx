import React from 'react';

interface CrosshairProps {
  visible: boolean;
  bloomPx: number;
  hitActive: boolean;
  hitZone: 'head' | 'body' | null;
  isTrackingMode: boolean;
  isTrackingOnTarget: boolean;
  sizeScale: number;
  isReloading: boolean;
  reloadProgress: number;
}

export const Crosshair: React.FC<CrosshairProps> = ({
  visible,
  bloomPx,
  hitActive,
  hitZone,
  isTrackingMode,
  isTrackingOnTarget,
  sizeScale,
  isReloading,
  reloadProgress,
}) => {
  if (!visible) return null;

  const gap = (4 + bloomPx) * sizeScale;
  const armLen = 7 * sizeScale;
  const strokeW = Math.max(1.8, 2 * sizeScale);
  const reloadPct = Math.min(100, Math.max(0, Math.round(reloadProgress * 100)));
  const isHeadshotHit = hitActive && hitZone === 'head';

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center"
      aria-hidden="true"
    >
      <div className="relative flex items-center justify-center">
        <svg
          width="64"
          height="64"
          viewBox="-32 -32 64 64"
          className="overflow-visible"
          style={{ filter: 'drop-shadow(0 0 1px rgba(0, 0, 0, 0.85))' }}
        >
          {isTrackingMode && (
            <circle
              cx="0"
              cy="0"
              r={13 * sizeScale}
              fill="none"
              stroke={isTrackingOnTarget ? '#22c55e' : 'rgba(255, 255, 255, 0.38)'}
              strokeWidth={isTrackingOnTarget ? 2.2 : 1.3}
            />
          )}

          <line
            x1="0"
            y1={-gap}
            x2="0"
            y2={-(gap + armLen)}
            stroke={isTrackingMode && isTrackingOnTarget ? '#22c55e' : '#ef4444'}
            strokeWidth={strokeW}
            strokeLinecap="round"
          />
          <line
            x1="0"
            y1={gap}
            x2="0"
            y2={gap + armLen}
            stroke={isTrackingMode && isTrackingOnTarget ? '#22c55e' : '#ef4444'}
            strokeWidth={strokeW}
            strokeLinecap="round"
          />
          <line
            x1={-gap}
            y1="0"
            x2={-(gap + armLen)}
            y2="0"
            stroke={isTrackingMode && isTrackingOnTarget ? '#22c55e' : '#ef4444'}
            strokeWidth={strokeW}
            strokeLinecap="round"
          />
          <line
            x1={gap}
            y1="0"
            x2={gap + armLen}
            y2="0"
            stroke={isTrackingMode && isTrackingOnTarget ? '#22c55e' : '#ef4444'}
            strokeWidth={strokeW}
            strokeLinecap="round"
          />
          <circle
            cx="0"
            cy="0"
            r={2.1 * sizeScale}
            fill={isTrackingMode && isTrackingOnTarget ? '#22c55e' : '#ef4444'}
          />

          {hitActive && (
            <g
              stroke={isHeadshotHit ? '#fbbf24' : '#ffffff'}
              strokeWidth={isHeadshotHit ? 2.5 : 2}
              strokeLinecap="round"
            >
              <line x1="-11" y1="-11" x2="-6" y2="-6" />
              <line x1="11" y1="-11" x2="6" y2="-6" />
              <line x1="-11" y1="11" x2="-6" y2="6" />
              <line x1="11" y1="11" x2="6" y2="6" />
              {isHeadshotHit && (
                <circle cx="0" cy="0" r="14" fill="none" stroke="#fbbf24" strokeWidth="1.5" />
              )}
            </g>
          )}
        </svg>

        {isReloading && (
          <div
            className="absolute top-1/2 left-1/2 flex -translate-x-1/2 translate-y-7 flex-col items-center gap-1"
            style={{ opacity: 0.78 }}
          >
            <div
              className="h-1.5 w-20 overflow-hidden rounded-full border"
              style={{
                backgroundColor: 'rgba(15, 23, 42, 0.42)',
                borderColor: 'rgba(255, 255, 255, 0.28)',
              }}
            >
              <div
                className="h-full transition-all duration-75"
                style={{
                  width: `${reloadPct}%`,
                  backgroundColor: 'rgba(249, 115, 22, 0.88)',
                }}
              />
            </div>
            <span
              className="text-[9px] font-bold tracking-widest uppercase"
              style={{
                color: 'rgba(255, 255, 255, 0.85)',
                textShadow: '0 1px 2px rgba(15, 23, 42, 0.85)',
              }}
            >
              Recargando
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
