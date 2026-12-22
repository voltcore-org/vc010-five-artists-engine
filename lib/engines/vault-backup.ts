import {
  blankPlan,
  clampScore,
  computeArtistWeightedAvg,
  isArtistId,
  isDraftStatus,
  isReleaseReadiness,
  parseIntClamped,
  type ArtistId,
  type DraftStatus,
  type ReleaseReadiness,
  type SongPlan,
  type SunoModelId,
} from './artist-dna';

export const STORAGE_KEY = 'vc010_five_artists_v1';
export const CHAT_STORAGE_PREFIX = 'vc010_chat_v1_';
export const BACKUP_SCHEMA = 'VC-010_FIVE_ARTISTS';
export const BACKUP_SCHEMA_VERSION = 1;
export const MAX_BACKUP_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_VAULT_RECORDS = 500;
export const MAX_TEXT_FIELD_LEN = 12000;
export const MAX_CHAT_MESSAGES = 80;

export interface BackupPackage {
  readonly schema: typeof BACKUP_SCHEMA;
  readonly schema_version: typeof BACKUP_SCHEMA_VERSION;
  readonly exported_at: string;
  readonly counts: { readonly vault: number };
  readonly vault: readonly SongPlan[];
  readonly current_plan: SongPlan;
}

export interface StudioStorageState {
  readonly mode: 'NORMAL' | 'DEGRADED';
  readonly vault: SongPlan[];
  readonly currentPlan: SongPlan;
  readonly lastExportedAt: string | null;
}

export type EnginePromptMode =
  | 'Full Song'
  | 'Concept'
  | 'Lyrics'
  | 'Style/Beat'
  | 'Vocal'
  | 'Revise';

export interface ChatMessage {
  readonly id: string;
  readonly role: 'user' | 'engine';
  readonly engineMode: EnginePromptMode;
  readonly content: string;
  readonly createdAt: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeString(value: unknown, maxLen = MAX_TEXT_FIELD_LEN): string {
  if (typeof value !== 'string') return '';
  return value.length > maxLen ? value.slice(0, maxLen) : value;
}

function safeIso(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : fallback;
}

function safeSunoModel(value: unknown): SunoModelId {
  if (value === 'v6-wild' || value === 'v6-mini' || value === 'v6') return value;
  return 'v6';
}

export function generateSafeId(prefix: string): string {
  try {
    if (
      typeof globalThis.crypto !== 'undefined' &&
      typeof globalThis.crypto.randomUUID === 'function'
    ) {
      return `${prefix}_${globalThis.crypto.randomUUID()}`;
    }
  } catch {
    // Fall back below if randomUUID is blocked in an older WebView.
  }
  const bytes = new Uint8Array(8);
  try {
    if (
      typeof globalThis.crypto !== 'undefined' &&
      typeof globalThis.crypto.getRandomValues === 'function'
    ) {
      globalThis.crypto.getRandomValues(bytes);
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      return `${prefix}_${Date.now().toString(36)}_${hex}`;
    }
  } catch {
    // Final deterministic fallback without Math.random.
  }
  return `${prefix}_${Date.now().toString(36)}_fallback`;
}

export function sanitizePlanRecord(raw: unknown): SongPlan {
  const obj = isPlainObject(raw) ? raw : {};
  const artistId: ArtistId = isArtistId(obj.artist_id)
    ? obj.artist_id
    : 'backroad_voltage';
  const status: DraftStatus = isDraftStatus(obj.status) ? obj.status : 'idea';
  const readiness: ReleaseReadiness = isReleaseReadiness(obj.release_readiness)
    ? obj.release_readiness
    : 'not ready';

  const now = new Date().toISOString();
  const base = blankPlan(artistId);

  const plan: SongPlan = {
    ...base,
    id:
      typeof obj.id === 'string' && obj.id.trim().length > 0
        ? obj.id.trim().slice(0, 128)
        : null,
    artist_id: artistId,
    song_title: safeString(obj.song_title, 200),
    genre: safeString(obj.genre, 400),
    mood: safeString(obj.mood, 400),
    theme: safeString(obj.theme, 1000),
    target_listener: safeString(obj.target_listener, 600),
    reference_vibe_notes: safeString(obj.reference_vibe_notes, 4000),
    originality_warning_notes: safeString(obj.originality_warning_notes, 4000),
    bpm: parseIntClamped(obj.bpm, 0, 400),
    key: safeString(obj.key, 80),
    vocal_style: safeString(obj.vocal_style, 600),
    beat_style: safeString(obj.beat_style, 1000),
    energy_arc: safeString(obj.energy_arc, 2000),
    emotional_arc: safeString(obj.emotional_arc, 2000),
    structure_template: safeString(obj.structure_template, 400),
    section_intro: safeString(obj.section_intro),
    section_verse1: safeString(obj.section_verse1),
    section_prehook: safeString(obj.section_prehook),
    section_hook: safeString(obj.section_hook),
    section_verse2: safeString(obj.section_verse2),
    section_bridge: safeString(obj.section_bridge),
    section_outro: safeString(obj.section_outro),
    section_adlibs: safeString(obj.section_adlibs),
    hook_strength: clampScore(obj.hook_strength),
    chorus_clarity: clampScore(obj.chorus_clarity),
    verse_focus: clampScore(obj.verse_focus),
    title_payoff: clampScore(obj.title_payoff),
    melody_space: clampScore(obj.melody_space),
    rhythm_pocket: clampScore(obj.rhythm_pocket),
    contrast: clampScore(obj.contrast),
    replay_value: clampScore(obj.replay_value),
    mix_notes: safeString(obj.mix_notes, 4000),
    release_readiness: readiness,
    status,
    checklist_avg_score: 50,
    created_at: obj.created_at !== undefined ? safeIso(obj.created_at, now) : undefined,
    updated_at: obj.updated_at !== undefined ? safeIso(obj.updated_at, now) : undefined,
    suno_style: safeString(obj.suno_style, 2000),
    suno_exclude: safeString(obj.suno_exclude, 2000),
    suno_model: safeSunoModel(obj.suno_model),
    suno_variety: parseIntClamped(obj.suno_variety, 0, 100) ?? 0,
  };

  plan.checklist_avg_score = computeArtistWeightedAvg(plan);
  return plan;
}

export type BackupParseResult =
  | {
      readonly ok: true;
      readonly vault: SongPlan[];
      readonly currentPlan: SongPlan | null;
      readonly skippedCount: number;
    }
  | {
      readonly ok: false;
      readonly error: string;
    };

export function parseBackupJson(
  rawJson: string,
  byteLength?: number
): BackupParseResult {
  const actualBytes =
    typeof byteLength === 'number'
      ? byteLength
      : new TextEncoder().encode(rawJson).byteLength;

  if (actualBytes > MAX_BACKUP_FILE_BYTES) {
    return {
      ok: false,
      error: `Backup file exceeds ${MAX_BACKUP_FILE_BYTES / (1024 * 1024)} MB safety limit.`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Import failed: file is not valid JSON.' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Import failed: root JSON value must be an object.' };
  }
  if (parsed.schema !== BACKUP_SCHEMA || parsed.schema_version !== BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      error: 'Import failed: unrecognized backup schema (expected VC-010_FIVE_ARTISTS v1).',
    };
  }
  if (!Array.isArray(parsed.vault)) {
    return { ok: false, error: 'Import failed: missing vault array.' };
  }
  if (parsed.vault.length > MAX_VAULT_RECORDS) {
    return {
      ok: false,
      error: `Import failed: vault contains ${parsed.vault.length} records (safety cap is ${MAX_VAULT_RECORDS}).`,
    };
  }

