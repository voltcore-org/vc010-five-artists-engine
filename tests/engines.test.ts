import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  ARTIST_IDS,
  ARTIST_PROFILES,
  applyArtistDefaults,
  blankPlan,
  computeArtistWeightedAvg,
  resolveArtistSwitch,
} from '../lib/engines/artist-dna';
import {
  SUNO_V6_LIMITS,
  compileSunoV6FromPlan,
  extractStyleNegations,
  moveNegationsToExclude,
  validateSunoV6Spec,
} from '../lib/engines/suno-v6-compiler';
import { runStressCritic } from '../lib/engines/stress-critic';
import {
  BACKUP_SCHEMA,
  BACKUP_SCHEMA_VERSION,
  MAX_BACKUP_FILE_BYTES,
  MAX_VAULT_RECORDS,
  buildBackupPackage,
  mergeVaultRecords,
  parseBackupJson,
  replaceVaultRecords,
  sanitizePlanRecord,
} from '../lib/engines/vault-backup';

describe('artist-dna SSOT & identity lock', () => {
  it('preserves all 5 exact artist IDs and display names verbatim', () => {
    assert.deepEqual(ARTIST_IDS, [
      'backroad_voltage',
      'vail_cipher',
      'funkastatic',
      'dj_faultline',
      'aisle_nine',
    ]);
    assert.equal(ARTIST_PROFILES.backroad_voltage.displayName, 'BackRoad Voltage');
    assert.equal(ARTIST_PROFILES.vail_cipher.displayName, 'Vail Cipher');
    assert.equal(ARTIST_PROFILES.funkastatic.displayName, 'Funkastatic');
    assert.equal(ARTIST_PROFILES.dj_faultline.displayName, 'DJ Faultline');
    assert.equal(ARTIST_PROFILES.aisle_nine.displayName, 'Aisle Nine');
  });

  it('detaches a saved draft instead of silently re-tagging artist_id on switch', () => {
    const saved = { ...blankPlan('vail_cipher'), id: 'song_123', song_title: 'Signal Zero' };
    const result = resolveArtistSwitch(saved, 'aisle_nine');
    assert.equal(result.lockedDraftNotice, true);
    assert.equal(result.plan.id, null);
    assert.equal(result.plan.artist_id, 'aisle_nine');
    assert.equal(saved.artist_id, 'vail_cipher');
  });

  it('computes artist-weighted checklist average differently per profile weights', () => {
    const base = { ...blankPlan('funkastatic'), rhythm_pocket: 100, verse_focus: 20 };
    const funkAvg = computeArtistWeightedAvg(base);
    const backroadAvg = computeArtistWeightedAvg({ ...base, artist_id: 'backroad_voltage' });
    assert.ok(funkAvg > backroadAvg, `Expected Funkastatic (${funkAvg}) > BackRoad (${backroadAvg})`);
  });
});

describe('suno-v6-compiler', () => {
  it('extracts "no X" / "without X" negations and moves them to Exclude Styles', () => {
    const style = 'Dark funk, 108 BPM, no bright pop synths, without crowd chants, heavy sub anchors pocket';
    const extracted = extractStyleNegations(style);
    assert.deepEqual(extracted.negations, ['bright pop synths', 'crowd chants']);
    assert.ok(!extracted.cleanedStyle.toLowerCase().includes('no bright pop synths'));

    const moved = moveNegationsToExclude(style, 'country twang');
    assert.equal(moved.moved.length, 2);
    assert.ok(moved.exclude.includes('country twang'));
    assert.ok(moved.exclude.includes('bright pop synths'));
    assert.ok(moved.exclude.includes('crowd chants'));
  });

  it('enforces exact 1000 / 1000 / 5000 char boundaries', () => {
    const overSpec = {
      title: 'Overload',
      style: 'Dark trap, 120 BPM, ' + 'a'.repeat(SUNO_V6_LIMITS.STYLE_MAX_CHARS),
      exclude: 'x'.repeat(SUNO_V6_LIMITS.EXCLUDE_MAX_CHARS + 5),
      lyrics: 'line\n'.repeat(1100),
      model: 'v6' as const,
      variety: 0,
    };
    const res = validateSunoV6Spec(overSpec);
    assert.equal(res.valid, false);
    assert.ok(res.issues.some((i) => i.code === 'style_over_limit'));
    assert.ok(res.issues.some((i) => i.code === 'exclude_over_limit'));
    assert.ok(res.issues.some((i) => i.code === 'lyrics_over_limit'));
  });

  it('blocks direct famous-artist-name prompts', () => {
    const plan = applyArtistDefaults({
      ...blankPlan('backroad_voltage'),
      song_title: 'Storm Front',
      suno_style: 'Southern gothic rap, 90 BPM, in the style of Drake',
    });
    const res = validateSunoV6Spec(compileSunoV6FromPlan(plan));
    assert.equal(res.valid, false);
    assert.equal(res.rightsBlocked, true);
    assert.ok(res.issues.some((i) => i.code === 'rights_artist_blocked'));
  });

  it('warns when BPM is not front-loaded and when Variety is non-zero', () => {
    const res = validateSunoV6Spec({
      title: 'Test',
      style: 'Atmospheric pads swelling slowly with heavy texture and deep cinematic weight across the stereo field',
      exclude: '',
      lyrics: '[Verse 1]\nShort concrete bar here',
      model: 'v6',
      variety: 40,
    });
    assert.ok(res.issues.some((i) => i.code === 'bpm_not_frontloaded'));
    assert.ok(res.issues.some((i) => i.code === 'variety_nonzero'));
  });
});

