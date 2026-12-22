import { getActiveArtistProfile, type ArtistId, type SongPlan } from './artist-dna';

export const GLOBAL_TITLE_CLICHES: readonly string[] = [
  'midnight',
  'broken heart',
  'neon lights',
  'rise from the ashes',
  'fade to black',
  'chasing dreams',
  'echoes in the dark',
  'lost in the night',
  'fire and ice',
  'ghosts of the past',
  'tears in the rain',
  'dancing in the dark',
  'running wild',
  'heartbeat',
  'shattered glass',
  'electric love',
  'shadows fall',
  'forever and always',
];

export const CONCEPT_TITLE_RULES: readonly string[] = [
  'North Star formula: name WHO is speaking, the exact EMOTION, and a concrete physical SCENE.',
  'Prefer micro-subgenre fusion over broad genre words.',
  'Keep titles understated and concrete (2–5 words anchored to a physical object, place, or action).',
  'Avoid generic emotional abstractions and overused AI buzzwords.',
];

export interface ConceptFinding {
  readonly code: string;
  readonly severity: 'warn' | 'info' | 'pass';
  readonly message: string;
}

export interface ConceptAuditResult {
  readonly score: number;
  readonly northStarElements: {
    readonly hasWho: boolean;
    readonly hasEmotion: boolean;
    readonly hasScene: boolean;
  };
  readonly matchedCliches: readonly string[];
  readonly findings: readonly ConceptFinding[];
  readonly suggestedFusion: readonly string[];
}

const SCENE_MARKERS =
  /\b(street|road|county|highway|mall|aisle|parking|station|void|orbit|tower|room|window|porch|river|basement|kitchen|speaker|floor|warehouse|bridge|signal|radar|diner|elevator|counter|truck|garage|alley|hallway|desk|phone|screen|clock|rain|fog|storm|concrete|neon)\b/i;

const EMOTION_MARKERS =
  /\b(dread|grief|anger|paranoia|detachment|cold|awe|relief|tension|defiance|envy|fatigue|deadpan|absurd|boredom|obsession|calm|panic|resentment|numb|hunger|weight|pressure|release|catharsis|possession|sway)\b/i;

const WHO_MARKERS =
  /\b(i|we|you|driver|clerk|manager|survivor|narrator|operator|signal|observer|she|he|they|crowd|listener|witness|worker|night-shift|customer|voice|ghost|messenger|lead|female)\b/i;

export function detectClichesInText(
  text: string,
  artistId: ArtistId
): string[] {
  const lower = text.toLowerCase();
  const profile = getActiveArtistProfile(artistId);
  const pool = new Set<string>([
    ...GLOBAL_TITLE_CLICHES,
    ...profile.bannedCliches,
  ]);
  const hits: string[] = [];
  for (const phrase of pool) {
    if (lower.includes(phrase.toLowerCase())) {
      hits.push(phrase);
    }
  }
  return hits;
}

export function evaluateConceptAndTitle(plan: SongPlan): ConceptAuditResult {
  const profile = getActiveArtistProfile(plan.artist_id);
  const findings: ConceptFinding[] = [];
  const title = plan.song_title.trim();
  const combinedConcept = [
    plan.theme,
    plan.mood,
    plan.target_listener,
    plan.reference_vibe_notes,
  ]
    .filter(Boolean)
    .join(' ');

  const hasWho = WHO_MARKERS.test(combinedConcept) || plan.target_listener.trim().length > 0;
  const hasEmotion = EMOTION_MARKERS.test(combinedConcept) || plan.mood.trim().length > 0;
  const hasScene = SCENE_MARKERS.test(combinedConcept);

  let score = 100;

  if (!title) {
    score -= 30;
    findings.push({
      code: 'title_missing',
      severity: 'warn',
      message: 'Add a concrete working title (2–5 words anchored to an object, place, or action).',
    });
  } else {
    const wordCount = title.split(/\s+/).filter(Boolean).length;
    if (wordCount > 6) {
      score -= 10;
      findings.push({
        code: 'title_verbose',
        severity: 'info',
        message: `Title has ${wordCount} words. Trim toward 2–5 understated, concrete words.`,
      });
    }
  }

  if (!hasWho) {
    score -= 15;
    findings.push({
      code: 'northstar_who_missing',
      severity: 'info',
      message: 'North Star check: specify WHO is speaking or targeted in Theme / Target listener.',
    });
  }
  if (!hasEmotion) {
    score -= 15;
    findings.push({
      code: 'northstar_emotion_missing',
      severity: 'info',
      message: 'North Star check: define a specific EMOTION in Mood or Theme.',
    });
  }
  if (!hasScene) {
    score -= 15;
    findings.push({
      code: 'northstar_scene_missing',
      severity: 'warn',
      message: 'North Star check: anchor the song to a physical SCENE (place, room, weather, or object).',
    });
  }

  const matchedCliches = detectClichesInText(
    `${title} ${combinedConcept}`,
    plan.artist_id
  );
  if (matchedCliches.length > 0) {
    score -= Math.min(30, matchedCliches.length * 10);
    findings.push({
      code: 'concept_cliche_hit',
      severity: 'warn',
      message: `Cliché phrases detected (${matchedCliches.join(', ')}). Replace with concrete imagery for ${profile.displayName}.`,
    });
  }

  if (findings.length === 0) {
    findings.push({
      code: 'concept_strong',
      severity: 'pass',
      message: `Concept satisfies the North Star formula with zero cliché hits for ${profile.displayName}.`,
    });
  }

  return {
    score: Math.max(0, Math.min(100, score)),
    northStarElements: { hasWho, hasEmotion, hasScene },
    matchedCliches,
    findings,
    suggestedFusion: profile.microSubgenres,
  };
}
