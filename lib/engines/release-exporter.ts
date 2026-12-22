import { getActiveArtistProfile, type ArtistId, type SongPlan } from './artist-dna';

export const RELEASE_LIMITS = {
  SOUNDCLOUD_DESC_MAX: 500,
  FB_FULL_VIDEO_MAX: 5000,
  MAX_SLUG_LENGTH: 64,
} as const;

export interface ReleaseMetadataOverrides {
  runtime?: string;
  bpmKey?: string;
  genreTags?: string;
  hashtags?: string;
  releaseSummary?: string;
  hookLine?: string;
  igCaptionOverride?: string;
  soundcloudDescOverride?: string;
  fbFullCaptionOverride?: string;
  fbReelCommentOverride?: string;
  fbFullCommentOverride?: string;
  releaseDateIso?: string;
  youtubeChannelUrl?: string;
  youtubePlaylistUrl?: string;
}

export interface ReleasePlatformFields {
  readonly artistId: ArtistId;
  readonly artistName: string;
  readonly songTitle: string;
  readonly slug: string;
  readonly dateStamp: string;
  readonly filename: string;
  readonly runtime: string;
  readonly bpmKey: string;
  readonly genreTags: string;
  readonly hashtagsCore5: string;
  readonly hashtagsCore4: string;
  readonly hashtagsFull: string;
  readonly releaseSummary: string;
  readonly hookLine: string;
  readonly fbReelCaption: string;
  readonly fbReelComment: string;
  readonly fbFullCaption: string;
  readonly fbFullComment: string;
  readonly ytFullTitle: string;
  readonly ytFullDescription: string;
  readonly ytFullTags: string;
  readonly ytFullPinnedComment: string;
  readonly ytShortNote: string;
  readonly ytShortTitle: string;
  readonly ytShortCaption: string;
  readonly ytShortPinnedComment: string;
  readonly tiktokCaption: string;
  readonly tiktokPinnedComment: string;
  readonly igCaption: string;
  readonly igFirstComment: string;
  readonly soundcloudTitle: string;
  readonly soundcloudDescription: string;
  readonly soundcloudTags: string;
  readonly soundcloudLicense: 'All Rights Reserved';
  readonly includeYouTubeChannelLinks: boolean;
}

export interface ReleaseValidationIssue {
  readonly platform: string;
  readonly code:
    | 'soundcloud_over_limit'
    | 'fb_full_over_limit'
    | 'ig_caption_has_hashtags'
    | 'fb_comment_has_link';
  readonly severity: 'error' | 'warn';
  readonly message: string;
}

export interface ReleaseValidationResult {
  readonly valid: boolean;
  readonly soundcloudDescChars: number;
  readonly fbFullCaptionChars: number;
  readonly igHashtagCount: number;
  readonly issues: readonly ReleaseValidationIssue[];
}

export function sanitizeReleaseSlug(rawTitle: string): string {
  const cleaned = rawTitle
    .toLowerCase()
    .replace(/\.{2,}/g, '-')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, RELEASE_LIMITS.MAX_SLUG_LENGTH)
    .replace(/-+$/g, '');
  return cleaned || 'untitled-release';
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeDateStamp(isoOverride?: string): string {
  if (typeof isoOverride === 'string' && /^\d{4}-\d{2}-\d{2}/.test(isoOverride)) {
    return isoOverride.slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function toHashtagToken(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9]/g, '');
  return cleaned ? `#${cleaned}` : '';
}

function buildHashtagList(
  artistName: string,
  genreTags: string,
  customHashtags?: string
): string[] {
  if (customHashtags && customHashtags.trim().length > 0) {
    return customHashtags
      .split(/\s+/)
      .map((t) => (t.startsWith('#') ? `#${t.slice(1).replace(/[^a-zA-Z0-9_]/g, '')}` : toHashtagToken(t)))
      .filter((t) => t.length > 1)
      .slice(0, 10);
  }
  const genreTokens = genreTags
    .split(',')
    .map((g) => toHashtagToken(g.trim()))
    .filter((t) => t.length > 1);
  const artistTag = toHashtagToken(artistName);
  const base = [artistTag, ...genreTokens, '#NewMusic', '#IndependentArtist', '#OriginalSong'];
  return Array.from(new Set(base.filter((t) => t.length > 1))).slice(0, 8);
}

