'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Disc3,
  Save,
  SlidersHorizontal,
} from 'lucide-react';
import { SUNO_V6_LIMITS } from '@/lib/engines';
import type { ClientAiGenerationBundle } from '@/lib/studio-types';

interface SongResultCardProps {
  bundle: ClientAiGenerationBundle;
  onApplyToBlueprint: (bundle: ClientAiGenerationBundle, selectedChorus: string) => void;
  onSendToSuno: (bundle: ClientAiGenerationBundle, selectedChorus: string) => void;
  onSaveToVault: (bundle: ClientAiGenerationBundle, selectedChorus: string) => void;
}

export default function SongResultCard({
  bundle,
  onApplyToBlueprint,
  onSendToSuno,
  onSaveToVault,
}: SongResultCardProps) {
  const { song, suno_validation: suno, critic } = bundle;
  const [chorusIdx, setChorusIdx] = useState(0);
  const selectedChorus = song.chorus_variants[chorusIdx] ?? '';

  const verdictTone =
    critic.readinessVerdict === 'studio ready'
      ? 'text-ok'
      : critic.readinessVerdict === 'tighten & revise'
        ? 'text-warn'
        : 'text-alert';

  return (
    <section
      aria-label={`Generated song package: ${song.title || 'Untitled'}`}
      className="mt-3 rounded-xl bg-surface-raised border border-border-hair p-4 flex flex-col gap-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 pb-3 border-b border-border-hair">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-semibold text-ink truncate">
            {song.title || 'Untitled'}
          </h3>
          <p className="text-xs font-mono text-ink-muted mt-0.5">
            {song.genre_bpm_key || 'Genre/BPM TBD'} · {bundle.provider} ({bundle.model})
          </p>
        </div>
        <div className="flex items-baseline gap-2 shrink-0">
          <span className="font-mono tabular-nums text-base font-semibold text-ink">
            {critic.weightedAvg}
          </span>
          <span className={`font-mono text-xs font-semibold uppercase ${verdictTone}`}>
            {critic.readinessVerdict}
          </span>
        </div>
      </div>

      {song.north_star && (
        <div>
          <p className="text-xs font-medium text-ink-muted mb-1">North Star</p>
          <p className="text-sm text-ink leading-relaxed">{song.north_star}</p>
        </div>
      )}

      {song.chorus_variants.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-ink-muted">
            Chorus Variant Picker ({song.chorus_variants.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {song.chorus_variants.map((_, idx) => {
              const active = idx === chorusIdx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setChorusIdx(idx)}
                  aria-pressed={active}
                  className={`min-h-[44px] px-3.5 rounded-lg text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-ink-muted border-border-hair hover:text-ink'
                  }`}
                >
                  Variant {idx + 1}
                </button>
              );
            })}
          </div>
          <pre className="whitespace-pre-wrap break-words rounded-lg bg-surface border border-border-hair p-3 font-mono text-xs text-ink">
            {selectedChorus}
          </pre>
        </div>
      )}

      <div className="grid grid-cols-3 gap-3 text-xs font-mono tabular-nums py-2.5 border-y border-border-hair">
        <div>
          <span className="text-ink-muted block">Style</span>
          <span className={suno.styleChars > SUNO_V6_LIMITS.STYLE_MAX_CHARS ? 'text-alert' : 'text-ok'}>
            {suno.styleChars}/{SUNO_V6_LIMITS.STYLE_MAX_CHARS}
          </span>
        </div>
        <div>
          <span className="text-ink-muted block">Exclude</span>
          <span className={suno.excludeChars > SUNO_V6_LIMITS.EXCLUDE_MAX_CHARS ? 'text-alert' : 'text-ok'}>
            {suno.excludeChars}/{SUNO_V6_LIMITS.EXCLUDE_MAX_CHARS}
          </span>
        </div>
        <div>
          <span className="text-ink-muted block">Lyrics</span>
          <span className={suno.lyricsChars > SUNO_V6_LIMITS.LYRICS_MAX_CHARS ? 'text-alert' : 'text-ok'}>
            {suno.lyricsChars}/{SUNO_V6_LIMITS.LYRICS_MAX_CHARS}
          </span>
        </div>
      </div>

      {song.moved_negations.length > 0 && (
        <p className="text-xs font-mono text-warn">
          Auto-moved from Style to Exclude: {song.moved_negations.join(', ')}
        </p>
      )}

      {(suno.issues.length > 0 || critic.findings.length > 0) && (
        <div className="flex flex-col gap-1.5 text-xs">
          <span className="font-medium text-ink-muted flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-warn" />
            Server Audit Flags
          </span>
          <ul className="flex flex-col gap-1 text-ink-muted leading-snug">
            {suno.issues.slice(0, 3).map((issue, i) => (
              <li key={`s-${i}`}>• [Suno/{issue.severity}] {issue.message}</li>
            ))}
            {critic.findings.slice(0, 3).map((f, i) => (
              <li key={`c-${i}`}>• [{f.category}/{f.severity}] {f.message}</li>
            ))}
          </ul>
        </div>
      )}

      {song.self_critique && (
        <p className="text-xs text-ink-muted leading-relaxed">
          <span className="text-ink font-medium">Self-critique:</span> {song.self_critique}
        </p>
      )}

      <div className="flex flex-wrap gap-2 pt-2">
        <button
          type="button"
          onClick={() => onApplyToBlueprint(bundle, selectedChorus)}
          className="min-h-[44px] px-4 rounded-lg bg-surface border border-border-hair text-sm font-medium text-ink hover:border-accent hover:text-accent inline-flex items-center gap-2 transition-colors"
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>Apply to Blueprint</span>
        </button>
        <button
          type="button"
          onClick={() => onSendToSuno(bundle, selectedChorus)}
          className="min-h-[44px] px-4 rounded-lg bg-surface border border-border-hair text-sm font-medium text-ink hover:border-accent hover:text-accent inline-flex items-center gap-2 transition-colors"
        >
          <Disc3 className="w-4 h-4" />
          <span>Send to Suno v6</span>
        </button>
        <button
          type="button"
          onClick={() => onSaveToVault(bundle, selectedChorus)}
          className="min-h-[44px] px-4 rounded-lg bg-accent text-accent-ink text-sm font-semibold inline-flex items-center gap-2 hover:opacity-95 transition-opacity"
        >
          <Save className="w-4 h-4" />
          <span>Save to Vault</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
}
