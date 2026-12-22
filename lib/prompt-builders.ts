import {
  CHECKLIST_LABELS,
  CHECKLIST_SCORE_KEYS,
  computeArtistWeightedAvg,
  getActiveArtistProfile,
  scoreOrNeutral,
  type EnginePromptMode,
  type SongPlan,
} from './engines';
import { assembleLyricsFromPlan } from './engines/lyrics-prosody';
import { runStressCritic } from './engines/stress-critic';
import { compileSunoV6FromPlan } from './engines/suno-v6-compiler';
import { buildVocalDirection } from './engines/vocal-director';

export const ENGINE_MODES: readonly EnginePromptMode[] = [
  'Full Song',
  'Concept',
  'Lyrics',
  'Style/Beat',
  'Vocal',
  'Revise',
] as const;

export function buildEnginePrompt(
  mode: EnginePromptMode,
  plan: SongPlan,
  userNote: string
): string {
  const profile = getActiveArtistProfile(plan.artist_id);
  const noteBlock = userNote.trim() ? `\n\nStudio direction: ${userNote.trim()}` : '';
  const header = `[${mode} · ${profile.displayName} — identity locked]`;

  if (mode === 'Concept') {
    return [
      header,
      `Title: ${plan.song_title || '(untitled)'}`,
      `North Star voice: ${profile.lyricVoice}`,
      `Micro-subgenre options: ${profile.microSubgenres.join(' · ')}`,
      `Mood: ${plan.mood || profile.moodCore.join(', ')}`,
      `Theme: ${plan.theme || 'unspecified'}`,
      `Target listener: ${plan.target_listener || 'unspecified'}`,
      `Banned clichés: ${profile.bannedCliches.join(', ')}`,
      'Build 3 concrete title + scene options anchored to physical objects or places.',
    ].join('\n') + noteBlock;
  }

  if (mode === 'Lyrics') {
    const lyrics = assembleLyricsFromPlan(plan);
    return [
      header,
      `Voice lock: ${profile.lyricVoice}`,
      `Theme: ${plan.theme || 'unspecified'} | Mood: ${plan.mood || profile.moodCore.join(', ')}`,
      'Rules: Berklee prosody, own-line Suno v6 tags ([Verse 1], [Chorus | direction], [Bridge], [Silence]), 3 chorus variants.',
      '',
      lyrics || '(No section drafts entered yet — write from Verse 1 and Chorus.)',
    ].join('\n') + noteBlock;
  }

  if (mode === 'Style/Beat') {
    const suno = compileSunoV6FromPlan(plan);
    return [
      header,
      `Production constraints: ${profile.productionConstraints}`,
      `Suno v6 Style (front-loaded Genre + BPM, instruments WITH verbs): ${suno.style}`,
      `Exclude Styles: ${suno.exclude}`,
      `Structure: ${plan.structure_template || profile.structureTemplateDefault}`,
      `Model: ${suno.model} | Variety: ${suno.variety}`,
    ].join('\n') + noteBlock;
  }

  if (mode === 'Vocal') {
    const v = buildVocalDirection(plan);
    return [
      header,
      `Register: ${v.register}`,
      `Delivery: ${v.delivery}`,
      `Doubles/Harmonies: ${v.doubling}`,
      `Breath policy: ${v.breathPolicy}`,
      `Arc: ${v.verseToChorusArc}`,
      `Rights check: ${v.rightsCheck.message}`,
    ].join('\n') + noteBlock;
  }

  if (mode === 'Revise') {
    const report = runStressCritic(plan);
    const lines = [
      header,
      `Readiness: ${plan.release_readiness} | Artist-weighted avg: ${report.weightedAvg}/100 (${report.readinessVerdict})`,
      ...CHECKLIST_SCORE_KEYS.map(
        (k) => `- ${CHECKLIST_LABELS[k]}: ${scoreOrNeutral(plan[k], profile.neutralBaseline)} (w${profile.checklistWeights[k]})`
      ),
    ];
    if (report.findings.length > 0) {
      lines.push('', 'Deterministic audit findings:');
      for (const f of report.findings) {
        lines.push(`- [${f.severity.toUpperCase()}] ${f.message} -> Fix: ${f.fix}`);
      }
    }
    return lines.join('\n') + noteBlock;
  }

  // Full Song
  const lyrics = assembleLyricsFromPlan(plan);
  return [
    header,
    `Song: "${plan.song_title || 'Untitled'}"`,
    `Artist DNA: ${profile.lyricVoice}`,
    `Constraints: ${profile.productionConstraints}`,
    `Genre: ${plan.genre || profile.genreCore.join(', ')} | BPM: ${plan.bpm ?? 'TBD'} | Key: ${plan.key || 'TBD'}`,
    `Mood: ${plan.mood || profile.moodCore.join(', ')} | Theme: ${plan.theme || 'unspecified'}`,
    `Vocal: ${plan.vocal_style || profile.vocalStyleDefault}`,
    `Beat: ${plan.beat_style || profile.beatStyleDefault}`,
    `Energy arc: ${plan.energy_arc || profile.energyArcDefault}`,
    `Structure: ${plan.structure_template || profile.structureTemplateDefault}`,
    `Weighted checklist avg: ${computeArtistWeightedAvg(plan)}/100`,
    '',
    lyrics || '(No section drafts yet.)',
    '',
    'Compile end-to-end strictly inside this artist identity. Never mix artist profiles.',
  ].join('\n') + noteBlock;
}
