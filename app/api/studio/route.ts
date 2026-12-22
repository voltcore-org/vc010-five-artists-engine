import { NextRequest, NextResponse } from 'next/server';
import {
  STUDIO_API_LIMITS,
  checkRateLimit,
  isAllowedOrigin,
  resolveStudioProvider,
  validateStudioRequest,
} from '@/lib/server/studio-config';
import {
  buildStudioSystemPrompt,
  buildStudioUserInput,
} from '@/lib/server/studio-prompt';
import {
  callStudioProvider,
  sanitizeStudioAiOutput,
} from '@/lib/server/studio-providers';

function getClientKey(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const firstIp = forwarded.split(',')[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  return realIp || 'local-client';
}

export async function POST(req: NextRequest) {
  // 1. Strict Origin / Host CSRF check
  const originOk = isAllowedOrigin({
    origin: req.headers.get('origin'),
    host: req.headers.get('host'),
    forwardedHost: req.headers.get('x-forwarded-host'),
  });
  if (!originOk) {
    return NextResponse.json(
      { error: 'Cross-origin request rejected.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // 2. Body size cap (64 KB)
  const declaredLen = req.headers.get('content-length');
  if (declaredLen !== null) {
    const parsedLen = Number(declaredLen);
    if (Number.isFinite(parsedLen) && parsedLen > STUDIO_API_LIMITS.MAX_BODY_BYTES) {
      return NextResponse.json(
        { error: 'Request payload exceeds 64 KB limit.' },
        { status: 413, headers: { 'Cache-Control': 'no-store' } }
      );
    }
  }

  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json(
      { error: 'Unable to read request body.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const byteLen = new TextEncoder().encode(rawBody).byteLength;
  if (byteLen > STUDIO_API_LIMITS.MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: 'Request payload exceeds 64 KB limit.' },
      { status: 413, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // 3. Parse JSON safely
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // 4. Strict request validation (unknown narrowing)
  const validated = validateStudioRequest(parsedJson);
  if (!validated.ok) {
    return NextResponse.json(
      { error: validated.error },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // 5. Fail closed when no server LLM provider key is configured
  const providerConfig = resolveStudioProvider(process.env);
  if (!providerConfig.configured || providerConfig.provider === 'none' || !providerConfig.model) {
    return NextResponse.json(
      { error: 'No server LLM provider configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // 6. Best-effort per-IP sliding-window rate limit (20 req/min)
  const rate = checkRateLimit(getClientKey(req));
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded. Try again shortly.' },
      {
        status: 429,
        headers: {
          'Cache-Control': 'no-store',
          'Retry-After': String(rate.retryAfterSec),
        },
      }
    );
  }

  // 7. Build dynamic server-side system prompt & untrusted input wrapper
  const { artist_id, mode, messages, draft } = validated.data;
  const systemInstruction = buildStudioSystemPrompt(artist_id, mode);
  const userInput = buildStudioUserInput(messages, draft, mode);

  // 8. Execute upstream LLM call with 45s AbortController timeout
  const upstream = await callStudioProvider({
    config: providerConfig,
    systemInstruction,
    userInput,
  });

  if (!upstream.ok) {
    return NextResponse.json(
      { error: upstream.error },
      { status: upstream.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // 9. Sanitize JSON output through Suno v6 compiler + Stress Critic server-side
  const sanitized = sanitizeStudioAiOutput({
    rawJsonText: upstream.text,
    artistId: artist_id,
    baseDraft: draft,
  });

  if (!sanitized.ok) {
    return NextResponse.json(
      { error: sanitized.error },
      { status: 502, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      provider: providerConfig.provider,
      model: providerConfig.model,
      artist_id,
      song: sanitized.song,
      suno_validation: sanitized.suno_validation,
      critic: sanitized.critic,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
