export type ArtistId =
  | 'backroad_voltage'
  | 'vail_cipher'
  | 'funkastatic'
  | 'dj_faultline'
  | 'aisle_nine';

export type DraftStatus =
  | 'idea'
  | 'writing'
  | 'demo'
  | 'revision'
  | 'ready'
  | 'archived';

export type ReleaseReadiness =
  | 'not ready'
  | 'needs mix'
  | 'needs master'
  | 'ready to release';

export type ChecklistScoreKey =
  | 'hook_strength'
  | 'chorus_clarity'
  | 'verse_focus'
  | 'title_payoff'
  | 'melody_space'
  | 'rhythm_pocket'
  | 'contrast'
  | 'replay_value';

export type SunoModelId = 'v6' | 'v6-wild' | 'v6-mini';

export interface ArtistProfile {
  readonly id: ArtistId;
  readonly displayName: string;
  readonly shortTag: string;
  readonly genreCore: readonly string[];
  readonly moodCore: readonly string[];
  readonly microSubgenres: readonly string[];
  readonly energyArcDefault: string;
  readonly emotionalArcDefault: string;
  readonly structureTemplateDefault: string;
  readonly vocalStyleDefault: string;
  readonly vocalTraits: {
    readonly register: string;
    readonly delivery: string;
    readonly doubling: string;
    readonly breathPolicy: string;
  };
  readonly beatStyleDefault: string;
  readonly defaultBpmRange: readonly [number, number];
  readonly preferredKeys: readonly string[];
  readonly lyricVoice: string;
  readonly productionConstraints: string;
  readonly originalityHeuristics: readonly string[];
  readonly bannedCliches: readonly string[];
  readonly checklistWeights: Readonly<Record<ChecklistScoreKey, number>>;
  readonly neutralBaseline: number;
  readonly accentHex: string;
  readonly excludeDefaults: readonly string[];
}

export interface SongPlan {
  id: string | null;
  artist_id: ArtistId;
  song_title: string;
  genre: string;
  mood: string;
  theme: string;
  target_listener: string;
  reference_vibe_notes: string;
  originality_warning_notes: string;
  bpm: number | null;
  key: string;
  vocal_style: string;
  beat_style: string;
  energy_arc: string;
  emotional_arc: string;
  structure_template: string;
  section_intro: string;
  section_verse1: string;
  section_prehook: string;
  section_hook: string;
  section_verse2: string;
  section_bridge: string;
  section_outro: string;
  section_adlibs: string;
  hook_strength: number | null;
  chorus_clarity: number | null;
  verse_focus: number | null;
  title_payoff: number | null;
  melody_space: number | null;
  rhythm_pocket: number | null;
  contrast: number | null;
  replay_value: number | null;
  mix_notes: string;
  release_readiness: ReleaseReadiness;
  status: DraftStatus;
  checklist_avg_score: number;
  created_at?: string;
  updated_at?: string;
  // Optional Suno v6 compiler workspace fields
  suno_style?: string;
  suno_exclude?: string;
  suno_model?: SunoModelId;
  suno_variety?: number;
}

export const ARTIST_IDS: readonly ArtistId[] = [
  'backroad_voltage',
  'vail_cipher',
  'funkastatic',
  'dj_faultline',
  'aisle_nine',
] as const;

export const DRAFT_STATUSES: readonly DraftStatus[] = [
  'idea',
  'writing',
  'demo',
  'revision',
  'ready',
  'archived',
] as const;

export const READINESS_OPTIONS: readonly ReleaseReadiness[] = [
  'not ready',
  'needs mix',
  'needs master',
  'ready to release',
] as const;

export const CHECKLIST_SCORE_KEYS: readonly ChecklistScoreKey[] = [
  'hook_strength',
  'chorus_clarity',
  'verse_focus',
  'title_payoff',
  'melody_space',
  'rhythm_pocket',
  'contrast',
  'replay_value',
] as const;

export const CHECKLIST_LABELS: Readonly<Record<ChecklistScoreKey, string>> = {
  hook_strength: 'Hook strength',
  chorus_clarity: 'Chorus clarity',
  verse_focus: 'Verse focus',
  title_payoff: 'Title payoff',
  melody_space: 'Melody space',
  rhythm_pocket: 'Rhythm pocket',
  contrast: 'Contrast',
  replay_value: 'Replay value',
};