describe('stress-critic', () => {
  it('flags intimate vs stadium contradiction and inline lyric tags', () => {
    const plan = {
      ...blankPlan('backroad_voltage'),
      song_title: 'Porch Thunder',
      theme: 'Survivor dread on the porch',
      mood: 'raw',
      vocal_style: 'intimate close-mic whisper',
      beat_style: 'stadium arena colossal reverb sub anchors bar 1',
      section_verse1: '[Verse 1] rain hits the roof',
      hook_strength: 45,
      contrast: 30,
    };
    const report = runStressCritic(plan);
    assert.ok(report.contradictions.some((c) => c.id === 'intimate_vs_stadium'));
    assert.ok(report.findings.some((f) => f.category === 'prosody'));
    assert.ok(report.weakDimensions.length >= 2);
    assert.equal(report.readinessVerdict, 'needs work');
  });

  it('reports studio ready when scores are high and constraints clean', () => {
    const plan = applyArtistDefaults({
      ...blankPlan('aisle_nine'),
      song_title: 'Coupon Audit',
      theme: 'Night-shift clerk deadpan over fluorescent aisle 9',
      mood: 'deadpan',
      target_listener: 'late-night shopper',
      bpm: 102,
      key: 'Bb major',
      beat_style: 'Dry kick punches bar 1, bassline locks crisp pocket, snare cracks clean',
      section_verse1: '[Verse 1]\nBarcode scans at two AM\nClearance shelf is out of ham',
      section_hook: '[Chorus]\n aisle nine never sleeps\nEvery receipt is what I keep',
      hook_strength: 88,
      chorus_clarity: 86,
      verse_focus: 84,
      title_payoff: 90,
      melody_space: 82,
      rhythm_pocket: 85,
      contrast: 84,
      replay_value: 89,
    });
    const report = runStressCritic(plan);
    assert.equal(report.readinessVerdict, 'studio ready');
  });
});

describe('vault-backup', () => {
  it('round-trips valid VC-010_FIVE_ARTISTS v1 backups cleanly', () => {
    const plan = {
      ...blankPlan('funkastatic'),
      id: 'song_abc',
      song_title: 'Velvet Voltage',
      bpm: 108,
      status: 'demo' as const,
      release_readiness: 'needs mix' as const,
    };
    const pkg = buildBackupPackage([plan], plan);
    const parsed = parseBackupJson(JSON.stringify(pkg));
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.vault.length, 1);
      assert.equal(parsed.vault[0].artist_id, 'funkastatic');
      assert.equal(parsed.vault[0].status, 'demo');
      assert.equal(parsed.vault[0].release_readiness, 'needs mix');
      assert.equal(parsed.skippedCount, 0);
    }
  });

  it('rejects oversized files, wrong schema, malformed JSON, and >500 records', () => {
    assert.equal(parseBackupJson('{bad json').ok, false);
    assert.equal(parseBackupJson(JSON.stringify({ schema: 'OTHER', schema_version: 1, vault: [] })).ok, false);
    assert.equal(parseBackupJson('{}', MAX_BACKUP_FILE_BYTES + 1).ok, false);

    const tooMany = {
      schema: BACKUP_SCHEMA,
      schema_version: BACKUP_SCHEMA_VERSION,
      vault: Array.from({ length: MAX_VAULT_RECORDS + 1 }, () => ({ song_title: 'x' })),
    };
    assert.equal(parseBackupJson(JSON.stringify(tooMany)).ok, false);
  });

  it('skips null/primitive entries and sanitizes invalid enums and types', () => {
    const payload = {
      schema: BACKUP_SCHEMA,
      schema_version: BACKUP_SCHEMA_VERSION,
      vault: [
        null,
        'bad-row',
        42,
        {
          id: 'dup_1',
          artist_id: 'unknown_artist',
          status: 'hacked_status',
          release_readiness: 'invalid_state',
          song_title: 12345,
          bpm: 9999,
          hook_strength: 150,
        },
        {
          id: 'dup_1',
          artist_id: 'dj_faultline',
          song_title: 'Fracture Point',
        },
      ],
    };
    const parsed = parseBackupJson(JSON.stringify(payload));
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.skippedCount, 3);
      assert.equal(parsed.vault.length, 2);
      const first = parsed.vault[0];
      assert.equal(first.artist_id, 'backroad_voltage');
      assert.equal(first.status, 'idea');
      assert.equal(first.release_readiness, 'not ready');
      assert.equal(first.song_title, '');
      assert.equal(first.bpm, 400);
      assert.equal(first.hook_strength, 100);

      const replaced = replaceVaultRecords(parsed.vault);
      assert.notEqual(replaced[0].id, replaced[1].id);
    }
  });

  it('enforces the 500-record cap during merge', () => {
    const existing = Array.from({ length: 499 }, (_, i) =>
      sanitizePlanRecord({ id: `e_${i}`, song_title: `Draft ${i}` })
    );
    const incoming = [
      sanitizePlanRecord({ song_title: 'A' }),
      sanitizePlanRecord({ song_title: 'B' }),
    ];
    const merged = mergeVaultRecords(existing, incoming);
    assert.equal(merged.vault.length, MAX_VAULT_RECORDS);
    assert.equal(merged.addedCount, 1);
    assert.equal(merged.droppedForCap, 1);
  });
});
