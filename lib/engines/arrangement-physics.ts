import { getActiveArtistProfile, type SongPlan } from './artist-dna';

export interface FrequencySlot {
  readonly band: 'sub' | 'low' | 'low-mid' | 'vocal-pocket' | 'presence' | 'air';
  readonly rangeHz: string;
  readonly role: string;
}

export const VERTICAL_FREQUENCY_SLOTS: readonly FrequencySlot[] = [
  { band: 'sub', rangeHz: '20–60 Hz', role: 'Kick fundamental & sub-bass weight (mono, single owner).' },
  { band: 'low', rangeHz: '60–250 Hz', role: 'Bass body, kick punch, low tom resonance; cut muddy overlaps.' },
  { band: 'low-mid', rangeHz: '250–800 Hz', role: 'Warmth, rhythm chords, dark texture; carve space for clarity.' },
  { band: 'vocal-pocket', rangeHz: '800 Hz–3 kHz', role: 'Lead vocal intelligibility & snare crack (protect from crowding).' },
  { band: 'presence', rangeHz: '3–8 kHz', role: 'Consonant articulation, hi-hat transient bite, synth edges.' },
  { band: 'air', rangeHz: '8–20 kHz', role: 'Breath shimmer, plate reverb tail, tape hiss, spatial depth.' },
];

export interface GenreTimingPreset {
  readonly genre: string;
  readonly bpmRange: readonly [number, number];
  readonly timeFeel: string;
  readonly commonKeys: readonly string[];
}

export const GENRE_BPM_KEY_LIBRARY: readonly GenreTimingPreset[] = [
  {
    genre: 'Southern Gothic Rap / Trap',
    bpmRange: [70, 140],
    timeFeel: 'half-time bounce, heavy pocket swing',
    commonKeys: ['D minor', 'C minor', 'F minor', 'E minor'],
  },
  {
    genre: 'Cosmic / Abstract Hip-Hop',
    bpmRange: [82, 118],
    timeFeel: 'sparse quantized grid, micro-delayed snares',
    commonKeys: ['C# minor', 'F# minor', 'A minor', 'Bb minor'],
  },
  {
    genre: 'Dark Funk / Witch-House',
    bpmRange: [94, 118],
    timeFeel: 'laid-back 16th-note pocket, dragged hi-hats',
    commonKeys: ['G minor', 'E minor', 'B minor', 'D minor'],
  },
  {
    genre: 'Cinematic Full-Spectrum EDM',
    bpmRange: [126, 150],
    timeFeel: 'driving 4-on-the-floor or half-time drop switch',
    commonKeys: ['F minor', 'G minor', 'E minor', 'C minor'],
  },
  {
    genre: 'Comedy / Deadpan Boom-Bap',
    bpmRange: [92, 114],
    timeFeel: 'crisp head-nod groove with dry rest stops',
    commonKeys: ['Bb major', 'G minor', 'C minor', 'Eb major'],
  },
];

export const ACTION_VERBS_REGEX =
  /\b(punches|anchors|carves|slices|sweeps|swells|locks|chops|pulses|drags|cracks|rumbles|hums|rattles|slices|glides|tucks|strikes|builds|drops|breathes|mutates|clips|ducks|sidechains|sways|scratches|slides|drones|ticks|stabs|flares|cuts|holds)\b/i;

export interface ArrangementAudit {
  readonly hasHorizontalArc: boolean;
  readonly hasActionVerbs: boolean;
  readonly bpmInArtistRange: boolean;
  readonly hasKey: boolean;
  readonly notes: readonly string[];
  readonly score: number;
}

export function evaluateArrangement(plan: SongPlan): ArrangementAudit {
  const profile = getActiveArtistProfile(plan.artist_id);
  const notes: string[] = [];
  let score = 100;

  const hasHorizontalArc =
    plan.energy_arc.trim().length > 10 && plan.structure_template.trim().length > 5;
  if (!hasHorizontalArc) {
    score -= 25;
    notes.push(
      'Define both Energy arc and Structure template to lock horizontal density progression.'
    );
  }

  const combinedBeatNotes = `${plan.beat_style} ${plan.mix_notes} ${plan.energy_arc}`;
  const hasActionVerbs = ACTION_VERBS_REGEX.test(combinedBeatNotes);
  if (!hasActionVerbs) {
    score -= 20;
    notes.push(
      'Instruments-WITH-verbs rule: describe what instruments DO (e.g. "sub bass anchors bar 1, dry snare cracks").'
    );
  }

  const [minBpm, maxBpm] = profile.defaultBpmRange;
  const bpmInArtistRange =
    plan.bpm !== null && plan.bpm >= minBpm && plan.bpm <= maxBpm;
  if (plan.bpm === null) {
    score -= 15;
    notes.push(
      `Set BPM (recommended ${minBpm}–${maxBpm} BPM for ${profile.displayName}).`
    );
  } else if (!bpmInArtistRange) {
    score -= 10;
    notes.push(
      `BPM ${plan.bpm} sits outside ${profile.displayName}'s typical ${minBpm}–${maxBpm} BPM zone — double-check half-time/double-time feel.`
    );
  }

  const hasKey = plan.key.trim().length >= 2;
  if (!hasKey) {
    score -= 10;
    notes.push(
      `Add a Key/Mode (e.g. ${profile.preferredKeys.slice(0, 2).join(', ')}).`
    );
  }

  if (notes.length === 0) {
    notes.push('Arrangement physics verified: clear arc, kinetic instrument verbs, BPM & key aligned.');
  }

  return {
    hasHorizontalArc,
    hasActionVerbs,
    bpmInArtistRange,
    hasKey,
    notes,
    score: Math.max(0, Math.min(100, score)),
  };
}
