import React, { useEffect, useRef } from 'react';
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
import { useTerminal } from '../../context/TerminalContext.tsx';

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
      className={`bg-white dark:bg-[#111C2D] border border-[#E2E8F0] dark:border-[#1F2F46] rounded-lg ${className}`}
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
              <div className="text-[10px] sm:text-[11px] font-medium text-[#475569] dark:text-[#8FA3BC] leading-snug">
                {item.label}
              </div>
              <div
                className={`font-mono tabular-nums text-[13px] sm:text-base font-semibold mt-0.5 sm:mt-1 break-words ${toneClass}`}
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
      className="inline-flex max-w-full overflow-x-auto items-center p-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#0A111D] border border-[#E2E8F0] dark:border-[#1F2F46] gap-0.5"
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

export function EChartBox({
  option,
  height = 280,
  testId,
  onChartClick,
}: {
  option: echarts.EChartsCoreOption;
  height?: number;
  testId?: string;
  onChartClick?: (params: Record<string, unknown>) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const onClickRef = useRef(onChartClick);
  const { theme } = useTerminal();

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
    const isDark = theme === 'dark';
    const rawTooltip =
      option && typeof option === 'object' && 'tooltip' in option && option.tooltip && typeof option.tooltip === 'object'
        ? (option.tooltip as Record<string, unknown>)
        : {};

    chartRef.current.setOption(
      {
        backgroundColor: 'transparent',
        textStyle: {
          fontFamily: '"Plus Jakarta Sans", sans-serif',
          color: isDark ? '#8FA3BC' : '#475569',
        },
        ...option,
        tooltip: {
          backgroundColor: isDark ? '#0E1726' : '#FFFFFF',
          borderColor: isDark ? '#2E4362' : '#CBD5E1',
          borderWidth: 1,
          padding: [8, 10],
          textStyle: {
            color: isDark ? '#E8EEF5' : '#0F172A',
            fontFamily: '"JetBrains Mono", "Plus Jakarta Sans", monospace',
            fontSize: 11,
          },
          ...rawTooltip,
        },
      },
      true
    );
  }, [option, theme]);

  return <div ref={containerRef} data-testid={testId} style={{ width: '100%', height: `${height}px` }} />;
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
  overlays = {},
  horizontalLines = [],
  testId,
}: {
  bars: LWBar[];
  chartType?: 'candlestick' | 'ohlc' | 'line' | 'area';
  height?: number;
  overlays?: {
    sma20?: Array<number | null>;
    sma50?: Array<number | null>;
    sma200?: Array<number | null>;
    bbUpper?: Array<number | null>;
    bbLower?: Array<number | null>;
  };
  horizontalLines?: Array<{ price: number; label: string; color: string }>;
  testId?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { theme } = useTerminal();

  useEffect(() => {
    if (!containerRef.current || bars.length === 0) return;
    const isDark = theme === 'dark';

    const chart: IChartApi = createChart(containerRef.current, {
      width: containerRef.current.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#111C2D' : '#FFFFFF' },
        textColor: isDark ? '#8FA3BC' : '#475569',
        fontFamily: '"JetBrains Mono", monospace',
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
    });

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
        bars.map((b) => ({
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
        bars.map((b) => ({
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
      mainSeries.setData(bars.map((b) => ({ time: b.date as Time, value: b.close })));
    } else {
      mainSeries = chart.addSeries(LineSeries, {
        color: '#3978E8',
        lineWidth: 2,
      });
      mainSeries.setData(bars.map((b) => ({ time: b.date as Time, value: b.close })));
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

    // Volume histogram at bottom 18%
    if (bars.some((b) => (b.volume ?? 0) > 0)) {
      const volSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: '',
      });
      volSeries.priceScale().applyOptions({
        scaleMargins: { top: 0.82, bottom: 0 },
      });
      volSeries.setData(
        bars.map((b) => ({
          time: b.date as Time,
          value: b.volume ?? 0,
          color: b.close >= b.open ? 'rgba(22, 163, 123, 0.35)' : 'rgba(225, 91, 100, 0.35)',
        }))
      );
    }

    const addOverlayLine = (arr: Array<number | null> | undefined, color: string) => {
      if (!arr) return;
      const s = chart.addSeries(LineSeries, { color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
      const pts = bars
        .map((b, i) => (arr[i] !== null && arr[i] !== undefined ? { time: b.date as Time, value: arr[i] as number } : null))
        .filter((x): x is { time: Time; value: number } => x !== null);
      if (pts.length) s.setData(pts);
    };

    addOverlayLine(overlays.sma20, '#25B7C8');
    addOverlayLine(overlays.sma50, '#E5A33D');
    addOverlayLine(overlays.sma200, '#A855F7');
    addOverlayLine(overlays.bbUpper, 'rgba(143, 163, 188, 0.55)');
    addOverlayLine(overlays.bbLower, 'rgba(143, 163, 188, 0.55)');

    chart.timeScale().fitContent();

    const obs = new ResizeObserver(() => {
      if (containerRef.current) {
        chart.applyOptions({ width: containerRef.current.clientWidth });
      }
    });
    obs.observe(containerRef.current);

    return () => {
      obs.disconnect();
      chart.remove();
    };
  }, [bars, chartType, height, theme, overlays, horizontalLines]);

  return <div ref={containerRef} data-testid={testId} className="w-full" style={{ height: `${height}px` }} />;
}
