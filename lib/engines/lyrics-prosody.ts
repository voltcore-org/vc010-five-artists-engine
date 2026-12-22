import { getActiveArtistProfile, type ArtistId, type SongPlan } from './artist-dna';
import { detectClichesInText } from './concept-title';

export const BERKLEE_PROSODY_RULES: readonly string[] = [
  'Match natural spoken stress to strong musical beats (downbeats carry content words, not filler prepositions).',
  'Keep verse line syllable spread tight (typically ±2 syllables across paired bars) so delivery stays locked in pocket.',
  'Contrast section lengths: shorter, punchier chorus phrases create lift against denser verse storytelling.',
  'Build 3 chorus variants (entry hook, mid-song escalation, final payoff tweak) without breaking the core title line.',
  'Place Suno v6 section tags on their own line (e.g. [Chorus | direction]) — never inline with sung words.',
];

export const CHORUS_VARIANT_CONTRACT: readonly string[] = [
  'Chorus 1: Establish the title line clearly with uncluttered phrasing and maximum vocal space.',
  'Chorus 2: Keep title anchor intact; elevate intensity with one new internal image or ad-lib counter.',
  'Final Chorus: Strip down or widen harmony stack on the last two bars to deliver maximum title payoff.',
];

export const SUNO_V6_SECTION_TAGS: readonly string[] = [
  '[Intro]',
  '[Verse 1]',
  '[Pre-Chorus]',
  '[Chorus | direction]',
  '[Verse 2]',
  '[Bridge]',
  '[Outro]',
  '[Silence]',
];

export const LYRIC_CLICHE_PATTERNS: readonly string[] = [
  'heart on my sleeve',
  'rise above the ashes',
  'shadows in my mind',
  'city lights',
  'neon lights',
  'drowning in my thoughts',
  'broken wings',
  'weight of the world',
  'demons in my head',
  'lost without you',
  'screaming inside',
  'chase the sun',
  'turn back time',
  'burning bridges',
  'scars on my soul',
  'bleeding heart',
  'empty promises',
  'fire in my veins',
];

export interface LyricsProsodyReport {
  readonly lineCount: number;
  readonly charCount: number;
  readonly avgSyllablesPerLine: number;
  readonly syllableVariance: number;
  readonly detectedTags: readonly string[];
  readonly inlineTagViolations: readonly string[];
  readonly matchedCliches: readonly string[];
  readonly hasSilenceOrBreathCue: boolean;
  readonly prosodyScore: number;
  readonly notes: readonly string[];
}

export function estimateWordSyllables(word: string): number {
  const cleaned = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!cleaned) return 0;
  if (cleaned.length <= 3) return 1;
  const trimmed = cleaned.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function estimateLineSyllables(line: string): number {
  const stripped = line.replace(/\[[^\]]*\]/g, ' ').trim();
  if (!stripped) return 0;
  const words = stripped.split(/\s+/).filter(Boolean);
  let total = 0;
  for (const w of words) {
    total += estimateWordSyllables(w);
  }
  return total;
}

export function assembleLyricsFromPlan(plan: SongPlan): string {
  const blocks: string[] = [];
  const entries: ReadonlyArray<readonly [string, string]> = [
    ['[Intro]', plan.section_intro],
    ['[Verse 1]', plan.section_verse1],
    ['[Pre-Chorus]', plan.section_prehook],
    ['[Chorus]', plan.section_hook],
    ['[Verse 2]', plan.section_verse2],
    ['[Bridge]', plan.section_bridge],
    ['[Outro]', plan.section_outro],
  ];

  for (const [tag, body] of entries) {
    const trimmed = body.trim();
    if (!trimmed) continue;
    const startsWithTag = /^\[[^\]]+\]/.test(trimmed);
    blocks.push(startsWithTag ? trimmed : `${tag}\n${trimmed}`);
  }

  if (plan.section_adlibs.trim()) {
    blocks.push(`[Outro | whispered ad-libs]\n${plan.section_adlibs.trim()}`);
  }

  return blocks.join('\n\n');
}

export function analyzeLyricsProsody(
  lyricsText: string,
  artistId: ArtistId
): LyricsProsodyReport {
  const rawLines = lyricsText.split(/\r?\n/);
  const detectedTags: string[] = [];
  const inlineTagViolations: string[] = [];
  const lyricSyllables: number[] = [];

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) continue;
    const isStandaloneTag = /^\[[^\]]+\]$/.test(line);
    if (isStandaloneTag) {
      detectedTags.push(line);
      continue;
    }
    if (/\[[^\]]+\]/.test(line)) {
      inlineTagViolations.push(line);
    }
    const syl = estimateLineSyllables(line);
    if (syl > 0) lyricSyllables.push(syl);
  }

  const lineCount = lyricSyllables.length;
  const avgSyllables =
    lineCount > 0
      ? Number(
          (lyricSyllables.reduce((a, b) => a + b, 0) / lineCount).toFixed(1)
        )
      : 0;

  let variance = 0;
  if (lineCount > 1) {
    const mean = avgSyllables;
    const sq = lyricSyllables.reduce((acc, n) => acc + Math.pow(n - mean, 2), 0);
    variance = Number(Math.sqrt(sq / lineCount).toFixed(1));
  }

  const lower = lyricsText.toLowerCase();
  const clichéSet = new Set<string>(detectClichesInText(lyricsText, artistId));
  for (const phrase of LYRIC_CLICHE_PATTERNS) {
    if (lower.includes(phrase)) clichéSet.add(phrase);
  }
  const matchedCliches = Array.from(clichéSet);
  const hasSilenceOrBreathCue = /\[silence\]|\(pause\)|\(breath\)/i.test(lyricsText);

  const notes: string[] = [];
  let score = 100;

  if (lineCount === 0) {
    score = 0;
    notes.push('No lyric lines entered yet. Add sections or paste Suno v6 tagged lyrics.');
  } else {
    if (inlineTagViolations.length > 0) {
      score -= Math.min(20, inlineTagViolations.length * 8);
      notes.push(
        `${inlineTagViolations.length} line(s) mix [section tags] inline with lyrics. Move tags onto their own line for Suno v6.`
      );
    }
    if (variance > 4.2) {
      score -= 15;
      notes.push(
        `High syllable spread (±${variance} std dev). Tighten paired bar lengths for cleaner groove pocket.`
      );
    }
    if (matchedCliches.length > 0) {
      score -= Math.min(30, matchedCliches.length * 10);
      notes.push(
        `Generic cliché hit(s): ${matchedCliches.join(', ')}. Swap for concrete imagery bound to ${getActiveArtistProfile(artistId).displayName}.`
      );
    }
    if (detectedTags.length === 0) {
      score -= 10;
      notes.push('Add standalone Suno v6 section tags ([Verse 1], [Chorus | direction], [Bridge]).');
    }
    if (lineCount > 60) {
      score -= 10;
      notes.push(`Lyric sheet has ${lineCount} sung lines (above Suno v6 sweet spot of 30–60 lines).`);
    }
    if (notes.length === 0) {
      notes.push('Strong prosody balance, own-line section tagging, and zero cliché flags.');
    }
  }

  return {
    lineCount,
    charCount: lyricsText.length,
    avgSyllablesPerLine: avgSyllables,
    syllableVariance: variance,
    detectedTags,
    inlineTagViolations,
    matchedCliches,
    hasSilenceOrBreathCue,
    prosodyScore: Math.max(0, Math.min(100, score)),
    notes,
  };
}
