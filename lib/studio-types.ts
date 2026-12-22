export type ClientStudioStatus = {
  readonly loaded: boolean;
  readonly configured: boolean;
  readonly provider: 'gemini' | 'openrouter' | 'anthropic' | 'none';
  readonly model: string | null;
  readonly reason?: string;
};

export interface ClientSongCardData {
  readonly reply: string;
  readonly title: string;
  readonly concept: string;
  readonly north_star: string;
  readonly genre_bpm_key: string;
  readonly style_prompt: string;
  readonly exclude_styles: string;
  readonly lyrics: string;
  readonly chorus_variants: readonly string[];
  readonly arrangement_notes: string;
  readonly vocal_notes: string;
  readonly production_line: string;
  readonly model_suggestion: 'v6' | 'v6-wild' | 'v6-mini';
  readonly self_critique: string;
  readonly moved_negations: readonly string[];
}

export interface ClientSunoValidation {
  readonly valid: boolean;
  readonly styleChars: number;
  readonly excludeChars: number;
  readonly lyricsChars: number;
  readonly lyricsLineCount: number;
  readonly issues: ReadonlyArray<{
    readonly field: string;
    readonly severity: 'error' | 'warn' | 'info';
    readonly code: string;
    readonly message: string;
  }>;
  readonly rightsBlocked: boolean;
}

export interface ClientCriticSummary {
  readonly weightedAvg: number;
  readonly readinessVerdict: 'needs work' | 'tighten & revise' | 'studio ready';
  readonly findings: ReadonlyArray<{
    readonly category: string;
    readonly severity: 'high' | 'med' | 'low';
    readonly message: string;
    readonly fix: string;
  }>;
}

export interface ClientAiGenerationBundle {
  readonly messageId: string;
  readonly artist_id: import('./engines/artist-dna').ArtistId;
  readonly provider: 'gemini' | 'openrouter' | 'anthropic';
  readonly model: string;
  readonly song: ClientSongCardData;
  readonly suno_validation: ClientSunoValidation;
  readonly critic: ClientCriticSummary;
}

export function engineModeToApiMode(
  mode: import('./engines/vault-backup').EnginePromptMode
): 'full_song' | 'concept' | 'lyrics' | 'style_beat' | 'vocal' | 'revise' {
  switch (mode) {
    case 'Concept':
      return 'concept';
    case 'Lyrics':
      return 'lyrics';
    case 'Style/Beat':
      return 'style_beat';
    case 'Vocal':
      return 'vocal';
    case 'Revise':
      return 'revise';
    case 'Full Song':
    default:
      return 'full_song';
  }
}

export function isPlainObjectValue(
  value: unknown
): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseBpmFromText(summary: string): number | null {
  const m = summary.match(/\b(\d{2,3})\s*bpm\b/i);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) && n >= 0 && n <= 400 ? n : null;
}

export function parseKeyFromText(summary: string): string {
  const m = summary.match(
    /\b([A-G](?:#|b)?\s+(?:major|minor|dorian|phrygian|mixolydian|aeolian|lydian))\b/i
  );
  return m ? m[1].trim() : '';
}

export function parseGenreFromText(summary: string): string {
  return (summary.split(/[·|]/)[0] ?? '').trim().slice(0, 160);
}
