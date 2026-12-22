'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  SUNO_MODELS,
  SUNO_V6_LIMITS,
  assembleLyricsFromPlan,
  compileSunoV6FromPlan,
  getActiveArtistProfile,
  moveNegationsToExclude,
  validateSunoV6Spec,
  type SongPlan,
  type SunoModelId,
} from '@/lib/engines';

interface SunoV6TabProps {
  plan: SongPlan;
  onUpdatePlan: (updater: (prev: SongPlan) => SongPlan) => void;
}

function MeterBar({
  value,
  max,
  sweetMin,
  sweetMax,
}: {
  value: number;
  max: number;
  sweetMin?: number;
  sweetMax?: number;
}) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  const colorClass =
    value > max
      ? 'bg-alert'
      : sweetMax !== undefined && value > sweetMax
        ? 'bg-warn'
        : sweetMin !== undefined && value > 0 && value < sweetMin
          ? 'bg-neutral'
          : 'bg-ok';

  return (
    <div className="h-1.5 w-full rounded-full bg-surface-raised overflow-hidden">
      <div
        className={`h-full transition-transform origin-left ${colorClass}`}
        style={{ transform: `scaleX(${pct / 100})` }}
      />
    </div>
  );
}

export default function SunoV6Tab({ plan, onUpdatePlan }: SunoV6TabProps) {
  const profile = getActiveArtistProfile(plan.artist_id);
  const compiled = useMemo(() => compileSunoV6FromPlan(plan), [plan]);
  const [lyricsOverride, setLyricsOverride] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);

  const liveLyrics = lyricsOverride ?? compiled.lyrics;
  const spec = useMemo(
    () => ({
      title: compiled.title,
      style: compiled.style,
      exclude: compiled.exclude,
      lyrics: liveLyrics,
      model: compiled.model,
      variety: compiled.variety,
    }),
    [compiled, liveLyrics]
  );

  const validation = useMemo(() => validateSunoV6Spec(spec), [spec]);

  const handleCopy = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setCopyStatus(`${label} copied to clipboard.`);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      setCopyStatus(`Clipboard blocked — select ${label} manually.`);
    }
  };

  const handleAutoMoveNegations = () => {
    const moved = moveNegationsToExclude(spec.style, spec.exclude);
    if (moved.moved.length === 0) return;
    onUpdatePlan((prev) => ({
      ...prev,
      suno_style: moved.style,
      suno_exclude: moved.exclude,
    }));
    setCopyStatus(`Moved ${moved.moved.join(', ')} to Exclude Styles.`);
  };

  const handleRegenerateFromBlueprint = () => {
    const fresh = { ...plan, suno_style: '', suno_exclude: '' };
    const nextSpec = compileSunoV6FromPlan(fresh);
    onUpdatePlan((prev) => ({
      ...prev,
      suno_style: nextSpec.style,
      suno_exclude: nextSpec.exclude,
    }));
    setLyricsOverride(assembleLyricsFromPlan(plan));
    setCopyStatus(`Rebuilt Style & Exclude from ${profile.displayName} Blueprint.`);
  };

  return (
    <div className="flex flex-col gap-5 max-w-5xl mx-auto w-full">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-border-hair">
        <div>
          <h2 className="font-display text-xl font-semibold text-ink">
            Suno v6 Compiler
          </h2>
          <p className="text-sm text-ink-muted mt-1">
            {profile.displayName} · Style 1,000 · Exclude 1,000 · Lyrics 5,000 · Variety=0 calibrated
          </p>
        </div>
        <button
          type="button"
          onClick={handleRegenerateFromBlueprint}
          className="min-h-[44px] px-4 rounded-lg border border-border-hair text-sm font-medium text-ink hover:border-accent hover:text-accent inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          <span>Rebuild from Blueprint</span>
        </button>
      </div>

      {copyStatus && (
        <p role="status" className="text-xs font-mono text-ok">
          {copyStatus}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2 flex flex-col gap-4">
          {/* Controls */}
          <div className="rounded-xl bg-surface border border-border-hair p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-1">
              <label htmlFor="suno-title" className="block text-xs font-medium text-ink-muted mb-1.5">
                Title
              </label>
              <input
                id="suno-title"
                type="text"
                value={plan.song_title}
                onChange={(e) =>
                  onUpdatePlan((prev) => ({ ...prev, song_title: e.target.value }))
                }
                placeholder="Untitled"
                className="w-full min-h-[44px] rounded-lg bg-surface-raised border border-border-hair px-3 text-ink"
              />
            </div>
            <div>
              <label htmlFor="suno-model" className="block text-xs font-medium text-ink-muted mb-1.5">
                Model
              </label>
              <select
                id="suno-model"
                value={spec.model}
                onChange={(e) =>
                  onUpdatePlan((prev) => ({
                    ...prev,
                    suno_model: e.target.value as SunoModelId,
                  }))
                }
                className="w-full min-h-[44px] rounded-lg bg-surface-raised border border-border-hair px-3 text-ink"
              >
                {SUNO_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="suno-variety" className="block text-xs font-medium text-ink-muted mb-1.5">
                Variety (0 = Off)
              </label>
              <div className="flex items-center gap-2 min-h-[44px]">
                <input
                  id="suno-variety"
                  type="range"
                  min={0}
                  max={100}
                  value={spec.variety}
                  onChange={(e) =>
                    onUpdatePlan((prev) => ({
                      ...prev,
                      suno_variety: Number(e.target.value),
                    }))
                  }
                  className="flex-1 accent-accent"
                />
                <span className="font-mono tabular-nums text-sm text-ink w-8 text-right">
                  {spec.variety}
                </span>
              </div>
            </div>
          </div>

          {/* Style box */}
          <div className="rounded-xl bg-surface border border-border-hair p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="suno-style" className="text-sm font-medium text-ink">
                Style (sweet spot 250–590)
              </label>
              <span
                className={`font-mono tabular-nums text-xs ${
                  validation.styleChars > SUNO_V6_LIMITS.STYLE_MAX_CHARS
                    ? 'text-alert'
                    : validation.styleChars > SUNO_V6_LIMITS.STYLE_SWEET_SPOT_MAX
                      ? 'text-warn'
                      : 'text-ok'
                }`}
              >
                {validation.styleChars} / {SUNO_V6_LIMITS.STYLE_MAX_CHARS}
              </span>
            </div>
            <MeterBar
              value={validation.styleChars}
              max={SUNO_V6_LIMITS.STYLE_MAX_CHARS}
              sweetMin={SUNO_V6_LIMITS.STYLE_SWEET_SPOT_MIN}
              sweetMax={SUNO_V6_LIMITS.STYLE_SWEET_SPOT_MAX}
            />
            <textarea
              id="suno-style"
              rows={5}
              value={spec.style}
              onChange={(e) =>
                onUpdatePlan((prev) => ({ ...prev, suno_style: e.target.value }))
              }
              className="w-full rounded-lg bg-surface-raised border border-border-hair px-3.5 py-2.5 font-mono text-sm text-ink"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('style', spec.style, 'Style')}
                aria-label="Copy Suno v6 Style prompt"
                className="min-h-[44px] px-4 rounded-lg border border-border-hair text-sm font-medium text-ink hover:border-accent hover:text-accent inline-flex items-center gap-2 transition-colors"
              >
                {copiedKey === 'style' ? (
                  <Check className="w-4 h-4 text-ok" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>Copy Style</span>
              </button>
              {validation.extractedNegations.length > 0 && (
                <button
                  type="button"
                  onClick={handleAutoMoveNegations}
                  className="min-h-[44px] px-4 rounded-lg bg-warn text-canvas text-sm font-semibold inline-flex items-center gap-2 hover:opacity-95 transition-opacity"
                >
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  <span>Move {validation.extractedNegations.length} negation(s) to Exclude</span>
                </button>
              )}
            </div>
          </div>

          {/* Exclude Styles box */}
          <div className="rounded-xl bg-surface border border-border-hair p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="suno-exclude" className="text-sm font-medium text-ink">
                Exclude Styles
              </label>
              <span
                className={`font-mono tabular-nums text-xs ${
                  validation.excludeChars > SUNO_V6_LIMITS.EXCLUDE_MAX_CHARS
                    ? 'text-alert'
                    : 'text-ok'
                }`}
              >
                {validation.excludeChars} / {SUNO_V6_LIMITS.EXCLUDE_MAX_CHARS}
              </span>
            </div>
            <MeterBar
              value={validation.excludeChars}
              max={SUNO_V6_LIMITS.EXCLUDE_MAX_CHARS}
            />
            <textarea
              id="suno-exclude"
              rows={2}
              value={spec.exclude}
              onChange={(e) =>
                onUpdatePlan((prev) => ({ ...prev, suno_exclude: e.target.value }))
              }
              className="w-full rounded-lg bg-surface-raised border border-border-hair px-3.5 py-2.5 font-mono text-sm text-ink"
            />
            <div>
              <button
                type="button"
                onClick={() => handleCopy('exclude', spec.exclude, 'Exclude Styles')}
                aria-label="Copy Exclude Styles"
                className="min-h-[44px] px-4 rounded-lg border border-border-hair text-sm font-medium text-ink hover:border-accent hover:text-accent inline-flex items-center gap-2 transition-colors"
              >
                {copiedKey === 'exclude' ? (
                  <Check className="w-4 h-4 text-ok" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>Copy Exclude</span>
              </button>
            </div>
          </div>

          {/* Lyrics box */}
          <div className="rounded-xl bg-surface border border-border-hair p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="suno-lyrics" className="text-sm font-medium text-ink">
                Lyrics (sweet spot ~3,000 chars / 30–60 lines)
              </label>
              <span
                className={`font-mono tabular-nums text-xs ${
                  validation.lyricsChars > SUNO_V6_LIMITS.LYRICS_MAX_CHARS
                    ? 'text-alert'
                    : validation.lyricsChars > SUNO_V6_LIMITS.LYRICS_SWEET_SPOT_CHARS
                      ? 'text-warn'
                      : 'text-ok'
                }`}
              >
                {validation.lyricsChars} / {SUNO_V6_LIMITS.LYRICS_MAX_CHARS} · {validation.lyricsLineCount} lines
              </span>
            </div>
            <MeterBar
              value={validation.lyricsChars}
              max={SUNO_V6_LIMITS.LYRICS_MAX_CHARS}
              sweetMax={SUNO_V6_LIMITS.LYRICS_SWEET_SPOT_CHARS}
            />
            <textarea
              id="suno-lyrics"
              rows={9}
              value={spec.lyrics}
              onChange={(e) => setLyricsOverride(e.target.value)}
              placeholder="[Intro]&#10;...&#10;&#10;[Verse 1]&#10;..."
              className="w-full rounded-lg bg-surface-raised border border-border-hair px-3.5 py-2.5 font-mono text-sm text-ink placeholder:text-neutral"
            />
            <div>
              <button
                type="button"
                onClick={() => handleCopy('lyrics', spec.lyrics, 'Lyrics')}
                aria-label="Copy Lyrics"
                className="min-h-[44px] px-4 rounded-lg border border-border-hair text-sm font-medium text-ink hover:border-accent hover:text-accent inline-flex items-center gap-2 transition-colors"
              >
                {copiedKey === 'lyrics' ? (
                  <Check className="w-4 h-4 text-ok" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>Copy Lyrics</span>
              </button>
            </div>
          </div>
        </div>

        <aside className="rounded-xl bg-surface border border-border-hair p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-ink">
              Live Validation
            </h3>
            <span
              className={`font-mono text-xs font-semibold ${
                validation.valid ? 'text-ok' : 'text-alert'
              }`}
            >
              {validation.valid ? 'PASS' : 'BLOCKED'}
            </span>
          </div>

          {validation.rightsBlocked && (
            <div className="p-3 rounded-lg border border-alert text-xs text-alert flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
              <span>Rights filter active: remove direct artist names before exporting.</span>
            </div>
          )}

          {validation.issues.length === 0 ? (
            <p className="text-sm text-ok leading-snug">
              All Sept 2026 Suno v6 limits, front-loaded BPM, negation hygiene, Variety=0 calibration,
              and rights checks passed.
            </p>
          ) : (
            <ul className="flex flex-col gap-3 text-sm">
              {validation.issues.map((issue, idx) => (
                <li key={`${issue.code}-${idx}`} className="flex items-start gap-2">
                  <AlertTriangle
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      issue.severity === 'error'
                        ? 'text-alert'
                        : issue.severity === 'warn'
                          ? 'text-warn'
                          : 'text-neutral'
                    }`}
                  />
                  <div className="leading-snug">
                    <span className="text-xs font-mono text-neutral block">
                      {issue.field} · {issue.severity}
                    </span>
                    <span className="text-ink-muted">{issue.message}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="pt-3 border-t border-border-hair text-xs text-ink-muted leading-relaxed">
            <p className="font-medium text-ink mb-1">Active model note</p>
            <p>
              {SUNO_MODELS.find((m) => m.id === spec.model)?.note}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
