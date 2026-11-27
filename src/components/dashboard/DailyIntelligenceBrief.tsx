import React, { useEffect, useState, useCallback, useRef } from 'react';
import { RefreshCw, ExternalLink, AlertTriangle, Globe } from 'lucide-react';
import { Panel, SectionHeader } from '../ui/TerminalPrimitives.tsx';
import type { DailyBriefPayload, MarketTone } from '../../lib/dailyBrief.ts';
import { formatPct } from '../../lib/finance.ts';

interface DailyBriefStatusResponse {
  configured: boolean;
  brief: DailyBriefPayload | null;
  marketSnapshot: {
    latestDate: string | null;
    ihsg: { close: number; changePct: number } | null;
    lq45: { close: number; changePct: number } | null;
    usdIdr: { rate: number; date: string } | null;
  };
}

const FOCUS_PRESETS: Array<{ id: string; label: string; promptText: string }> = [
  { id: 'all', label: 'Makro Umum', promptText: '' },
  { id: 'rates', label: 'Suku Bunga & Bank', promptText: 'Dampak suku bunga BI dan The Fed terhadap saham perbankan dan properti BEI' },
  { id: 'fx', label: 'Rupiah & Komoditas', promptText: 'Pergerakan kurs Rupiah, arus dana asing, dan saham komoditas energi/mineral Indonesia' },
];

function toneTextClass(tone: MarketTone): string {
  if (tone === 'Optimis Terukur') return 'text-[#16A37B]';
  if (tone === 'Defensif Selektif') return 'text-[#E15B64]';
  return 'text-[#E5A33D]';
}