function stripHashtags(text: string): string {
  return text
    .replace(/(^|\s)#[a-zA-Z0-9_]+/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function safeOptionalHttpUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (/^https?:\/\/[^\s<>'"]+$/i.test(trimmed)) return trimmed;
  return '';
}

function firstHookLineFromPlan(plan: SongPlan): string {
  const hook = plan.section_hook
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 0 && !/^\[[^\]]+\]$/.test(l));
  if (hook) return hook;
  if (plan.theme.trim()) return plan.theme.trim();
  return `${plan.song_title.trim() || 'Untitled'} — out now.`;
}

function supportsYouTubeChannelLinks(artistId: ArtistId): boolean {
  return artistId === 'backroad_voltage' || artistId === 'vail_cipher';
}

export function buildReleasePlatformFields(
  plan: SongPlan,
  overrides: ReleaseMetadataOverrides = {}
): ReleasePlatformFields {
  const profile = getActiveArtistProfile(plan.artist_id);
  const artistName = profile.displayName;
  const songTitle = plan.song_title.trim() || 'Untitled';
  const slug = sanitizeReleaseSlug(songTitle);
  const dateStamp = normalizeDateStamp(overrides.releaseDateIso);
  const filename = `${slug}_upload_package_${dateStamp}.html`;

  const runtime = (overrides.runtime ?? '').trim() || 'TBD';
  const bpmPart = plan.bpm !== null ? `${plan.bpm} BPM` : '';
  const defaultBpmKey = [bpmPart, plan.key.trim()].filter(Boolean).join(' · ') || 'BPM/Key TBD';
  const bpmKey = (overrides.bpmKey ?? '').trim() || defaultBpmKey;
  const genreTags =
    (overrides.genreTags ?? '').trim() ||
    (plan.genre.trim() || profile.genreCore.join(', '));

  const tagsArr = buildHashtagList(artistName, genreTags, overrides.hashtags);
  const hashtagsFull = tagsArr.join(' ');
  const hashtagsCore5 = tagsArr.slice(0, 5).join(' ');
  const hashtagsCore4 = tagsArr.slice(0, 4).join(' ');

  const hookLine = (overrides.hookLine ?? '').trim() || firstHookLineFromPlan(plan);
  const releaseSummary =
    (overrides.releaseSummary ?? '').trim() ||
    plan.theme.trim() ||
    profile.lyricVoice;

  const includeYouTubeChannelLinks = supportsYouTubeChannelLinks(plan.artist_id);
  const defaultChannelUrl =
    plan.artist_id === 'backroad_voltage'
      ? 'https://www.youtube.com/@BackRoadVoltage'
      : plan.artist_id === 'vail_cipher'
        ? 'https://www.youtube.com/@VailCipher'
        : '';
  const channelUrl = includeYouTubeChannelLinks
    ? safeOptionalHttpUrl(overrides.youtubeChannelUrl) || defaultChannelUrl
    : '';
  const playlistUrl = includeYouTubeChannelLinks
    ? safeOptionalHttpUrl(overrides.youtubePlaylistUrl)
    : '';

  const ytLinksLines: string[] = [];
  if (includeYouTubeChannelLinks) {
    if (channelUrl) ytLinksLines.push(`Channel: ${channelUrl}`);
    if (playlistUrl) ytLinksLines.push(`Playlist: ${playlistUrl}`);
  }

  const fbReelCaption = [
    hookLine,
    '',
    releaseSummary,
    '',
    'follow for more.',
    hashtagsFull,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  const fbReelComment =
    (overrides.fbReelCommentOverride ?? '').trim() ||
    `Which line hit hardest in "${songTitle}"? Drop it below — full track is live now.`;

  const fbFullCaptionDefault = [
    `${artistName} - ${songTitle} (Full Song & Theme)`,
    '',
    hookLine,
    '',
    releaseSummary,
    '',
    `Details: ${genreTags} · ${bpmKey} · Runtime ${runtime}`,
    '',
    'follow for more.',
    hashtagsFull,
  ].join('\n');
  const fbFullCaption =
    overrides.fbFullCaptionOverride !== undefined
      ? overrides.fbFullCaptionOverride
      : fbFullCaptionDefault;

  const fbFullComment =
    (overrides.fbFullCommentOverride ?? '').trim() ||
    `Thanks for listening all the way through "${songTitle}". What moment stood out most to you?`;

  const ytFullTitle = `${artistName} - ${songTitle} (Official Audio)`;
  const ytFullDescription = [
    hookLine,
    '',
    releaseSummary,
    '',
    `Genre: ${genreTags}`,
    `Specs: ${bpmKey} | Runtime: ${runtime}`,
    '',
    'Chapters:',
    '0:00 Intro (replace timestamps after final master)',
    '0:30 Verse 1 / Hook',
    '1:45 Bridge / Final Chorus',
    '',
    ...ytLinksLines,
    ...(ytLinksLines.length > 0 ? [''] : []),
    'Subscribe and share if this track connected with you.',
    hashtagsFull,
  ].join('\n');

  const ytFullTags = [artistName, songTitle, genreTags, bpmPart, plan.key.trim()]
    .filter(Boolean)
    .join(', ');

  const ytFullPinnedComment = `Appreciate you spinning "${songTitle}". Tell me the exact second or line that stayed with you.`;

  const ytShortNote =
    'Reuse this exact same 9:16 vertical cut across YouTube Shorts, TikTok, and Instagram Reels.';
  const ytShortTitle = `${songTitle.toLowerCase()} — ${artistName.toLowerCase()}`;
  const ytShortCaption = `${hookLine}\n\n${hashtagsCore5}`;
  const ytShortPinnedComment = `Full track "${songTitle}" is up on the channel — which bar hits hardest?`;

  const tiktokCaption = `${hookLine} ${hashtagsCore4}`.trim();
  const tiktokPinnedComment = `Save this sound if it fits your late-night playlist. Full track: ${songTitle}.`;

  // IG Reels caption strictly contains ZERO hashtags by default.
  const igCaptionDefault = stripHashtags(`${hookLine}\n\n${releaseSummary}\n\nfollow for more.`);
  const igCaption =
    overrides.igCaptionOverride !== undefined
      ? overrides.igCaptionOverride
      : igCaptionDefault;
  const igFirstComment = `Which lyric or groove moment hit you first?\n\n${hashtagsFull}`;

  const soundcloudTitle = `${songTitle} (${artistName})`;
  const soundcloudDescDefault = `${hookLine} ${releaseSummary} [${bpmKey}]`.trim().slice(0, RELEASE_LIMITS.SOUNDCLOUD_DESC_MAX - 1);
  const soundcloudDescription =
    overrides.soundcloudDescOverride !== undefined
      ? overrides.soundcloudDescOverride
      : soundcloudDescDefault;
  const soundcloudTags = `${genreTags}, ${artistName}`;

  return {
    artistId: plan.artist_id,
    artistName,
    songTitle,
    slug,
    dateStamp,
    filename,
    runtime,
    bpmKey,
    genreTags,
    hashtagsCore5,
    hashtagsCore4,
    hashtagsFull,
    releaseSummary,
    hookLine,
    fbReelCaption,
    fbReelComment,
    fbFullCaption,
    fbFullComment,
    ytFullTitle,
    ytFullDescription,
    ytFullTags,
    ytFullPinnedComment,
    ytShortNote,
    ytShortTitle,
    ytShortCaption,
    ytShortPinnedComment,
    tiktokCaption,
    tiktokPinnedComment,
    igCaption,
    igFirstComment,
    soundcloudTitle,
    soundcloudDescription,
    soundcloudTags,
    soundcloudLicense: 'All Rights Reserved',
    includeYouTubeChannelLinks,
  };
}

export function validateReleasePackage(
  fields: ReleasePlatformFields
): ReleaseValidationResult {
  const issues: ReleaseValidationIssue[] = [];
  const soundcloudDescChars = fields.soundcloudDescription.length;
  const fbFullCaptionChars = fields.fbFullCaption.length;
  const igHashtagMatches = fields.igCaption.match(/(^|\s)#[a-zA-Z0-9_]+/g) ?? [];
  const igHashtagCount = igHashtagMatches.length;

  if (soundcloudDescChars >= RELEASE_LIMITS.SOUNDCLOUD_DESC_MAX) {
    issues.push({
      platform: 'SoundCloud',
      code: 'soundcloud_over_limit',
      severity: 'error',
      message: `SoundCloud description is ${soundcloudDescChars} chars (must be under ${RELEASE_LIMITS.SOUNDCLOUD_DESC_MAX}).`,
    });
  }

  if (fbFullCaptionChars >= RELEASE_LIMITS.FB_FULL_VIDEO_MAX) {
    issues.push({
      platform: 'Facebook Full Video',
      code: 'fb_full_over_limit',
      severity: 'error',
      message: `Facebook Full Video caption is ${fbFullCaptionChars} chars (must be under ${RELEASE_LIMITS.FB_FULL_VIDEO_MAX}).`,
    });
  }

  if (igHashtagCount > 0) {
    issues.push({
      platform: 'Instagram Reels',
      code: 'ig_caption_has_hashtags',
      severity: 'error',
      message: `Instagram Reels caption body contains ${igHashtagCount} hashtag(s). Keep ZERO hashtags in the caption and place them in First Comment.`,
    });
  }

  if (/https?:\/\//i.test(fields.fbReelComment) || /https?:\/\//i.test(fields.fbFullComment)) {
    issues.push({
      platform: 'Facebook Comments',
      code: 'fb_comment_has_link',
      severity: 'warn',
      message: 'Hour-2 Facebook comments should contain no external links.',
    });
  }

  return {
    valid: !issues.some((i) => i.severity === 'error'),
    soundcloudDescChars,
    fbFullCaptionChars,
    igHashtagCount,
    issues,
  };
}

function renderCopyBlock(id: string, label: string, content: string): string {
  return [
    '<div class="block">',
    '  <div class="block-head">',
    `    <span class="label">${escapeHtml(label)}</span>`,
    `    <button type="button" class="copy-btn" onclick="cp('${escapeHtml(id)}', this)">Copy</button>`,
    '  </div>',
    `  <pre id="${escapeHtml(id)}">${escapeHtml(content)}</pre>`,
    '</div>',
  ].join('\n');
}

export function generateReleasePackageHtml(fields: ReleasePlatformFields): string {
  const validation = validateReleasePackage(fields);
  const titleText = `${fields.artistName} — ${fields.songTitle} Upload Package`;

  const warningHtml =
    validation.issues.length > 0
      ? [
          '<div class="warn-box">',
          '  <strong>Pre-upload checks:</strong>',
          ...validation.issues.map((i) => `  <div>• ${escapeHtml(i.platform)}: ${escapeHtml(i.message)}</div>`),
          '</div>',
        ].join('\n')
      : '';

  const sections = [
    [
      '<section class="card">',
      '  <h2><span class="num">01</span> Facebook Reel</h2>',
      renderCopyBlock('fb-reel-cap', 'Caption (hook + summary + follow for more. + hashtags)', fields.fbReelCaption),
      renderCopyBlock('fb-reel-cmt', 'Separate Hour-2 Comment (no links)', fields.fbReelComment),
      '</section>',
    ].join('\n'),
    [
      '<section class="card">',
      '  <h2><span class="num">02</span> Facebook Full Video (iOS App)</h2>',
      renderCopyBlock(
        'fb-full-cap',
        `Combined Post Caption (${validation.fbFullCaptionChars}/${RELEASE_LIMITS.FB_FULL_VIDEO_MAX} chars)`,
        fields.fbFullCaption
      ),
      renderCopyBlock('fb-full-cmt', 'Separate Hour-2 Comment (no links)', fields.fbFullComment),
      '</section>',
    ].join('\n'),
    [
      '<section class="card">',
      '  <h2><span class="num">03</span> YouTube Full Audio</h2>',
      renderCopyBlock('yt-full-title', 'Title', fields.ytFullTitle),
      renderCopyBlock(
        'yt-full-desc',
        fields.includeYouTubeChannelLinks
          ? 'Description (includes artist channel/playlist slots)'
          : 'Description (no cross-artist channel links)',
        fields.ytFullDescription
      ),
      renderCopyBlock('yt-full-tags', 'Tags (comma-separated)', fields.ytFullTags),
      renderCopyBlock('yt-full-pin', 'Pinned Comment', fields.ytFullPinnedComment),
      '</section>',
    ].join('\n'),
    [
      '<section class="card">',
      '  <h2><span class="num">04</span> YouTube Shorts (Universal Short)</h2>',
      `  <p class="note">${escapeHtml(fields.ytShortNote)}</p>`,
      renderCopyBlock('yt-short-title', 'Stylized Lowercase Title', fields.ytShortTitle),
      renderCopyBlock('yt-short-cap', 'Short Hook + 5 Core Hashtags', fields.ytShortCaption),
      renderCopyBlock('yt-short-pin', 'Pinned Comment', fields.ytShortPinnedComment),
      '</section>',
    ].join('\n'),
    [
      '<section class="card">',
      '  <h2><span class="num">05</span> TikTok</h2>',
      renderCopyBlock('tt-cap', '1-Line Hook + 4 Core Hashtags', fields.tiktokCaption),
      renderCopyBlock('tt-pin', 'Pinned Comment', fields.tiktokPinnedComment),
      '</section>',
    ].join('\n'),
    [
      '<section class="card">',
      '  <h2><span class="num">06</span> Instagram Reels</h2>',
      renderCopyBlock('ig-cap', 'Caption (zero hashtags in body)', fields.igCaption),
      renderCopyBlock('ig-cmt', 'First Comment (engagement line + hashtag block)', fields.igFirstComment),
      '</section>',
    ].join('\n'),
    [
      '<section class="card">',
      '  <h2><span class="num">07</span> SoundCloud</h2>',
      renderCopyBlock('sc-title', 'Title', fields.soundcloudTitle),
      renderCopyBlock(
        'sc-desc',
        `Description (${validation.soundcloudDescChars}/${RELEASE_LIMITS.SOUNDCLOUD_DESC_MAX} chars)`,
        fields.soundcloudDescription
      ),
      renderCopyBlock('sc-tags', 'Tags (genre first)', fields.soundcloudTags),
      renderCopyBlock('sc-license', 'License', fields.soundcloudLicense),
      '</section>',
    ].join('\n'),
  ].join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escapeHtml(titleText)}</title>
<style>
  :root{--bg:#0a0a0a;--card:#111;--border:#222;--accent:#06f;--dim:#777;--text:#e8e8e8;--sub:#aaa;--mono:'Courier New',monospace;}
  *{box-sizing:border-box;}
  body{margin:0;padding:16px;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.5;}
  .wrap{max-width:780px;margin:0 auto;}
  header{border-bottom:1px solid var(--border);padding-bottom:14px;margin-bottom:18px;}
  h1{margin:0;font-size:20px;color:var(--text);}
  .meta{margin-top:6px;font-size:12px;color:var(--sub);font-family:var(--mono);}
  .card{background:var(--card);border:1px solid var(--border);border-radius:10px;padding:16px;margin-bottom:14px;}
  h2{margin:0 0 12px;font-size:15px;display:flex;align-items:center;gap:8px;}
  .num{font-family:var(--mono);font-size:12px;color:var(--accent);}
  .note{margin:0 0 10px;font-size:12px;color:var(--sub);}
  .warn-box{background:var(--card);border:1px solid #d1a84f;border-radius:8px;padding:12px;margin-bottom:14px;font-size:12px;color:#f2dfa8;}
  .block{border-top:1px solid var(--border);padding-top:10px;margin-top:10px;}
  .block:first-of-type{border-top:none;padding-top:0;margin-top:0;}
  .block-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px;}
  .label{font-size:12px;color:var(--dim);}
  pre{margin:0;padding:12px;background:#080808;border:1px solid var(--border);border-radius:6px;white-space:pre-wrap;word-break:break-word;font-family:var(--mono);font-size:12.5px;color:var(--text);}
  .copy-btn{min-height:44px;min-width:68px;padding:8px 14px;border-radius:6px;border:1px solid var(--accent);background:var(--accent);color:#fff;font-size:13px;font-weight:600;cursor:pointer;}
  .copy-btn:active{opacity:0.85;}
  @media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important;}}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>${escapeHtml(titleText)}</h1>
    <div class="meta">${escapeHtml(fields.artistName)} · ${escapeHtml(fields.bpmKey)} · Runtime ${escapeHtml(fields.runtime)} · ${escapeHtml(fields.dateStamp)}</div>
  </header>
  ${warningHtml}
  ${sections}
</div>
<script>
function cp(id, btn){
  var el = document.getElementById(id);
  if(!el) return;
  var text = el.textContent || '';
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(function(){
      btn.textContent = 'Copied';
      setTimeout(function(){ btn.textContent = 'Copy'; }, 1400);
    }).catch(function(){
      btn.textContent = 'Select';
    });
  } else {
    btn.textContent = 'Select';
  }
}
</script>
</body>
</html>`;
}
