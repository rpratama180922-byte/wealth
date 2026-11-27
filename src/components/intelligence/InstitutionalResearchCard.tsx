import React, { useState } from 'react';
import { ChevronDown, ChevronUp, FileText } from 'lucide-react';
import type { InstitutionalBrief } from '../../lib/institutionalAnalytics.ts';

export function InstitutionalResearchCard({
  brief,
  title = 'Ringkasan Riset Institusional',
  defaultExpanded = false,
  testId,
}: {
  brief: InstitutionalBrief;
  title?: string;
  defaultExpanded?: boolean;
  testId?: string;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <div
      data-testid={testId}
      className="border-t border-[#E2E8F0] dark:border-[#1F2F46] bg-[#F8FAFC]/80 dark:bg-[#0B1322]/70 px-4 py-3 text-xs space-y-2.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0F172A] dark:text-[#E8EEF5]">
            <FileText className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#3978E8] shrink-0" />
            <span>{title}</span>
            <span aria-hidden="true" className="text-[#94A3B8]">·</span>
            <span className="font-normal text-[#475569] dark:text-[#8FA3BC]">Interpretasi Eksekutif</span>
          </div>
          <p className="text-[#0F172A] dark:text-[#E8EEF5] leading-relaxed">
            {brief.executiveInterpretation}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="wt-btn-secondary !h-7 !px-2.5 !text-[11px] whitespace-nowrap shrink-0"
        >
          <span>{expanded ? 'Tutup Detail Metodologi' : 'Metodologi, Asumsi & Batasan'}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {brief.supportingEvidence.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-[#475569] dark:text-[#8FA3BC] font-mono tabular-nums">
          {brief.supportingEvidence.map((ev, idx) => (
            <div key={idx} className="leading-relaxed">
              • {ev}
            </div>
          ))}
        </div>
      )}

      {expanded && (
        <div className="pt-2.5 border-t border-[#E2E8F0] dark:border-[#1F2F46] grid grid-cols-1 md:grid-cols-2 gap-4 text-[11px] text-[#475569] dark:text-[#8FA3BC]">
          <div className="space-y-2">
            <div>
              <div className="font-semibold text-[#0F172A] dark:text-[#E8EEF5] mb-0.5">Metodologi Perhitungan</div>
              <p className="leading-relaxed">{brief.methodology}</p>
            </div>
            <div>
              <div className="font-semibold text-[#0F172A] dark:text-[#E8EEF5] mb-0.5">Asumsi Utama</div>
              <ul className="list-disc pl-4 space-y-0.5">
                {brief.assumptions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-semibold text-[#0F172A] dark:text-[#E8EEF5] mb-0.5">Implikasi Risiko</div>
              <p className="leading-relaxed">{brief.riskImplications}</p>
            </div>
          </div>

          <div className="space-y-2">
            <div>
              <div className="font-semibold text-[#0F172A] dark:text-[#E8EEF5] mb-0.5">Keterbatasan Data</div>
              <ul className="list-disc pl-4 space-y-0.5">
                {brief.dataLimitations.map((lim, i) => (
                  <li key={i}>{lim}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-semibold text-[#0F172A] dark:text-[#E8EEF5] mb-0.5">Pertimbangan Tindak Lanjut</div>
              <ul className="list-disc pl-4 space-y-0.5 text-[#0F172A] dark:text-[#E8EEF5]">
                {brief.potentialActions.map((act, i) => (
                  <li key={i}>{act}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
