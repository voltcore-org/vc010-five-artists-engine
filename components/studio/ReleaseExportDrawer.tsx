'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, X } from 'lucide-react';
import {
  RELEASE_LIMITS,
  buildReleasePlatformFields,
  generateReleasePackageHtml,
  getActiveArtistProfile,
  validateReleasePackage,
  type SongPlan,
} from '@/lib/engines';

interface ReleaseExportDrawerProps {
  plan: SongPlan;
  onClose: () => void;
  onExported: (filename: string, hasWarnings: boolean) => void;
}

export default function ReleaseExportDrawer({
  plan,
  onClose,
  onExported,
}: ReleaseExportDrawerProps) {
  const profile = getActiveArtistProfile(plan.artist_id);
  const [runtime, setRuntime] = useState('');
  const [bpmKey, setBpmKey] = useState(
    [plan.bpm !== null ? `${plan.bpm} BPM` : '', plan.key].filter(Boolean).join(' · ')
  );
  const [genreTags, setGenreTags] = useState(plan.genre || profile.genreCore.join(', '));
  const [hashtags, setHashtags] = useState('');
  const [releaseSummary, setReleaseSummary] = useState(plan.theme || '');
  const [igCaptionOverride, setIgCaptionOverride] = useState<string | undefined>(undefined);
  const [scDescOverride, setScDescOverride] = useState<string | undefined>(undefined);
  const [ytChannelUrl, setYtChannelUrl] = useState('');
  const [ytPlaylistUrl, setYtPlaylistUrl] = useState('');

  const fields = useMemo(
    () =>
      buildReleasePlatformFields(plan, {
        runtime,
        bpmKey,
        genreTags,
        hashtags,
        releaseSummary,
        igCaptionOverride,
        soundcloudDescOverride: scDescOverride,
        youtubeChannelUrl: ytChannelUrl,
        youtubePlaylistUrl: ytPlaylistUrl,
      }),
    [
      plan,
      runtime,
      bpmKey,
      genreTags,
      hashtags,
      releaseSummary,
      igCaptionOverride,
      scDescOverride,
      ytChannelUrl,
      ytPlaylistUrl,
    ]
  );

  const validation = useMemo(() => validateReleasePackage(fields), [fields]);
  const showYtLinks =
    plan.artist_id === 'backroad_voltage' || plan.artist_id === 'vail_cipher';

  const handleDownload = () => {
    const html = generateReleasePackageHtml(fields);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fields.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    onExported(fields.filename, validation.issues.length > 0);
  };

  return (
    <section
      aria-label="Export 7-platform HTML upload package"
      className="rounded-xl bg-surface-raised border border-border-hair p-4 sm:p-5 flex flex-col gap-4"
    >
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-border-hair">
        <div>
          <h3 className="font-display text-base font-semibold text-ink">
            7-Platform HTML Upload Package
          </h3>
          <p className="text-xs font-mono text-ink-muted mt-0.5 break-all">
            {fields.artistName} · {fields.filename}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close release export panel"
          className="min-h-[44px] min-w-[44px] rounded-lg border border-border-hair text-ink-muted hover:text-ink flex items-center justify-center shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="rel-runtime" className="block text-xs font-medium text-ink-muted mb-1">
            Runtime (e.g. 3:12)
          </label>
          <input
            id="rel-runtime"
            type="text"
            value={runtime}
            onChange={(e) => setRuntime(e.target.value)}
            placeholder="3:12"
            className="w-full min-h-[44px] rounded-lg bg-surface border border-border-hair px-3 text-ink placeholder:text-neutral"
          />
        </div>
        <div>
          <label htmlFor="rel-bpm-key" className="block text-xs font-medium text-ink-muted mb-1">
            BPM / Key
          </label>
          <input
            id="rel-bpm-key"
            type="text"
            value={bpmKey}
            onChange={(e) => setBpmKey(e.target.value)}
            placeholder="96 BPM · D minor"
            className="w-full min-h-[44px] rounded-lg bg-surface border border-border-hair px-3 text-ink placeholder:text-neutral"
          />
        </div>
        <div>
          <label htmlFor="rel-genres" className="block text-xs font-medium text-ink-muted mb-1">
            Genre tags (comma-separated)
          </label>
          <input
            id="rel-genres"
            type="text"
            value={genreTags}
            onChange={(e) => setGenreTags(e.target.value)}
            className="w-full min-h-[44px] rounded-lg bg-surface border border-border-hair px-3 text-ink"
          />
        </div>
        <div>
          <label htmlFor="rel-hashtags" className="block text-xs font-medium text-ink-muted mb-1">
            Custom hashtags (optional, space-separated)
          </label>
          <input
            id="rel-hashtags"
            type="text"
            value={hashtags}
            onChange={(e) => setHashtags(e.target.value)}
            placeholder="#NewMusic #OriginalSong"
            className="w-full min-h-[44px] rounded-lg bg-surface border border-border-hair px-3 text-ink placeholder:text-neutral"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="rel-summary" className="block text-xs font-medium text-ink-muted mb-1">
            Release summary / story hook
          </label>
          <textarea
            id="rel-summary"
            rows={2}
            value={releaseSummary}
            onChange={(e) => setReleaseSummary(e.target.value)}
            className="w-full rounded-lg bg-surface border border-border-hair px-3 py-2 text-ink"
          />
        </div>
        <div className="sm:col-span-2">
          <div className="flex items-center justify-between gap-2 mb-1">
            <label htmlFor="rel-ig-caption" className="text-xs font-medium text-ink-muted">
              Instagram Reels caption (zero hashtags in body)
            </label>
            <span
              className={`font-mono text-xs ${
                validation.igHashtagCount > 0 ? 'text-alert' : 'text-ok'
              }`}
            >
              {validation.igHashtagCount} hashtags
            </span>
          </div>
          <textarea
            id="rel-ig-caption"
            rows={2}
            value={fields.igCaption}
            onChange={(e) => setIgCaptionOverride(e.target.value)}
            className="w-full rounded-lg bg-surface border border-border-hair px-3 py-2 text-ink"
          />
        </div>
        <div className="sm:col-span-2">
          <div className="flex items-center justify-between gap-2 mb-1">
            <label htmlFor="rel-sc-desc" className="text-xs font-medium text-ink-muted">
              SoundCloud description (under {RELEASE_LIMITS.SOUNDCLOUD_DESC_MAX} chars)
            </label>
            <span
              className={`font-mono tabular-nums text-xs ${
                validation.soundcloudDescChars >= RELEASE_LIMITS.SOUNDCLOUD_DESC_MAX
                  ? 'text-alert'
                  : 'text-ok'
              }`}
            >
              {validation.soundcloudDescChars}/{RELEASE_LIMITS.SOUNDCLOUD_DESC_MAX}
            </span>
          </div>
          <textarea
            id="rel-sc-desc"
            rows={2}
            value={fields.soundcloudDescription}
            onChange={(e) => setScDescOverride(e.target.value)}
            className="w-full rounded-lg bg-surface border border-border-hair px-3 py-2 text-ink"
          />
        </div>

        {showYtLinks && (
          <>
            <div>
              <label htmlFor="rel-yt-chan" className="block text-xs font-medium text-ink-muted mb-1">
                YouTube channel URL ({fields.artistName})
              </label>
              <input
                id="rel-yt-chan"
                type="url"
                value={ytChannelUrl}
                onChange={(e) => setYtChannelUrl(e.target.value)}
                placeholder={`https://www.youtube.com/@${plan.artist_id === 'backroad_voltage' ? 'BackRoadVoltage' : 'VailCipher'}`}
                className="w-full min-h-[44px] rounded-lg bg-surface border border-border-hair px-3 text-ink placeholder:text-neutral"
              />
            </div>
            <div>
              <label htmlFor="rel-yt-pl" className="block text-xs font-medium text-ink-muted mb-1">
                YouTube playlist URL (optional)
              </label>
              <input
                id="rel-yt-pl"
                type="url"
                value={ytPlaylistUrl}
                onChange={(e) => setYtPlaylistUrl(e.target.value)}
                placeholder="https://www.youtube.com/playlist?list=..."
                className="w-full min-h-[44px] rounded-lg bg-surface border border-border-hair px-3 text-ink placeholder:text-neutral"
              />
            </div>
          </>
        )}
      </div>

      {validation.issues.length > 0 ? (
        <ul
          role="alert"
          className="rounded-lg bg-surface border border-warn p-3 flex flex-col gap-1.5 text-xs text-warn"
        >
          {validation.issues.map((issue, idx) => (
            <li key={`${issue.code}-${idx}`} className="flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>
                <strong>{issue.platform}:</strong> {issue.message}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-ok flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            Ready: 7 platforms formatted, SoundCloud under 500 chars, FB Full under 5,000, IG caption 0 hashtags.
          </span>
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-hair">
        <span className="text-xs font-mono text-ink-muted">
          FB Full Video: {validation.fbFullCaptionChars}/{RELEASE_LIMITS.FB_FULL_VIDEO_MAX} chars · All HTML escaped
        </span>
        <button
          type="button"
          onClick={handleDownload}
          className="min-h-[44px] px-5 rounded-lg bg-accent text-accent-ink text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity whitespace-nowrap"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>Download HTML Package</span>
        </button>
      </div>
    </section>
  );
}
