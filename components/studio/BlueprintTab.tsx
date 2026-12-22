'use client';

import { useMemo, useState } from 'react';
import { Save, Wand2, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import {
  BERKLEE_PROSODY_RULES,
  DRAFT_STATUSES,
  GENRE_BPM_KEY_LIBRARY,
  VERTICAL_FREQUENCY_SLOTS,
  analyzeLyricsProsody,
  assembleLyricsFromPlan,
  buildVocalDirection,
  evaluateArrangement,
  evaluateConceptAndTitle,
  getActiveArtistProfile,
  parseIntClamped,
  type DraftStatus,
  type SongPlan,
} from '@/lib/engines';

interface BlueprintTabProps {
  plan: SongPlan;
  onUpdatePlan: (updater: (prev: SongPlan) => SongPlan) => void;
  onApplyDefaults: () => void;
  onSaveToVault: () => void;
  saveFeedback: { tone: 'ok' | 'alert'; text: string } | null;
}

type BlueprintSection = 'concept' | 'arrangement' | 'lyrics';

export default function BlueprintTab({
  plan,
  onUpdatePlan,
  onApplyDefaults,
  onSaveToVault,
  saveFeedback,
}: BlueprintTabProps) {
  const [section, setSection] = useState<BlueprintSection>('concept');
  const profile = getActiveArtistProfile(plan.artist_id);

  const conceptAudit = useMemo(() => evaluateConceptAndTitle(plan), [plan]);
  const arrangementAudit = useMemo(() => evaluateArrangement(plan), [plan]);
  const vocalSpec = useMemo(() => buildVocalDirection(plan), [plan]);
  const assembledLyrics = useMemo(() => assembleLyricsFromPlan(plan), [plan]);
  const prosodyReport = useMemo(
    () => analyzeLyricsProsody(assembledLyrics, plan.artist_id),
    [assembledLyrics, plan.artist_id]
  );

  const setField = <K extends keyof SongPlan>(key: K, value: SongPlan[K]) => {
    onUpdatePlan((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="flex flex-col gap-5 max-w-5xl mx-auto w-full">
      <div className="rounded-xl bg-surface border border-border-hair p-4 flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-ink truncate">
              {plan.song_title.trim() || 'Untitled draft'}
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              {profile.displayName} · {plan.id ? 'Saved draft (artist locked)' : 'Unsaved draft'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="bp-status" className="sr-only">
              Draft status
            </label>
            <select
              id="bp-status"
              value={plan.status}
              onChange={(e) => setField('status', e.target.value as DraftStatus)}
              className="min-h-[44px] rounded-lg bg-surface-raised border border-border-hair px-3 text-sm text-ink"
            >
              {DRAFT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onApplyDefaults}
              className="min-h-[44px] px-3.5 rounded-lg border border-border-hair text-sm font-medium text-ink hover:border-accent hover:text-accent inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Wand2 className="w-4 h-4" aria-hidden="true" />
              <span>Fill defaults</span>
            </button>
            <button
              type="button"
              onClick={onSaveToVault}
              className="min-h-[44px] px-4 rounded-lg bg-accent text-accent-ink text-sm font-semibold inline-flex items-center gap-2 hover:opacity-95 transition-opacity whitespace-nowrap"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>{plan.id ? 'Save changes' : 'Save to Vault'}</span>
            </button>
          </div>
        </div>
        {saveFeedback && (
          <p
            role="status"
            className={`text-xs font-mono ${
              saveFeedback.tone === 'ok' ? 'text-ok' : 'text-alert'
            }`}
          >
            {saveFeedback.text}
          </p>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Blueprint editors"
        className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-surface border border-border-hair"
      >
        {(
          [
            ['concept', 'Concept'],
            ['arrangement', 'Arrangement'],
            ['lyrics', 'Lyrics'],
          ] as const
        ).map(([id, label]) => {
          const active = section === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSection(id)}
              className={`min-h-[44px] rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-surface-raised text-accent'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {section === 'concept' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-2 rounded-xl bg-surface border border-border-hair p-4 sm:p-5 flex flex-col gap-4">
            <h3 className="font-display text-base font-semibold text-ink">
              Concept & North Star
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="bp-title" className="block text-xs font-medium text-ink-muted mb-1.5">
                  Song title *
                </label>
                <input
                  id="bp-title"
                  type="text"
                  value={plan.song_title}
                  onChange={(e) => setField('song_title', e.target.value)}
                  placeholder="2–5 concrete words"
                  className="w-full min-h-[44px] rounded-lg bg-surface-raised border border-border-hair px-3.5 text-ink placeholder:text-neutral"
                />
              </div>
              <div>
                <label htmlFor="bp-genre" className="block text-xs font-medium text-ink-muted mb-1.5">
                  Genre / micro-subgenre
                </label>
                <input
                  id="bp-genre"
                  type="text"
                  value={plan.genre}
                  onChange={(e) => setField('genre', e.target.value)}
                  className="w-full min-h-[44px] rounded-lg bg-surface-raised border border-border-hair px-3.5 text-ink"
                />
              </div>
              <div>
                <label htmlFor="bp-mood" className="block text-xs font-medium text-ink-muted mb-1.5">
                  Mood / emotion
                </label>
                <input
                  id="bp-mood"
                  type="text"
                  value={plan.mood}
                  onChange={(e) => setField('mood', e.target.value)}
                  className="w-full min-h-[44px] rounded-lg bg-surface-raised border border-border-hair px-3.5 text-ink"
                />
              </div>
              <div>
                <label htmlFor="bp-theme" className="block text-xs font-medium text-ink-muted mb-1.5">
                  Theme & physical scene
                </label>
                <input
                  id="bp-theme"
                  type="text"
                  value={plan.theme}
                  onChange={(e) => setField('theme', e.target.value)}
                  placeholder="Who, emotion, and where"
                  className="w-full min-h-[44px] rounded-lg bg-surface-raised border border-border-hair px-3.5 text-ink placeholder:text-neutral"
                />
              </div>
              <div>
                <label htmlFor="bp-listener" className="block text-xs font-medium text-ink-muted mb-1.5">
                  Target listener
                </label>
                <input
                  id="bp-listener"
                  type="text"
                  value={plan.target_listener}
                  onChange={(e) => setField('target_listener', e.target.value)}
                  className="w-full min-h-[44px] rounded-lg bg-surface-raised border border-border-hair px-3.5 text-ink"
                />
              </div>
            </div>
            <div>
              <label htmlFor="bp-vibe" className="block text-xs font-medium text-ink-muted mb-1.5">
                Reference / vibe notes (describe texture, avoid artist names)
              </label>
              <textarea
                id="bp-vibe"
                rows={3}
                value={plan.reference_vibe_notes}
                onChange={(e) => setField('reference_vibe_notes', e.target.value)}
                className="w-full rounded-lg bg-surface-raised border border-border-hair px-3.5 py-2.5 text-ink"
              />
            </div>
            <div>
              <label htmlFor="bp-orig" className="block text-xs font-medium text-ink-muted mb-1.5">
                Originality warning notes
              </label>
              <textarea
                id="bp-orig"
                rows={2}
                value={plan.originality_warning_notes}
                onChange={(e) => setField('originality_warning_notes', e.target.value)}
                placeholder="Anything that might sound too close to an existing track."
                className="w-full rounded-lg bg-surface-raised border border-border-hair px-3.5 py-2.5 text-ink placeholder:text-neutral"
              />
            </div>
          </div>

          <aside className="rounded-xl bg-surface border border-border-hair p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex items-baseline justify-between">
              <h3 className="font-display text-base font-semibold text-ink">
                Concept Check
              </h3>
              <span className="font-mono tabular-nums text-sm font-semibold text-accent">
                {conceptAudit.score}/100
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs font-mono">
              <span className={conceptAudit.northStarElements.hasWho ? 'text-ok' : 'text-neutral'}>
                WHO: {conceptAudit.northStarElements.hasWho ? 'yes' : 'no'}
              </span>
              <span className={conceptAudit.northStarElements.hasEmotion ? 'text-ok' : 'text-neutral'}>
                FEEL: {conceptAudit.northStarElements.hasEmotion ? 'yes' : 'no'}
              </span>
              <span className={conceptAudit.northStarElements.hasScene ? 'text-ok' : 'text-neutral'}>
                SCENE: {conceptAudit.northStarElements.hasScene ? 'yes' : 'no'}
              </span>
            </div>
            <ul className="flex flex-col gap-2.5 text-sm">
              {conceptAudit.findings.map((f) => (
                <li key={f.code} className="flex items-start gap-2 text-ink-muted leading-snug">
                  {f.severity === 'pass' ? (
                    <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-ok" />
                  ) : f.severity === 'warn' ? (
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-warn" />
                  ) : (
                    <Info className="w-4 h-4 mt-0.5 shrink-0 text-neutral" />
                  )}
                  <span>{f.message}</span>
                </li>
              ))}
            </ul>
            <div className="pt-3 border-t border-border-hair">
              <p className="text-xs font-medium text-ink-muted mb-1.5">
                Suggested micro-subgenres for {profile.displayName}
              </p>
              <p className="text-xs font-mono text-ink leading-relaxed">
                {conceptAudit.suggestedFusion.join(' · ')}
              </p>
            </div>
          </aside>
        </div>
      )}

      {section === 'arrangement' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-2 rounded-xl bg-surface border border-border-hair p-4 sm:p-5 flex flex-col gap-4">
            <h3 className="font-display text-base font-semibold text-ink">
              Arrangement Physics & Vocal Spec
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="bp-bpm" className="block text-xs font-medium text-ink-muted mb-1.5">
                  BPM ({profile.defaultBpmRange[0]}–{profile.defaultBpmRange[1]} typical)
                </label>
                <input
                  id="bp-bpm"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={400}
                  value={plan.bpm ?? ''}
                  onChange={(e) => {
                    const parsed = parseIntClamped(e.target.value, 0, 400);
                    setField('bpm', parsed);
                  }}
                  className="w-full min-h-[44px] rounded-lg bg-surface-raised border border-border-hair px-3.5 text-ink font-mono tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="bp-key" className="block text-xs font-medium text-ink-muted mb-1.5">
                  Key / mode
                </label>
                <input
                  id="bp-key"
                  type="text"
                  value={plan.key}
                  onChange={(e) => setField('key', e.target.value)}
                  placeholder={profile.preferredKeys.slice(0, 2).join(', ')}
                  className="w-full min-h-[44px] rounded-lg bg-surface-raised border border-border-hair px-3.5 text-ink placeholder:text-neutral"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="bp-vocal" className="block text-xs font-medium text-ink-muted mb-1.5">
                  Vocal style (rights-safe descriptors only)
                </label>
                <input
                  id="bp-vocal"
                  type="text"
                  value={plan.vocal_style}
                  onChange={(e) => setField('vocal_style', e.target.value)}
                  className="w-full min-h-[44px] rounded-lg bg-surface-raised border border-border-hair px-3.5 text-ink"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="bp-beat" className="block text-xs font-medium text-ink-muted mb-1.5">
                  Beat & instrumentation (use active verbs)
                </label>
                <input
                  id="bp-beat"
                  type="text"
                  value={plan.beat_style}
                  onChange={(e) => setField('beat_style', e.target.value)}
                  placeholder="e.g. Sub anchors bar 1, dry snare cracks, filtered pad swells"
                  className="w-full min-h-[44px] rounded-lg bg-surface-raised border border-border-hair px-3.5 text-ink placeholder:text-neutral"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="bp-energy" className="block text-xs font-medium text-ink-muted mb-1.5">
                  Horizontal energy arc
                </label>
                <textarea
                  id="bp-energy"
                  rows={2}
                  value={plan.energy_arc}
                  onChange={(e) => setField('energy_arc', e.target.value)}
                  className="w-full rounded-lg bg-surface-raised border border-border-hair px-3.5 py-2.5 text-ink"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="bp-emo" className="block text-xs font-medium text-ink-muted mb-1.5">
                  Emotional arc
                </label>
                <textarea
                  id="bp-emo"
                  rows={2}
                  value={plan.emotional_arc}
                  onChange={(e) => setField('emotional_arc', e.target.value)}
                  className="w-full rounded-lg bg-surface-raised border border-border-hair px-3.5 py-2.5 text-ink"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="bp-struct" className="block text-xs font-medium text-ink-muted mb-1.5">
                  Structure template
                </label>
                <input
                  id="bp-struct"
                  type="text"
                  value={plan.structure_template}
                  onChange={(e) => setField('structure_template', e.target.value)}
                  className="w-full min-h-[44px] rounded-lg bg-surface-raised border border-border-hair px-3.5 text-ink"
                />
              </div>
            </div>
          </div>

          <aside className="rounded-xl bg-surface border border-border-hair p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex items-baseline justify-between">
              <h3 className="font-display text-base font-semibold text-ink">
                Physics Check
              </h3>
              <span className="font-mono tabular-nums text-sm font-semibold text-accent">
                {arrangementAudit.score}/100
              </span>
            </div>
            <ul className="flex flex-col gap-2 text-sm text-ink-muted">
              {arrangementAudit.notes.map((n, idx) => (
                <li key={idx} className="leading-snug">
                  • {n}
                </li>
              ))}
            </ul>
            {!vocalSpec.rightsCheck.safe && (
              <p className="text-xs font-mono text-alert leading-snug pt-2 border-t border-border-hair">
                {vocalSpec.rightsCheck.message}
              </p>
            )}
            <div className="pt-3 border-t border-border-hair">
              <h4 className="text-xs font-semibold text-ink mb-2">
                Vertical Frequency Slots
              </h4>
              <div className="flex flex-col gap-1.5 text-xs">
                {VERTICAL_FREQUENCY_SLOTS.map((slot) => (
                  <div key={slot.band} className="flex flex-col">
                    <span className="font-mono text-ink">
                      {slot.band} · {slot.rangeHz}
                    </span>
                    <span className="text-ink-muted">{slot.role}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="pt-3 border-t border-border-hair">
              <h4 className="text-xs font-semibold text-ink mb-2">
                BPM & Key Reference
              </h4>
              <div className="flex flex-col gap-2 text-xs text-ink-muted">
                {GENRE_BPM_KEY_LIBRARY.map((g) => (
                  <div key={g.genre}>
                    <span className="text-ink font-medium">{g.genre}</span>
                    <span className="font-mono tabular-nums">
                      {' '}· {g.bpmRange[0]}–{g.bpmRange[1]} BPM · {g.commonKeys.slice(0, 2).join(', ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}

      {section === 'lyrics' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-2 rounded-xl bg-surface border border-border-hair p-4 sm:p-5 flex flex-col gap-4">
            <h3 className="font-display text-base font-semibold text-ink">
              Lyric Sections (Suno v6 Own-Line Tags)
            </h3>
            {(
              [
                ['section_intro', 'Intro'],
                ['section_verse1', 'Verse 1'],
                ['section_prehook', 'Pre-Chorus'],
                ['section_hook', 'Chorus / Hook'],
                ['section_verse2', 'Verse 2'],
                ['section_bridge', 'Bridge'],
                ['section_outro', 'Outro'],
                ['section_adlibs', 'Ad-libs'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label htmlFor={`sec-${key}`} className="block text-xs font-medium text-ink-muted mb-1.5">
                  {label}
                </label>
                <textarea
                  id={`sec-${key}`}
                  rows={key === 'section_verse1' || key === 'section_verse2' || key === 'section_hook' ? 4 : 2}
                  value={plan[key]}
                  onChange={(e) => setField(key, e.target.value)}
                  placeholder={`Write ${label} lines (put [section | direction] tags on their own line)`}
                  className="w-full rounded-lg bg-surface-raised border border-border-hair px-3.5 py-2.5 text-ink placeholder:text-neutral font-mono text-sm"
                />
              </div>
            ))}
          </div>

          <aside className="rounded-xl bg-surface border border-border-hair p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex items-baseline justify-between">
              <h3 className="font-display text-base font-semibold text-ink">
                Prosody Meter
              </h3>
              <span className="font-mono tabular-nums text-sm font-semibold text-accent">
                {prosodyReport.prosodyScore}/100
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
              <div>
                <span className="text-ink-muted block">Sung lines</span>
                <span className="text-ink text-sm">{prosodyReport.lineCount} / 60</span>
              </div>
              <div>
                <span className="text-ink-muted block">Chars</span>
                <span className="text-ink text-sm">{prosodyReport.charCount} / 5000</span>
              </div>
              <div>
                <span className="text-ink-muted block">Avg syllables</span>
                <span className="text-ink text-sm">{prosodyReport.avgSyllablesPerLine}</span>
              </div>
              <div>
                <span className="text-ink-muted block">Spread (σ)</span>
                <span className="text-ink text-sm">±{prosodyReport.syllableVariance}</span>
              </div>
            </div>
            <ul className="flex flex-col gap-2 text-sm text-ink-muted">
              {prosodyReport.notes.map((n, idx) => (
                <li key={idx} className="leading-snug">
                  • {n}
                </li>
              ))}
            </ul>
            <div className="pt-3 border-t border-border-hair">
              <h4 className="text-xs font-semibold text-ink mb-2">
                Berklee Prosody Rules
              </h4>
              <ul className="flex flex-col gap-1.5 text-xs text-ink-muted leading-snug">
                {BERKLEE_PROSODY_RULES.map((rule, idx) => (
                  <li key={idx}>• {rule}</li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
