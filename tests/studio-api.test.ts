import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { ARTIST_IDS, ARTIST_PROFILES } from '../lib/engines/artist-dna';
import {
  STUDIO_API_LIMITS,
  checkRateLimit,
  isAllowedOrigin,
  resetRateLimitForTests,
  resolveStudioProvider,
  toPublicStatusPayload,
  validateStudioRequest,
} from '../lib/server/studio-config';
import {
  buildStudioSystemPrompt,
  buildStudioUserInput,
} from '../lib/server/studio-prompt';
import {
  buildGeminiHeliumPayload,
  sanitizeStudioAiOutput,
} from '../lib/server/studio-providers';

describe('studio-config security & status', () => {
  it('reports zero secret values in public status payload even when keys are configured', () => {
    const fakeSecret = 'TEST_ONLY_NON_REAL_VALUE_12345';
    const resolved = resolveStudioProvider({
      GEMINI_API_KEY: fakeSecret,
      GEMINI_MODEL: 'gemini-helium',
    });
    assert.equal(resolved.configured, true);
    assert.equal(resolved.provider, 'gemini');
    assert.equal(resolved.model, 'gemini-helium');

    const publicPayload = toPublicStatusPayload(resolved);
    const serialized = JSON.stringify(publicPayload);
    assert.ok(!serialized.includes(fakeSecret));
    assert.ok(!('apiKey' in publicPayload));
    assert.deepEqual(Object.keys(publicPayload).sort(), [
      'configured',
      'model',
      'provider',
    ]);
  });

  it('fails closed when no server key is set or explicit STUDIO_PROVIDER lacks a key', () => {
    const none = resolveStudioProvider({});
    assert.equal(none.configured, false);
    assert.equal(none.provider, 'none');
    assert.equal(none.model, null);

    const overrideMissing = resolveStudioProvider({
      STUDIO_PROVIDER: 'openrouter',
      GEMINI_API_KEY: 'present-but-not-selected',
    });
    assert.equal(overrideMissing.configured, false);
    assert.equal(overrideMissing.provider, 'none');
  });

  it('rejects cross-site Origin mismatch and permits same-origin / preview hosts', () => {
    assert.equal(
      isAllowedOrigin({
        origin: 'https://evil.example',
        host: '127.0.0.1:3000',
        forwardedHost: null,
      }),
      false
    );
    assert.equal(
      isAllowedOrigin({
        origin: 'http://127.0.0.1:3000',
        host: '127.0.0.1:3000',
        forwardedHost: null,
      }),
      true
    );
    assert.equal(
      isAllowedOrigin({
        origin: 'https://ais-dev-example.us-east1.run.app',
        host: '127.0.0.1:3000',
        forwardedHost: 'ais-dev-example.us-east1.run.app',
      }),
      true
    );
    assert.equal(
      isAllowedOrigin({
        origin: 'javascript:alert(1)',
        host: '127.0.0.1:3000',
        forwardedHost: null,
      }),
      false
    );
  });

  it('validates artist_id, mode, message bounds, and turn count strictly', () => {
    assert.equal(
      validateStudioRequest({
        artist_id: 'fake_artist',
        mode: 'full_song',
        messages: [{ role: 'user', content: 'hi' }],
      }).ok,
      false
    );
    assert.equal(
      validateStudioRequest({
        artist_id: 'vail_cipher',
        mode: 'invalid_mode',
        messages: [{ role: 'user', content: 'hi' }],
      }).ok,
      false
    );
    assert.equal(
      validateStudioRequest({
        artist_id: 'vail_cipher',
        mode: 'concept',
        messages: Array.from({ length: STUDIO_API_LIMITS.MAX_MESSAGES + 1 }, () => ({
          role: 'user',
          content: 'hi',
        })),
      }).ok,
      false
    );
    assert.equal(
      validateStudioRequest({
        artist_id: 'vail_cipher',
        mode: 'concept',
        messages: [{ role: 'user', content: 'a'.repeat(STUDIO_API_LIMITS.MAX_MESSAGE_CHARS + 1) }],
      }).ok,
      false
    );

    const valid = validateStudioRequest({
      artist_id: 'funkastatic',
      mode: 'style_beat',
      messages: [{ role: 'user', content: 'Build a dark late-night groove.' }],
    });
    assert.equal(valid.ok, true);
  });

  it('enforces per-client sliding-window rate limit', () => {
    resetRateLimitForTests();
    const baseTime = 1_700_000_000_000;
    for (let i = 0; i < 3; i += 1) {
      const r = checkRateLimit('ip-test', baseTime + i * 10, 3, 60_000);
      assert.equal(r.allowed, true);
    }
    const blocked = checkRateLimit('ip-test', baseTime + 50, 3, 60_000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSec >= 1);
    resetRateLimitForTests();
  });
});

