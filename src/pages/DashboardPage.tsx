import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Plus, SlidersHorizontal, AlertTriangle, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { fetchJson } from '../lib/apiClient.ts';
import {
  PageHeader,
  Panel,
  SectionHeader,
  MetricStrip,
  SegmentedControl,
  EChartBox,
  EmptyState,
} from '../components/ui/TerminalPrimitives.tsx';
import { TransactionModal } from '../components/portfolio/TransactionModal.tsx';
import { MarketHeatmap } from '../components/market/MarketHeatmap.tsx';
import { InstitutionalMacroStrip } from '../components/dashboard/InstitutionalMacroStrip.tsx';
import { DailyIntelligenceBrief } from '../components/dashboard/DailyIntelligenceBrief.tsx';
import { EconomicCalendar } from '../components/dashboard/EconomicCalendar.tsx';
import { InteractiveFactorMatrix } from '../components/dashboard/InteractiveFactorMatrix.tsx';
import { PortfolioQuantDesk } from '../components/dashboard/PortfolioQuantDesk.tsx';
import { ExecutiveIntelligencePanel } from '../components/intelligence/PortfolioIntelligencePanels.tsx';
import { formatIDR, formatCompactIDR, formatPct, calculateXIRR } from '../lib/finance.ts';
import {
  buildAlignedPortfolioAnalysis,
  computePortfolioAttribution,
  type DashboardPeriodKey,
} from '../lib/analytics.ts';

type WorkspaceTab = 'executive' | 'factor' | 'quant';
type PrimaryChartMode = 'equity' | 'rolling' | 'drawdown' | 'monthly';