export function DailyIntelligenceBrief() {
  const [statusData, setStatusData] = useState<DailyBriefStatusResponse | null>(null);
  const [brief, setBrief] = useState<DailyBriefPayload | null>(null);
  const [selectedFocus, setSelectedFocus] = useState<string>('all');
  const [checking, setChecking] = useState<boolean>(true);
  const [generating, setGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const autoRequestedRef = useRef(false);

  const generateBrief = useCallback(async (forceRefresh: boolean, focusId: string) => {
    setGenerating(true);
    setErrorMsg(null);
    try {
      const preset = FOCUS_PRESETS.find((p) => p.id === focusId);
      const res = await fetch('/api/ai/daily-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          forceRefresh,
          focusHorizon: preset?.promptText || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || 'Gagal menyusun Daily Intelligence Brief.');
      }
      setBrief(data as DailyBriefPayload);
      setStatusData((prev) => (prev ? { ...prev, configured: true } : prev));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghubungi layanan AI.');
    } finally {
      setGenerating(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setChecking(true);
    fetch('/api/ai/daily-brief')
      .then(async (r) => {
        const data = (await r.json()) as DailyBriefStatusResponse;
        if (!active) return;
        setStatusData(data);
        if (data.brief) {
          setBrief(data.brief);
        } else if (data.configured && !autoRequestedRef.current) {
          autoRequestedRef.current = true;
          await generateBrief(false, 'all');
        }
      })
      .catch(() => {
        if (!active) return;
        setErrorMsg('Gagal memeriksa status Daily Intelligence Brief.');
      })
      .finally(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
    };
  }, [generateBrief]);

  const handleSelectFocus = (focusId: string) => {
    setSelectedFocus(focusId);
    if (statusData?.configured) {
      void generateBrief(focusId !== 'all', focusId);
    }
  };

  const marketSnap = statusData?.marketSnapshot;
  const generatedTimeLabel = brief?.generatedAt
    ? new Date(brief.generatedAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const metaItems: string[] = [];
  if (brief?.marketDate || marketSnap?.latestDate) {
    metaItems.push(`Data BEI ${brief?.marketDate ?? marketSnap?.latestDate}`);
  }
  if (generatedTimeLabel) {
    metaItems.push(`Diperbarui ${generatedTimeLabel} WIB`);
  }
  if (brief?.cached) {
    metaItems.push('Ringkasan Sesi Terkini');
  }

  return (
    <Panel className="overflow-hidden" testId="daily-intelligence-brief">
      <SectionHeader
        title="Daily Intelligence Brief — Insight Market & Peluang Hari Ini"
        meta={metaItems.length > 0 ? metaItems : ['Rangkuman Berita Ekonomi · Ringan & Aplikatif']}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="wt-segmented"
              role="group"
              aria-label="Fokus Topik Brief Makro"
            >
              {FOCUS_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={selectedFocus === preset.id}
                  onClick={() => handleSelectFocus(preset.id)}
                  disabled={generating}
                  className={`h-7 px-2.5 rounded text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3978E8]/40 ${
                    selectedFocus === preset.id
                      ? 'bg-[#2563EB] dark:bg-[#3978E8] text-white'
                      : 'text-[#475569] dark:text-[#8FA3BC] hover:text-[#0F172A] dark:hover:text-[#E8EEF5]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void generateBrief(true, selectedFocus)}
              disabled={generating || checking}
              className="wt-btn-secondary"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
              <span>{generating ? 'Menyusun Brief...' : brief ? 'Perbarui Brief' : 'Buat Brief Hari Ini'}</span>
            </button>
          </div>
        }
      />

      {errorMsg && (
        <div
          role="alert"
          className="mx-4 mt-4 px-3.5 py-2.5 rounded border border-[#E5A33D]/50 bg-[#E5A33D]/10 flex items-center justify-between gap-3 text-xs text-[#17263A] dark:text-[#E8EEF5]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#E5A33D] shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void generateBrief(true, selectedFocus)}
            disabled={generating}
            className="text-xs font-medium text-[#3978E8] hover:underline whitespace-nowrap shrink-0"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {(checking || generating) && !brief ? (
        <div className="p-4 space-y-3" aria-busy="true" aria-label="Menyusun Daily Intelligence Brief">
          <div className="h-4 w-48 rounded bg-[#E9EFF7] dark:bg-[#1C2D42] animate-pulse" />
          <div className="h-5 w-3/4 rounded bg-[#E9EFF7] dark:bg-[#1C2D42] animate-pulse" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-full rounded bg-[#E9EFF7] dark:bg-[#1C2D42] animate-pulse" />
            <div className="h-3.5 w-5/6 rounded bg-[#E9EFF7] dark:bg-[#1C2D42] animate-pulse" />
          </div>
          <p className="text-xs text-[#52657D] dark:text-[#91A1B5]">
            {generating
              ? 'Merangkum berita makro ekonomi Indonesia terkini dengan pencarian langsung...'
              : 'Memeriksa ketersediaan ringkasan intelijen harian...'}
          </p>
        </div>
      ) : brief ? (
        <div className={generating ? 'opacity-65 transition-opacity' : ''}>
          {/* Editorial Lead Summary */}
          <div className="px-4 py-4 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569] dark:text-[#8FA3BC]">
              <span>
                Nada Pasar:{' '}
                <strong className={`font-semibold ${toneTextClass(brief.tone)}`}>{brief.tone}</strong>
              </span>
              {brief.ihsgClose !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    IHSG {brief.ihsgClose.toLocaleString('id-ID', { maximumFractionDigits: 2 })} (
                    {formatPct(brief.ihsgChangePct)})
                  </span>
                </>
              )}
              {brief.usdIdrRate !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    USD/IDR Rp {brief.usdIdrRate.toLocaleString('id-ID', { maximumFractionDigits: 0 })}
                  </span>
                </>
              )}
            </div>

            <h3 className="font-heading text-base font-semibold tracking-tight text-[#0F172A] dark:text-[#E8EEF5] leading-snug max-w-4xl text-balance">
              {brief.headline}
            </h3>

            <p className="text-[13px] leading-relaxed text-[#334155] dark:text-[#CBD5E1] max-w-4xl">
              {brief.summary}
            </p>

            {brief.toneReason && (
              <p className="text-xs text-[#475569] dark:text-[#8FA3BC]">{brief.toneReason}</p>
            )}
          </div>

          {/* Two-Column Structured Insights */}
          {(brief.macroPoints.length > 0 || brief.actionTakeaways.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 border-t border-[#E2E8F0] dark:border-[#1F2F46] divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0] dark:divide-[#1F2F46]">
              <div className="p-4 space-y-2.5">
                <div className="text-xs font-semibold text-[#0F172A] dark:text-[#E8EEF5]">
                  Poin Makro Ekonomi Terkini
                </div>
                <ul className="space-y-2 text-xs leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
                  {brief.macroPoints.map((pt, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="font-mono tabular-nums text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] shrink-0 mt-0.5">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-4 space-y-2.5">
                <div className="text-xs font-semibold text-[#0F172A] dark:text-[#E8EEF5]">
                  Peluang &amp; Langkah Bijak Investor
                </div>
                <ul className="space-y-2 text-xs leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
                  {brief.actionTakeaways.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="font-mono tabular-nums text-[11px] font-semibold text-[#0D946C] dark:text-[#16A37B] shrink-0 mt-0.5">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Grounded News Sources Footer */}
          {brief.sources.length > 0 && (
            <div className="px-4 py-2.5 border-t border-[#E2E8F0] dark:border-[#1F2F46] bg-[#F8FAFC] dark:bg-[#0B1322] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
              <span className="flex items-center gap-1.5 text-[#475569] dark:text-[#8FA3BC] font-medium shrink-0">
                <Globe className="w-3.5 h-3.5" />
                <span>Referensi Berita Terverifikasi:</span>
              </span>
              {brief.sources.map((src) => (
                <a
                  key={src.url}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#2563EB] dark:text-[#60A5FA] hover:underline truncate max-w-[260px]"
                  title={src.title}
                >
                  <span className="truncate">{src.title}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Unconfigured or Idle Prompt State */
        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="space-y-1.5 max-w-3xl">
            <div className="font-heading text-sm font-semibold text-[#17263A] dark:text-[#E8EEF5]">
              Ringkasan Berita Makro Indonesia Siap Disusun
            </div>
            <p className="text-[#52657D] dark:text-[#91A1B5] leading-relaxed">
              Daily Intelligence Brief merangkum isu suku bunga Bank Indonesia, pergerakan kurs Rupiah, sentimen The Fed, serta peluang sektor unggulan BEI dalam bahasa persuasif yang mudah dipahami.
              {statusData && !statusData.configured
                ? ' Aktifkan kunci GEMINI_API_KEY di panel Secrets AI Studio untuk mengaktifkan ringkasan berita live.'
                : ' Gunakan tombol Buat Brief Hari Ini di kanan atas untuk menarik berita ekonomi terbaru.'}
            </p>
            {marketSnap?.ihsg && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-[#52657D] dark:text-[#91A1B5] pt-0.5">
                <span>
                  IHSG {marketSnap.ihsg.close.toLocaleString('id-ID', { maximumFractionDigits: 2 })} (
                  {formatPct(marketSnap.ihsg.changePct)})
                </span>
                {marketSnap.usdIdr && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>USD/IDR Rp {marketSnap.usdIdr.rate.toLocaleString('id-ID', { maximumFractionDigits: 0 })}</span>
                  </>
                )}
                {marketSnap.latestDate && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Sesi {marketSnap.latestDate}</span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </Panel>
  );
}
