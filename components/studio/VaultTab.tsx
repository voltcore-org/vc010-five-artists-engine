'use client';

import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import ReleaseExportDrawer from './ReleaseExportDrawer';
import {
  ARTIST_IDS,
  DRAFT_STATUSES,
  MAX_BACKUP_FILE_BYTES,
  buildBackupPackage,
  buildVaultSummaryText,
  getActiveArtistProfile,
  mergeVaultRecords,
  parseBackupJson,
  replaceVaultRecords,
  type ArtistId,
  type DraftStatus,
  type SongPlan,
} from '@/lib/engines';

interface VaultTabProps {
  vault: SongPlan[];
  currentPlan: SongPlan;
  onLoadDraft: (draft: SongPlan) => void;
  onNewBlankPlan: () => void;
  onDeleteDraft: (id: string) => void;
  onCommitImport: (nextVault: SongPlan[], nextCurrent: SongPlan | null, message: string) => void;
  onMarkExported: (exportedAt: string) => void;
  bannerMessage: { tone: 'ok' | 'warn' | 'alert'; text: string } | null;
  onSetBanner: (banner: { tone: 'ok' | 'warn' | 'alert'; text: string } | null) => void;
}

interface PendingImport {
  vault: SongPlan[];
  currentPlan: SongPlan | null;
  skippedCount: number;
}

