import {
  getActiveArtistProfile,
  type SongPlan,
  type SunoModelId,
} from './artist-dna';
import { assembleLyricsFromPlan } from './lyrics-prosody';
import { inspectRightsSafeText } from './vocal-director';

export const SUNO_V6_LIMITS = {
  STYLE_MAX_CHARS: 1000,
  STYLE_SWEET_SPOT_MIN: 250,
  STYLE_SWEET_SPOT_MAX: 590,
  EXCLUDE_MAX_CHARS: 1000,
  LYRICS_MAX_CHARS: 5000,
  LYRICS_SWEET_SPOT_CHARS: 3000,
  LYRICS_SWEET_SPOT_MIN_LINES: 30,
  LYRICS_SWEET_SPOT_MAX_LINES: 60,
  DEFAULT_VARIETY: 0,
  DEFAULT_MODEL: 'v6' as SunoModelId,
} as const;

export const SUNO_MODELS: ReadonlyArray<{
  readonly id: SunoModelId;
  readonly label: string;
  readonly note: string;
}> = [
  { id: 'v6', label: 'v6', note: 'Balanced production & strict prompt fidelity (default).' },
  { id: 'v6-wild', label: 'v6-wild', note: 'Wider creative variance for bold experimental textures.' },
  { id: 'v6-mini', label: 'v6-mini', note: 'Fast structural sketch passes before final calibration.' },
];

export interface SunoValidationIssue {
  readonly field: 'style' | 'exclude' | 'lyrics' | 'title' | 'controls';
  readonly severity: 'error' | 'warn' | 'info';
  readonly code: string;
  readonly message: string;
}

export interface SunoV6ValidationResult {
  readonly valid: boolean;
  readonly styleChars: number;
  readonly excludeChars: number;
  readonly lyricsChars: number;
  readonly lyricsLineCount: number;
  readonly extractedNegations: readonly string[];
  readonly cleanedStyleSuggestion: string;
  readonly suggestedExcludeAppend: string;
  readonly issues: readonly SunoValidationIssue[];
  readonly rightsBlocked: boolean;
}

export interface SunoV6Spec {
  readonly title: string;
  readonly style: string;
  readonly exclude: string;
  readonly lyrics: string;
  readonly model: SunoModelId;
  readonly variety: number;
}

const NEGATION_SEGMENT_REGEX = /\b(?:no|without|avoid|exclude)\s+([^,.;\n]+)/gi;

export function extractStyleNegations(style: string): {
  negations: string[];
  cleanedStyle: string;
} {
  const negations: string[] = [];
  const cleanedParts: string[] = [];

  const segments = style.split(/([,.;\n]+)/);
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    if (/^[,.;\n]+$/.test(seg)) {
      cleanedParts.push(seg);
      continue;
    }
    const localNegations: string[] = [];
    const stripped = seg.replace(NEGATION_SEGMENT_REGEX, (_full, item: string) => {
      const normalized = item.trim();
      if (normalized.length > 0) {
        localNegations.push(normalized);
      }
      return '';
    });
    if (localNegations.length > 0) {
      negations.push(...localNegations);
    }
    if (stripped.trim().length > 0) {
      cleanedParts.push(stripped.trim());
    }
  }

  const cleanedStyle = cleanedParts
    .join('')
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/^[,\s.;]+|[,\s.;]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  const uniqueNegations = Array.from(new Set(negations));
  return { negations: uniqueNegations, cleanedStyle };
}

export function moveNegationsToExclude(
  style: string,
  exclude: string
): { style: string; exclude: string; moved: string[] } {
  const { negations, cleanedStyle } = extractStyleNegations(style);
  if (negations.length === 0) {
    return { style, exclude, moved: [] };
  }
  const existing = exclude
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const toAdd = negations.filter((n) => !existing.includes(n.toLowerCase()));
  const nextExclude = [exclude.trim(), ...toAdd].filter(Boolean).join(', ');
  return {
    style: cleanedStyle,
    exclude: nextExclude,
    moved: toAdd,
  };
}

