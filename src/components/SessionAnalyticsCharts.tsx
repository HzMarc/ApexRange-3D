import React, { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AimStats, SessionTimelinePoint } from '../types/game';

interface SessionAnalyticsChartsProps {
  stats: AimStats;
}

type ChartViewMode = 'dual' | 'accuracy' | 'reaction';

interface TooltipPayloadItem {
  dataKey?: string;
  value?: number | null;
  payload?: SessionTimelinePoint;
}

const AccuracyTooltip: React.FC<{
  active?: boolean;
  payload?: TooltipPayloadItem[];
  isTracking: boolean;
}> = ({ active, payload, isTracking }) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-md border border-slate-700 bg-slate-950/95 px-3 py-2 text-xs text-slate-100 shadow-xl">
      <div className="mb-1 border-b border-slate-800 pb-1 font-bold text-slate-200 tabular-nums">
        Segundo {point.second}s
      </div>
      <div className="space-y-0.5 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-sky-400">
            {isTracking ? '% Acumulado' : 'Precisión acumulada'}
          </span>
          <span className="font-bold text-white">
            {point.accuracy !== null ? `${point.accuracy.toFixed(1)}%` : '—'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-orange-400">
            {isTracking ? '% En este segundo' : 'Precisión en este segundo'}
          </span>
          <span className="font-bold text-white">
            {point.intervalAccuracy !== null
              ? `${point.intervalAccuracy.toFixed(1)}%`
              : 'Sin disparos'}
          </span>
        </div>
        {!isTracking && (
          <div className="flex items-center justify-between gap-4 text-[11px] text-slate-400">
            <span>Impactos / Fallos</span>
            <span>
              <span className="font-semibold text-emerald-400">{point.hits}</span>
              {' / '}
              <span className="font-semibold text-rose-400">{point.misses}</span>
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

const ReactionTooltip: React.FC<{
  active?: boolean;
  payload?: TooltipPayloadItem[];
}> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-md border border-slate-700 bg-slate-950/95 px-3 py-2 text-xs text-slate-100 shadow-xl">
      <div className="mb-1 border-b border-slate-800 pb-1 font-bold text-slate-200 tabular-nums">
        Segundo {point.second}s
      </div>
      <div className="space-y-0.5 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-orange-400">Reacción en este segundo</span>
          <span className="font-bold text-white">
            {point.reactionMs !== null ? `${point.reactionMs} ms` : 'Sin impactos'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-sky-400">Promedio hasta este segundo</span>
          <span className="font-bold text-white">
            {point.cumulativeReactionMs !== null
              ? `${point.cumulativeReactionMs} ms`
              : '—'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 text-[11px] text-slate-400">
          <span>Impactos en el segundo</span>
          <span className="font-semibold text-emerald-400">{point.hits}</span>
        </div>
      </div>
    </div>
  );
};

export const SessionAnalyticsCharts: React.FC<SessionAnalyticsChartsProps> = ({
  stats,
}) => {
  const [viewMode, setViewMode] = useState<ChartViewMode>('dual');

  const isTracking =
    stats.sessionMode === 'tracking' || stats.sessionMode === 'person_tracking';
  const data = stats.timeline;

  const summary = useMemo(() => {
    const accPoints = data.filter((d) => d.accuracy !== null);
    const reactPoints = data.filter((d) => d.reactionMs !== null);
    const bestReact =
      reactPoints.length > 0
        ? Math.min(...reactPoints.map((d) => d.reactionMs as number))
        : null;
    const maxPointReact =
      reactPoints.length > 0
        ? Math.max(
            ...reactPoints.map((d) => d.reactionMs as number),
            ...data
              .filter((d) => d.cumulativeReactionMs !== null)
              .map((d) => d.cumulativeReactionMs as number),
            stats.avgReactionMs,
          )
        : stats.avgReactionMs;
    const peakAcc =
      accPoints.length > 0
        ? Math.max(...accPoints.map((d) => d.accuracy as number))
        : null;

    const reactionYMax =
      maxPointReact > 0
        ? Math.max(500, Math.ceil((maxPointReact * 1.15) / 100) * 100)
        : 1000;

    return {
      hasAccuracyData: accPoints.length > 0,
      hasReactionData: reactPoints.length > 0,
      bestReact,
      peakAcc,
      reactionYMax,
    };
  }, [data, stats.avgReactionMs]);

  const xTickInterval =
    data.length > 40 ? 9 : data.length > 20 ? 4 : data.length > 12 ? 2 : 0;

  if (data.length === 0) {
    return (
      <div className="flex min-h-[160px] flex-1 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/70 p-4 text-center text-xs text-slate-400">
        No se registraron datos por segundo suficientes en esta sesión.
      </div>
    );
  }

  const finalAccuracyRef = isTracking
    ? Math.round(stats.trackingPercent)
    : Math.round(stats.accuracy);

  return (
    <div className="flex min-h-fit flex-1 flex-col border-t border-slate-800 pt-2.5 lg:min-h-0">
      {/* Single-line header: Title + Summary + View Mode Selector */}
      <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <h3 className="text-xs font-extrabold tracking-wide text-slate-100 uppercase">
            Evolución por segundo
          </h3>
          <span className="text-[11px] font-medium text-slate-400 tabular-nums">
            {data.length}s
            {summary.peakAcc !== null &&
              ` · Pico: ${summary.peakAcc.toFixed(0)}%`}
            {summary.bestReact !== null &&
              ` · Mejor reacción: ${summary.bestReact} ms`}
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950 p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('dual')}
            className={`cursor-pointer rounded px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors ${
              viewMode === 'dual'
                ? 'bg-orange-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Vista Dual
          </button>
          <button
            type="button"
            onClick={() => setViewMode('accuracy')}
            className={`cursor-pointer rounded px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors ${
              viewMode === 'accuracy'
                ? 'bg-orange-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {isTracking ? 'Seguimiento' : 'Precisión'}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('reaction')}
            className={`cursor-pointer rounded px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors ${
              viewMode === 'reaction'
                ? 'bg-orange-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Reacción
          </button>
        </div>
      </div>

      {/* Charts Grid — adapts vertically to remaining height */}
      <div
        className={`grid min-h-fit flex-1 gap-2.5 lg:min-h-0 ${
          viewMode === 'dual' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {(viewMode === 'dual' || viewMode === 'accuracy') && (
          <div className="flex min-h-[185px] flex-col rounded-lg border border-slate-800 bg-slate-900/75 p-2.5">
            <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-200">
                {isTracking
                  ? 'Tiempo sobre objetivo (% / s)'
                  : 'Precisión (% / s)'}
              </span>
              <div className="flex items-center gap-2.5 text-[10px] font-semibold text-slate-400">
                <span className="text-sky-400">— Acumulada</span>
                <span className="text-orange-400">— Por segundo</span>
              </div>
            </div>

            {summary.hasAccuracyData ? (
              <div className="relative min-h-[150px] w-full flex-1">
                <div className="absolute inset-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={data}
                      margin={{ top: 10, right: 12, left: 2, bottom: 2 }}
                    >
                      <defs>
                        <linearGradient id="accGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        stroke="#1e293b"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        interval={xTickInterval}
                        tick={{ fill: '#94a3b8', fontSize: 10 }}
                        axisLine={{ stroke: '#334155' }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        ticks={[0, 25, 50, 75, 100]}
                        tickFormatter={(v) => `${v}%`}
                        tick={{ fill: '#94a3b8', fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        width={40}
                      />
                      <Tooltip
                        content={<AccuracyTooltip isTracking={isTracking} />}
                      />
                      {finalAccuracyRef > 0 && (
                        <ReferenceLine
                          y={finalAccuracyRef}
                          stroke="#64748b"
                          strokeDasharray="4 4"
                        />
                      )}
                      <Area
                        type="monotone"
                        dataKey="accuracy"
                        stroke="#38bdf8"
                        strokeWidth={2}
                        fill="url(#accGrad)"
                        connectNulls
                        dot={false}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="intervalAccuracy"
                        stroke="#f97316"
                        strokeWidth={1.8}
                        connectNulls
                        dot={{ r: 2, fill: '#f97316', strokeWidth: 0 }}
                        activeDot={{ r: 4, fill: '#fb923c' }}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <div className="flex min-h-[150px] flex-1 items-center justify-center px-4 text-center text-xs text-slate-400">
                No se registraron disparos ni muestras de seguimiento en esta sesión.
              </div>
            )}
          </div>
        )}

        {(viewMode === 'dual' || viewMode === 'reaction') && (
          <div className="flex min-h-[185px] flex-col rounded-lg border border-slate-800 bg-slate-900/75 p-2.5">
            <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-200">
                Tiempo de reacción (ms / s)
              </span>
              <div className="flex items-center gap-2.5 text-[10px] font-semibold text-slate-400 tabular-nums">
                <span className="text-orange-400">— Por s</span>
                <span className="text-sky-400">— Acum.</span>
                {stats.avgReactionMs > 0 && (
                  <span className="text-amber-300">
                    - - Prom: {stats.avgReactionMs} ms
                  </span>
                )}
              </div>
            </div>

            {summary.hasReactionData ? (
              <div className="relative min-h-[150px] w-full flex-1">
                <div className="absolute inset-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={data}
                      margin={{ top: 10, right: 16, left: 6, bottom: 2 }}
                    >
                      <CartesianGrid
                        stroke="#1e293b"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        interval={xTickInterval}
                        tick={{ fill: '#94a3b8', fontSize: 10 }}
                        axisLine={{ stroke: '#334155' }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, summary.reactionYMax]}
                        tickFormatter={(v) => `${v}`}
                        tick={{ fill: '#94a3b8', fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        width={54}
                      />
                      <Tooltip content={<ReactionTooltip />} />
                      {stats.avgReactionMs > 0 && (
                        <ReferenceLine
                          y={stats.avgReactionMs}
                          stroke="#fbbf24"
                          strokeDasharray="5 4"
                          strokeWidth={1.75}
                          ifOverflow="extendDomain"
                        />
                      )}
                      <Line
                        type="monotone"
                        dataKey="cumulativeReactionMs"
                        stroke="#38bdf8"
                        strokeWidth={1.6}
                        connectNulls
                        dot={false}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="reactionMs"
                        stroke="#f97316"
                        strokeWidth={2}
                        connectNulls
                        dot={{ r: 2.5, fill: '#f97316', strokeWidth: 0 }}
                        activeDot={{ r: 4.5, fill: '#fb923c' }}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <div className="flex min-h-[150px] flex-1 items-center justify-center px-4 text-center text-xs text-slate-400">
                {isTracking
                  ? 'En modo seguimiento la puntuación es continua por segundo; no se registran tiempos de reacción por impacto.'
                  : 'No hubo impactos registrados para calcular la curva de reacción.'}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
