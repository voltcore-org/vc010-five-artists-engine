import { getActiveArtistProfile, type SongPlan } from './artist-dna';

export const BLOCKED_REFERENCE_PATTERNS: readonly RegExp[] = [
  /\bin the style of\s+[a-z0-9]/i,
  /\bsounds?\s+like\s+(?:[A-Z][a-z]+|\bdrake\b|\bkendrick\b|\btravis\b|\beminem\b|\byelawolf\b|\bfuture\b|\bkanye\b|\byeezy\b|\bweeknd\b|\bbillie\b|\btaylor\b|\bskrillex\b|\bdeadmau5\b|\bdillon\b|\bbill\b|\bbeastie\b|\bal\b|\bweird al\b|\baesop\b|\bdel\b|\bmf doom\b|\bportishead\b|\bcrystal castles\b|\bsalem\b|\bmetro boomin\b|\bplayboi\b|\blil\b)/i,
  /\b(?:voice|flow|type beat)\s+(?:of|like)\s+[a-z0-9]/i,
  /\b(?:drake|kendrick lamar|travis scott|eminem|yelawolf|kanye west|the weeknd|billie eilish|taylor swift|skrillex|deadmau5|mf doom|aesop rock|weird al|lil wayne|playboi carti|metro boomin|crystal castles)\b/i,
];

export interface RightsSafeCheckResult {
  readonly safe: boolean;
  readonly flaggedMatches: readonly string[];
  readonly message: string;
}

export interface VocalDirectionSpec {
  readonly artistName: string;
  readonly register: string;
  readonly delivery: string;
  readonly doubling: string;
  readonly breathPolicy: string;
  readonly verseToChorusArc: string;
  readonly rightsCheck: RightsSafeCheckResult;
  readonly missingSpecWarnings: readonly string[];
}

export function inspectRightsSafeText(text: string): RightsSafeCheckResult {
  const hits: string[] = [];
  for (const pattern of BLOCKED_REFERENCE_PATTERNS) {
    const match = text.match(pattern);
    if (match && match[0]) {
      hits.push(match[0].trim());
    }
  }
  const uniqueHits = Array.from(new Set(hits));
  if (uniqueHits.length > 0) {
    return {
      safe: false,
      flaggedMatches: uniqueHits,
      message: `Rights-safe filter blocked direct artist-reference wording (${uniqueHits.join(', ')}). Describe vocal texture, register, cadence, and mic space instead.`,
    };
  }
  return {
    safe: true,
    flaggedMatches: [],
    message: 'Rights-safe: no named reference-artist prompts detected.',
  };
}

export function buildVocalDirection(plan: SongPlan): VocalDirectionSpec {
  const profile = getActiveArtistProfile(plan.artist_id);
  const combined = `${plan.vocal_style} ${plan.reference_vibe_notes} ${plan.suno_style ?? ''}`;
  const rightsCheck = inspectRightsSafeText(combined);
  const missingSpecWarnings: string[] = [];

  if (!plan.vocal_style.trim()) {
    missingSpecWarnings.push(
      `Vocal style is blank. Specify register, delivery, and mic space (default: "${profile.vocalStyleDefault}").`
    );
  }
  if (plan.artist_id === 'funkastatic' && !/female|alto|mezzo|woman/i.test(`${plan.vocal_style} ${plan.suno_style ?? ''}`)) {
    missingSpecWarnings.push(
      'Funkastatic identity requires a female-lead vocal cue so generation stays locked to profile.'
    );
  }
  if (plan.artist_id === 'aisle_nine' && /scream|hyper|cartoon|goofy/i.test(plan.vocal_style)) {
    missingSpecWarnings.push(
      'Aisle Nine identity protects deadpan delivery — avoid cartoon/screaming vocal cues.'
    );
  }

  return {
    artistName: profile.displayName,
    register: profile.vocalTraits.register,
    delivery: plan.vocal_style.trim() || profile.vocalTraits.delivery,
    doubling: profile.vocalTraits.doubling,
    breathPolicy: profile.vocalTraits.breathPolicy,
    verseToChorusArc:
      plan.artist_id === 'dj_faultline'
        ? 'Sparse dry chop tease in break → gated tension → wide stereo anthemic impact on drop'
        : 'Dry centered narrative lead in verses → wider doubles/octave shadow on chorus peaks → stripped outro',
    rightsCheck,
    missingSpecWarnings,
  };
}
