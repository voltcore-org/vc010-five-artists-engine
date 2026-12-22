'use client';

import { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import {
  CHECKLIST_LABELS,
  CHECKLIST_SCORE_KEYS,
  READINESS_OPTIONS,
  computeArtistWeightedAvg,
  getActiveArtistProfile,
  runStressCritic,
  scoreOrNeutral,
  type ReleaseReadiness,
  type SongPlan,
} from '@/lib/engines';

interface CriticTabProps {
  plan: SongPlan;
  onUpdatePlan: (updater: (prev: SongPlan) => SongPlan) => void;
}

export default function CriticTab({ plan, onUpdatePlan }: CriticTabProps) {
  const profile = getActiveArtistProfile(plan.artist_id);
  const report = useMemo(() => runStressCritic(plan), [plan]);

  const verdictTone =
    report.readinessVerdict === 'studio ready'
      ? 'text-ok'
      : report.readinessVerdict === 'tighten & revise'
        ? 'text-warn'
        : 'text-alert';

  return (
    <div className="flex flex-col gap-5 max-w-5xl mx-auto w-full">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-border-hair">
        <div>
          <h2 className="font-display text-xl font-semibold text-ink">
            Stress Critic · {profile.displayName}
          </h2>
          <p className="text-sm text-ink-muted mt-1">
            8 artist-weighted criteria · deterministic contradiction, cliché, prosody & rights audit
          </p>
        </div>
        <div className="flex items-baseline gap-3">
          <span className="font-mono tabular-nums text-2xl font-semibold text-ink">
            {report.weightedAvg}
          </span>
          <span className={`font-mono text-xs font-semibold uppercase ${verdictTone}`}>
            {report.readinessVerdict}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2 rounded-xl bg-surface border border-border-hair p-4 sm:p-5 flex flex-col gap-4">
          <h3 className="font-display text-base font-semibold text-ink">
            Artist-Weighted Producer Checklist
          </h3>
          <div className="flex flex-col gap-4">
            {CHECKLIST_SCORE_KEYS.map((key) => {
              const weight = profile.checklistWeights[key];
              const value = scoreOrNeutral(plan[key], profile.neutralBaseline);
              const isWeak = value < 60;
              return (
                <div key={key} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <label htmlFor={`score-${key}`} className="text-ink font-medium">
                      {CHECKLIST_LABELS[key]}{' '}
                      <span className="font-mono text-xs text-ink-muted">
                        ({weight.toFixed(1)}×)
                      </span>
                    </label>
                    <span
                      className={`font-mono tabular-nums text-sm font-semibold ${
                        value >= 80
                          ? 'text-ok'
                          : isWeak
                            ? 'text-alert'
                            : 'text-warn'
                      }`}
                    >
                      {value}
                    </span>
                  </div>
                  <input
                    id={`score-${key}`}
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={value}
                    onChange={(e) => {
                      const nextVal = Number(e.target.value);
                      onUpdatePlan((prev) => {
                        const updated: SongPlan = { ...prev, [key]: nextVal };
                        updated.checklist_avg_score = computeArtistWeightedAvg(updated);
                        return updated;
                      });
                    }}
                    className="w-full min-h-[44px] accent-accent cursor-pointer"
                  />
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-border-hair">
            <div>
              <label htmlFor="critic-readiness" className="block text-xs font-medium text-ink-muted mb-1.5">
                Release readiness
              </label>
              <select
                id="critic-readiness"
                value={plan.release_readiness}
                onChange={(e) =>
                  onUpdatePlan((prev) => ({
                    ...prev,
                    release_readiness: e.target.value as ReleaseReadiness,
                  }))
                }
                className="w-full min-h-[44px] rounded-lg bg-surface-raised border border-border-hair px-3 text-ink"
              >
                {READINESS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="critic-mix-notes" className="block text-xs font-medium text-ink-muted mb-1.5">
                Mix notes
              </label>
              <textarea
                id="critic-mix-notes"
                rows={3}
                value={plan.mix_notes}
                onChange={(e) =>
                  onUpdatePlan((prev) => ({ ...prev, mix_notes: e.target.value }))
                }
                placeholder="Track frequency conflicts, low-end checks, and vocal pocket notes…"
                className="w-full rounded-lg bg-surface-raised border border-border-hair px-3.5 py-2.5 text-ink placeholder:text-neutral"
              />
            </div>
          </div>
        </div>

        <aside className="rounded-xl bg-surface border border-border-hair p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-ink">
              Deterministic Findings
            </h3>
            <span className="font-mono tabular-nums text-xs text-ink-muted">
              {report.findings.length} item(s)
            </span>
          </div>

          {report.findings.length === 0 ? (
            <div className="flex items-start gap-2.5 text-sm text-ok">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <p>
                No contradictions, cliché hits, prosody violations, rights flags, or weak scores
                detected for {profile.displayName}.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3.5">
              {report.findings.map((f, idx) => (
                <li
                  key={`${f.category}-${idx}`}
                  className="pb-3.5 border-b border-border-hair last:border-b-0 last:pb-0 text-sm"
                >
                  <div className="flex items-start gap-2">
                    {f.category === 'rights' || f.severity === 'high' ? (
                      <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-alert" />
                    ) : (
                      <AlertTriangle
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          f.severity === 'med' ? 'text-warn' : 'text-neutral'
                        }`}
                      />
                    )}
                    <div className="flex flex-col gap-1 min-w-0">
                      <span className="font-mono text-xs text-neutral">
                        {f.category} · {f.severity}
                      </span>
                      <p className="text-ink leading-snug">{f.message}</p>
                      <p className="text-xs text-ink-muted leading-snug">
                        Fix: {f.fix}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
