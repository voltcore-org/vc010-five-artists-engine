import { isArtistId, type ArtistId } from '../engines/artist-dna';
import { sanitizePlanRecord } from '../engines/vault-backup';
import type { SongPlan } from '../engines/artist-dna';

export type StudioProviderId = 'gemini' | 'openrouter' | 'anthropic';

export type StudioApiMode =
  | 'full_song'
  | 'concept'
  | 'lyrics'
  | 'style_beat'
  | 'vocal'
  | 'revise';

export const STUDIO_API_MODES: readonly StudioApiMode[] = [
  'full_song',
  'concept',
  'lyrics',
  'style_beat',
  'vocal',
  'revise',
] as const;

export const STUDIO_API_LIMITS = {
  MAX_BODY_BYTES: 64 * 1024, // 64 KB
  MAX_MESSAGES: 20,
  MAX_MESSAGE_CHARS: 4000,
  MAX_DRAFT_JSON_CHARS: 24000,
  RATE_LIMIT_MAX_REQ: 20,
  RATE_LIMIT_WINDOW_MS: 60_000,
  UPSTREAM_TIMEOUT_MS: 45_000,
} as const;

export interface StudioStatusPayload {
  readonly configured: boolean;
  readonly provider: StudioProviderId | 'none';
  readonly model: string | null;
  readonly reason?: string;
}

export interface ResolvedProviderConfig {
  readonly configured: boolean;
  readonly provider: StudioProviderId | 'none';
  readonly model: string | null;
  readonly apiKey: string | null;
  readonly reason?: string;
}

export interface StudioChatTurn {
  readonly role: 'user' | 'assistant';
  readonly content: string;
}

export interface ValidatedStudioRequest {
  readonly artist_id: ArtistId;
  readonly mode: StudioApiMode;
  readonly messages: readonly StudioChatTurn[];
  readonly draft: SongPlan | null;
}

export function isStudioApiMode(value: unknown): value is StudioApiMode {
  return (
    typeof value === 'string' &&
    (STUDIO_API_MODES as readonly string[]).includes(value)
  );
}

