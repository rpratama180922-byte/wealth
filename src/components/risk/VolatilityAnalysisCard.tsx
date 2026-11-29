import React, { useMemo, useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { Panel, SectionHeader, EmptyState, SegmentedControl } from '../ui/TerminalPrimitives.tsx';
import { useIsMobileViewport } from '../../lib/responsiveTerminal.ts';
import {
  buildHoldingsVolatilitySummaries,
  computeRollingVolatilityAnalysis,
  computeRollingVolatilityFromReturns,
  filterSeriesByLookback,
  type PricePoint,
  type VolatilityLookback,
  type VolatilityProfileAssessment,
} from '../../lib/volatility.ts';

interface VolatilityHoldingInput {
  symbol: string;
  assetName: string;
  sectorName: string;
  weightPct: number | null;
}

interface VolatilityAnalysisCardProps {
  holdings: VolatilityHoldingInput[];
  stockHistories: Record<string, PricePoint[]>;
  ihsgPrices: PricePoint[];
  portfolioReturns: number[];
  portfolioDates: string[];
  maxVolatilityLimitPct: number;
  loading: boolean;
}

const LOOKBACK_OPTIONS: Array<{ value: VolatilityLookback; label: string }> = [
  { value: '3M', label: '3B' },
  { value: '6M', label: '6B' },
  { value: '1Y', label: '1T' },
  { value: 'ALL', label: 'Semua' },
];

function profileToneClass(tone: VolatilityProfileAssessment['tone']): string {
  if (tone === 'positive') return 'text-[#16A37B]';
  if (tone === 'warning') return 'text-[#D99B26]';
  if (tone === 'negative') return 'text-[#E15B64]';
  return 'text-[#3978E8]';
}

function formatChartDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const mIdx = Number(parts[1]) - 1;
  const mon = monthNames[mIdx] ?? parts[1];
  return `${parts[2]} ${mon} ${parts[0].slice(2)}`;
}

interface CustomTooltipPayloadItem {
  dataKey?: string;
  name?: string;
  value?: number | null;
  color?: string;
}

