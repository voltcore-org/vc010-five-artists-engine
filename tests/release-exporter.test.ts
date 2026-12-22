import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { blankPlan } from '../lib/engines/artist-dna';
import {
  RELEASE_LIMITS,
  buildReleasePlatformFields,
  escapeHtml,
  generateReleasePackageHtml,
  sanitizeReleaseSlug,
  validateReleasePackage,
} from '../lib/engines/release-exporter';

describe('release-exporter', () => {
  it('sanitizes slugs against path traversal and special characters', () => {
    assert.equal(sanitizeReleaseSlug('../../evil<script>alert(1)</script>'), 'evil-script-alert-1-script');
    assert.equal(sanitizeReleaseSlug('   '), 'untitled-release');
    assert.equal(sanitizeReleaseSlug('Storm Front: #9!'), 'storm-front-9');
    assert.ok(sanitizeReleaseSlug('a'.repeat(120)).length <= RELEASE_LIMITS.MAX_SLUG_LENGTH);
  });

  it('escapes HTML tags, closing script sequences, quotes, and event-handler strings', () => {
    const xssPayload = '</script><script>alert(1)</script>" onmouseover=\'evil()\' & test';
    const escaped = escapeHtml(xssPayload);
    assert.ok(!escaped.includes('<script>'));
    assert.ok(!escaped.includes('</script>'));
    assert.ok(escaped.includes('&lt;/script&gt;'));
    assert.ok(escaped.includes('&quot;'));
    assert.ok(escaped.includes('&#39;'));
    assert.ok(escaped.includes('&amp;'));

    const plan = {
      ...blankPlan('backroad_voltage'),
      song_title: xssPayload,
      theme: 'Rain hits porch <img src=x onerror=alert(1)>',
      section_hook: 'Thunder rolls </script><svg onload=alert(1)>',
    };
    const fields = buildReleasePlatformFields(plan, { releaseDateIso: '2026-12-22' });
    const html = generateReleasePackageHtml(fields);

    // Only the single trusted trailing <script> block should exist in the output HTML
    const scriptOpenCount = (html.match(/<script\b/gi) ?? []).length;
    const scriptCloseCount = (html.match(/<\/script>/gi) ?? []).length;
    assert.equal(scriptOpenCount, 1);
    assert.equal(scriptCloseCount, 1);
    assert.ok(!html.includes('<img src=x onerror=alert(1)>'));
    assert.ok(!html.includes('<svg onload=alert(1)>'));
    assert.ok(!html.includes('innerHTML'));
    assert.ok(!html.includes('document.write'));
  });

  it('catches IG Reels caption hashtags, SoundCloud >= 500 chars, and FB Full >= 5000 chars', () => {
    const plan = {
      ...blankPlan('aisle_nine'),
      song_title: 'Coupon Audit',
      theme: 'Night clerk scans coupons',
    };
    const badFields = buildReleasePlatformFields(plan, {
      igCaptionOverride: 'Check this track #comedy #rap',
      soundcloudDescOverride: 'x'.repeat(RELEASE_LIMITS.SOUNDCLOUD_DESC_MAX),
      fbFullCaptionOverride: 'y'.repeat(RELEASE_LIMITS.FB_FULL_VIDEO_MAX),
      fbReelCommentOverride: 'Listen here https://example.com',
    });
    const res = validateReleasePackage(badFields);
    assert.equal(res.valid, false);
    assert.ok(res.issues.some((i) => i.code === 'ig_caption_has_hashtags'));
    assert.ok(res.issues.some((i) => i.code === 'soundcloud_over_limit'));
    assert.ok(res.issues.some((i) => i.code === 'fb_full_over_limit'));
    assert.ok(res.issues.some((i) => i.code === 'fb_comment_has_link'));
  });

  it('generates all 7 platform sections, All Rights Reserved, and artist-scoped YouTube links', () => {
    const brvFields = buildReleasePlatformFields(
      { ...blankPlan('backroad_voltage'), song_title: 'Gravel Storm', bpm: 92, key: 'D minor' },
      { runtime: '3:08', releaseDateIso: '2026-12-22' }
    );
    const brvHtml = generateReleasePackageHtml(brvFields);
    for (const marker of ['01</span> Facebook Reel', '02</span> Facebook Full Video', '03</span> YouTube Full Audio', '04</span> YouTube Shorts', '05</span> TikTok', '06</span> Instagram Reels', '07</span> SoundCloud']) {
      assert.ok(brvHtml.includes(marker), `Missing section marker: ${marker}`);
    }
    assert.ok(brvHtml.includes('All Rights Reserved'));
    assert.ok(brvHtml.includes('https://www.youtube.com/@BackRoadVoltage'));
    assert.equal(brvFields.includeYouTubeChannelLinks, true);
    assert.equal(validateReleasePackage(brvFields).igHashtagCount, 0);

    const vailFields = buildReleasePlatformFields({ ...blankPlan('vail_cipher'), song_title: 'Signal Zero' });
    assert.equal(vailFields.includeYouTubeChannelLinks, true);
    assert.ok(vailFields.ytFullDescription.includes('https://www.youtube.com/@VailCipher'));

    const funkFields = buildReleasePlatformFields({ ...blankPlan('funkastatic'), song_title: 'Night Velvet' });
    assert.equal(funkFields.includeYouTubeChannelLinks, false);
    assert.ok(!funkFields.ytFullDescription.includes('youtube.com/@'));

    const djFields = buildReleasePlatformFields({ ...blankPlan('dj_faultline'), song_title: 'Rift Pressure' });
    assert.equal(djFields.includeYouTubeChannelLinks, false);
    assert.ok(!djFields.ytFullDescription.includes('youtube.com/@'));

    const a9Fields = buildReleasePlatformFields({ ...blankPlan('aisle_nine'), song_title: 'Bogo Receipt' });
    assert.equal(a9Fields.includeYouTubeChannelLinks, false);
    assert.ok(!a9Fields.ytFullDescription.includes('youtube.com/@'));
  });
});