function cleanEnvValue(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function resolveStudioProvider(
  env: Readonly<Record<string, string | undefined>>
): ResolvedProviderConfig {
  const override = cleanEnvValue(env.STUDIO_PROVIDER).toLowerCase();
  const geminiKey = cleanEnvValue(env.GEMINI_API_KEY);
  const openrouterKey = cleanEnvValue(env.OPENROUTER_API_KEY);
  const anthropicKey = cleanEnvValue(env.ANTHROPIC_API_KEY);

  const geminiModel = cleanEnvValue(env.GEMINI_MODEL) || 'gemini-helium';
  const openrouterModel =
    cleanEnvValue(env.OPENROUTER_MODEL) || 'anthropic/claude-sonnet-4.5';
  const anthropicModel =
    cleanEnvValue(env.ANTHROPIC_MODEL) || 'claude-sonnet-4-5';

  if (override === 'gemini') {
    if (!geminiKey) {
      return {
        configured: false,
        provider: 'none',
        model: null,
        apiKey: null,
        reason: 'STUDIO_PROVIDER=gemini but GEMINI_API_KEY is unset.',
      };
    }
    return {
      configured: true,
      provider: 'gemini',
      model: geminiModel,
      apiKey: geminiKey,
    };
  }

  if (override === 'openrouter') {
    if (!openrouterKey) {
      return {
        configured: false,
        provider: 'none',
        model: null,
        apiKey: null,
        reason: 'STUDIO_PROVIDER=openrouter but OPENROUTER_API_KEY is unset.',
      };
    }
    return {
      configured: true,
      provider: 'openrouter',
      model: openrouterModel,
      apiKey: openrouterKey,
    };
  }

  if (override === 'anthropic') {
    if (!anthropicKey) {
      return {
        configured: false,
        provider: 'none',
        model: null,
        apiKey: null,
        reason: 'STUDIO_PROVIDER=anthropic but ANTHROPIC_API_KEY is unset.',
      };
    }
    return {
      configured: true,
      provider: 'anthropic',
      model: anthropicModel,
      apiKey: anthropicKey,
    };
  }

  if (geminiKey) {
    return {
      configured: true,
      provider: 'gemini',
      model: geminiModel,
      apiKey: geminiKey,
    };
  }
  if (openrouterKey) {
    return {
      configured: true,
      provider: 'openrouter',
      model: openrouterModel,
      apiKey: openrouterKey,
    };
  }
  if (anthropicKey) {
    return {
      configured: true,
      provider: 'anthropic',
      model: anthropicModel,
      apiKey: anthropicKey,
    };
  }

  return {
    configured: false,
    provider: 'none',
    model: null,
    apiKey: null,
    reason: 'No server LLM provider key configured.',
  };
}

export function toPublicStatusPayload(
  resolved: ResolvedProviderConfig
): StudioStatusPayload {
  const payload: StudioStatusPayload = {
    configured: resolved.configured,
    provider: resolved.provider,
    model: resolved.model,
    ...(resolved.reason ? { reason: resolved.reason } : {}),
  };
  return payload;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Strict Origin / Host CSRF check for mutating requests.
 * Allows same-origin requests, localhost/127.0.0.1, and AI Studio preview hosts.
 */
export function isAllowedOrigin(headers: {
  origin: string | null;
  host: string | null;
  forwardedHost: string | null;
}): boolean {
  const rawOrigin = headers.origin?.trim() ?? '';
  if (!rawOrigin) {
    // Allow non-browser / same-origin CLI or server callers without an Origin header
    // only when a valid Host is present.
    return Boolean(headers.host || headers.forwardedHost);
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(rawOrigin);
  } catch {
    return false;
  }

  if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
    return false;
  }

  const originHost = parsedOrigin.host.toLowerCase();
  const originHostname = parsedOrigin.hostname.toLowerCase();
  const requestHost = (headers.forwardedHost ?? headers.host ?? '')
    .split(',')[0]
    .trim()
    .toLowerCase();

  if (requestHost && originHost === requestHost) {
    return true;
  }

  if (originHostname === 'localhost' || originHostname === '127.0.0.1') {
    return requestHost.startsWith('localhost') || requestHost.startsWith('127.0.0.1');
  }

  if (
    originHostname === 'aistudio.google.com' ||
    originHostname.endsWith('.run.app') ||
    originHostname.endsWith('.googleusercontent.com')
  ) {
    return Boolean(
      requestHost === originHost ||
        requestHost.endsWith('.run.app') ||
        requestHost.endsWith('.googleusercontent.com') ||
        requestHost.startsWith('127.0.0.1') ||
        requestHost.startsWith('localhost')
    );
  }

  return false;
}

export type RequestValidationResult =
  | { readonly ok: true; readonly data: ValidatedStudioRequest }
  | { readonly ok: false; readonly error: string };

export function validateStudioRequest(raw: unknown): RequestValidationResult {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  if (!isArtistId(raw.artist_id)) {
    return { ok: false, error: 'Invalid or missing artist_id.' };
  }

  if (!isStudioApiMode(raw.mode)) {
    return { ok: false, error: 'Invalid or missing mode.' };
  }

  if (!Array.isArray(raw.messages) || raw.messages.length === 0) {
    return { ok: false, error: 'messages must be a non-empty array.' };
  }

  if (raw.messages.length > STUDIO_API_LIMITS.MAX_MESSAGES) {
    return {
      ok: false,
      error: `messages exceeds max ${STUDIO_API_LIMITS.MAX_MESSAGES} turns.`,
    };
  }

  const normalizedMessages: StudioChatTurn[] = [];
  for (const item of raw.messages) {
    if (!isPlainObject(item)) {
      return { ok: false, error: 'Each message must be an object.' };
    }
    if (item.role !== 'user' && item.role !== 'assistant') {
      return { ok: false, error: 'Message role must be "user" or "assistant".' };
    }
    if (typeof item.content !== 'string') {
      return { ok: false, error: 'Message content must be a string.' };
    }
    const trimmed = item.content.trim();
    if (!trimmed) {
      return { ok: false, error: 'Message content must not be empty.' };
    }
    if (trimmed.length > STUDIO_API_LIMITS.MAX_MESSAGE_CHARS) {
      return {
        ok: false,
        error: `Message content exceeds ${STUDIO_API_LIMITS.MAX_MESSAGE_CHARS} characters.`,
      };
    }
    normalizedMessages.push({ role: item.role, content: trimmed });
  }

  let draft: SongPlan | null = null;
  if (raw.draft !== undefined && raw.draft !== null) {
    if (!isPlainObject(raw.draft)) {
      return { ok: false, error: 'draft must be an object when provided.' };
    }
    const draftSize = JSON.stringify(raw.draft).length;
    if (draftSize > STUDIO_API_LIMITS.MAX_DRAFT_JSON_CHARS) {
      return { ok: false, error: 'draft context exceeds size cap.' };
    }
    const sanitized = sanitizePlanRecord(raw.draft);
    // Enforce active artist lock on incoming draft context
    draft = { ...sanitized, artist_id: raw.artist_id };
  }

  return {
    ok: true,
    data: {
      artist_id: raw.artist_id,
      mode: raw.mode,
      messages: normalizedMessages,
      draft,
    },
  };
}

// Best-effort sliding-window in-memory rate limiter (single-instance).
const rateLimitBuckets = new Map<string, number[]>();

export function checkRateLimit(
  clientKey: string,
  nowMs = Date.now(),
  maxReq: number = STUDIO_API_LIMITS.RATE_LIMIT_MAX_REQ,
  windowMs: number = STUDIO_API_LIMITS.RATE_LIMIT_WINDOW_MS
): { allowed: boolean; retryAfterSec: number } {
  const cutoff = nowMs - windowMs;
  const existing = rateLimitBuckets.get(clientKey) ?? [];
  const fresh = existing.filter((ts) => ts > cutoff);

  if (fresh.length >= maxReq) {
    const oldest = fresh[0] ?? nowMs;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    rateLimitBuckets.set(clientKey, fresh);
    return { allowed: false, retryAfterSec };
  }

  fresh.push(nowMs);
  rateLimitBuckets.set(clientKey, fresh);

  // Light pruning if map grows large
  if (rateLimitBuckets.size > 1000) {
    for (const [k, list] of rateLimitBuckets.entries()) {
      const kept = list.filter((ts) => ts > cutoff);
      if (kept.length === 0) rateLimitBuckets.delete(k);
      else rateLimitBuckets.set(k, kept);
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

export function resetRateLimitForTests(): void {
  rateLimitBuckets.clear();
}
