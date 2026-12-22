import {
  blankPlan,
  getActiveArtistProfile,
  type ArtistId,
  type SongPlan,
  type SunoModelId,
} from '../engines/artist-dna';
import {
  moveNegationsToExclude,
  validateSunoV6Spec,
  type SunoV6ValidationResult,
} from '../engines/suno-v6-compiler';
import {
  runStressCritic,
  type StressCriticReport,
} from '../engines/stress-critic';
import {
  STUDIO_API_LIMITS,
  type ResolvedProviderConfig,
} from './studio-config';

export interface StructuredSongPayload {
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
  readonly model_suggestion: SunoModelId;
  readonly self_critique: string;
  readonly moved_negations: readonly string[];
}

export interface StudioApiSuccessResponse {
  readonly ok: true;
  readonly provider: 'gemini' | 'openrouter' | 'anthropic';
  readonly model: string;
  readonly artist_id: ArtistId;
  readonly song: StructuredSongPayload;
  readonly suno_validation: SunoV6ValidationResult;
  readonly critic: StressCriticReport;
}

export const STUDIO_OUTPUT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    title: { type: 'string' },
    concept: { type: 'string' },
    north_star: { type: 'string' },
    genre_bpm_key: { type: 'string' },
    style_prompt: { type: 'string' },
    exclude_styles: { type: 'string' },
    lyrics: { type: 'string' },
    chorus_variants: {
      type: 'array',
      items: { type: 'string' },
    },
    arrangement_notes: { type: 'string' },
    vocal_notes: { type: 'string' },
    production_line: { type: 'string' },
    model_suggestion: { type: 'string' },
    self_critique: { type: 'string' },
  },
  required: [
    'reply',
    'title',
    'concept',
    'north_star',
    'genre_bpm_key',
    'style_prompt',
    'exclude_styles',
    'lyrics',
    'chorus_variants',
    'arrangement_notes',
    'vocal_notes',
    'production_line',
    'model_suggestion',
    'self_critique',
  ],
} as const;

/**
 * Builds the Gemini Interactions API REST payload.
 * Explicitly omits forbidden legacy parameters on gemini-helium:
 * no temperature, no top_p, no top_k, no cached_content, no thinking_budget.
 */
export function buildGeminiHeliumPayload(args: {
  model: string;
  systemInstruction: string;
  userInput: string;
}): Record<string, unknown> {
  return {
    model: args.model,
    system_instruction: args.systemInstruction,
    input: args.userInput,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: STUDIO_OUTPUT_JSON_SCHEMA,
    },
  };
}

export function buildOpenRouterPayload(args: {
  model: string;
  systemInstruction: string;
  userInput: string;
}): Record<string, unknown> {
  return {
    model: args.model,
    messages: [
      { role: 'system', content: args.systemInstruction },
      { role: 'user', content: args.userInput },
    ],
    response_format: { type: 'json_object' },
  };
}

