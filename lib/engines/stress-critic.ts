import {
  CHECKLIST_LABELS,
  CHECKLIST_SCORE_KEYS,
  computeArtistWeightedAvg,
  getActiveArtistProfile,
  scoreOrNeutral,
  type ChecklistScoreKey,
  type SongPlan,
} from './artist-dna';
import { evaluateArrangement } from './arrangement-physics';
import { evaluateConceptAndTitle } from './concept-title';
import { analyzeLyricsProsody, assembleLyricsFromPlan } from './lyrics-prosody';
import { compileSunoV6FromPlan, validateSunoV6Spec } from './suno-v6-compiler';
import { buildVocalDirection } from './vocal-director';

export interface ContradictionRule {
  readonly id: string;
  readonly termA: RegExp;
  readonly termB: RegExp;
  readonly description: string;
  readonly fix: string;
}

export const CONTRADICTION_RULES: readonly ContradictionRule[] = [
  {
    id: 'intimate_vs_stadium',
    termA: /\b(intimate|whispered?|bedroom|close-mic|tiny room)\b/i,
    termB: /\b(stadium|arena|massive festival|crowd roar|colossal reverb)\b/i,
    description: 'Contradiction: "intimate/close-mic" conflicts with "stadium/arena" scale.',
    fix: 'Pick one primary space (or assign close-mic to verses and widen reverb strictly in the chorus tag).',
  },
  {
    id: 'minimal_vs_wall',
    termA: /\b(minimal|sparse|stripped-back|skeleton)\b/i,
    termB: /\b(wall of sound|orchestral barrage|dense layered|maximalist)\b/i,
    description: 'Contradiction: "minimal/sparse" conflicts with "wall of sound/dense layered".',
    fix: 'Assign sparse density to Verse 1 and reserve dense layering strictly for the final chorus or drop.',
  },
  {
    id: 'lofi_vs_hifi',
    termA: /\b(lo-?fi|dusty tape|crushed cassette|vinyl crackle)\b/i,
    termB: /\b(crystal hi-?fi|pristine digital|ultra-clean glass)\b/i,
    description: 'Contradiction: "lo-fi/dusty" conflicts with "crystal hi-fi/pristine".',
    fix: 'Keep lo-fi texture on chords/beds while carving clean hi-fi presence strictly on the vocal pocket.',
  },
  {
    id: 'dry_vs_drenched',
    termA: /\b(bone[- ]dry|completely dry|zero reverb)\b/i,
    termB: /\b(drenched in reverb|cavernous wash|endless hall)\b/i,
    description: 'Contradiction: "dry" conflicts with "drenched/cavernous reverb".',
    fix: 'Separate them by element: bone-dry lead vocal over a filtered hall pad.',
  },
];

export interface CriticFinding {
  readonly category: 'contradiction' | 'vocal' | 'cliche' | 'prosody' | 'rights' | 'suno' | 'checklist';
  readonly severity: 'high' | 'med' | 'low';
  readonly message: string;
  readonly fix: string;
}

export interface StressCriticReport {
  readonly artistName: string;
  readonly weightedAvg: number;
  readonly weakDimensions: readonly {
    readonly key: ChecklistScoreKey;
    readonly label: string;
    readonly score: number;
    readonly weight: number;
  }[];
  readonly contradictions: readonly ContradictionRule[];
  readonly findings: readonly CriticFinding[];
  readonly readinessVerdict: 'needs work' | 'tighten & revise' | 'studio ready';
}