export function compileSunoV6FromPlan(plan: SongPlan): SunoV6Spec {
  const profile = getActiveArtistProfile(plan.artist_id);
  const genre = plan.genre.trim() || profile.genreCore.join(', ');
  const bpmPart =
    plan.bpm !== null
      ? `${plan.bpm} BPM`
      : `${Math.round((profile.defaultBpmRange[0] + profile.defaultBpmRange[1]) / 2)} BPM`;
  const keyPart = plan.key.trim() ? `, ${plan.key.trim()}` : '';
  const moodPart = plan.mood.trim() || profile.moodCore.join(', ');
  const vocalPart = plan.vocal_style.trim() || profile.vocalStyleDefault;
  const beatPart = plan.beat_style.trim() || profile.beatStyleDefault;
  const arcPart = plan.energy_arc.trim() || profile.energyArcDefault;

  const builtStyle =
    plan.suno_style && plan.suno_style.trim().length > 0
      ? plan.suno_style.trim()
      : `${genre}, ${bpmPart}${keyPart}. Mood: ${moodPart}. Vocals: ${vocalPart} (${profile.vocalTraits.register}; ${profile.vocalTraits.doubling}). Arrangement: ${beatPart}. Energy arc: ${arcPart}. Constraints: ${profile.productionConstraints}`;

  const builtExclude =
    plan.suno_exclude && plan.suno_exclude.trim().length > 0
      ? plan.suno_exclude.trim()
      : profile.excludeDefaults.join(', ');

  return {
    title: plan.song_title.trim() || 'Untitled',
    style: builtStyle,
    exclude: builtExclude,
    lyrics: assembleLyricsFromPlan(plan),
    model: plan.suno_model ?? SUNO_V6_LIMITS.DEFAULT_MODEL,
    variety:
      typeof plan.suno_variety === 'number' && Number.isFinite(plan.suno_variety)
        ? Math.max(0, Math.min(100, Math.round(plan.suno_variety)))
        : SUNO_V6_LIMITS.DEFAULT_VARIETY,
  };
}