export function buildAnthropicPayload(args: {
  model: string;
  systemInstruction: string;
  userInput: string;
}): Record<string, unknown> {
  return {
    model: args.model,
    max_tokens: 4096,
    system: args.systemInstruction,
    messages: [{ role: 'user', content: args.userInput }],
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asStr(value: unknown, maxLen = 8000): string {
  if (typeof value !== 'string') return '';
  return value.length > maxLen ? value.slice(0, maxLen) : value;
}

function asModel(value: unknown): SunoModelId {
  if (value === 'v6-wild' || value === 'v6-mini' || value === 'v6') return value;
  return 'v6';
}

function parseBpmFromSummary(summary: string): number | null {
  const match = summary.match(/\b(\d{2,3})\s*bpm\b/i);
  if (!match) return null;
  const n = parseInt(match[1], 10);
  return Number.isFinite(n) && n >= 0 && n <= 400 ? n : null;
}

function parseKeyFromSummary(summary: string): string {
  const match = summary.match(/\b([A-G](?:#|b)?\s+(?:major|minor|dorian|phrygian|mixolydian|aeolian|lydian))\b/i);
  return match ? match[1].trim() : '';
}

function parseGenreFromSummary(summary: string): string {
  const first = summary.split(/[·|]/)[0]?.trim() ?? '';
  return first.slice(0, 160);
}

function extractJsonText(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  return trimmed;
}

function extractGeminiOutputText(data: unknown): string | null {
  if (!isPlainObject(data)) return null;
  if (typeof data.output_text === 'string' && data.output_text.trim().length > 0) {
    return data.output_text;
  }
  if (Array.isArray(data.steps)) {
    const parts: string[] = [];
    for (const step of data.steps) {
      if (!isPlainObject(step) || step.type !== 'model_output') continue;
      if (Array.isArray(step.content)) {
        for (const block of step.content) {
          if (isPlainObject(block) && block.type === 'text' && typeof block.text === 'string') {
            parts.push(block.text);
          }
        }
      }
    }
    if (parts.length > 0) return parts.join('');
  }
  return null;
}

function extractOpenRouterOutputText(data: unknown): string | null {
  if (!isPlainObject(data) || !Array.isArray(data.choices)) return null;
  const first = data.choices[0];
  if (!isPlainObject(first) || !isPlainObject(first.message)) return null;
  return typeof first.message.content === 'string' ? first.message.content : null;
}

function extractAnthropicOutputText(data: unknown): string | null {
  if (!isPlainObject(data) || !Array.isArray(data.content)) return null;
  const texts: string[] = [];
  for (const block of data.content) {
    if (isPlainObject(block) && block.type === 'text' && typeof block.text === 'string') {
      texts.push(block.text);
    }
  }
  return texts.length > 0 ? texts.join('') : null;
}

export function sanitizeStudioAiOutput(args: {
  rawJsonText: string;
  artistId: ArtistId;
  baseDraft: SongPlan | null;
}): {
  ok: true;
  song: StructuredSongPayload;
  suno_validation: SunoV6ValidationResult;
  critic: StressCriticReport;
} | {
  ok: false;
  error: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonText(args.rawJsonText));
  } catch {
    return {
      ok: false,
      error: 'Upstream model returned non-JSON output.',
    };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Upstream model JSON root must be an object.' };
  }

  const profile = getActiveArtistProfile(args.artistId);
  const rawStyle = asStr(parsed.style_prompt, 2000);
  const rawExclude = asStr(parsed.exclude_styles, 2000);
  const moved = moveNegationsToExclude(rawStyle, rawExclude);

  const chorusVariants = Array.isArray(parsed.chorus_variants)
    ? parsed.chorus_variants
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .slice(0, 3)
        .map((s) => s.trim().slice(0, 1500))
    : [];

  const song: StructuredSongPayload = {
    reply: asStr(parsed.reply, 3000) || `Compiled original output for ${profile.displayName}.`,
    title: asStr(parsed.title, 200),
    concept: asStr(parsed.concept, 1500),
    north_star: asStr(parsed.north_star, 1000),
    genre_bpm_key: asStr(parsed.genre_bpm_key, 300),
    style_prompt: moved.style,
    exclude_styles: moved.exclude,
    lyrics: asStr(parsed.lyrics, 7000),
    chorus_variants: chorusVariants,
    arrangement_notes: asStr(parsed.arrangement_notes, 2000),
    vocal_notes: asStr(parsed.vocal_notes, 1500),
    production_line: asStr(parsed.production_line, 500),
    model_suggestion: asModel(parsed.model_suggestion),
    self_critique: asStr(parsed.self_critique, 1500),
    moved_negations: moved.moved,
  };

  const suno_validation = validateSunoV6Spec({
    title: song.title || 'Untitled',
    style: song.style_prompt,
    exclude: song.exclude_styles,
    lyrics: song.lyrics,
    model: song.model_suggestion,
    variety: 0,
  });

  const auditPlan: SongPlan = {
    ...(args.baseDraft ?? blankPlan(args.artistId)),
    artist_id: args.artistId,
    song_title: song.title || args.baseDraft?.song_title || '',
    genre: parseGenreFromSummary(song.genre_bpm_key) || args.baseDraft?.genre || '',
    bpm: parseBpmFromSummary(song.genre_bpm_key) ?? args.baseDraft?.bpm ?? null,
    key: parseKeyFromSummary(song.genre_bpm_key) || args.baseDraft?.key || '',
    theme: song.north_star || song.concept || args.baseDraft?.theme || '',
    vocal_style: song.vocal_notes || args.baseDraft?.vocal_style || '',
    beat_style: song.arrangement_notes || args.baseDraft?.beat_style || '',
    mix_notes: song.production_line || args.baseDraft?.mix_notes || '',
    section_hook: chorusVariants[0] ?? args.baseDraft?.section_hook ?? '',
    section_verse1: song.lyrics || args.baseDraft?.section_verse1 || '',
    suno_style: song.style_prompt,
    suno_exclude: song.exclude_styles,
    suno_model: song.model_suggestion,
    suno_variety: 0,
  };

  const critic = runStressCritic(auditPlan);

  return { ok: true, song, suno_validation, critic };
}

export async function callStudioProvider(args: {
  config: ResolvedProviderConfig;
  systemInstruction: string;
  userInput: string;
}): Promise<
  | { ok: true; text: string }
  | { ok: false; status: 502 | 504; error: string }
> {
  if (!args.config.configured || !args.config.apiKey || !args.config.model || args.config.provider === 'none') {
    return { ok: false, status: 502, error: 'Provider not configured.' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    STUDIO_API_LIMITS.UPSTREAM_TIMEOUT_MS
  );

  try {
    let response: Response;

    if (args.config.provider === 'gemini') {
      const payload = buildGeminiHeliumPayload({
        model: args.config.model,
        systemInstruction: args.systemInstruction,
        userInput: args.userInput,
      });
      response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': args.config.apiKey,
          'User-Agent': 'aistudio-build',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } else if (args.config.provider === 'openrouter') {
      const payload = buildOpenRouterPayload({
        model: args.config.model,
        systemInstruction: args.systemInstruction,
        userInput: args.userInput,
      });
      response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${args.config.apiKey}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } else {
      const payload = buildAnthropicPayload({
        model: args.config.model,
        systemInstruction: args.systemInstruction,
        userInput: args.userInput,
      });
      response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': args.config.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    }

    if (!response.ok) {
      return {
        ok: false,
        status: 502,
        error: `Upstream ${args.config.provider} request failed (HTTP ${response.status}).`,
      };
    }

    const data: unknown = await response.json();
    const text =
      args.config.provider === 'gemini'
        ? extractGeminiOutputText(data)
        : args.config.provider === 'openrouter'
          ? extractOpenRouterOutputText(data)
          : extractAnthropicOutputText(data);

    if (!text) {
      return {
        ok: false,
        status: 502,
        error: `Upstream ${args.config.provider} returned an empty response.`,
      };
    }

    return { ok: true, text };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        ok: false,
        status: 504,
        error: 'Upstream AI request timed out after 45 seconds.',
      };
    }
    return {
      ok: false,
      status: 502,
      error: `Unable to reach upstream ${args.config.provider} provider.`,
    };
  } finally {
    clearTimeout(timeout);
  }
}
