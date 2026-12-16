import React from 'react';
import { CrosshairStyle } from '../types/game';

export interface CrosshairGraphicProps {
  style: CrosshairStyle;
  color: string;
  thickness: number;
  length: number;
  gap: number;
  centerDot: boolean;
  outline: boolean;
  scale?: number;
  bloomPx?: number;
  hitActive?: boolean;
  hitZone?: 'head' | 'body' | null;
  isTrackingMode?: boolean;
  isTrackingOnTarget?: boolean;
}

export const CrosshairGraphic: React.FC<CrosshairGraphicProps> = ({
  style,
  color,
  thickness,
  length,
  gap,
  centerDot,
  outline,
  scale = 1,
  bloomPx = 0,
  hitActive = false,
  hitZone = null,
  isTrackingMode = false,
  isTrackingOnTarget = false,
}) => {
  const effGap = (gap + bloomPx) * scale;
  const effLen = length * scale;
  const effThick = Math.max(1, thickness * scale);
  const isHeadshotHit = hitActive && hitZone === 'head';

  const activeColor =
    isTrackingMode && isTrackingOnTarget
      ? color.toLowerCase() === '#22c55e'
        ? '#fbbf24'
        : '#22c55e'
      : color;

  const arms: { x1: number; y1: number; x2: number; y2: number }[] = [];
  if (style === 'cross' || style === 't_cross') {
    if (style === 'cross') {
      arms.push({ x1: 0, y1: -effGap, x2: 0, y2: -(effGap + effLen) });
    }
    arms.push({ x1: 0, y1: effGap, x2: 0, y2: effGap + effLen });
    arms.push({ x1: -effGap, y1: 0, x2: -(effGap + effLen), y2: 0 });
    arms.push({ x1: effGap, y1: 0, x2: effGap + effLen, y2: 0 });
  }

  const circleRadius = Math.max(5, (gap + length * 0.55 + bloomPx * 0.45) * scale);
  const dotRadius =
    style === 'dot'
      ? Math.max(2.2, effThick * 1.15)
      : Math.max(1.5, effThick * 0.85);
  const showDot = style === 'dot' || style === 'circle_dot' || centerDot;

  return (
    <svg
      width="72"
      height="72"
      viewBox="-36 -36 72 72"
      className="overflow-visible"
      style={
        outline
          ? { filter: 'drop-shadow(0 0 1.2px rgba(15, 23, 42, 0.9))' }
          : undefined
      }
    >
      {isTrackingMode && (
        <circle
          cx="0"
          cy="0"
          r={Math.max(12, (gap + length + 4) * scale)}
          fill="none"
          stroke={isTrackingOnTarget ? activeColor : 'rgba(255, 255, 255, 0.38)'}
          strokeWidth={isTrackingOnTarget ? 2.2 : 1.3}
        />
      )}

      {/* Optional crisp dark under-outline */}
      {outline && (
        <g stroke="#0f172a" strokeLinecap="round" fill="none">
          {arms.map((a, idx) => (
            <line
              key={`out-${idx}`}
              x1={a.x1}
              y1={a.y1}
              x2={a.x2}
              y2={a.y2}
              strokeWidth={effThick + 1.8}
            />
          ))}
          {style === 'circle_dot' && (
            <circle cx="0" cy="0" r={circleRadius} strokeWidth={effThick + 1.8} />
          )}
          {showDot && (
            <circle cx="0" cy="0" r={dotRadius + 0.9} fill="#0f172a" stroke="none" />
          )}
        </g>
      )}

      {/* Primary colored crosshair geometry */}
      <g stroke={activeColor} strokeLinecap="round" fill="none">
        {arms.map((a, idx) => (
          <line
            key={`arm-${idx}`}
            x1={a.x1}
            y1={a.y1}
            x2={a.x2}
            y2={a.y2}
            strokeWidth={effThick}
          />
        ))}
        {style === 'circle_dot' && (
          <circle cx="0" cy="0" r={circleRadius} strokeWidth={effThick} />
        )}
        {showDot && (
          <circle cx="0" cy="0" r={dotRadius} fill={activeColor} stroke="none" />
        )}
      </g>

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
            <circle
              cx="0"
              cy="0"
              r="14"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="1.5"
            />
          )}
        </g>
      )}
    </svg>
  );
};

interface CrosshairProps {
  visible: boolean;
  bloomPx: number;
  hitActive: boolean;
  hitZone: 'head' | 'body' | null;
  isTrackingMode: boolean;
  isTrackingOnTarget: boolean;
  sizeScale: number;
  style: CrosshairStyle;
  color: string;
  thickness: number;
  length: number;
  gap: number;
  centerDot: boolean;
  outline: boolean;
  dynamicBloom: boolean;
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
  style,
  color,
  thickness,
  length,
  gap,
  centerDot,
  outline,
  dynamicBloom,
  isReloading,
  reloadProgress,
}) => {
  if (!visible) return null;

  const reloadPct = Math.min(100, Math.max(0, Math.round(reloadProgress * 100)));

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center"
      aria-hidden="true"
    >
      <div className="relative flex items-center justify-center">
        <CrosshairGraphic
          style={style}
          color={color}
          thickness={thickness}
          length={length}
          gap={gap}
          centerDot={centerDot}
          outline={outline}
          scale={sizeScale}
          bloomPx={dynamicBloom ? bloomPx : 0}
          hitActive={hitActive}
          hitZone={hitZone}
          isTrackingMode={isTrackingMode}
          isTrackingOnTarget={isTrackingOnTarget}
        />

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