export function runStressCritic(plan: SongPlan): StressCriticReport {
  const profile = getActiveArtistProfile(plan.artist_id);
  const weightedAvg = computeArtistWeightedAvg(plan);
  const findings: CriticFinding[] = [];

  const fullText = [
    plan.song_title,
    plan.genre,
    plan.mood,
    plan.theme,
    plan.reference_vibe_notes,
    plan.vocal_style,
    plan.beat_style,
    plan.energy_arc,
    plan.emotional_arc,
    plan.mix_notes,
    plan.suno_style ?? '',
  ].join(' ');

  // 1. Contradiction detector
  const contradictions: ContradictionRule[] = [];
  for (const rule of CONTRADICTION_RULES) {
    if (rule.termA.test(fullText) && rule.termB.test(fullText)) {
      contradictions.push(rule);
      findings.push({
        category: 'contradiction',
        severity: 'high',
        message: rule.description,
        fix: rule.fix,
      });
    }
  }

  // 2. Vocal director & rights safety
  const vocal = buildVocalDirection(plan);
  if (!vocal.rightsCheck.safe) {
    findings.push({
      category: 'rights',
      severity: 'high',
      message: vocal.rightsCheck.message,
      fix: 'Replace artist names with concrete register, cadence, doubling, and mic-distance descriptors.',
    });
  }
  for (const w of vocal.missingSpecWarnings) {
    findings.push({
      category: 'vocal',
      severity: 'med',
      message: w,
      fix: `Apply ${profile.displayName} vocal traits (${profile.vocalTraits.register}; ${profile.vocalTraits.delivery}).`,
    });
  }

  // 3. Concept & cliché check
  const concept = evaluateConceptAndTitle(plan);
  if (concept.matchedCliches.length > 0) {
    findings.push({
      category: 'cliche',
      severity: 'med',
      message: `Concept clichés flagged: ${concept.matchedCliches.join(', ')}.`,
      fix: `Swap abstract phrases for concrete details fitting ${profile.displayName}.`,
    });
  }

  // 4. Lyrics prosody check
  const assembledLyrics = assembleLyricsFromPlan(plan);
  if (assembledLyrics.trim().length > 0) {
    const prosody = analyzeLyricsProsody(assembledLyrics, plan.artist_id);
    if (prosody.inlineTagViolations.length > 0) {
      findings.push({
        category: 'prosody',
        severity: 'med',
        message: `${prosody.inlineTagViolations.length} lyric line(s) embed [tags] inline.`,
        fix: 'Put Suno v6 tags like [Chorus | direction] on their own separate line.',
      });
    }
    if (prosody.matchedCliches.length > 0) {
      findings.push({
        category: 'cliche',
        severity: 'med',
        message: `Lyric clichés flagged: ${prosody.matchedCliches.join(', ')}.`,
        fix: 'Rewrite flagged lines with concrete, artist-specific objects or actions.',
      });
    }
    if (prosody.syllableVariance > 4.2) {
      findings.push({
        category: 'prosody',
        severity: 'low',
        message: `High syllable variance (±${prosody.syllableVariance}).`,
        fix: 'Trim or split long lines so paired verse bars stay within ±2 syllables.',
      });
    }
  }

  // 5. Arrangement physics
  const arr = evaluateArrangement(plan);
  if (!arr.hasActionVerbs) {
    findings.push({
      category: 'suno',
      severity: 'low',
      message: 'Beat/mix notes lack active verbs (instruments-WITH-verbs rule).',
      fix: 'Describe what each instrument does (e.g. "sub anchors bar 1, dry snare cracks").',
    });
  }

  // 6. Suno v6 compiler checks
  const sunoSpec = compileSunoV6FromPlan(plan);
  const sunoResult = validateSunoV6Spec(sunoSpec);
  for (const issue of sunoResult.issues) {
    if (issue.severity === 'error' || issue.code === 'negation_in_style') {
      findings.push({
        category: 'suno',
        severity: issue.severity === 'error' ? 'high' : 'med',
        message: issue.message,
        fix:
          issue.code === 'negation_in_style'
            ? 'Move negated items into Exclude Styles using the Suno v6 auto-move control.'
            : 'Adjust field length or remove blocked text in the Suno v6 tab.',
      });
    }
  }

  // 7. Weak weighted checklist criteria
  const weakDimensions: Array<{
    key: ChecklistScoreKey;
    label: string;
    score: number;
    weight: number;
  }> = [];

  for (const key of CHECKLIST_SCORE_KEYS) {
    const score = scoreOrNeutral(plan[key], profile.neutralBaseline);
    const weight = profile.checklistWeights[key];
    if (score < 60) {
      weakDimensions.push({
        key,
        label: CHECKLIST_LABELS[key],
        score,
        weight,
      });
    }
  }

  if (weakDimensions.length > 0) {
    const topWeak = [...weakDimensions].sort((a, b) => b.weight - a.weight)[0];
    findings.push({
      category: 'checklist',
      severity: topWeak.score < 40 ? 'high' : 'low',
      message: `${weakDimensions.length} checklist criteria below 60 (highest priority: ${topWeak.label} at ${topWeak.score}, weight ${topWeak.weight}x).`,
      fix: `Focus your next revision pass on ${topWeak.label} without altering ${profile.displayName} identity.`,
    });
  }

  const hasHigh = findings.some((f) => f.severity === 'high');
  const readinessVerdict =
    hasHigh || weightedAvg < 60
      ? 'needs work'
      : weightedAvg >= 80 && findings.length <= 1
        ? 'studio ready'
        : 'tighten & revise';

  return {
    artistName: profile.displayName,
    weightedAvg,
    weakDimensions,
    contradictions,
    findings,
    readinessVerdict,
  };
}