export const ARTIST_PROFILES: Readonly<Record<ArtistId, ArtistProfile>> = {
  backroad_voltage: {
    id: 'backroad_voltage',
    displayName: 'BackRoad Voltage',
    shortTag: 'Southern Gothic Rap',
    genreCore: ['Southern gothic', 'dark cinematic rap', 'heavy atmosphere'],
    moodCore: ['raw', 'weather-like', 'survivalist'],
    microSubgenres: [
      'rural gothic trap',
      'storm-front cinematic hip-hop',
      'rust-belt outlaw rap',
      'swamp-noir boom bap',
    ],
    energyArcDefault:
      'low atmospheric intro → building pressure → peak impact at hook → residual storm',
    emotionalArcDefault: 'quiet dread → confrontation → catharsis',
    structureTemplateDefault:
      'Intro-Verse-PreHook-Hook-Verse-PreHook-Hook-Bridge-Hook-Outro',
    vocalStyleDefault: 'raw Southern narrative, heavy presence',
    vocalTraits: {
      register: 'low-baritone chest resonance',
      delivery: 'unhurried grit, weathered cadence, clipped consonant endings',
      doubling: 'dry tight center on verses; low-octave shadow double on hook peaks',
      breathPolicy: 'audible breath resets between bar phrases for realism',
    },
    beatStyleDefault: 'cinematic trap, atmospheric weight, heavy low-end',
    defaultBpmRange: [72, 138],
    preferredKeys: ['D minor', 'C minor', 'F minor', 'E minor'],
    lyricVoice:
      'Raw stories from Jackson County, Southern Illinois. Songs that hit like weather rolling in. Survivalist, gothic, no filter.',
    productionConstraints:
      'Heavy atmosphere, cinematic space, weather-like dynamics, Southern gothic texture.',
    originalityHeuristics: [
      'Avoid generic trap clichés',
      'Keep Southern specificity',
      'Atmosphere must feel lived-in',
    ],
    bannedCliches: [
      'popping bottles',
      'lamborghini',
      'flexing on the haters',
      'dripping in ice',
      'started from the bottom',
      'neon lights',
    ],
    checklistWeights: {
      hook_strength: 1.2,
      chorus_clarity: 1.0,
      verse_focus: 1.4,
      title_payoff: 1.3,
      melody_space: 0.9,
      rhythm_pocket: 1.0,
      contrast: 1.5,
      replay_value: 1.1,
    },
    neutralBaseline: 50,
    accentHex: '#D19A66',
    excludeDefaults: ['sunny pop', 'glossy EDM synths', 'cheerful acoustic clap'],
  },
  vail_cipher: {
    id: 'vail_cipher',
    displayName: 'Vail Cipher',
    shortTag: 'Cosmic Cerebral Rap',
    genreCore: ['cold cosmic cerebral rap'],
    moodCore: ['cold', 'cerebral', 'hidden signals'],
    microSubgenres: [
      'cryogenic abstract hip-hop',
      'shortwave cipher rap',
      'deep-telemetry experimental rap',
      'minimal orbital noir',
    ],
    energyArcDefault: 'distant signal → decoding → revelation peak → residual static',
    emotionalArcDefault: 'detachment → recognition → cosmic weight',
    structureTemplateDefault: 'Intro-Verse-PreHook-Hook-Verse-Bridge-Hook-Outro',
    vocalStyleDefault: 'cold, precise, cerebral delivery',
    vocalTraits: {
      register: 'cool mid-baritone, clipped upper harmonics',
      delivery: 'surgical articulation, measured pauses, zero hype shouting',
      doubling: 'mono lead with ghostly filtered whisper tuck on key cipher words',
      breathPolicy: 'controlled, minimal breath noise tucked under sub beds',
    },
    beatStyleDefault: 'sparse cosmic, glacial space, signal noise',
    defaultBpmRange: [82, 118],
    preferredKeys: ['C# minor', 'F# minor', 'A minor', 'Bb minor'],
    lyricVoice:
      'Cold cosmic cerebral rap. Hidden signals, impossible places, stories from beyond the known map.',
    productionConstraints:
      'Sparse, glacial, signal-oriented, cerebral space, no warm funk.',
    originalityHeuristics: [
      'Avoid earth-bound imagery',
      'Prefer signal / map / void language',
      'Keep cerebral distance',
    ],
    bannedCliches: [
      'warm funk groove',
      'club banger',
      'hands in the air',
      'turning up tonight',
      'broken heart in the rain',
      'neon lights',
    ],
    checklistWeights: {
      hook_strength: 1.0,
      chorus_clarity: 1.1,
      verse_focus: 1.3,
      title_payoff: 1.2,
      melody_space: 1.4,
      rhythm_pocket: 0.8,
      contrast: 1.5,
      replay_value: 1.3,
    },
    neutralBaseline: 50,
    accentHex: '#7CC6FE',
    excludeDefaults: ['warm brass funk', 'crowd chants', 'major-key summer pop'],
  },
  funkastatic: {
    id: 'funkastatic',
    displayName: 'Funkastatic',
    shortTag: 'Dark Funk / Witch-House',
    genreCore: ['dark funk', 'witch-house electronic'],
    moodCore: ['late-night', 'heavy groove', 'female lead'],
    microSubgenres: [
      'nocturnal witch-funk',
      'occult electro-bounce',
      'sub-heavy shadow disco',
      'dark analog synth-funk',
    ],
    energyArcDefault: 'low pocket → gradual lock → peak groove → residual sway',
    emotionalArcDefault: 'cool distance → body possession → release',
    structureTemplateDefault:
      'Intro-Verse-PreHook-Hook-Verse-PreHook-Hook-Bridge-Hook-Outro',
    vocalStyleDefault: 'female lead, dark, pocket-first',
    vocalTraits: {
      register: 'smoky alto / mezzo female lead',
      delivery: 'behind-the-beat sway, hypnotic restraint, sultry dead-center pocket',
      doubling: 'wide stereo whispered thirds on pre-hook, stacked unison chorus',
      breathPolicy: 'syncopated inhales treated as rhythmic percussion accents',
    },
    beatStyleDefault:
      'heavy groove, dark funk, witch-house electronics, late-night speakers',
    defaultBpmRange: [94, 118],
    preferredKeys: ['G minor', 'E minor', 'B minor', 'D minor'],
    lyricVoice:
      'Dark funk and witch-house electronic. Female lead. Heavy grooves built for late-night speakers.',
    productionConstraints:
      'Groove and pocket first. Dark, not bright. Late-night speaker system.',
    originalityHeuristics: [
      'Protect the pocket',
      'Avoid bright major-key cheer',
      'Female-lead presence must remain',
    ],
    bannedCliches: [
      'sunshine',
      'good vibes only',
      'male rapper verse',
      'stadium singalong',
      'bright bubblegum pop',
    ],
    checklistWeights: {
      hook_strength: 1.4,
      chorus_clarity: 1.1,
      verse_focus: 0.9,
      title_payoff: 1.0,
      melody_space: 1.0,
      rhythm_pocket: 1.6,
      contrast: 1.1,
      replay_value: 1.4,
    },
    neutralBaseline: 50,
    accentHex: '#C58DF2',
    excludeDefaults: ['male lead vocal', 'bright major-key ukulele', 'country twang'],
  },
  dj_faultline: {
    id: 'dj_faultline',
    displayName: 'DJ Faultline',
    shortTag: 'Cinematic Full-Spectrum EDM',
    genreCore: ['cinematic full-spectrum EDM'],
    moodCore: ['massive', 'high energy', 'escalating'],
    microSubgenres: [
      'seismic hybrid bass EDM',
      'orchestral big-room pressure',
      'kinetic future-rave architecture',
      'fracture-step festival anthem',
    ],
    energyArcDefault:
      'build → bigger build → massive drop → residual energy → final bigger drop',
    emotionalArcDefault:
      'anticipation → release → bigger anticipation → final release',
    structureTemplateDefault: 'Intro-Build-Drop-Break-Build-Drop-Outro',
    vocalStyleDefault: 'vocal chops / anthemic / minimal lyric focus',
    vocalTraits: {
      register: 'high-cut anthemic top line or pitch-sculpted vocal chops',
      delivery: 'rhythmic punctuation built to launch drops and clear the sub',
      doubling: 'wide stereo formant stack in breaks; chopped dry stabs on drops',
      breathPolicy: 'hard-gated silence pockets before bar-1 impact hits',
    },
    beatStyleDefault:
      'cinematic full-spectrum EDM, massive drops, escalating energy',
    defaultBpmRange: [126, 150],
    preferredKeys: ['F minor', 'G minor', 'E minor', 'C minor'],
    lyricVoice:
      'Cinematic full-spectrum EDM. Massive drops, huge energy, every release bigger than the last. Lyrics secondary to energy architecture.',
    productionConstraints:
      'Energy must escalate. Drops must feel bigger. Full-spectrum cinematic production.',
    originalityHeuristics: [
      'Protect drop impact',
      'Avoid flat energy arcs',
      'Escalate, never plateau',
    ],
    bannedCliches: [
      'live it up',
      'lose yourself tonight',
      'tonight we own the night',
      'feel the beat drop',
      'put your hands up',
    ],
    checklistWeights: {
      hook_strength: 1.3,
      chorus_clarity: 1.0,
      verse_focus: 0.7,
      title_payoff: 0.9,
      melody_space: 1.1,
      rhythm_pocket: 1.4,
      contrast: 1.6,
      replay_value: 1.3,
    },
    neutralBaseline: 50,
    accentHex: '#F2B45A',
    excludeDefaults: ['sleepy ambient drone', 'lo-fi bedroom guitar', 'flat dynamic mix'],
  },
  aisle_nine: {
    id: 'aisle_nine',
    displayName: 'Aisle Nine',
    shortTag: 'Deadpan Comedy Rap',
    genreCore: ['deadpan comedy rap'],
    moodCore: ['absurd', 'deadpan', 'serious commitment to nonsense'],
    microSubgenres: [
      'fluorescent dead-mall rap',
      '90s strip-mall sitcom hip-hop',
      'bureaucratic boom-bap satire',
      'suburban clearance-bin rap',
    ],
    energyArcDefault:
      'straight-faced setup → escalating absurdity → peak deadpan → residual joke',
    emotionalArcDefault:
      'deadpan → recognition of absurdity → commitment to the bit',
    structureTemplateDefault:
      'Intro-Verse-PreHook-Hook-Verse-PreHook-Hook-Bridge-Hook-Outro',
    vocalStyleDefault: 'deadpan, serious delivery of absurd content',
    vocalTraits: {
      register: 'neutral conversational baritone, zero cartoon voice',
      delivery: 'flat-affect authority, crisp sitcom timing, straight-faced pauses',
      doubling: 'single dry close-mic lead; deadpan backing ad-lib echoes on punchlines',
      breathPolicy: 'intentional half-beat dead air before punchline nouns',
    },
    beatStyleDefault: 'catchy, replay-friendly, supports comedy timing',
    defaultBpmRange: [92, 114],
    preferredKeys: ['Bb major', 'G minor', 'C minor', 'Eb major'],
    lyricVoice:
      'Deadpan comedy rap. Serious commitment to complete absurdity. Dead-mall / 90s / everyday absurdity.',
    productionConstraints:
      'Comedy timing must land. Hook must be memorable. Serious delivery of nonsense.',
    originalityHeuristics: [
      'Protect the deadpan',
      'Avoid winking at the joke',
      'Commit fully to the bit',
    ],
    bannedCliches: [
      'just kidding',
      'haha lol',
      'epic fail',
      'so random',
      'wackiness',
      'skibidi',
    ],
    checklistWeights: {
      hook_strength: 1.5,
      chorus_clarity: 1.3,
      verse_focus: 1.1,
      title_payoff: 1.5,
      melody_space: 0.9,
      rhythm_pocket: 1.0,
      contrast: 1.2,
      replay_value: 1.5,
    },
    neutralBaseline: 50,
    accentHex: '#73D296',
    excludeDefaults: ['slapstick cartoon sfx', 'goofy clown horn', 'screaming ad-libs'],
  },
};