  const sanitizedVault: SongPlan[] = [];
  let skippedCount = 0;

  for (const entry of parsed.vault) {
    if (!isPlainObject(entry)) {
      skippedCount += 1;
      continue;
    }
    sanitizedVault.push(sanitizePlanRecord(entry));
  }

  const currentPlan = isPlainObject(parsed.current_plan)
    ? sanitizePlanRecord(parsed.current_plan)
    : null;

  return {
    ok: true,
    vault: sanitizedVault,
    currentPlan,
    skippedCount,
  };
}

export function mergeVaultRecords(
  existingVault: readonly SongPlan[],
  incomingVault: readonly SongPlan[]
): { vault: SongPlan[]; addedCount: number; droppedForCap: number } {
  const now = new Date().toISOString();
  const remainingSlots = Math.max(0, MAX_VAULT_RECORDS - existingVault.length);
  const slice = incomingVault.slice(0, remainingSlots);
  const droppedForCap = incomingVault.length - slice.length;

  const cloned = slice.map((item) => {
    const clean = sanitizePlanRecord(item);
    return {
      ...clean,
      id: generateSafeId('song'),
      created_at: clean.created_at ?? now,
      updated_at: now,
    };
  });

  return {
    vault: [...existingVault, ...cloned],
    addedCount: cloned.length,
    droppedForCap,
  };
}

export function replaceVaultRecords(
  incomingVault: readonly SongPlan[]
): SongPlan[] {
  const now = new Date().toISOString();
  const seenIds = new Set<string>();
  return incomingVault.slice(0, MAX_VAULT_RECORDS).map((item) => {
    const clean = sanitizePlanRecord(item);
    let nextId = clean.id;
    if (!nextId || seenIds.has(nextId)) {
      nextId = generateSafeId('song');
    }
    seenIds.add(nextId);
    return {
      ...clean,
      id: nextId,
      created_at: clean.created_at ?? now,
      updated_at: clean.updated_at ?? now,
    };
  });
}

