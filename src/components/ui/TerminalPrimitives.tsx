import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as echarts from 'echarts';
import {
  createChart,
  CandlestickSeries,
  LineSeries,
  AreaSeries,
  HistogramSeries,
  BarSeries,
  ColorType,
  type IChartApi,
  type Time,
} from 'lightweight-charts';
import { Maximize2, Minimize2, RotateCcw, Columns3 } from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import {
  CHART_RANGE_OPTIONS,
  computeVWAP,
  getAdaptiveChartHeight,
  sliceBarsByRange,
  useIsMobileViewport,
  type ChartRangeKey,
} from '../../lib/responsiveTerminal.ts';

export function PageHeader({
  title,
  subtitle,
  meta,
  actions,
}: {
  title: string;
  subtitle?: string;
  meta?: string[];
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-2 sm:gap-3 pb-2.5 sm:pb-3 border-b border-[#E2E8F0] dark:border-[#1F2F46]">
      <div className="min-w-0 space-y-0.5 sm:space-y-1">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h1 className="font-heading text-[15px] sm:text-[20px] lg:text-[22px] font-semibold tracking-tight text-[#0F172A] dark:text-[#E8EEF5] text-balance leading-snug">
            {title}
          </h1>
          {meta && meta.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 text-[10px] sm:text-xs text-[#475569] dark:text-[#8FA3BC]">
              {meta.map((item, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <span className="font-mono tabular-nums">{item}</span>
                </React.Fragment>
              ))}
            </div>
          )}
        </div>
        {subtitle && (
          <p className="text-[11px] sm:text-[13px] text-[#475569] dark:text-[#8FA3BC] leading-snug sm:leading-relaxed max-w-3xl">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0 max-w-full">
          {actions}
        </div>
      )}
    </div>
  );
}

export function Panel({
  children,
  className = '',
  testId,
}: {
  children: React.ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <section
      data-testid={testId}
      className={`bg-white dark:bg-[#111C2D] border border-[#E2E8F0] dark:border-[#1F2F46] rounded-lg min-w-0 ${className}`}
    >
      {children}
    </section>
  );
}

export function SectionHeader({
  title,
  meta,
  actions,
}: {
  title: string;
  meta?: string[];
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 px-3 py-2 sm:px-4 sm:py-3 border-b border-[#E2E8F0] dark:border-[#1F2F46]">
      <div className="min-w-0">
        <h2 className="font-heading text-xs sm:text-[13.5px] font-semibold tracking-tight text-[#0F172A] dark:text-[#E8EEF5] leading-snug">
          {title}
        </h2>
        {meta && meta.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 text-[10px] sm:text-xs text-[#475569] dark:text-[#8FA3BC] mt-0.5">
            {meta.map((item, idx) => (
              <React.Fragment key={idx}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <span>{item}</span>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 max-w-full">{actions}</div>}
    </div>
  );
}

export interface MetricStripItem {
  label: string;
  value: string;
  subValue?: string;
  tone?: 'neutral' | 'positive' | 'negative' | 'warning';
}

export function MetricStrip({
  items,
  columns = 6,
  className = '',
  testId,
}: {
  items: MetricStripItem[];
  columns?: 3 | 4 | 5 | 6;
  className?: string;
  testId?: string;
}) {
  const colClasses =
    columns === 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : columns === 4
        ? 'grid-cols-2 lg:grid-cols-4'
        : columns === 5
          ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
          : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-6';

  return (
    <Panel testId={testId} className={`overflow-hidden ${className}`}>
      <div className={`grid ${colClasses} gap-px bg-[#E2E8F0] dark:bg-[#1F2F46]`}>
        {items.map((item) => {
          const toneClass =
            item.tone === 'positive'
              ? 'text-[#0D946C] dark:text-[#16A37B]'
              : item.tone === 'negative'
                ? 'text-[#D63C49] dark:text-[#E15B64]'
                : item.tone === 'warning'
                  ? 'text-[#D97706] dark:text-[#E5A33D]'
                  : 'text-[#0F172A] dark:text-[#E8EEF5]';
          return (
            <div key={item.label} className="px-2.5 py-2 sm:px-3.5 sm:py-3 min-w-0 bg-white dark:bg-[#111C2D]">
              <div className="text-[10px] sm:text-[11px] font-medium text-[#475569] dark:text-[#8FA3BC] leading-snug truncate">
                {item.label}
              </div>
              <div
                className={`font-mono tabular-nums text-[12.5px] sm:text-base font-semibold mt-0.5 sm:mt-1 break-words ${toneClass}`}
              >
                {item.value}
              </div>
              {item.subValue && (
                <div className="font-mono tabular-nums text-[10px] sm:text-[11px] text-[#475569] dark:text-[#8FA3BC] mt-0.5 leading-snug break-words">
                  {item.subValue}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

export function KpiMetric({
  label,
  value,
  subValue,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  subValue?: string;
  tone?: 'neutral' | 'positive' | 'negative' | 'warning';
}) {
  const toneClass =
    tone === 'positive'
      ? 'text-[#0D946C] dark:text-[#16A37B]'
      : tone === 'negative'
        ? 'text-[#D63C49] dark:text-[#E15B64]'
        : tone === 'warning'
          ? 'text-[#D97706] dark:text-[#E5A33D]'
          : 'text-[#0F172A] dark:text-[#E8EEF5]';

  return (
    <div className="px-3 py-2 sm:px-4 sm:py-3 bg-white dark:bg-[#111C2D] border border-[#E2E8F0] dark:border-[#1F2F46] rounded-lg min-w-0">
      <div className="text-[10px] sm:text-[11px] font-medium text-[#475569] dark:text-[#8FA3BC]">{label}</div>
      <div className={`font-mono tabular-nums text-[13px] sm:text-base font-semibold mt-0.5 sm:mt-1 break-words ${toneClass}`}>
        {value}
      </div>
      {subValue && (
        <div className="font-mono tabular-nums text-[10px] sm:text-[11px] text-[#475569] dark:text-[#8FA3BC] mt-0.5 break-words">
          {subValue}
        </div>
      )}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (next: T) => void;
  options: Array<{ value: T; label: string }>;
  ariaLabel: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex max-w-full overflow-x-auto wt-no-scrollbar items-center p-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#0A111D] border border-[#E2E8F0] dark:border-[#1F2F46] gap-0.5"
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`h-6 px-2 text-[11px] sm:h-7 sm:px-2.5 sm:text-xs rounded font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3978E8]/40 ${
              active
                ? 'bg-[#2563EB] dark:bg-[#3978E8] text-white'
                : 'text-[#475569] dark:text-[#8FA3BC] hover:text-[#0F172A] dark:hover:text-[#E8EEF5]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function AdaptiveColumnToggle({
  showAllColumns,
  onToggle,
  compactLabel = 'Kolom Ringkas',
  fullLabel = 'Semua Kolom',
}: {
  showAllColumns: boolean;
  onToggle: () => void;
  compactLabel?: string;
  fullLabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={showAllColumns}
      className="lg:hidden wt-btn-secondary !h-7 !px-2 text-[10.5px]"
    >
      <Columns3 className="w-3 h-3 shrink-0" />
      <span>{showAllColumns ? compactLabel : fullLabel}</span>
    </button>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="px-6 py-10 text-center">
      <h3 className="font-heading text-sm font-semibold text-[#0F172A] dark:text-[#E8EEF5]">{title}</h3>
      <p className="text-xs text-[#475569] dark:text-[#8FA3BC] mt-1.5 max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 wt-btn-primary"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="p-4 space-y-2.5" aria-busy="true" aria-label="Memuat data">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((__, c) => (
            <div key={c} className="h-5 rounded bg-[#E2E8F0]/70 dark:bg-[#17253B] animate-pulse" />
          ))}
        </div>
      ))}
    </div>
  );
}

function adaptEChartOptionForMobile(
  rawOption: echarts.EChartsCoreOption,
  isDark: boolean,
  isMobile: boolean
): echarts.EChartsCoreOption {
  const opt = { ...(rawOption as Record<string, unknown>) };
  const rawTooltip =
    opt.tooltip && typeof opt.tooltip === 'object'
      ? (opt.tooltip as Record<string, unknown>)
      : {};

  if (isMobile) {
    if (opt.grid && typeof opt.grid === 'object' && !Array.isArray(opt.grid)) {
      const g = { ...(opt.grid as Record<string, unknown>) };
      if (typeof g.left === 'number') {
        g.left = g.left >= 120 ? 96 : g.left >= 64 ? 46 : Math.max(32, g.left - 8);
      }
      if (typeof g.right === 'number') {
        g.right = g.right >= 40 ? 34 : Math.min(16, g.right);
      }
      if (typeof g.top === 'number') {
        g.top = Math.min(28, g.top);
      }
      opt.grid = g;
    }

    if (opt.legend && typeof opt.legend === 'object' && !Array.isArray(opt.legend)) {
      const leg = { ...(opt.legend as Record<string, unknown>) };
      leg.type = leg.type ?? 'scroll';
      leg.textStyle = {
        fontSize: 10,
        ...(typeof leg.textStyle === 'object' && leg.textStyle ? (leg.textStyle as Record<string, unknown>) : {}),
      };
      opt.legend = leg;
    }

    if (opt.xAxis && typeof opt.xAxis === 'object' && !Array.isArray(opt.xAxis)) {
      const xa = { ...(opt.xAxis as Record<string, unknown>) };
      xa.axisLabel = {
        fontSize: 10,
        ...(typeof xa.axisLabel === 'object' && xa.axisLabel ? (xa.axisLabel as Record<string, unknown>) : {}),
      };
      opt.xAxis = xa;
    }
  }

  return {
    backgroundColor: 'transparent',
    textStyle: {
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      fontSize: isMobile ? 10 : 11,
      color: isDark ? '#8FA3BC' : '#475569',
    },
    ...opt,
    tooltip: {
      confine: true,
      backgroundColor: isDark ? '#0E1726' : '#FFFFFF',
      borderColor: isDark ? '#2E4362' : '#CBD5E1',
      borderWidth: 1,
      padding: isMobile ? [6, 8] : [8, 10],
      textStyle: {
        color: isDark ? '#E8EEF5' : '#0F172A',
        fontFamily: '"JetBrains Mono", "Plus Jakarta Sans", monospace',
        fontSize: isMobile ? 10.5 : 11,
      },
      ...rawTooltip,
    },
  };
}

export function EChartBox({
  option,
  height = 280,
  mobileHeight,
  allowFullscreen = true,
  fullscreenTitle = 'Visualisasi Grafik Terminal',
  testId,
  onChartClick,
}: {
  option: echarts.EChartsCoreOption;
  height?: number;
  mobileHeight?: number;
  allowFullscreen?: boolean;
  fullscreenTitle?: string;
  testId?: string;
  onChartClick?: (params: Record<string, unknown>) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fullscreenContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const fullChartRef = useRef<echarts.ECharts | null>(null);
  const onClickRef = useRef(onChartClick);
  const { theme } = useTerminal();
  const isMobile = useIsMobileViewport(768);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const effectiveHeight = getAdaptiveChartHeight(height, isMobile, mobileHeight);
  const isDark = theme === 'dark';

  useEffect(() => {
    onClickRef.current = onChartClick;
  }, [onChartClick]);

  useEffect(() => {
    if (!containerRef.current) return;
    const chart = echarts.init(containerRef.current, theme === 'dark' ? 'dark' : undefined);
    chartRef.current = chart;

    const handleClick = (params: unknown) => {
      if (onClickRef.current && params && typeof params === 'object') {
        onClickRef.current(params as Record<string, unknown>);
      }
    };
    chart.on('click', handleClick);

    const obs = new ResizeObserver(() => {
      chart.resize();
    });
    obs.observe(containerRef.current);

    return () => {
      chart.off('click', handleClick);
      obs.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, [theme]);

  useEffect(() => {
    if (!chartRef.current) return;
    chartRef.current.setOption(adaptEChartOptionForMobile(option, isDark, isMobile), true);
  }, [option, isDark, isMobile]);

  useEffect(() => {
    if (!isFullscreen || !fullscreenContainerRef.current) return;
    const chart = echarts.init(fullscreenContainerRef.current, theme === 'dark' ? 'dark' : undefined);
    fullChartRef.current = chart;
    chart.setOption(adaptEChartOptionForMobile(option, isDark, false), true);

    const obs = new ResizeObserver(() => {
      chart.resize();
    });
    obs.observe(fullscreenContainerRef.current);

    return () => {
      obs.disconnect();
      chart.dispose();
      fullChartRef.current = null;
    };
  }, [isFullscreen, theme, option, isDark]);

  return (
    <>
      <div className="relative w-full min-w-0">
        {allowFullscreen && height >= 190 && (
          <button
            type="button"
            onClick={() => setIsFullscreen(true)}
            aria-label="Perbesar grafik ke layar penuh"
            title="Layar Penuh"
            className="absolute right-1 top-0.5 z-10 w-6 h-6 flex items-center justify-center rounded border border-[#E2E8F0]/80 dark:border-[#1F2F46]/80 bg-white/85 dark:bg-[#0E1726]/85 text-[#475569] dark:text-[#8FA3BC] hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition-colors"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
        )}
        <div
          ref={containerRef}
          data-testid={testId}
          style={{ width: '100%', height: `${effectiveHeight}px` }}
        />
      </div>

      {isFullscreen && (
        <div
          className="fixed inset-0 z-50 bg-white dark:bg-[#0A111D] flex flex-col wt-safe-top wt-safe-bottom"
          role="dialog"
          aria-modal="true"
          aria-label={fullscreenTitle}
        >
          <div className="h-12 px-4 flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#1F2F46] shrink-0">
            <span className="font-heading text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-[#E8EEF5] truncate">
              {fullscreenTitle}
            </span>
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              aria-label="Tutup mode layar penuh"
              className="wt-btn-secondary !h-8 !px-2.5"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Tutup</span>
            </button>
          </div>
          <div className="flex-1 p-3 sm:p-5 min-h-0">
            <div ref={fullscreenContainerRef} className="w-full h-full" />
          </div>
        </div>
      )}
    </>
  );
}

export interface LWBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export function LightweightPriceChart({
  bars,
  chartType = 'candlestick',
  height = 380,
  mobileHeight,
  overlays = {},
  horizontalLines = [],
  showControls = true,
  defaultRange = 'ALL',
  testId,
}: {
  bars: LWBar[];
  chartType?: 'candlestick' | 'ohlc' | 'line' | 'area';
  height?: number;
  mobileHeight?: number;
  overlays?: {
    sma20?: Array<number | null>;
    sma50?: Array<number | null>;
    sma200?: Array<number | null>;
    bbUpper?: Array<number | null>;
    bbLower?: Array<number | null>;
    vwap?: Array<number | null>;
  };
  horizontalLines?: Array<{ price: number; label: string; color: string }>;
  showControls?: boolean;
  defaultRange?: ChartRangeKey;
  testId?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartInstanceRef = useRef<IChartApi | null>(null);
  const { theme } = useTerminal();
  const isMobile = useIsMobileViewport(768);

  const [range, setRange] = useState<ChartRangeKey>(defaultRange);
  const [showVwap, setShowVwap] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [crosshairBar, setCrosshairBar] = useState<LWBar | null>(null);

  const { bars: rangedBars, startIndex } = useMemo(
    () => sliceBarsByRange(bars, range),
    [bars, range]
  );

  const slicedOverlays = useMemo(() => {
    const sliceArr = (arr?: Array<number | null>) => (arr ? arr.slice(startIndex) : undefined);
    return {
      sma20: sliceArr(overlays.sma20),
      sma50: sliceArr(overlays.sma50),
      sma200: sliceArr(overlays.sma200),
      bbUpper: sliceArr(overlays.bbUpper),
      bbLower: sliceArr(overlays.bbLower),
      vwap: overlays.vwap ? sliceArr(overlays.vwap) : showVwap ? computeVWAP(rangedBars) : undefined,
    };
  }, [overlays, startIndex, showVwap, rangedBars]);

  const effectiveHeight = isFullscreen
    ? Math.max(300, typeof window !== 'undefined' ? window.innerHeight - 108 : 520)
    : getAdaptiveChartHeight(height, isMobile, mobileHeight);

  const hasVolumeData = useMemo(() => rangedBars.some((b) => (b.volume ?? 0) > 0), [rangedBars]);

  useEffect(() => {
    if (!containerRef.current || rangedBars.length === 0) return;
    const isDark = theme === 'dark';

    const chart: IChartApi = createChart(containerRef.current, {
      width: containerRef.current.clientWidth,
      height: effectiveHeight,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#111C2D' : '#FFFFFF' },
        textColor: isDark ? '#8FA3BC' : '#475569',
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: isMobile ? 10 : 11,
      },
      grid: {
        vertLines: { color: isDark ? '#1B2A40' : '#EEF2F6' },
        horzLines: { color: isDark ? '#1B2A40' : '#EEF2F6' },
      },
      rightPriceScale: {
        borderColor: isDark ? '#1F2F46' : '#E2E8F0',
      },
      timeScale: {
        borderColor: isDark ? '#1F2F46' : '#E2E8F0',
        timeVisible: true,
      },
      crosshair: {
        mode: 0,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: !isMobile || isFullscreen,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    });
    chartInstanceRef.current = chart;

    let mainSeries;
    if (chartType === 'candlestick') {
      mainSeries = chart.addSeries(CandlestickSeries, {
        upColor: '#16A37B',
        downColor: '#E15B64',
        borderVisible: false,
        wickUpColor: '#16A37B',
        wickDownColor: '#E15B64',
      });
      mainSeries.setData(
        rangedBars.map((b) => ({
          time: b.date as Time,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        }))
      );
    } else if (chartType === 'ohlc') {
      mainSeries = chart.addSeries(BarSeries, {
        upColor: '#16A37B',
        downColor: '#E15B64',
      });
      mainSeries.setData(
        rangedBars.map((b) => ({
          time: b.date as Time,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        }))
      );
    } else if (chartType === 'area') {
      mainSeries = chart.addSeries(AreaSeries, {
        lineColor: '#3978E8',
        topColor: 'rgba(57, 120, 232, 0.24)',
        bottomColor: 'rgba(57, 120, 232, 0.02)',
        lineWidth: 2,
      });
      mainSeries.setData(rangedBars.map((b) => ({ time: b.date as Time, value: b.close })));
    } else {
      mainSeries = chart.addSeries(LineSeries, {
        color: '#3978E8',
        lineWidth: 2,
      });
      mainSeries.setData(rangedBars.map((b) => ({ time: b.date as Time, value: b.close })));
    }

    for (const hl of horizontalLines) {
      mainSeries.createPriceLine({
        price: hl.price,
        color: hl.color,
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: hl.label,
      });
    }

    if (hasVolumeData) {
      const volSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: '',
      });
      volSeries.priceScale().applyOptions({
        scaleMargins: { top: 0.82, bottom: 0 },
      });
      volSeries.setData(
        rangedBars.map((b) => ({
          time: b.date as Time,
          value: b.volume ?? 0,
          color: b.close >= b.open ? 'rgba(22, 163, 123, 0.35)' : 'rgba(225, 91, 100, 0.35)',
        }))
      );
    }

    const addOverlayLine = (arr: Array<number | null> | undefined, color: string) => {
      if (!arr) return;
      const s = chart.addSeries(LineSeries, { color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
      const pts = rangedBars
        .map((b, i) => (arr[i] !== null && arr[i] !== undefined ? { time: b.date as Time, value: arr[i] as number } : null))
        .filter((x): x is { time: Time; value: number } => x !== null);
      if (pts.length) s.setData(pts);
    };

    addOverlayLine(slicedOverlays.sma20, '#25B7C8');
    addOverlayLine(slicedOverlays.sma50, '#E5A33D');
    addOverlayLine(slicedOverlays.sma200, '#A855F7');
    addOverlayLine(slicedOverlays.bbUpper, 'rgba(143, 163, 188, 0.55)');
    addOverlayLine(slicedOverlays.bbLower, 'rgba(143, 163, 188, 0.55)');
    addOverlayLine(slicedOverlays.vwap, '#EC4899');

    chart.timeScale().fitContent();

    const barMap = new Map(rangedBars.map((b) => [b.date, b]));
    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setCrosshairBar(null);
        return;
      }
      const key = typeof param.time === 'string' ? param.time : '';
      setCrosshairBar(barMap.get(key) ?? null);
    });

    const obs = new ResizeObserver(() => {
      if (containerRef.current) {
        chart.applyOptions({ width: containerRef.current.clientWidth });
      }
    });
    obs.observe(containerRef.current);

    return () => {
      obs.disconnect();
      chartInstanceRef.current = null;
      chart.remove();
    };
  }, [rangedBars, chartType, effectiveHeight, theme, slicedOverlays, horizontalLines, hasVolumeData, isMobile, isFullscreen]);

  const activeBar = crosshairBar ?? rangedBars[rangedBars.length - 1] ?? null;

  const chartBody = (
    <div className="space-y-1.5 min-w-0">
      {showControls && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] sm:text-[11px]">
          {/* Timeframe Switcher */}
          <div
            role="group"
            aria-label="Rentang waktu grafik harga"
            className="inline-flex max-w-full overflow-x-auto wt-no-scrollbar items-center p-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#0A111D] border border-[#E2E8F0] dark:border-[#1F2F46] gap-0.5"
          >
            {CHART_RANGE_OPTIONS.map((opt) => {
              const active = range === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRange(opt.value)}
                  className={`h-6 px-1.5 sm:px-2 rounded font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#2563EB] dark:bg-[#3978E8] text-white font-semibold'
                      : 'text-[#475569] dark:text-[#8FA3BC] hover:text-[#0F172A] dark:hover:text-[#E8EEF5]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* OHLC Quick Readout + VWAP + Zoom Reset + Fullscreen */}
          <div className="flex items-center gap-1.5 ml-auto">
            {activeBar && (
              <div className="hidden md:flex items-center gap-2 font-mono tabular-nums text-[10.5px] text-[#475569] dark:text-[#8FA3BC] mr-1">
                <span>{activeBar.date}</span>
                <span>O:{activeBar.open.toLocaleString('id-ID')}</span>
                <span>H:{activeBar.high.toLocaleString('id-ID')}</span>
                <span>L:{activeBar.low.toLocaleString('id-ID')}</span>
                <span className="text-[#0F172A] dark:text-[#E8EEF5] font-semibold">
                  C:{activeBar.close.toLocaleString('id-ID')}
                </span>
              </div>
            )}

            {hasVolumeData && (
              <button
                type="button"
                aria-pressed={showVwap}
                onClick={() => setShowVwap((v) => !v)}
                className={`h-6 px-2 rounded border font-mono text-[10px] font-medium transition-colors ${
                  showVwap
                    ? 'border-[#EC4899]/60 bg-[#EC4899]/10 text-[#EC4899]'
                    : 'border-[#E2E8F0] dark:border-[#1F2F46] text-[#475569] dark:text-[#8FA3BC] hover:text-[#0F172A] dark:hover:text-[#E8EEF5]'
                }`}
              >
                VWAP
              </button>
            )}

            <button
              type="button"
              onClick={() => chartInstanceRef.current?.timeScale().fitContent()}
              title="Reset Zoom Grafik"
              aria-label="Reset zoom grafik"
              className="h-6 px-1.5 rounded border border-[#E2E8F0] dark:border-[#1F2F46] text-[#475569] dark:text-[#8FA3BC] hover:text-[#0F172A] dark:hover:text-[#E8EEF5] inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">Reset</span>
            </button>

            <button
              type="button"
              onClick={() => setIsFullscreen((f) => !f)}
              title={isFullscreen ? 'Keluar Layar Penuh' : 'Grafik Layar Penuh'}
              aria-label={isFullscreen ? 'Keluar layar penuh' : 'Buka grafik layar penuh'}
              className="h-6 w-6 flex items-center justify-center rounded border border-[#E2E8F0] dark:border-[#1F2F46] text-[#475569] dark:text-[#8FA3BC] hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
            >
              {isFullscreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            </button>
          </div>
        </div>
      )}

      {activeBar && (
        <div className="flex md:hidden items-center justify-between gap-2 font-mono tabular-nums text-[10px] text-[#475569] dark:text-[#8FA3BC] px-0.5">
          <span>{activeBar.date}</span>
          <span>
            O {activeBar.open.toLocaleString('id-ID')} · H {activeBar.high.toLocaleString('id-ID')} · L{' '}
            {activeBar.low.toLocaleString('id-ID')} ·{' '}
            <strong className="text-[#0F172A] dark:text-[#E8EEF5]">
              C {activeBar.close.toLocaleString('id-ID')}
            </strong>
          </span>
        </div>
      )}

      <div
        ref={containerRef}
        data-testid={testId}
        className="w-full"
        style={{ height: `${effectiveHeight}px` }}
      />
    </div>
  );

  if (isFullscreen) {
    return (
      <div
        className="fixed inset-0 z-50 bg-white dark:bg-[#0A111D] p-3 sm:p-5 flex flex-col wt-safe-top wt-safe-bottom"
        role="dialog"
        aria-modal="true"
        aria-label="Grafik Harga Layar Penuh"
      >
        <div className="flex-1 min-h-0">{chartBody}</div>
      </div>
    );
  }

  return chartBody;
}