export function validateSunoV6Spec(spec: SunoV6Spec): SunoV6ValidationResult {
  const issues: SunoValidationIssue[] = [];
  const style = spec.style;
  const exclude = spec.exclude;
  const lyrics = spec.lyrics;

  const styleChars = style.length;
  const excludeChars = exclude.length;
  const lyricsChars = lyrics.length;
  const lyricsLineCount = lyrics
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^\[[^\]]+\]$/.test(l)).length;

  // 1. Style limits & sweet spot
  if (styleChars > SUNO_V6_LIMITS.STYLE_MAX_CHARS) {
    issues.push({
      field: 'style',
      severity: 'error',
      code: 'style_over_limit',
      message: `Style is ${styleChars} chars (max ${SUNO_V6_LIMITS.STYLE_MAX_CHARS}). Trim ${styleChars - SUNO_V6_LIMITS.STYLE_MAX_CHARS} chars.`,
    });
  } else if (styleChars > 0 && styleChars < SUNO_V6_LIMITS.STYLE_SWEET_SPOT_MIN) {
    issues.push({
      field: 'style',
      severity: 'info',
      code: 'style_below_sweet_spot',
      message: `Style is ${styleChars} chars (sweet spot ${SUNO_V6_LIMITS.STYLE_SWEET_SPOT_MIN}–${SUNO_V6_LIMITS.STYLE_SWEET_SPOT_MAX}). Add vocal texture, rhythm pocket, and mix space.`,
    });
  } else if (styleChars > SUNO_V6_LIMITS.STYLE_SWEET_SPOT_MAX) {
    issues.push({
      field: 'style',
      severity: 'warn',
      code: 'style_above_sweet_spot',
      message: `Style is ${styleChars} chars (above sweet spot ${SUNO_V6_LIMITS.STYLE_SWEET_SPOT_MAX}). Condense redundant adjectives to sharpen focus.`,
    });
  }

  // Front-loaded Genre + BPM check
  const head = style.slice(0, 120);
  if (style.trim().length > 0 && !/\b\d{2,3}\s*bpm\b/i.test(head)) {
    issues.push({
      field: 'style',
      severity: 'warn',
      code: 'bpm_not_frontloaded',
      message: 'Front-load Genre and BPM inside the first 120 characters of Style for Suno v6 locking.',
    });
  }

  // Tag-cloud warning
  const commaParts = style
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const shortTags = commaParts.filter((p) => p.split(/\s+/).length <= 2);
  if (commaParts.length >= 10 && shortTags.length / commaParts.length >= 0.75) {
    issues.push({
      field: 'style',
      severity: 'warn',
      code: 'style_tag_cloud',
      message: 'Style reads like a comma tag cloud. Use short kinetic phrases (instruments WITH verbs) instead.',
    });
  }

  // Negation extraction in Style -> Exclude Styles
  const { negations, cleanedStyle } = extractStyleNegations(style);
  if (negations.length > 0) {
    issues.push({
      field: 'style',
      severity: 'warn',
      code: 'negation_in_style',
      message: `Found "no/without" negation in Style (${negations.join(', ')}). Move to Exclude Styles so Suno v6 doesn't accidentally generate it.`,
    });
  }

  // 2. Exclude Styles limits
  if (excludeChars > SUNO_V6_LIMITS.EXCLUDE_MAX_CHARS) {
    issues.push({
      field: 'exclude',
      severity: 'error',
      code: 'exclude_over_limit',
      message: `Exclude Styles is ${excludeChars} chars (max ${SUNO_V6_LIMITS.EXCLUDE_MAX_CHARS}).`,
    });
  }

  // 3. Lyrics limits & sweet spot
  if (lyricsChars > SUNO_V6_LIMITS.LYRICS_MAX_CHARS) {
    issues.push({
      field: 'lyrics',
      severity: 'error',
      code: 'lyrics_over_limit',
      message: `Lyrics exceed ${SUNO_V6_LIMITS.LYRICS_MAX_CHARS} chars (${lyricsChars} chars). Cut ${lyricsChars - SUNO_V6_LIMITS.LYRICS_MAX_CHARS} chars.`,
    });
  } else if (lyricsChars > SUNO_V6_LIMITS.LYRICS_SWEET_SPOT_CHARS) {
    issues.push({
      field: 'lyrics',
      severity: 'info',
      code: 'lyrics_above_sweet_spot',
      message: `Lyrics are ${lyricsChars} chars (sweet spot ~${SUNO_V6_LIMITS.LYRICS_SWEET_SPOT_CHARS} chars / 30–60 lines).`,
    });
  }

  if (lyricsLineCount > SUNO_V6_LIMITS.LYRICS_SWEET_SPOT_MAX_LINES) {
    issues.push({
      field: 'lyrics',
      severity: 'warn',
      code: 'lyrics_too_many_lines',
      message: `Lyrics contain ${lyricsLineCount} sung lines (target 30–60 lines for pacing).`,
    });
  }

  // 4. Variety calibration check
  if (spec.variety !== 0) {
    issues.push({
      field: 'controls',
      severity: 'info',
      code: 'variety_nonzero',
      message: `Variety is ${spec.variety}. Calibrated default is 0 (Off) when validating prompt fidelity.`,
    });
  }

  // 5. Rights-safe famous-artist filter
  const rightsCheck = inspectRightsSafeText(`${spec.title} ${style} ${lyrics}`);
  if (!rightsCheck.safe) {
    issues.push({
      field: 'style',
      severity: 'error',
      code: 'rights_artist_blocked',
      message: rightsCheck.message,
    });
  }

  const hasError = issues.some((i) => i.severity === 'error');
  const suggestedExcludeAppend = [exclude.trim(), ...negations]
    .filter(Boolean)
    .join(', ');

  return {
    valid: !hasError,
    styleChars,
    excludeChars,
    lyricsChars,
    lyricsLineCount,
    extractedNegations: negations,
    cleanedStyleSuggestion: cleanedStyle,
    suggestedExcludeAppend,
    issues,
    rightsBlocked: !rightsCheck.safe,
  };
}