export default function VaultTab({
  vault,
  currentPlan,
  onLoadDraft,
  onNewBlankPlan,
  onDeleteDraft,
  onCommitImport,
  onMarkExported,
  bannerMessage,
  onSetBanner,
}: VaultTabProps) {
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<DraftStatus | ''>('');
  const [artistFilter, setArtistFilter] = useState<ArtistId | ''>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [showReleaseExporter, setShowReleaseExporter] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredVault = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return [...vault]
      .filter((r) => {
        if (statusFilter && r.status !== statusFilter) return false;
        if (artistFilter && r.artist_id !== artistFilter) return false;
        if (!q) return true;
        const hay = [r.song_title, r.genre, r.theme, r.artist_id]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .sort(
        (a, b) => Date.parse(b.updated_at ?? '') - Date.parse(a.updated_at ?? '')
      );
  }, [vault, searchText, statusFilter, artistFilter]);

  const handleExportJson = () => {
    const pkg = buildBackupPackage(vault, currentPlan);
    const json = JSON.stringify(pkg, null, 2);
    const filename = `VC-010_FIVE_ARTISTS_BACKUP_${pkg.exported_at.replace(/[:.]/g, '-')}.json`;
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    onMarkExported(pkg.exported_at);
    onSetBanner({
      tone: 'ok',
      text: `Exported ${vault.length} draft(s) to ${filename}.`,
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_BACKUP_FILE_BYTES) {
      onSetBanner({
        tone: 'alert',
        text: `Import rejected: file exceeds ${MAX_BACKUP_FILE_BYTES / (1024 * 1024)} MB safety cap.`,
      });
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseBackupJson(content, file.size);
      if (!parsed.ok) {
        onSetBanner({ tone: 'alert', text: parsed.error });
        setPendingImport(null);
      } else {
        setPendingImport({
          vault: parsed.vault,
          currentPlan: parsed.currentPlan,
          skippedCount: parsed.skippedCount,
        });
        onSetBanner({
          tone: 'warn',
          text: `Ready to import ${parsed.vault.length} valid draft(s)${
            parsed.skippedCount > 0 ? ` (${parsed.skippedCount} invalid entry skipped)` : ''
          }. Choose Merge or Replace below.`,
        });
      }
      e.target.value = '';
    };
    reader.onerror = () => {
      onSetBanner({ tone: 'alert', text: 'Import failed: unable to read selected file.' });
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  const handleCopySummary = async () => {
    if (!summaryText) return;
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopiedSummary(true);
      onSetBanner({ tone: 'ok', text: 'Summary copied to clipboard.' });
      setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      onSetBanner({
        tone: 'warn',
        text: 'Clipboard blocked — select the summary text below to copy.',
      });
    }
  };

  return (
    <div className="flex flex-col gap-5 max-w-5xl mx-auto w-full">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-border-hair">
        <div>
          <h2 className="font-display text-xl font-semibold text-ink">
            Vault & VC-010 Backup
          </h2>
          <p className="text-sm text-ink-muted mt-1">
            {vault.length} saved draft(s) · Schema VC-010_FIVE_ARTISTS v1 compatible
          </p>
        </div>
        <button
          type="button"
          onClick={onNewBlankPlan}
          className="min-h-[44px] px-4 rounded-lg bg-accent text-accent-ink text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity whitespace-nowrap"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>New blank plan</span>
        </button>
      </div>

      {bannerMessage && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-sm ${
            bannerMessage.tone === 'ok'
              ? 'border-ok text-ok bg-surface'
              : bannerMessage.tone === 'warn'
                ? 'border-warn text-warn bg-surface'
                : 'border-alert text-alert bg-surface'
          }`}
        >
          {bannerMessage.text}
        </div>
      )}

      {showReleaseExporter && (
        <ReleaseExportDrawer
          plan={currentPlan}
          onClose={() => setShowReleaseExporter(false)}
          onExported={(filename, hasWarnings) => {
            onSetBanner({
              tone: hasWarnings ? 'warn' : 'ok',
              text: hasWarnings
                ? `Downloaded ${filename} with pre-upload warnings — review highlighted limits before posting.`
                : `Downloaded 7-platform upload package: ${filename}.`,
            });
          }}
        />
      )}

      {pendingImport && (
        <section
          aria-label="Confirm backup import mode"
          className="rounded-xl bg-surface-raised border border-warn p-4 flex flex-col gap-3"
        >
          <p className="text-sm text-ink">
            Found <span className="font-mono font-semibold">{pendingImport.vault.length}</span>{' '}
            validated draft(s). How would you like to apply this backup?
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                const merged = mergeVaultRecords(vault, pendingImport.vault);
                const msg =
                  merged.droppedForCap > 0
                    ? `Merged ${merged.addedCount} draft(s); ${merged.droppedForCap} skipped due to 500-draft cap.`
                    : `Merged ${merged.addedCount} draft(s) into Vault.`;
                onCommitImport(merged.vault, null, msg);
                setPendingImport(null);
              }}
              className="min-h-[44px] px-4 rounded-lg bg-accent text-accent-ink text-sm font-semibold"
            >
              Merge into Vault
            </button>
            <button
              type="button"
              onClick={() => {
                const replaced = replaceVaultRecords(pendingImport.vault);
                onCommitImport(
                  replaced,
                  pendingImport.currentPlan,
                  `Replaced Vault with ${replaced.length} draft(s).`
                );
                setPendingImport(null);
              }}
              className="min-h-[44px] px-4 rounded-lg bg-alert text-canvas text-sm font-semibold"
            >
              Replace entire Vault
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingImport(null);
                onSetBanner({ tone: 'warn', text: 'Import cancelled.' });
              }}
              className="min-h-[44px] px-4 rounded-lg border border-border-hair text-ink text-sm font-medium"
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2 flex flex-col gap-4">
          <div className="rounded-xl bg-surface border border-border-hair p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative sm:col-span-1">
              <label htmlFor="vault-search" className="sr-only">
                Search saved drafts
              </label>
              <Search
                className="w-4 h-4 text-neutral absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="vault-search"
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search drafts…"
                className="w-full min-h-[44px] rounded-lg bg-surface-raised border border-border-hair pl-9 pr-3 text-ink placeholder:text-neutral"
              />
            </div>
            <div>
              <label htmlFor="vault-filter-status" className="sr-only">
                Filter by status
              </label>
              <select
                id="vault-filter-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as DraftStatus | '')}
                className="w-full min-h-[44px] rounded-lg bg-surface-raised border border-border-hair px-3 text-ink"
              >
                <option value="">All statuses</option>
                {DRAFT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="vault-filter-artist" className="sr-only">
                Filter by artist
              </label>
              <select
                id="vault-filter-artist"
                value={artistFilter}
                onChange={(e) => setArtistFilter(e.target.value as ArtistId | '')}
                className="w-full min-h-[44px] rounded-lg bg-surface-raised border border-border-hair px-3 text-ink"
              >
                <option value="">All artists</option>
                {ARTIST_IDS.map((id) => (
                  <option key={id} value={id}>
                    {getActiveArtistProfile(id).displayName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {filteredVault.length === 0 ? (
              <div className="rounded-xl bg-surface border border-border-hair p-8 text-center">
                <p className="text-sm text-ink-muted">
                  {vault.length === 0
                    ? 'No saved drafts yet. Start in Blueprint and save your first song plan.'
                    : 'No drafts match your current search or filter.'}
                </p>
              </div>
            ) : (
              filteredVault.map((rec) => {
                const profile = getActiveArtistProfile(rec.artist_id);
                const isConfirming = rec.id !== null && confirmDeleteId === rec.id;
                return (
                  <article
                    key={rec.id ?? rec.song_title}
                    className="rounded-xl bg-surface border border-border-hair p-3 flex items-center gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onLoadDraft(rec)}
                      className="flex-1 min-w-0 min-h-[44px] text-left px-2 py-1 rounded-lg hover:bg-surface-raised transition-colors"
                    >
                      <div className="font-display text-base font-semibold text-ink truncate">
                        {rec.song_title || '(untitled)'}
                      </div>
                      <div className="text-xs font-mono text-ink-muted mt-0.5 truncate tabular-nums">
                        {profile.displayName} · {rec.status}
                        {rec.bpm !== null ? ` · ${rec.bpm} BPM` : ''} · avg{' '}
                        {rec.checklist_avg_score}
                      </div>
                    </button>

                    {rec.id !== null &&
                      (isConfirming ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (rec.id) onDeleteDraft(rec.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[44px] px-3 rounded-lg bg-alert text-canvas text-xs font-semibold"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[44px] px-3 rounded-lg border border-border-hair text-xs text-ink"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(rec.id)}
                          aria-label={`Delete ${rec.song_title || 'draft'}`}
                          className="min-h-[44px] min-w-[44px] rounded-lg border border-border-hair text-ink-muted hover:text-alert hover:border-alert flex items-center justify-center shrink-0 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      ))}
                  </article>
                );
              })
            )}
          </div>
        </div>

        <aside className="rounded-xl bg-surface border border-border-hair p-4 sm:p-5 flex flex-col gap-3">
          <h3 className="font-display text-base font-semibold text-ink">
            Backup & Portability
          </h3>
          <p className="text-xs text-ink-muted leading-relaxed">
            Exports and validates `VC-010_FIVE_ARTISTS v1` JSON backups (2 MB / 500-draft caps,
            strict schema & enum guards).
          </p>

          <button
            type="button"
            onClick={() => setShowReleaseExporter((prev) => !prev)}
            className="min-h-[44px] px-4 rounded-lg bg-accent text-accent-ink text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
          >
            <FileCode2 className="w-4 h-4" aria-hidden="true" />
            <span>Export 7-Platform Package</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[44px] px-4 rounded-lg bg-surface-raised border border-border-hair text-sm font-medium text-ink hover:border-accent hover:text-accent inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Export JSON ({vault.length})</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 rounded-lg bg-surface-raised border border-border-hair text-sm font-medium text-ink hover:border-accent hover:text-accent inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>Import JSON backup</span>
          </button>

          <button
            type="button"
            onClick={() => setSummaryText(buildVaultSummaryText(vault, currentPlan))}
            className="min-h-[44px] px-4 rounded-lg border border-border-hair text-sm font-medium text-ink-muted hover:text-ink transition-colors"
          >
            Generate text summary
          </button>

          {summaryText && (
            <div className="flex flex-col gap-2 pt-2 border-t border-border-hair">
              <label htmlFor="vault-summary-ta" className="text-xs text-ink-muted">
                Plain-text vault summary
              </label>
              <textarea
                id="vault-summary-ta"
                readOnly
                rows={6}
                value={summaryText}
                className="w-full rounded-lg bg-surface-raised border border-border-hair p-2.5 font-mono text-xs text-ink"
              />
              <button
                type="button"
                onClick={handleCopySummary}
                className="min-h-[44px] px-3 rounded-lg border border-border-hair text-xs font-medium text-ink inline-flex items-center justify-center gap-1.5"
              >
                {copiedSummary ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-ok" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy summary</span>
                  </>
                )}
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