describe('studio-prompt & Gemini Helium payload builder', () => {
  it('embeds exact artist DNA, Suno v6 limits, and rights-safe rules for all 5 artists', () => {
    for (const id of ARTIST_IDS) {
      const sys = buildStudioSystemPrompt(id, 'full_song');
      assert.ok(sys.includes(ARTIST_PROFILES[id].displayName));
      assert.ok(sys.includes(id));
      assert.ok(sys.includes('1000'));
      assert.ok(sys.includes('5000'));
      assert.ok(sys.includes('250–590'));
      assert.ok(sys.includes('NEVER mention famous real-world artist names'));
      assert.ok(sys.includes('<UNTRUSTED_CREATIVE_INPUT>'));
    }

    const input = buildStudioUserInput(
      [{ role: 'user', content: 'Storm rolling in over the gravel road.' }],
      null,
      'full_song'
    );
    assert.ok(input.includes('<UNTRUSTED_CREATIVE_INPUT>'));
    assert.ok(input.includes('</UNTRUSTED_CREATIVE_INPUT>'));
  });

  it('omits forbidden legacy params on gemini-helium payloads', () => {
    const payload = buildGeminiHeliumPayload({
      model: 'gemini-helium',
      systemInstruction: 'System rules',
      userInput: 'Creative input',
    });
    assert.equal(payload.model, 'gemini-helium');
    assert.equal(payload.store, false);
    assert.ok(!('temperature' in payload));
    assert.ok(!('top_p' in payload));
    assert.ok(!('top_k' in payload));
    assert.ok(!('cached_content' in payload));
    assert.ok(!('thinking_budget' in payload));
    assert.ok(!('generation_config' in payload));
  });

  it('sanitizes structured AI output, auto-moves negations, and rejects non-JSON', () => {
    assert.equal(
      sanitizeStudioAiOutput({
        rawJsonText: 'not json at all',
        artistId: 'aisle_nine',
        baseDraft: null,
      }).ok,
      false
    );

    const goodJson = JSON.stringify({
      reply: 'Drafted deadpan boom-bap satire.',
      title: 'Receipt Audit',
      concept: 'Clerk auditing lost coupons at midnight.',
      north_star: 'Night clerk, deadpan resolve, fluorescent aisle nine.',
      genre_bpm_key: 'Deadpan boom-bap · 102 BPM · Bb major',
      style_prompt:
        'Deadpan comedy rap, 102 BPM, dry kick punches bar 1, no goofy cartoon horns, bass locks pocket.',
      exclude_styles: 'screaming vocals',
      lyrics: '[Verse 1]\nScan the coupon twice at night\nBuzzing under tube-lit white',
      chorus_variants: [
        'Keep the receipt in aisle nine',
        'Double coupon on the line',
        'Final audit right on time',
      ],
      arrangement_notes: 'Dry kick punches, bass locks pocket, spare bell accent.',
      vocal_notes: 'Neutral conversational baritone, straight-faced pause.',
      production_line: 'Mono sub, bone-dry vocal pocket.',
      model_suggestion: 'v6',
      self_critique: 'Tighten Verse 2 escalation.',
    });

    const res = sanitizeStudioAiOutput({
      rawJsonText: goodJson,
      artistId: 'aisle_nine',
      baseDraft: null,
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.ok(res.song.moved_negations.includes('goofy cartoon horns'));
      assert.ok(!res.song.style_prompt.toLowerCase().includes('no goofy cartoon horns'));
      assert.ok(res.song.exclude_styles.toLowerCase().includes('goofy cartoon horns'));
      assert.equal(res.song.chorus_variants.length, 3);
      assert.equal(typeof res.critic.weightedAvg, 'number');
    }
  });
});
