'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Disc3,
  FolderOpen,
  Gauge,
  MessageSquare,
  SlidersHorizontal,
} from 'lucide-react';
import {
  ARTIST_IDS,
  applyArtistDefaults,
  blankPlan,
  computeArtistWeightedAvg,
  getActiveArtistProfile,
  isArtistId,
  loadArtistChat,
  loadStudioStorage,
  resolveArtistSwitch,
  saveArtistChat,
  saveStudioStorage,
  sanitizePlanRecord,
  type ArtistId,
  type ChatMessage,
  type SongPlan,
} from '@/lib/engines';
import { generateSafeId } from '@/lib/engines/vault-backup';
import {
  isPlainObjectValue,
  parseBpmFromText,
  parseGenreFromText,
  parseKeyFromText,
  type ClientAiGenerationBundle,
  type ClientStudioStatus,
} from '@/lib/studio-types';

type StudioTabId = 'chat' | 'blueprint' | 'suno' | 'critic' | 'vault';

function TabLoadingSkeleton() {
  return (
    <div className="max-w-5xl mx-auto rounded-xl bg-surface border border-border-hair p-6 text-sm text-ink-muted">
      Loading studio workspace…
    </div>
  );
}

const ChatTab = dynamic(() => import('./ChatTab'), {
  loading: () => <TabLoadingSkeleton />,
});
const BlueprintTab = dynamic(() => import('./BlueprintTab'), {
  loading: () => <TabLoadingSkeleton />,
});
const SunoV6Tab = dynamic(() => import('./SunoV6Tab'), {
  loading: () => <TabLoadingSkeleton />,
});
const CriticTab = dynamic(() => import('./CriticTab'), {
  loading: () => <TabLoadingSkeleton />,
});
const VaultTab = dynamic(() => import('./VaultTab'), {
  loading: () => <TabLoadingSkeleton />,
});

const NAV_ITEMS: ReadonlyArray<{
  readonly id: StudioTabId;
  readonly label: string;
  readonly shortLabel: string;
  readonly Icon: typeof MessageSquare;
}> = [
  { id: 'chat', label: 'Studio Chat', shortLabel: 'Chat', Icon: MessageSquare },
  { id: 'blueprint', label: 'Blueprint', shortLabel: 'Blueprint', Icon: SlidersHorizontal },
  { id: 'suno', label: 'Suno v6', shortLabel: 'Suno v6', Icon: Disc3 },
  { id: 'critic', label: 'Critic', shortLabel: 'Critic', Icon: Gauge },
  { id: 'vault', label: 'Vault', shortLabel: 'Vault', Icon: FolderOpen },
];