export function buildBackupPackage(
  vault: readonly SongPlan[],
  currentPlan: SongPlan
): BackupPackage {
  return {
    schema: BACKUP_SCHEMA,
    schema_version: BACKUP_SCHEMA_VERSION,
    exported_at: new Date().toISOString(),
    counts: { vault: vault.length },
    vault: vault.map((v) => sanitizePlanRecord(v)),
    current_plan: sanitizePlanRecord(currentPlan),
  };
}

export function buildVaultSummaryText(
  vault: readonly SongPlan[],
  currentPlan: SongPlan
): string {
  const lines: string[] = [
    `VC-010 FIVE ARTISTS SONG PLAN SUMMARY — ${new Date().toLocaleString()}`,
    'Artists: BackRoad Voltage · Vail Cipher · Funkastatic · DJ Faultline · Aisle Nine',
    '',
    `CURRENTLY WORKING ON: ${currentPlan.song_title || '(untitled)'} [${currentPlan.artist_id}]`,
    '',
    `SAVED DRAFTS (${vault.length})`,
  ];

  const sorted = [...vault].sort(
    (a, b) => Date.parse(b.updated_at ?? '') - Date.parse(a.updated_at ?? '')
  );
  for (const r of sorted) {
    lines.push(
      `- [${r.artist_id} · ${r.status} · avg ${r.checklist_avg_score}] ${r.song_title || '(untitled)'}`
    );
  }
  return lines.join('\n');
}

export function loadStudioStorage(): StudioStorageState {
  if (typeof window === 'undefined') {
    return {
      mode: 'NORMAL',
      vault: [],
      currentPlan: blankPlan('backroad_voltage'),
      lastExportedAt: null,
    };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        mode: 'NORMAL',
        vault: [],
        currentPlan: blankPlan('backroad_voltage'),
        lastExportedAt: null,
      };
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) {
      return {
        mode: 'NORMAL',
        vault: [],
        currentPlan: blankPlan('backroad_voltage'),
        lastExportedAt: null,
      };
    }
    const rawVault = Array.isArray(parsed.vault) ? parsed.vault : [];
    const vault = rawVault
      .filter(isPlainObject)
      .slice(0, MAX_VAULT_RECORDS)
      .map((entry) => sanitizePlanRecord(entry));
    const currentPlan = isPlainObject(parsed.scratch)
      ? sanitizePlanRecord(parsed.scratch)
      : blankPlan('backroad_voltage');
    const lastExportedAt =
      typeof parsed.lastExportedAt === 'string' ? parsed.lastExportedAt : null;
    return {
      mode: 'NORMAL',
      vault,
      currentPlan,
      lastExportedAt,
    };
  } catch {
    return {
      mode: 'DEGRADED',
      vault: [],
      currentPlan: blankPlan('backroad_voltage'),
      lastExportedAt: null,
    };
  }
}

export function saveStudioStorage(state: {
  vault: readonly SongPlan[];
  currentPlan: SongPlan;
  lastExportedAt: string | null;
}): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        vault: state.vault,
        scratch: state.currentPlan,
        lastExportedAt: state.lastExportedAt,
      })
    );
    return true;
  } catch {
    return false;
  }
}

export function loadArtistChat(artistId: ArtistId): ChatMessage[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${CHAT_STORAGE_PREFIX}${artistId}`);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validModes: readonly EnginePromptMode[] = [
      'Full Song',
      'Concept',
      'Lyrics',
      'Style/Beat',
      'Vocal',
      'Revise',
    ];
    return parsed
      .filter(isPlainObject)
      .slice(-MAX_CHAT_MESSAGES)
      .map((m) => ({
        id: typeof m.id === 'string' ? m.id : generateSafeId('msg'),
        role: m.role === 'engine' ? 'engine' : 'user',
        engineMode: validModes.includes(m.engineMode as EnginePromptMode)
          ? (m.engineMode as EnginePromptMode)
          : 'Full Song',
        content: safeString(m.content, 8000),
        createdAt: safeIso(m.createdAt, new Date().toISOString()),
      }));
  } catch {
    return [];
  }
}

export function saveArtistChat(
  artistId: ArtistId,
  messages: readonly ChatMessage[]
): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(
      `${CHAT_STORAGE_PREFIX}${artistId}`,
      JSON.stringify(messages.slice(-MAX_CHAT_MESSAGES))
    );
    return true;
  } catch {
    return false;
  }
}