export function DashboardPage() {
  const { activePortfolio, stocks, overview, marketLoading, refreshMarket, theme } = useTerminal();
  const isDark = theme === 'dark';

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('executive');
  const [chartMode, setChartMode] = useState<PrimaryChartMode>('equity');
  const [period, setPeriod] = useState<DashboardPeriodKey>('1Y');
  const [customFrom, setCustomFrom] = useState('2025-01-01');
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedSector, setSelectedSector] = useState<string>('ALL');
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const heatmapRef = useRef<HTMLDivElement | null>(null);
  const [widgets, setWidgets] = useState({
    macroStrip: true,
    executiveIntelligence: true,
    dailyBrief: true,
    primaryAnalytics: true,
    allocation: true,
    economicCalendar: true,
    marketHeatmap: true,
    contributors: true,
  });

  const [ihsgBars, setIhsgBars] = useState<Array<{ date: string; close: number }>>([]);
  const [holdingPriceMap, setHoldingPriceMap] = useState<Record<string, Array<{ date: string; close: number }>>>({});
  const [sectorsData, setSectorsData] = useState<
    Array<{
      code?: string;
      nameId: string;
      totalMarketCap: number;
      avgDailyPct: number;
      avg1MPct: number;
      avg3MPct: number;
      avg1YPct: number;
      stocks?: Array<{ symbol: string; ret1M: number; ret3M: number; ret1Y: number }>;
    }>
  >([]);

  const syncEpoch = overview?.freshness?.lastSyncedAt ?? overview?.freshness?.latestDate ?? '';
  const initialMountRef = useRef(true);
  const prevSyncEpochRef = useRef('');

  useEffect(() => {
    const isInitial = initialMountRef.current;
    const isRealSyncUpdate =
      prevSyncEpochRef.current !== '' && syncEpoch !== '' && prevSyncEpochRef.current !== syncEpoch;
    if (!isInitial && !isRealSyncUpdate) {
      if (syncEpoch && prevSyncEpochRef.current === '') prevSyncEpochRef.current = syncEpoch;
      return;
    }
    initialMountRef.current = false;
    if (syncEpoch) prevSyncEpochRef.current = syncEpoch;

    fetchJson<{ bars?: Array<{ date: string; close: number }> }>('/api/market/indices/%5EJKSE/history')
      .then((d) => {
        if (d.bars) setIhsgBars(d.bars);
      })
      .catch(() => {});

    fetchJson<{ sectors?: typeof sectorsData }>('/api/market/sectors')
      .then((d) => {
        if (Array.isArray(d.sectors)) setSectorsData(d.sectors);
      })
      .catch(() => {});
  }, [syncEpoch]);

  const topSymbols = useMemo(() => {
    const available = new Set(stocks.map((s) => s.symbol));
    return (activePortfolio?.summary.holdings ?? [])
      .slice(0, 10)
      .map((h) => h.symbol)
      .filter((sym) => available.has(sym));
  }, [activePortfolio, stocks]);

  const topSymbolsKey = topSymbols.join(',');
  const lastHoldingFetchRef = useRef<{ symbolsKey: string; syncEpoch: string }>({
    symbolsKey: '',
    syncEpoch: '',
  });

  useEffect(() => {
    if (topSymbols.length === 0) return;
    const prev = lastHoldingFetchRef.current;
    const symbolsChanged = prev.symbolsKey !== topSymbolsKey;
    const realSyncChanged = prev.syncEpoch !== '' && syncEpoch !== '' && prev.syncEpoch !== syncEpoch;
    if (!symbolsChanged && !realSyncChanged) {
      if (syncEpoch && prev.syncEpoch === '') prev.syncEpoch = syncEpoch;
      return;
    }
    lastHoldingFetchRef.current = { symbolsKey: topSymbolsKey, syncEpoch };

    let active = true;
    Promise.all(
      topSymbols.map((sym) =>
        fetchJson<{ prices?: Array<{ date: string; close: number }> }>(`/api/market/stocks/${sym}`)
          .then((d) => ({ sym, prices: d.prices ?? [] }))
          .catch(() => ({ sym, prices: [] }))
      )
    ).then((results) => {
      if (!active) return;
      const map: Record<string, Array<{ date: string; close: number }>> = {};
      for (const r of results) map[r.sym] = r.prices;
      setHoldingPriceMap(map);
    });
    return () => {
      active = false;
    };
  }, [topSymbols, topSymbolsKey, syncEpoch]);

  const summary = activePortfolio?.summary;

  const xirrPct = useMemo(() => {
    if (!activePortfolio || !summary || summary.totalValue <= 0) return null;
    const cfs: Array<{ date: string; amount: number }> = [];
    for (const tx of activePortfolio.transactions) {
      if (tx.txType === 'DEPOSIT' || tx.txType === 'TRANSFER_IN') {
        const amt = tx.units > 0 ? tx.units * tx.price : tx.price;
        cfs.push({ date: tx.txDate, amount: -Math.abs(amt) });
      } else if (tx.txType === 'WITHDRAWAL' || tx.txType === 'TRANSFER_OUT') {
        const amt = tx.units > 0 ? tx.units * tx.price : tx.price;
        cfs.push({ date: tx.txDate, amount: Math.abs(amt) });
      }
    }
    if (cfs.length === 0) return null;
    cfs.push({ date: new Date().toISOString(), amount: summary.totalValue });
    return calculateXIRR(cfs);
  }, [activePortfolio, summary]);

  const alignedAnalysis = useMemo(
    () =>
      buildAlignedPortfolioAnalysis(
        ihsgBars,
        holdingPriceMap,
        summary?.holdings ?? [],
        period,
        customFrom,
        customTo
      ),
    [ihsgBars, holdingPriceMap, summary, period, customFrom, customTo]
  );

  const attributionRows = useMemo(
    () =>
      computePortfolioAttribution(
        summary?.holdings ?? [],
        stocks,
        summary?.totalValue ?? 0
      ),
    [summary, stocks]
  );

  const sectorAlloc = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of summary?.holdings ?? []) {
      if (h.marketValue && h.marketValue > 0) {
        map.set(h.sectorName, (map.get(h.sectorName) ?? 0) + h.marketValue);
      }
    }
    if (summary && summary.cashBalance > 0) {
      map.set('Kas RDN', summary.cashBalance);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value: Math.round(value) }));
  }, [summary]);

  const primaryChartOption = useMemo(() => {
    const { series, monthlyReturns } = alignedAnalysis;
    const gridSplitColor = isDark ? '#1E2F45' : '#EBF0F5';

    if (chartMode === 'rolling') {
      return {
        tooltip: { trigger: 'axis' },
        legend: { data: ['Volatilitas 20H (% p.a.)', 'Beta 20H vs IHSG'], top: 0 },
        grid: { left: 48, right: 48, top: 32, bottom: 28 },
        xAxis: { type: 'category', data: series.map((c) => c.date), axisLine: { show: false } },
        yAxis: [
          { type: 'value', name: 'Vol (%)', scale: true, splitLine: { lineStyle: { color: gridSplitColor } } },
          { type: 'value', name: 'Beta', scale: true, splitLine: { show: false } },
        ],
        series: [
          {
            name: 'Volatilitas 20H (% p.a.)',
            type: 'line',
            yAxisIndex: 0,
            data: series.map((c) => c.rollingVol20dPct),
            showSymbol: false,
            lineStyle: { width: 2, color: '#E5A33D' },
            areaStyle: { color: 'rgba(229, 163, 61, 0.14)' },
          },
          {
            name: 'Beta 20H vs IHSG',
            type: 'line',
            yAxisIndex: 1,
            data: series.map((c) => c.rollingBeta20d),
            showSymbol: false,
            lineStyle: { width: 1.75, color: '#3978E8' },
          },
        ],
      };
    }

    if (chartMode === 'drawdown') {
      return {
        tooltip: { trigger: 'axis' },
        grid: { left: 48, right: 20, top: 24, bottom: 28 },
        xAxis: { type: 'category', data: series.map((c) => c.date), axisLine: { show: false } },
        yAxis: { type: 'value', max: 0, splitLine: { lineStyle: { color: gridSplitColor } } },
        series: [
          {
            name: 'Drawdown (%)',
            type: 'line',
            data: series.map((c) => c.drawdownPct),
            showSymbol: false,
            lineStyle: { width: 1.75, color: '#E15B64' },
            areaStyle: { color: 'rgba(225, 91, 100, 0.2)' },
          },
        ],
      };
    }

    if (chartMode === 'monthly') {
      return {
        tooltip: { trigger: 'axis' },
        legend: { data: ['Portofolio (%)', 'IHSG (%)'], top: 0 },
        grid: { left: 48, right: 20, top: 32, bottom: 28 },
        xAxis: { type: 'category', data: monthlyReturns.map((m) => m.month) },
        yAxis: { type: 'value', splitLine: { lineStyle: { color: gridSplitColor } } },
        series: [
          {
            name: 'Portofolio (%)',
            type: 'bar',
            data: monthlyReturns.map((m) => ({
              value: m.retPct,
              itemStyle: { color: m.retPct >= 0 ? '#16A37B' : '#E15B64' },
            })),
          },
          {
            name: 'IHSG (%)',
            type: 'bar',
            data: monthlyReturns.map((m) => ({
              value: m.benchRetPct,
              itemStyle: { color: isDark ? '#3B536E' : '#94A3B8' },
            })),
          },
        ],
      };
    }

    return {
      tooltip: { trigger: 'axis' },
      legend: { data: ['Portofolio (Indeks 100)', 'IHSG (^JKSE)', 'Active Spread (%)'], top: 0 },
      grid: { left: 48, right: 48, top: 32, bottom: 28 },
      xAxis: { type: 'category', data: series.map((c) => c.date), axisLine: { show: false } },
      yAxis: [
        { type: 'value', scale: true, splitLine: { lineStyle: { color: gridSplitColor } } },
        { type: 'value', name: 'Spread', scale: true, splitLine: { show: false } },
      ],
      series: [
        {
          name: 'Portofolio (Indeks 100)',
          type: 'line',
          yAxisIndex: 0,
          data: series.map((c) => c.portfolioIdx),
          showSymbol: false,
          lineStyle: { width: 2.2, color: '#3978E8' },
        },
        {
          name: 'IHSG (^JKSE)',
          type: 'line',
          yAxisIndex: 0,
          data: series.map((c) => c.ihsgIdx),
          showSymbol: false,
          lineStyle: { width: 1.5, type: 'dashed', color: '#25B7C8' },
        },
        {
          name: 'Active Spread (%)',
          type: 'bar',
          yAxisIndex: 1,
          data: series.map((c) => ({
            value: c.activeSpreadPct,
            itemStyle: {
              color:
                c.activeSpreadPct >= 0
                  ? 'rgba(22, 163, 123, 0.24)'
                  : 'rgba(225, 91, 100, 0.24)',
            },
          })),
        },
      ],
    };
  }, [alignedAnalysis, chartMode, isDark]);

  const allocOption = useMemo(
    () => ({
      tooltip: { trigger: 'item', formatter: '{b}: Rp {c} ({d}%)' },
      legend: { bottom: 0, type: 'scroll', textStyle: { fontSize: 10 } },
      series: [
        {
          type: 'pie',
          radius: ['44%', '70%'],
          center: ['50%', '42%'],
          label: { show: false },
          labelLine: { show: false },
          data: sectorAlloc,
        },
      ],
    }),
    [sectorAlloc]
  );

  const primaryChartTitle =
    chartMode === 'rolling'
      ? 'Pantau Gejolak & Sensitivitas Pasar (Volatility & Beta)'
      : chartMode === 'drawdown'
        ? 'Jejak Penurunan Maksimal (Drawdown) Portfolio (%)'
        : chartMode === 'monthly'
          ? 'Return Bulanan: Portfolio Anda vs IHSG (%)'
          : 'Performa Portfolio vs IHSG — Seberapa Unggul Return Anda?';

  return (
    <div className="space-y-3 sm:space-y-5">
      {/* Editorial Page Header */}
      <PageHeader
        title="Overview Portfolio & Market Pulse Hari Ini"
        subtitle={`Lihat performa ${activePortfolio?.name ?? 'portfolio Anda'} dibanding IHSG—cek pertumbuhan aset, cash, dan peluang sektor lebih cepat.`}
        actions={
          <>
            <button
              type="button"
              onClick={() => setCustomizerOpen((v) => !v)}
              aria-expanded={customizerOpen}
              className="wt-btn-secondary"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Kustomisasi Widget</span>
            </button>
            <button
              type="button"
              onClick={() => setTxModalOpen(true)}
              className="wt-btn-primary"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Catat Transaksi</span>
            </button>
          </>
        }
      />

      {/* Live IDX Macro & Index Tape */}
      {widgets.macroStrip && <InstitutionalMacroStrip />}

      {/* Data Freshness Warning if stale */}
      {overview?.freshness.isStale && (
        <div className="px-4 py-2.5 rounded-lg border border-[#E5A33D]/50 bg-[#E5A33D]/10 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#0F172A] dark:text-[#E8EEF5]">
            <AlertTriangle className="w-4 h-4 text-[#D97706] dark:text-[#E5A33D] shrink-0" />
            <span>
              Data harga penutupan BEI terakhir tercatat pada{' '}
              <strong className="font-mono tabular-nums">{overview.freshness.latestDate}</strong> ({overview.freshness.daysOld} hari lalu).
            </span>
          </div>
          <Link
            to="/data-center"
            onClick={() => refreshMarket()}
            className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline whitespace-nowrap"
          >
            Buka Pusat Sinkronisasi Data →
          </Link>
        </div>
      )}

      {/* Widget Customizer Bar */}
      {customizerOpen && (
        <Panel className="p-3.5">
          <div className="text-xs font-semibold text-[#0F172A] dark:text-[#E8EEF5] mb-2">Visibilitas Panel Dasbor</div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#475569] dark:text-[#8FA3BC]">
            {(
              [
                ['macroStrip', 'Pita Makro & Indeks BEI'],
                ['executiveIntelligence', 'Intelijen Eksekutif, Return Riil & Prioritas Evaluasi'],
                ['dailyBrief', 'Daily Intelligence Brief (Makro AI)'],
                ['primaryAnalytics', 'Analitik Kinerja & Risiko Utama'],
                ['allocation', 'Alokasi Sektor & Kas'],
                ['economicCalendar', 'Kalender Ekonomi & Dampak Sektor'],
                ['marketHeatmap', 'Peta Panas Sektor BEI'],
                ['contributors', 'Kontributor & Penggerak Pasar'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-1.5 cursor-pointer hover:text-[#0F172A] dark:hover:text-[#E8EEF5]">
                <input
                  type="checkbox"
                  checked={widgets[key]}
                  onChange={(e) => setWidgets((prev) => ({ ...prev, [key]: e.target.checked }))}
                  className="accent-[#3978E8]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </Panel>
      )}

      {/* Workspace Mode Tabs + Period Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex max-w-full overflow-x-auto wt-no-scrollbar items-center p-0.5 rounded-md bg-white dark:bg-[#111C2D] border border-[#E2E8F0] dark:border-[#1F2F46] gap-0.5"
          role="tablist"
          aria-label="Mode Analisis Dasbor"
        >
          {(
            [
              ['executive', 'Ringkasan Eksekutif'],
              ['factor', 'Analitik Faktor & Sektor'],
              ['quant', 'Risiko & Stress-Test'],
            ] as const
          ).map(([tabKey, tabLabel]) => (
            <button
              key={tabKey}
              type="button"
              role="tab"
              aria-selected={workspaceTab === tabKey}
              onClick={() => setWorkspaceTab(tabKey)}
              className={`h-6 px-2 text-[10px] sm:h-7 sm:px-3 sm:text-xs rounded font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3978E8]/40 ${
                workspaceTab === tabKey
                  ? 'bg-[#2563EB] dark:bg-[#3978E8] text-white'
                  : 'text-[#475569] dark:text-[#8FA3BC] hover:text-[#0F172A] dark:hover:text-[#E8EEF5]'
              }`}
            >
              {tabLabel}
            </button>
          ))}
        </div>

        {workspaceTab !== 'factor' && (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 max-w-full">
            <div
              className="flex items-center gap-1 overflow-x-auto wt-no-scrollbar max-w-full pb-0.5 sm:pb-0 sm:flex-wrap"
              role="group"
              aria-label="Filter Periode Kinerja"
            >
              {(['1D', '1W', '1M', '3M', '6M', 'YTD', '1Y', '3Y', '5Y', 'ALL', 'CUSTOM'] as DashboardPeriodKey[]).map(
                (p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={period === p}
                    onClick={() => setPeriod(p)}
                    className={`h-6 px-1.5 text-[10px] sm:h-7 sm:px-2.5 sm:text-xs rounded-md font-mono tabular-nums transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3978E8]/40 ${
                      period === p
                        ? 'bg-[#2563EB] dark:bg-[#3978E8] text-white font-semibold'
                        : 'bg-white dark:bg-[#111C2D] border border-[#E2E8F0] dark:border-[#1F2F46] text-[#475569] dark:text-[#8FA3BC] hover:text-[#0F172A] dark:hover:text-[#E8EEF5] hover:border-[#CBD5E1] dark:hover:border-[#2E4362]'
                    }`}
                  >
                    {p}
                  </button>
                )
              )}
            </div>
            {period === 'CUSTOM' && (
              <div className="flex items-center gap-2 text-xs">
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  aria-label="Tanggal mulai kustom"
                  className="wt-input"
                />
                <span className="text-[#475569] dark:text-[#8FA3BC]">s/d</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  aria-label="Tanggal akhir kustom"
                  className="wt-input"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: EXECUTIVE OVERVIEW */}
      {workspaceTab === 'executive' && (
        <div className="space-y-4">
          {/* Executive KPI Summary Strip */}
          <MetricStrip
            testId="dashboard-kpi-strip"
            columns={6}
            items={[
              {
                label: 'Total Nilai Portofolio',
                value: formatIDR(summary?.totalValue),
                subValue: `Modal Disetor: ${formatCompactIDR(summary?.netExternalCashflow)}`,
              },
              {
                label: 'Nilai Ekuitas & Kas RDN',
                value: formatIDR(summary?.equityValue),
                subValue: `Kas: ${formatCompactIDR(summary?.cashBalance)} (${
                  summary && summary.totalValue > 0
                    ? `${((summary.cashBalance / summary.totalValue) * 100).toFixed(1)}%`
                    : '—'
                })`,
              },
              {
                label: 'Unrealized P/L',
                value: formatIDR(summary?.unrealizedPnl, true),
                tone: (summary?.unrealizedPnl ?? 0) >= 0 ? 'positive' : 'negative',
                subValue:
                  summary && summary.investedCostBasis > 0
                    ? formatPct((summary.unrealizedPnl / summary.investedCostBasis) * 100)
                    : '—',
              },
              {
                label: 'Dividen & Realized P/L',
                value: formatIDR((summary?.dividendIncome ?? 0) + (summary?.realizedPnl ?? 0), true),
                tone: (summary?.dividendIncome ?? 0) + (summary?.realizedPnl ?? 0) >= 0 ? 'positive' : 'negative',
                subValue: `Dividen Bersih: ${formatCompactIDR(summary?.dividendIncome)}`,
              },
              {
                label: 'Sharpe / Beta IHSG',
                value: `${alignedAnalysis.risk.sharpeRatio?.toFixed(2) ?? '—'} / ${
                  alignedAnalysis.risk.beta?.toFixed(2) ?? '—'
                }`,
                subValue: `Vol: ${alignedAnalysis.risk.annualizedVolatilityPct.toFixed(1)}% · MaxDD: ${formatPct(
                  alignedAnalysis.risk.maxDrawdownPct,
                  1
                )}`,
              },
              {
                label: 'Total Return / XIRR',
                value: formatPct(summary?.totalReturnPct),
                tone: (summary?.totalReturnPct ?? 0) >= 0 ? 'positive' : 'negative',
                subValue: `XIRR: ${xirrPct !== null ? formatPct(xirrPct) : '—'} · CAGR: ${
                  alignedAnalysis.periodCagrPct !== null ? formatPct(alignedAnalysis.periodCagrPct) : '—'
                }`,
              },
            ]}
          />

          {/* Executive Intelligence, Real vs Nominal Return & Prioritized Insights */}
          {widgets.executiveIntelligence && (
            <ExecutiveIntelligencePanel
              portfolio={activePortfolio}
              risk={alignedAnalysis.risk}
              periodCagrPct={alignedAnalysis.periodCagrPct}
              latestDate={overview?.freshness.latestDate ?? null}
              isStaleData={Boolean(overview?.freshness.isStale)}
            />
          )}

          {/* Daily Intelligence Brief (Macro News & IDX Market Summary) */}
          {widgets.dailyBrief && <DailyIntelligenceBrief />}

          {/* Primary Interactive Analytics Workbench + Sector Allocation */}
          {(widgets.primaryAnalytics || widgets.allocation) && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {widgets.primaryAnalytics && (
                <Panel className={widgets.allocation ? 'lg:col-span-2' : 'lg:col-span-3'}>
                  <SectionHeader
                    title={primaryChartTitle}
                    meta={[`Periode ${period}`, `${alignedAnalysis.series.length} Hari Bursa`]}
                    actions={
                      <SegmentedControl
                        value={chartMode}
                        onChange={setChartMode}
                        ariaLabel="Mode Grafik Kinerja"
                        options={[
                          { value: 'equity', label: 'Ekuitas & Alpha' },
                          { value: 'rolling', label: 'Rolling Risiko' },
                          { value: 'drawdown', label: 'Drawdown' },
                          { value: 'monthly', label: 'Bulanan' },
                        ]}
                      />
                    }
                  />
                  <div className="p-2.5 sm:p-3">
                    {alignedAnalysis.series.length > 1 ? (
                      <EChartBox option={primaryChartOption} height={310} mobileHeight={230} testId="dashboard-primary-chart" />
                    ) : (
                      <EmptyState
                        title="Data Kurva Belum Tersedia"
                        description="Tambahkan kepemilikan saham atau muat ulang data historis BEI untuk menampilkan analisis kinerja."
                      />
                    )}
                  </div>
                </Panel>
              )}

              {widgets.allocation && (
                <Panel>
                  <SectionHeader title="Alokasi Sektor & Kas RDN" meta={['Nilai Pasar Terkini']} />
                  <div className="p-2.5 sm:p-3">
                    {sectorAlloc.length > 0 ? (
                      <EChartBox option={allocOption} height={310} mobileHeight={230} testId="dashboard-allocation-chart" />
                    ) : (
                      <EmptyState title="Belum Ada Alokasi" description="Belum ada posisi saham atau saldo kas aktif." />
                    )}
                  </div>
                </Panel>
              )}
            </div>
          )}

          {/* Indonesian Macroeconomic Calendar & IDX Sector Impacts */}
          {widgets.economicCalendar && (
            <EconomicCalendar
              selectedSector={selectedSector}
              onSelectSector={setSelectedSector}
              heatmapRef={heatmapRef}
            />
          )}

          {/* Interactive IDX Sector Market Heatmap (D3) */}
          {widgets.marketHeatmap && (
            <div ref={heatmapRef}>
              <MarketHeatmap
                stocks={stocks}
                loading={marketLoading}
                sectorFilter={selectedSector}
                onSectorFilterChange={setSelectedSector}
              />
            </div>
          )}

          {/* Contributors & IDX Market Snapshot */}
          {widgets.contributors && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Panel>
                <SectionHeader
                  title="Posisi & Kontributor Portofolio"
                  meta={[`${attributionRows.length} Emiten Aktif`]}
                  actions={
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setWorkspaceTab('quant')}
                        className="text-xs text-[#52657D] dark:text-[#91A1B5] hover:text-[#3978E8] whitespace-nowrap"
                      >
                        Atribusi Lengkap →
                      </button>
                      <Link to="/holdings" className="text-xs text-[#3978E8] hover:underline whitespace-nowrap">
                        Lihat Semua →
                      </Link>
                    </div>
                  }
                />
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] sm:text-xs">
                    <thead>
                      <tr className="wt-table-head">
                        <th className="text-left px-2.5 sm:px-4 py-1.5 sm:py-2 font-medium wt-sticky-col">Emiten</th>
                        <th className="text-right px-2 sm:px-3 py-1.5 sm:py-2 font-medium whitespace-nowrap">Nilai Pasar</th>
                        <th className="text-right px-2 sm:px-3 py-1.5 sm:py-2 font-medium whitespace-nowrap">1H (%)</th>
                        <th className="text-right px-2 sm:px-3 py-1.5 sm:py-2 font-medium whitespace-nowrap">Unrealized P/L</th>
                        <th className="text-right px-2.5 sm:px-4 py-1.5 sm:py-2 font-medium whitespace-nowrap">Bobot</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attributionRows.slice(0, 6).map((h) => (
                        <tr key={h.symbol} className="wt-table-row">
                          <td className="px-2.5 sm:px-4 py-1.5 sm:py-2.5 wt-sticky-col">
                            <Link to={`/stocks/${h.symbol}`} className="font-mono font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline">
                              {h.symbol}
                            </Link>
                            <div className="text-[10px] sm:text-[11px] text-[#475569] dark:text-[#8FA3BC] truncate max-w-[100px] sm:max-w-[160px]">
                              {h.assetName}
                            </div>
                          </td>
                          <td className="px-2 sm:px-3 py-1.5 sm:py-2.5 text-right font-mono tabular-nums">{formatIDR(h.marketValue)}</td>
                          <td
                            className={`px-2 sm:px-3 py-1.5 sm:py-2.5 text-right font-mono tabular-nums ${
                              h.dailyChangePct >= 0
                                ? 'text-[#0D946C] dark:text-[#16A37B]'
                                : 'text-[#D63C49] dark:text-[#E15B64]'
                            }`}
                          >
                            {formatPct(h.dailyChangePct)}
                          </td>
                          <td
                            className={`px-2 sm:px-3 py-1.5 sm:py-2.5 text-right font-mono tabular-nums ${
                              h.unrealizedPnl >= 0
                                ? 'text-[#0D946C] dark:text-[#16A37B]'
                                : 'text-[#D63C49] dark:text-[#E15B64]'
                            }`}
                          >
                            {formatPct(h.unrealizedPnlPct)}
                          </td>
                          <td className="px-2.5 sm:px-4 py-1.5 sm:py-2.5 text-right font-mono tabular-nums">
                            {h.weightPct.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>

              <Panel>
                <SectionHeader
                  title="Penggerak Pasar BEI Hari Ini"
                  meta={[
                    overview?.usdIdr ? `USD/IDR Rp ${overview.usdIdr.rate.toLocaleString('id-ID')}` : 'Kurs BEI',
                    `Tanggal ${overview?.freshness.latestDate ?? '—'}`,
                  ]}
                  actions={
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setWorkspaceTab('factor')}
                        className="text-xs text-[#475569] dark:text-[#8FA3BC] hover:text-[#2563EB] dark:hover:text-[#60A5FA] whitespace-nowrap"
                      >
                        Matriks Faktor →
                      </button>
                      <Link to="/markets" className="text-xs text-[#2563EB] dark:text-[#60A5FA] hover:underline whitespace-nowrap">
                        Buka Pasar →
                      </Link>
                    </div>
                  }
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] dark:divide-[#1F2F46]">
                  <div className="p-3.5 space-y-2">
                    <div className="text-xs font-semibold text-[#0D946C] dark:text-[#16A37B]">Top Gainers</div>
                    {(overview?.topGainers ?? []).slice(0, 4).map((g) => (
                      <Link
                        key={g.symbol}
                        to={`/stocks/${g.symbol}`}
                        className="flex items-center justify-between text-xs py-1 rounded hover:bg-[#F8FAFC] dark:hover:bg-[#17253B] px-1.5 -mx-1.5 transition-colors duration-120"
                      >
                        <span className="font-mono font-semibold">{g.symbol}</span>
                        <span className="font-mono tabular-nums">{formatIDR(g.close)}</span>
                        <span className="font-mono tabular-nums text-[#0D946C] dark:text-[#16A37B] flex items-center">
                          <ArrowUpRight className="w-3 h-3" />
                          {formatPct(g.changePct)}
                        </span>
                      </Link>
                    ))}
                  </div>
                  <div className="p-3.5 space-y-2">
                    <div className="text-xs font-semibold text-[#D63C49] dark:text-[#E15B64]">Top Losers</div>
                    {(overview?.topLosers ?? []).slice(0, 4).map((l) => (
                      <Link
                        key={l.symbol}
                        to={`/stocks/${l.symbol}`}
                        className="flex items-center justify-between text-xs py-1 rounded hover:bg-[#F8FAFC] dark:hover:bg-[#17253B] px-1.5 -mx-1.5 transition-colors duration-120"
                      >
                        <span className="font-mono font-semibold">{l.symbol}</span>
                        <span className="font-mono tabular-nums">{formatIDR(l.close)}</span>
                        <span className="font-mono tabular-nums text-[#D63C49] dark:text-[#E15B64] flex items-center">
                          <ArrowDownRight className="w-3 h-3" />
                          {formatPct(l.changePct)}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
                <div className="px-4 py-2.5 border-t border-[#E2E8F0] dark:border-[#1F2F46] text-[11px] text-[#475569] dark:text-[#8FA3BC] flex items-center justify-between">
                  <span>Cakupan Semesta: {stocks.length} emiten utama BEI</span>
                  <span className="font-mono tabular-nums">Terlikuid: {overview?.mostActive[0]?.symbol ?? '—'}</span>
                </div>
              </Panel>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CROSS-SECTIONAL FACTOR & SECTOR INTELLIGENCE */}
      {workspaceTab === 'factor' && (
        <div className="space-y-4">
          <InteractiveFactorMatrix
            stocks={stocks}
            selectedSector={selectedSector}
            onSelectSector={setSelectedSector}
          />
          <MarketHeatmap
            stocks={stocks}
            loading={marketLoading}
            sectorFilter={selectedSector}
            onSectorFilterChange={setSelectedSector}
          />
        </div>
      )}

      {/* TAB 3: PORTFOLIO QUANT RISK, ATTRIBUTION & STRESS-TEST */}
      {workspaceTab === 'quant' && (
        <PortfolioQuantDesk
          analysis={alignedAnalysis}
          attribution={attributionRows}
          cashBalance={summary?.cashBalance ?? 0}
          portfolio={activePortfolio}
          stocks={stocks}
          holdingPriceMap={holdingPriceMap}
          sectorsData={sectorsData}
          period={period}
        />
      )}

      <TransactionModal open={txModalOpen} onClose={() => setTxModalOpen(false)} />
    </div>
  );
}