export default function StudioShell() {
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<StudioTabId>('chat');
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [storageMode, setStorageMode] = useState<'NORMAL' | 'DEGRADED'>('NORMAL');
  const [vault, setVault] = useState<SongPlan[]>([]);
  const [currentPlan, setCurrentPlan] = useState<SongPlan>(() =>
    blankPlan('backroad_voltage')
  );
  const [lastExportedAt, setLastExportedAt] = useState<string | null>(null);
  const [chatByArtist, setChatByArtist] = useState<Record<ArtistId, ChatMessage[]>>({
    backroad_voltage: [],
    vail_cipher: [],
    funkastatic: [],
    dj_faultline: [],
    aisle_nine: [],
  });
  const [saveFeedback, setSaveFeedback] = useState<{
    tone: 'ok' | 'alert';
    text: string;
  } | null>(null);
  const [vaultBanner, setVaultBanner] = useState<{
    tone: 'ok' | 'warn' | 'alert';
    text: string;
  } | null>(null);
  const [apiStatus, setApiStatus] = useState<ClientStudioStatus>({
    loaded: false,
    configured: false,
    provider: 'none',
    model: null,
  });
  const [songResults, setSongResults] = useState<
    Record<string, ClientAiGenerationBundle>
  >({});
  const [hideBottomNav, setHideBottomNav] = useState(false);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autosaveRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const loaded = loadStudioStorage();
    setStorageMode(loaded.mode);
    setVault(loaded.vault);
    setCurrentPlan(loaded.currentPlan);
    setLastExportedAt(loaded.lastExportedAt);
    setChatByArtist({
      backroad_voltage: loadArtistChat('backroad_voltage'),
      vail_cipher: loadArtistChat('vail_cipher'),
      funkastatic: loadArtistChat('funkastatic'),
      dj_faultline: loadArtistChat('dj_faultline'),
      aisle_nine: loadArtistChat('aisle_nine'),
    });
    setHydrated(true);

    let active = true;
    fetch('/api/studio/status', { cache: 'no-store' })
      .then((res) => res.json().catch(() => null))
      .then((data: unknown) => {
        if (!active || !isPlainObjectValue(data)) return;
        const provider =
          data.provider === 'gemini' ||
          data.provider === 'openrouter' ||
          data.provider === 'anthropic'
            ? data.provider
            : 'none';
        setApiStatus({
          loaded: true,
          configured: data.configured === true && provider !== 'none',
          provider,
          model: typeof data.model === 'string' ? data.model : null,
          reason: typeof data.reason === 'string' ? data.reason : undefined,
        });
      })
      .catch(() => {
        if (!active) return;
        setApiStatus({
          loaded: true,
          configured: false,
          provider: 'none',
          model: null,
          reason: 'Status endpoint unreachable.',
        });
      });

    return () => {
      active = false;
    };
  }, []);

  // Persist current plan/vault changes with debounce after hydration
  useEffect(() => {
    if (!hydrated) return;
    if (autosaveRef.current) clearTimeout(autosaveRef.current);
    autosaveRef.current = setTimeout(() => {
      const ok = saveStudioStorage({ vault, currentPlan, lastExportedAt });
      if (!ok) setStorageMode('DEGRADED');
    }, 350);
    return () => {
      if (autosaveRef.current) clearTimeout(autosaveRef.current);
    };
  }, [hydrated, vault, currentPlan, lastExportedAt]);

  // Hide mobile bottom nav when keyboard opens (input focus or visualViewport shrink, 120ms blur debounce)
  useEffect(() => {
    const isTextEntry = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    };

    const onFocusIn = (e: FocusEvent) => {
      if (blurTimerRef.current) {
        clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }
      if (isTextEntry(e.target) && window.innerWidth < 768) {
        setHideBottomNav(true);
      }
    };

    const onFocusOut = () => {
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
      blurTimerRef.current = setTimeout(() => {
        setHideBottomNav(false);
      }, 120);
    };

    const vv = window.visualViewport;
    const initialHeight = window.innerHeight;
    const onResize = () => {
      if (window.innerWidth >= 768) {
        setHideBottomNav(false);
        return;
      }
      if (vv && initialHeight - vv.height > 150) {
        setHideBottomNav(true);
      } else if (!isTextEntry(document.activeElement)) {
        setHideBottomNav(false);
      }
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    vv?.addEventListener('resize', onResize);

    return () => {
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      vv?.removeEventListener('resize', onResize);
    };
  }, []);

  const activeProfile = getActiveArtistProfile(currentPlan.artist_id);
  const activeMessages = chatByArtist[currentPlan.artist_id];

  const handleArtistChange = (raw: string) => {
    if (!isArtistId(raw)) return;
    const { plan: nextPlan, lockedDraftNotice } = resolveArtistSwitch(
      currentPlan,
      raw
    );
    setCurrentPlan(nextPlan);
    setSaveFeedback(
      lockedDraftNotice
        ? {
            tone: 'ok',
            text: `Saved draft stayed locked to ${activeProfile.displayName}. Opened a new unsaved draft for ${getActiveArtistProfile(raw).displayName}.`,
          }
        : null
    );
  };

  const handleUpdatePlan = (updater: (prev: SongPlan) => SongPlan) => {
    setCurrentPlan((prev) => {
      const next = updater(prev);
      return {
        ...next,
        artist_id: prev.artist_id, // strict artist lock during edits
        checklist_avg_score: computeArtistWeightedAvg(next),
      };
    });
  };

  const handleSaveToVault = () => {
    if (!currentPlan.song_title.trim()) {
      setSaveFeedback({ tone: 'alert', text: 'Add a song title before saving to Vault.' });
      return;
    }
    const clean = sanitizePlanRecord(currentPlan);
    const ts = new Date().toISOString();
    let nextVault: SongPlan[];
    let nextCurrent: SongPlan;

    if (clean.id) {
      const exists = vault.some((v) => v.id === clean.id);
      if (exists) {
        nextVault = vault.map((v) =>
          v.id === clean.id
            ? {
                ...clean,
                artist_id: v.artist_id, // never silently re-tag existing saved draft
                updated_at: ts,
              }
            : v
        );
        nextCurrent = { ...clean, updated_at: ts };
      } else {
        const newRec: SongPlan = {
          ...clean,
          id: generateSafeId('song'),
          created_at: ts,
          updated_at: ts,
        };
        nextVault = [newRec, ...vault];
        nextCurrent = newRec;
      }
    } else {
      const newRec: SongPlan = {
        ...clean,
        id: generateSafeId('song'),
        created_at: ts,
        updated_at: ts,
      };
      nextVault = [newRec, ...vault];
      nextCurrent = newRec;
    }

    const persisted = saveStudioStorage({
      vault: nextVault,
      currentPlan: nextCurrent,
      lastExportedAt,
    });
    setVault(nextVault);
    setCurrentPlan(nextCurrent);
    if (!persisted) {
      setStorageMode('DEGRADED');
      setSaveFeedback({
        tone: 'alert',
        text: 'Browser storage unavailable (in-memory only). Export JSON backup immediately.',
      });
    } else {
      setStorageMode('NORMAL');
      setSaveFeedback({ tone: 'ok', text: `Saved "${nextCurrent.song_title}" to Vault.` });
    }
  };

  const handleAppendMessage = (msg: ChatMessage) => {
    const artistId = currentPlan.artist_id;
    setChatByArtist((prev) => {
      const nextThread = [...prev[artistId], msg];
      saveArtistChat(artistId, nextThread);
      return { ...prev, [artistId]: nextThread };
    });
  };

  const buildPlanFromAiBundle = (
    bundle: ClientAiGenerationBundle,
    selectedChorus: string
  ): SongPlan => {
    const base =
      currentPlan.id === null && currentPlan.artist_id === bundle.artist_id
        ? currentPlan
        : blankPlan(bundle.artist_id);
    const { song } = bundle;
    const next: SongPlan = {
      ...base,
      artist_id: bundle.artist_id,
      song_title: song.title || base.song_title,
      genre: parseGenreFromText(song.genre_bpm_key) || base.genre,
      bpm: parseBpmFromText(song.genre_bpm_key) ?? base.bpm,
      key: parseKeyFromText(song.genre_bpm_key) || base.key,
      theme: song.north_star || song.concept || base.theme,
      vocal_style: song.vocal_notes || base.vocal_style,
      beat_style: song.arrangement_notes || base.beat_style,
      mix_notes: song.production_line || base.mix_notes,
      section_hook: selectedChorus || base.section_hook,
      section_verse1: song.lyrics || base.section_verse1,
      suno_style: song.style_prompt || base.suno_style,
      suno_exclude: song.exclude_styles || base.suno_exclude,
      suno_model: song.model_suggestion,
      suno_variety: 0,
    };
    next.checklist_avg_score = computeArtistWeightedAvg(next);
    return sanitizePlanRecord(next);
  };

  const handleApplyToBlueprint = (
    bundle: ClientAiGenerationBundle,
    selectedChorus: string
  ) => {
    const next = buildPlanFromAiBundle(bundle, selectedChorus);
    setCurrentPlan(next);
    setSaveFeedback({
      tone: 'ok',
      text: `Applied "${next.song_title || 'AI draft'}" to Blueprint (${getActiveArtistProfile(next.artist_id).displayName} locked).`,
    });
    setActiveTab('blueprint');
  };

  const handleSendToSuno = (
    bundle: ClientAiGenerationBundle,
    selectedChorus: string
  ) => {
    const next = buildPlanFromAiBundle(bundle, selectedChorus);
    setCurrentPlan(next);
    setActiveTab('suno');
  };

  const handleSaveAiToVault = (
    bundle: ClientAiGenerationBundle,
    selectedChorus: string
  ) => {
    const built = buildPlanFromAiBundle(bundle, selectedChorus);
    if (!built.song_title.trim()) {
      setVaultBanner({
        tone: 'warn',
        text: 'AI draft has no title — add a title in Blueprint before saving.',
      });
      setCurrentPlan(built);
      setActiveTab('blueprint');
      return;
    }
    const ts = new Date().toISOString();
    const record: SongPlan = {
      ...built,
      id: generateSafeId('song'),
      created_at: ts,
      updated_at: ts,
    };
    const nextVault = [record, ...vault];
    const ok = saveStudioStorage({
      vault: nextVault,
      currentPlan: record,
      lastExportedAt,
    });
    setVault(nextVault);
    setCurrentPlan(record);
    if (!ok) {
      setStorageMode('DEGRADED');
      setVaultBanner({
        tone: 'alert',
        text: 'Saved in memory only — browser storage unavailable.',
      });
    } else {
      setVaultBanner({
        tone: 'ok',
        text: `Saved "${record.song_title}" to Vault (${getActiveArtistProfile(record.artist_id).displayName}).`,
      });
    }
    setActiveTab('vault');
  };

  const handleClearThread = () => {
    const artistId = currentPlan.artist_id;
    setChatByArtist((prev) => {
      saveArtistChat(artistId, []);
      return { ...prev, [artistId]: [] };
    });
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-canvas text-ink">
      {/* Compact sticky top bar */}
      <header className="sticky top-0 z-30 h-14 px-3 sm:px-5 bg-surface/95 backdrop-blur-md border-b border-border-hair flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display font-bold text-base tracking-tight text-ink whitespace-nowrap shrink-0">
            VC-010
          </span>
          <label htmlFor="global-artist-select" className="sr-only">
            Active artist profile
          </label>
          <select
            id="global-artist-select"
            aria-label="Active artist profile"
            value={currentPlan.artist_id}
            onChange={(e) => handleArtistChange(e.target.value)}
            className="min-h-[44px] max-w-[185px] sm:max-w-[220px] rounded-lg bg-surface-raised border border-border-hair px-2.5 text-sm text-ink truncate"
          >
            {ARTIST_IDS.map((id) => (
              <option key={id} value={id}>
                {getActiveArtistProfile(id).displayName}
              </option>
            ))}
          </select>
        </div>

        <span
          aria-label="Engine and API connection status"
          className="text-[11px] sm:text-xs font-mono text-ink-muted whitespace-nowrap shrink-0"
        >
          {apiStatus.configured ? (
            <span className="text-ok">API LIVE · {apiStatus.provider}</span>
          ) : (
            <>
              <span className="hidden sm:inline">Engine ready · </span>
              <span className="text-warn">API disconnected</span>
            </>
          )}
        </span>
      </header>

      {storageMode === 'DEGRADED' && (
        <div
          role="alert"
          className="px-4 py-2 bg-surface-raised border-b border-alert text-xs font-mono text-alert text-center"
        >
          Browser storage unavailable — in-memory only. Export JSON backup in Vault.
        </div>
      )}

      <div className="flex-1 flex min-w-0">
        {/* Desktop collapsible left navigation rail */}
        <aside
          aria-label="Studio navigation"
          className={`hidden md:flex flex-col border-r border-border-hair bg-surface shrink-0 transition-[width] duration-150 ${
            railCollapsed ? 'w-[72px]' : 'w-[216px]'
          }`}
        >
          <nav className="flex-1 p-2.5 flex flex-col gap-1">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  aria-label={label}
                  aria-current={active ? 'page' : undefined}
                  className={`min-h-[44px] px-3 rounded-lg flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-surface-raised text-accent'
                      : 'text-ink-muted hover:text-ink hover:bg-surface-raised/60'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {!railCollapsed && <span className="truncate">{label}</span>}
                </button>
              );
            })}
          </nav>

          <div className="p-2.5 border-t border-border-hair">
            <button
              type="button"
              onClick={() => setRailCollapsed((prev) => !prev)}
              aria-label={railCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
              className="w-full min-h-[44px] px-3 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-raised/60 flex items-center justify-center gap-2 text-xs font-medium"
            >
              {railCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <>
                  <ChevronLeft className="w-4 h-4" />
                  <span>Collapse</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Main workspace */}
        <main
          className={`flex-1 min-w-0 px-3 sm:px-6 py-5 ${
            hideBottomNav
              ? 'pb-6'
              : 'pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-8'
          }`}
        >
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'chat' && (
              <ChatTab
                plan={currentPlan}
                messages={activeMessages}
                apiStatus={apiStatus}
                songResults={songResults}
                onAppendMessage={handleAppendMessage}
                onStoreSongResult={(bundle) =>
                  setSongResults((prev) => ({ ...prev, [bundle.messageId]: bundle }))
                }
                onClearThread={handleClearThread}
                onApplyToBlueprint={handleApplyToBlueprint}
                onSendToSuno={handleSendToSuno}
                onSaveToVault={handleSaveAiToVault}
              />
            )}
            {activeTab === 'blueprint' && (
              <BlueprintTab
                plan={currentPlan}
                onUpdatePlan={handleUpdatePlan}
                onApplyDefaults={() => {
                  setCurrentPlan((prev) => applyArtistDefaults(prev, false));
                  setSaveFeedback({
                    tone: 'ok',
                    text: `Filled empty fields with ${activeProfile.displayName} defaults.`,
                  });
                }}
                onSaveToVault={handleSaveToVault}
                saveFeedback={saveFeedback}
              />
            )}
            {activeTab === 'suno' && (
              <SunoV6Tab plan={currentPlan} onUpdatePlan={handleUpdatePlan} />
            )}
            {activeTab === 'critic' && (
              <CriticTab plan={currentPlan} onUpdatePlan={handleUpdatePlan} />
            )}
            {activeTab === 'vault' && (
              <VaultTab
                vault={vault}
                currentPlan={currentPlan}
                onLoadDraft={(draft) => {
                  setCurrentPlan(sanitizePlanRecord(draft));
                  setSaveFeedback(null);
                  setActiveTab('blueprint');
                }}
                onNewBlankPlan={() => {
                  setCurrentPlan(blankPlan(currentPlan.artist_id));
                  setSaveFeedback(null);
                  setActiveTab('blueprint');
                }}
                onDeleteDraft={(id) => {
                  const nextVault = vault.filter((v) => v.id !== id);
                  const nextCurrent =
                    currentPlan.id === id ? { ...currentPlan, id: null } : currentPlan;
                  setVault(nextVault);
                  setCurrentPlan(nextCurrent);
                  saveStudioStorage({
                    vault: nextVault,
                    currentPlan: nextCurrent,
                    lastExportedAt,
                  });
                  setVaultBanner({ tone: 'ok', text: 'Draft removed from Vault.' });
                }}
                onCommitImport={(nextVault, nextCurrent, message) => {
                  const resolvedCurrent = nextCurrent ?? currentPlan;
                  setVault(nextVault);
                  if (nextCurrent) setCurrentPlan(nextCurrent);
                  const ok = saveStudioStorage({
                    vault: nextVault,
                    currentPlan: resolvedCurrent,
                    lastExportedAt,
                  });
                  if (!ok) setStorageMode('DEGRADED');
                  setVaultBanner({ tone: ok ? 'ok' : 'alert', text: ok ? message : 'Imported in memory only — storage quota unavailable.' });
                }}
                onMarkExported={(exportedAt) => {
                  setLastExportedAt(exportedAt);
                  saveStudioStorage({ vault, currentPlan, lastExportedAt: exportedAt });
                }}
                bannerMessage={vaultBanner}
                onSetBanner={setVaultBanner}
              />
            )}
          </motion.div>
        </main>
      </div>

      {/* Mobile 5-icon single-row bottom navigation */}
      <nav
        aria-label="Mobile studio navigation"
        className={`md:hidden fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 bg-surface/95 backdrop-blur-md border-t border-border-hair pb-[env(safe-area-inset-bottom)] transition-transform duration-150 ${
          hideBottomNav ? 'translate-y-full pointer-events-none' : 'translate-y-0'
        }`}
      >
        {NAV_ITEMS.map(({ id, label, shortLabel, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[52px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                active ? 'text-accent' : 'text-ink-muted'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span>{shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