function VolatilityTooltip({
  active,
  payload,
  label,
  isDark,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string;
  isDark: boolean;
}) {
  if (!active || !payload || payload.length === 0) return null;

  const v30 = payload.find((p) => p.dataKey === 'vol30d')?.value ?? null;
  const v90 = payload.find((p) => p.dataKey === 'vol90d')?.value ?? null;
  const ihsg30 = payload.find((p) => p.dataKey === 'ihsgVol30d')?.value ?? null;
  const spread =
    typeof v30 === 'number' && typeof v90 === 'number' ? Number((v30 - v90).toFixed(2)) : null;

  return (
    <div
      className={`rounded-md border px-3 py-2 text-xs shadow-sm ${
        isDark
          ? 'bg-[#0E1726] border-[#2E4362] text-[#E8EEF5]'
          : 'bg-white border-[#CBD5E1] text-[#0F172A]'
      }`}
    >
      <div className="font-mono text-[11px] text-[#475569] dark:text-[#8FA3BC] mb-1.5">
        {label ? formatChartDate(label) : '—'}
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#3978E8] font-medium">30-Day Rolling</span>
          <span className="font-mono tabular-nums font-semibold">
            {typeof v30 === 'number' ? `${v30.toFixed(2)}%` : '—'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#E5A33D] font-medium">90-Day Rolling</span>
          <span className="font-mono tabular-nums font-semibold">
            {typeof v90 === 'number' ? `${v90.toFixed(2)}%` : '—'}
          </span>
        </div>
        {spread !== null && (
          <div className="flex items-center justify-between gap-4 pt-1 border-t border-[#D6E0EB]/60 dark:border-[#26384D]/60">
            <span className="text-[#52657D] dark:text-[#91A1B5]">Selisih (30H - 90H)</span>
            <span
              className={`font-mono tabular-nums font-semibold ${
                spread > 0 ? 'text-[#E15B64]' : 'text-[#16A37B]'
              }`}
            >
              {spread > 0 ? `+${spread.toFixed(2)}%` : `${spread.toFixed(2)}%`}
            </span>
          </div>
        )}
        {typeof ihsg30 === 'number' && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#16A37B] font-medium">IHSG 30-Day</span>
            <span className="font-mono tabular-nums">{ihsg30.toFixed(2)}%</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function VolatilityAnalysisCard({
  holdings,
  stockHistories,
  ihsgPrices,
  portfolioReturns,
  portfolioDates,
  maxVolatilityLimitPct,
  loading,
}: VolatilityAnalysisCardProps) {
  const { theme } = useTerminal();
  const isDark = theme === 'dark';
  const isMobile = useIsMobileViewport(768);
  const chartHeight = isMobile ? 210 : 300;

  const availableHoldings = useMemo(() => holdings.slice(0, 10), [holdings]);
  const [selectedTarget, setSelectedTarget] = useState<string>(() => availableHoldings[0]?.symbol ?? 'PORTFOLIO');
  const [lookback, setLookback] = useState<VolatilityLookback>('1Y');
  const [showIhsgOverlay, setShowIhsgOverlay] = useState<boolean>(true);
  const [showThresholdLine, setShowThresholdLine] = useState<boolean>(true);

  useEffect(() => {
    if (selectedTarget === 'PORTFOLIO') return;
    const stillExists = availableHoldings.some((h) => h.symbol === selectedTarget);
    if (!stillExists) {
      setSelectedTarget(availableHoldings[0]?.symbol ?? 'PORTFOLIO');
    }
  }, [availableHoldings, selectedTarget]);

  const holdingSummaries = useMemo(
    () => buildHoldingsVolatilitySummaries(availableHoldings, stockHistories, maxVolatilityLimitPct),
    [availableHoldings, stockHistories, maxVolatilityLimitPct]
  );

  const portfolioVolAnalysis = useMemo(() => {
    const datedReturns = portfolioDates
      .map((date, idx) => ({ date, ret: portfolioReturns[idx] ?? 0 }))
      .filter((item) => Boolean(item.date) && Number.isFinite(item.ret));
    return computeRollingVolatilityFromReturns(datedReturns, ihsgPrices, maxVolatilityLimitPct);
  }, [portfolioDates, portfolioReturns, ihsgPrices, maxVolatilityLimitPct]);

  const activeAnalysis = useMemo(() => {
    if (selectedTarget === 'PORTFOLIO') {
      return portfolioVolAnalysis;
    }
    const prices = stockHistories[selectedTarget] ?? [];
    return computeRollingVolatilityAnalysis(prices, ihsgPrices, maxVolatilityLimitPct);
  }, [selectedTarget, portfolioVolAnalysis, stockHistories, ihsgPrices, maxVolatilityLimitPct]);

  const chartSeries = useMemo(
    () => filterSeriesByLookback(activeAnalysis.series, lookback),
    [activeAnalysis.series, lookback]
  );

  const activeHoldingMeta = useMemo(
    () => availableHoldings.find((h) => h.symbol === selectedTarget) ?? null,
    [availableHoldings, selectedTarget]
  );

  const selectedLabel =
    selectedTarget === 'PORTFOLIO'
      ? 'Gabungan Portfolio'
      : activeHoldingMeta
        ? `${activeHoldingMeta.symbol} — ${activeHoldingMeta.assetName}`
        : selectedTarget;

  const yDomainMax = useMemo(() => {
    let maxVal = showThresholdLine && maxVolatilityLimitPct > 0 ? maxVolatilityLimitPct : 25;
    for (const pt of chartSeries) {
      if (pt.vol30d !== null && pt.vol30d > maxVal) maxVal = pt.vol30d;
      if (pt.vol90d !== null && pt.vol90d > maxVal) maxVal = pt.vol90d;
      if (showIhsgOverlay && pt.ihsgVol30d !== null && pt.ihsgVol30d > maxVal) maxVal = pt.ihsgVol30d;
    }
    return Math.ceil((maxVal * 1.12) / 5) * 5;
  }, [chartSeries, showIhsgOverlay, showThresholdLine, maxVolatilityLimitPct]);

  const axisColor = isDark ? '#8FA3BC' : '#475569';
  const gridColor = isDark ? '#1B2A40' : '#E2E8F0';

  const metaItems: string[] = [
    selectedTarget === 'PORTFOLIO' ? 'Portfolio Tertimbang' : `${selectedTarget}`,
    `${chartSeries.length} Hari Bursa`,
    `Profil: ${activeAnalysis.profile.tier}`,
  ];
  if (activeAnalysis.profile.trend !== '—') {
    metaItems.push(`Tren 30H vs 90H: ${activeAnalysis.profile.trend}`);
  }

  return (
    <Panel testId="risk-volatility-analysis">
      <SectionHeader
        title="Volatility Analysis — Rolling 30-Day & 90-Day Risk Profile"
        meta={metaItems}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="vol-holding-select" className="sr-only">
              Pilih holding untuk analisis volatilitas
            </label>
            <select
              id="vol-holding-select"
              aria-label="Pilih holding untuk analisis volatilitas"
              value={selectedTarget}
              onChange={(e) => setSelectedTarget(e.target.value)}
              className="wt-select w-full sm:w-auto sm:max-w-[220px]"
            >
              {availableHoldings.map((h) => (
                <option key={h.symbol} value={h.symbol}>
                  {h.symbol} ({(h.weightPct ?? 0).toFixed(1)}%)
                </option>
              ))}
              <option value="PORTFOLIO">Gabungan Portfolio (Weighted)</option>
            </select>

            <SegmentedControl
              value={lookback}
              onChange={setLookback}
              ariaLabel="Rentang waktu volatilitas"
              options={LOOKBACK_OPTIONS}
            />

            <button
              type="button"
              onClick={() => setShowIhsgOverlay((v) => !v)}
              aria-pressed={showIhsgOverlay}
              className={`h-8 px-2.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showIhsgOverlay
                  ? 'border-[#16A37B]/60 bg-[#16A37B]/10 text-[#0D946C] dark:text-[#16A37B]'
                  : 'border-[#E2E8F0] dark:border-[#1F2F46] bg-white dark:bg-[#111C2D] text-[#475569] dark:text-[#8FA3BC]'
              }`}
            >
              IHSG 30H
            </button>

            <button
              type="button"
              onClick={() => setShowThresholdLine((v) => !v)}
              aria-pressed={showThresholdLine}
              className={`h-8 px-2.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showThresholdLine
                  ? 'border-[#E15B64]/60 bg-[#E15B64]/10 text-[#D63C49] dark:text-[#E15B64]'
                  : 'border-[#E2E8F0] dark:border-[#1F2F46] bg-white dark:bg-[#111C2D] text-[#475569] dark:text-[#8FA3BC]'
              }`}
            >
              Batas {maxVolatilityLimitPct}%
            </button>
          </div>
        }
      />

      {loading && chartSeries.length === 0 ? (
        <div className="p-4 space-y-3" aria-busy="true" aria-label="Memuat analisis volatilitas historis">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="h-14 rounded bg-[#E9EFF7] dark:bg-[#1C2D42] animate-pulse" />
            ))}
          </div>
          <div className="h-[210px] md:h-[300px] rounded bg-[#E9EFF7] dark:bg-[#1C2D42] animate-pulse" />
        </div>
      ) : chartSeries.length === 0 ? (
        <EmptyState
          title="Riwayat Harga Belum Cukup untuk Rolling Volatility"
          description="Dibutuhkan minimal 30 hari bursa berturut-turut untuk menghitung volatilitas rolling 30 hari dan 90 hari."
        />
      ) : (
        <div>
          {/* 4-Column Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border-b border-[#E2E8F0] dark:border-[#1F2F46] divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] dark:divide-[#1F2F46]">
            <div className="px-4 py-3">
              <div className="text-[11px] text-[#475569] dark:text-[#8FA3BC]">
                30-Day Volatility (Saat Ini)
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono tabular-nums text-lg font-bold text-[#2563EB] dark:text-[#3978E8]">
                  {activeAnalysis.latestVol30d !== null ? `${activeAnalysis.latestVol30d.toFixed(2)}%` : '—'}
                </span>
                {activeAnalysis.spread30vs90 !== null && (
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      activeAnalysis.spread30vs90 > 0 ? 'text-[#D63C49] dark:text-[#E15B64]' : 'text-[#0D946C] dark:text-[#16A37B]'
                    }`}
                  >
                    {activeAnalysis.spread30vs90 > 0
                      ? `+${activeAnalysis.spread30vs90.toFixed(2)}%`
                      : `${activeAnalysis.spread30vs90.toFixed(2)}%`}{' '}
                    vs 90H
                  </span>
                )}
              </div>
            </div>

            <div className="px-4 py-3">
              <div className="text-[11px] text-[#475569] dark:text-[#8FA3BC]">
                90-Day Volatility (Baseline)
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono tabular-nums text-lg font-bold text-[#D97706] dark:text-[#E5A33D]">
                  {activeAnalysis.latestVol90d !== null ? `${activeAnalysis.latestVol90d.toFixed(2)}%` : '—'}
                </span>
                <span className="text-[11px] text-[#475569] dark:text-[#8FA3BC] font-mono tabular-nums">
                  Rata-rata 30H: {activeAnalysis.avgVol30d !== null ? `${activeAnalysis.avgVol30d.toFixed(2)}%` : '—'}
                </span>
              </div>
            </div>

            <div className="px-4 py-3">
              <div className="text-[11px] text-[#475569] dark:text-[#8FA3BC]">
                Puncak Gejolak 30 Hari
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono tabular-nums text-lg font-bold text-[#0F172A] dark:text-[#E8EEF5]">
                  {activeAnalysis.peakVol30d !== null ? `${activeAnalysis.peakVol30d.toFixed(2)}%` : '—'}
                </span>
                <span className="text-[11px] text-[#475569] dark:text-[#8FA3BC] font-mono tabular-nums">
                  {activeAnalysis.peakVol30dDate ? formatChartDate(activeAnalysis.peakVol30dDate) : '—'}
                </span>
              </div>
            </div>

            <div className="px-4 py-3">
              <div className="text-[11px] text-[#475569] dark:text-[#8FA3BC]">
                Penilaian Profil Risiko
              </div>
              <div className={`mt-1 text-sm font-semibold ${profileToneClass(activeAnalysis.profile.tone)}`}>
                {activeAnalysis.profile.tier}
              </div>
              <div className="text-[11px] text-[#475569] dark:text-[#8FA3BC] leading-snug mt-0.5">
                {activeAnalysis.profile.guidance}
              </div>
            </div>
          </div>

          {/* Recharts Rolling Volatility Chart */}
          <div className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
              <div className="font-medium text-[#17263A] dark:text-[#E8EEF5] truncate">
                {selectedLabel}
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#52657D] dark:text-[#91A1B5]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#3978E8] inline-block" aria-hidden="true" />
                  <span>30-Day Rolling Vol (%)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#E5A33D] inline-block" aria-hidden="true" />
                  <span>90-Day Rolling Vol (%)</span>
                </span>
                {showIhsgOverlay && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 border-t border-dashed border-[#16A37B] inline-block" aria-hidden="true" />
                    <span>IHSG 30H (%)</span>
                  </span>
                )}
              </div>
            </div>

            <div style={{ height: chartHeight }} className="w-full min-w-0" data-testid="recharts-volatility-container">
              <ResponsiveContainer width="100%" height={chartHeight}>
                <ComposedChart data={chartSeries} margin={{ top: 8, right: isMobile ? 6 : 14, left: 0, bottom: 4 }}>
                  <defs>
                    <linearGradient id="vol30Fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3978E8" stopOpacity={isDark ? 0.24 : 0.16} />
                      <stop offset="95%" stopColor="#3978E8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={formatChartDate}
                    tick={{ fill: axisColor, fontSize: isMobile ? 10 : 11 }}
                    tickLine={false}
                    axisLine={{ stroke: gridColor }}
                    minTickGap={isMobile ? 48 : 38}
                  />
                  <YAxis
                    domain={[0, yDomainMax]}
                    tickFormatter={(val: number) => `${val}%`}
                    tick={{ fill: axisColor, fontSize: isMobile ? 10 : 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={isMobile ? 38 : 46}
                  />
                  <Tooltip
                    content={<VolatilityTooltip isDark={isDark} />}
                    cursor={{ stroke: axisColor, strokeDasharray: '3 3', strokeOpacity: 0.5 }}
                  />
                  {showThresholdLine && maxVolatilityLimitPct > 0 && (
                    <ReferenceLine
                      y={maxVolatilityLimitPct}
                      stroke="#E15B64"
                      strokeDasharray="4 4"
                      label={{
                        value: `Batas ${maxVolatilityLimitPct}%`,
                        position: 'insideTopRight',
                        fill: '#E15B64',
                        fontSize: 11,
                      }}
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey="vol30d"
                    name="30-Day Rolling Vol"
                    stroke="#3978E8"
                    strokeWidth={2}
                    fill="url(#vol30Fill)"
                    connectNulls
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="vol90d"
                    name="90-Day Rolling Vol"
                    stroke="#E5A33D"
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                  {showIhsgOverlay && (
                    <Line
                      type="monotone"
                      dataKey="ihsgVol30d"
                      name="IHSG 30-Day Vol"
                      stroke="#16A37B"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      dot={false}
                      connectNulls
                      isAnimationActive={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Interactive Holdings Comparison Strip */}
          {holdingSummaries.length > 0 && (
            <div className="border-t border-[#E2E8F0] dark:border-[#1F2F46]">
              <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC] dark:bg-[#0A111D]/50 text-xs">
                <span className="font-semibold text-[#0F172A] dark:text-[#E8EEF5]">
                  Perbandingan Volatilitas per Holding
                </span>
                <span className="text-[11px] text-[#475569] dark:text-[#8FA3BC]">
                  Klik baris saham untuk memantau kurva 30H &amp; 90H di grafik
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="wt-table-head border-t border-[#E2E8F0] dark:border-[#1F2F46]">
                      <th className="text-left px-3 sm:px-4 py-2 font-medium wt-sticky-col">Emiten</th>
                      <th className="text-right px-3 py-2 font-medium whitespace-nowrap">Bobot</th>
                      <th className="text-right px-3 py-2 font-medium whitespace-nowrap">Vol. 30H</th>
                      <th className="text-right px-3 py-2 font-medium whitespace-nowrap">Vol. 90H</th>
                      <th className="text-right px-3 py-2 font-medium whitespace-nowrap">Puncak 30H</th>
                      <th className="text-left px-3 py-2 font-medium whitespace-nowrap">Tren</th>
                      <th className="text-left px-4 py-2 font-medium whitespace-nowrap">Profil Risiko</th>
                    </tr>
                  </thead>
                  <tbody>
                    {holdingSummaries.map((item) => {
                      const isSelected = selectedTarget === item.symbol;
                      return (
                        <tr
                          key={item.symbol}
                          onClick={() => setSelectedTarget(item.symbol)}
                          className={`cursor-pointer wt-table-row ${
                            isSelected ? 'bg-[#3978E8]/10' : ''
                          }`}
                        >
                          <td className="px-3 sm:px-4 py-2 wt-sticky-col">
                            <button
                              type="button"
                              onClick={() => setSelectedTarget(item.symbol)}
                              className="text-left group focus:outline-none focus-visible:underline"
                            >
                              <span
                                className={`font-mono font-semibold ${
                                  isSelected
                                    ? 'text-[#2563EB] dark:text-[#3978E8]'
                                    : 'text-[#0F172A] dark:text-[#E8EEF5] group-hover:text-[#3978E8]'
                                }`}
                              >
                                {item.symbol}
                              </span>
                              <span className="ml-2 text-[11px] text-[#475569] dark:text-[#8FA3BC] hidden md:inline">
                                {item.sectorName}
                              </span>
                            </button>
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {item.weightPct.toFixed(1)}%
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                            {item.latestVol30d !== null ? `${item.latestVol30d.toFixed(2)}%` : '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[#475569] dark:text-[#8FA3BC]">
                            {item.latestVol90d !== null ? `${item.latestVol90d.toFixed(2)}%` : '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {item.peakVol30d !== null ? `${item.peakVol30d.toFixed(2)}%` : '—'}
                          </td>
                          <td className="px-3 py-2 text-[#475569] dark:text-[#8FA3BC]">
                            {item.profile.trend}
                          </td>
                          <td className={`px-4 py-2 font-medium ${profileToneClass(item.profile.tone)}`}>
                            {item.profile.tier}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