export function isArtistId(value: unknown): value is ArtistId {
  return (
    typeof value === 'string' &&
    (ARTIST_IDS as readonly string[]).includes(value)
  );
}

export function isDraftStatus(value: unknown): value is DraftStatus {
  return (
    typeof value === 'string' &&
    (DRAFT_STATUSES as readonly string[]).includes(value)
  );
}

export function isReleaseReadiness(value: unknown): value is ReleaseReadiness {
  return (
    typeof value === 'string' &&
    (READINESS_OPTIONS as readonly string[]).includes(value)
  );
}

export function getActiveArtistProfile(id: unknown): ArtistProfile {
  if (isArtistId(id)) {
    return ARTIST_PROFILES[id];
  }
  return ARTIST_PROFILES.backroad_voltage;
}

export function clampScore(raw: unknown): number | null {
  if (raw === '' || raw === null || raw === undefined) return null;
  const n = typeof raw === 'number' ? raw : parseInt(String(raw), 10);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function parseIntClamped(
  raw: unknown,
  min: number,
  max: number
): number | null {
  if (raw === '' || raw === null || raw === undefined) return null;
  const n = typeof raw === 'number' ? raw : parseInt(String(raw), 10);
  if (!Number.isFinite(n)) return null;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function scoreOrNeutral(value: unknown, baseline = 50): number {
  if (value === null || value === undefined || value === '') return baseline;
  const n = typeof value === 'number' ? value : parseFloat(String(value));
  return Number.isFinite(n) ? n : baseline;
}

export function computeArtistWeightedAvg(plan: Partial<SongPlan>): number {
  const profile = getActiveArtistProfile(plan.artist_id);
  let weightedSum = 0;
  let weightTotal = 0;
  for (const key of CHECKLIST_SCORE_KEYS) {
    const raw = scoreOrNeutral(plan[key], profile.neutralBaseline);
    const weight = profile.checklistWeights[key] ?? 1.0;
    weightedSum += raw * weight;
    weightTotal += weight;
  }
  return weightTotal > 0 ? Math.round(weightedSum / weightTotal) : profile.neutralBaseline;
}

export function blankPlan(artistId: ArtistId = 'backroad_voltage'): SongPlan {
  const plan: SongPlan = {
    id: null,
    artist_id: artistId,
    song_title: '',
    genre: '',
    mood: '',
    theme: '',
    target_listener: '',
    reference_vibe_notes: '',
    originality_warning_notes: '',
    bpm: null,
    key: '',
    vocal_style: '',
    beat_style: '',
    energy_arc: '',
    emotional_arc: '',
    structure_template: '',
    section_intro: '',
    section_verse1: '',
    section_prehook: '',
    section_hook: '',
    section_verse2: '',
    section_bridge: '',
    section_outro: '',
    section_adlibs: '',
    hook_strength: null,
    chorus_clarity: null,
    verse_focus: null,
    title_payoff: null,
    melody_space: null,
    rhythm_pocket: null,
    contrast: null,
    replay_value: null,
    mix_notes: '',
    release_readiness: 'not ready',
    status: 'idea',
    checklist_avg_score: 50,
    suno_style: '',
    suno_exclude: '',
    suno_model: 'v6',
    suno_variety: 0,
  };
  plan.checklist_avg_score = computeArtistWeightedAvg(plan);
  return plan;
}

export function applyArtistDefaults(plan: SongPlan, force = false): SongPlan {
  const profile = getActiveArtistProfile(plan.artist_id);
  const next: SongPlan = { ...plan };
  if (force || !next.genre.trim()) next.genre = profile.genreCore.join(', ');
  if (force || !next.mood.trim()) next.mood = profile.moodCore.join(', ');
  if (force || !next.vocal_style.trim()) next.vocal_style = profile.vocalStyleDefault;
  if (force || !next.beat_style.trim()) next.beat_style = profile.beatStyleDefault;
  if (force || !next.energy_arc.trim()) next.energy_arc = profile.energyArcDefault;
  if (force || !next.emotional_arc.trim()) {
    next.emotional_arc = profile.emotionalArcDefault;
  }
  if (force || !next.structure_template.trim()) {
    next.structure_template = profile.structureTemplateDefault;
  }
  next.checklist_avg_score = computeArtistWeightedAvg(next);
  return next;
}

/**
 * Enforces the artist identity lock: saved drafts can never be silently
 * re-tagged to another artist when the user switches the active artist dropdown.
 */
export function resolveArtistSwitch(
  currentPlan: SongPlan,
  nextArtistId: ArtistId
): { plan: SongPlan; lockedDraftNotice: boolean } {
  if (currentPlan.artist_id === nextArtistId) {
    return { plan: currentPlan, lockedDraftNotice: false };
  }
  if (currentPlan.id !== null) {
    // Detach into an unsaved fresh plan for the target artist so the saved draft
    // stays strictly isolated under its original artist_id.
    return {
      plan: blankPlan(nextArtistId),
      lockedDraftNotice: true,
    };
  }
  const updated: SongPlan = {
    ...currentPlan,
    artist_id: nextArtistId,
  };
  updated.checklist_avg_score = computeArtistWeightedAvg(updated);
  return { plan: updated, lockedDraftNotice: false };
}
