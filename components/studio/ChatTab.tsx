'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Info,
  Loader2,
  Send,
  Square,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  getActiveArtistProfile,
  type ChatMessage,
  type EnginePromptMode,
  type SongPlan,
} from '@/lib/engines';
import { ENGINE_MODES, buildEnginePrompt } from '@/lib/prompt-builders';
import {
  engineModeToApiMode,
  isPlainObjectValue,
  type ClientAiGenerationBundle,
  type ClientStudioStatus,
} from '@/lib/studio-types';
import SongResultCard from './SongResultCard';

interface ChatTabProps {
  plan: SongPlan;
  messages: ChatMessage[];
  apiStatus: ClientStudioStatus;
  songResults: Record<string, ClientAiGenerationBundle>;
  onAppendMessage: (msg: ChatMessage) => void;
  onStoreSongResult: (bundle: ClientAiGenerationBundle) => void;
  onClearThread: () => void;
  onApplyToBlueprint: (bundle: ClientAiGenerationBundle, selectedChorus: string) => void;
  onSendToSuno: (bundle: ClientAiGenerationBundle, selectedChorus: string) => void;
  onSaveToVault: (bundle: ClientAiGenerationBundle, selectedChorus: string) => void;
}

export default function ChatTab({
  plan,
  messages,
  apiStatus,
  songResults,
  onAppendMessage,
  onStoreSongResult,
  onClearThread,
  onApplyToBlueprint,
  onSendToSuno,
  onSaveToVault,
}: ChatTabProps) {
  const profile = getActiveArtistProfile(plan.artist_id);
  const [selectedMode, setSelectedMode] = useState<EnginePromptMode>('Full Song');
  const [draft, setDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyNote, setCopyNote] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isGenerating]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleCompileOffline = () => {
    const trimmed = draft.trim();
    const compiled = buildEnginePrompt(selectedMode, plan, trimmed);
    const now = new Date().toISOString();
    const userText =
      trimmed.length > 0
        ? trimmed
        : `Compile ${selectedMode} brief for "${plan.song_title || 'Untitled'}"`;

    onAppendMessage({
      id: `user_${Date.now().toString(36)}_${messages.length}`,
      role: 'user',
      engineMode: selectedMode,
      content: userText,
      createdAt: now,
    });
    onAppendMessage({
      id: `engine_${Date.now().toString(36)}_${messages.length + 1}`,
      role: 'engine',
      engineMode: selectedMode,
      content: compiled,
      createdAt: now,
    });
    setDraft('');
    setConfirmClear(false);
    setApiError(null);
  };

  const handleGenerateLive = async () => {
    if (isGenerating) return;
    const trimmed = draft.trim();
    const userContent =
      trimmed.length > 0
        ? trimmed
        : `Invent an original ${selectedMode} package for ${profile.displayName}${plan.song_title ? ` titled "${plan.song_title}"` : ''}.`;

    setApiError(null);
    setIsGenerating(true);

    const controller = new AbortController();
    abortRef.current = controller;

    const historyPayload = [
      ...messages.slice(-19).map((m) => ({
        role: m.role === 'user' ? ('user' as const) : ('assistant' as const),
        content: m.content.slice(0, 4000),
      })),
      { role: 'user' as const, content: userContent.slice(0, 4000) },
    ];

    try {
      const response = await fetch('/api/studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          artist_id: plan.artist_id,
          mode: engineModeToApiMode(selectedMode),
          messages: historyPayload,
          draft: plan,
        }),
      });

      const body: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const msg =
          isPlainObjectValue(body) && typeof body.error === 'string'
            ? body.error
            : `Request failed (HTTP ${response.status}).`;
        setApiError(`HTTP ${response.status}: ${msg}`);
        return;
      }

      if (
        !isPlainObjectValue(body) ||
        body.ok !== true ||
        !isPlainObjectValue(body.song) ||
        !isPlainObjectValue(body.suno_validation) ||
        !isPlainObjectValue(body.critic)
      ) {
        setApiError('Received unexpected response shape from /api/studio.');
        return;
      }

      const now = new Date().toISOString();
      const userId = `user_${Date.now().toString(36)}_${messages.length}`;
      const engineId = `ai_${Date.now().toString(36)}_${messages.length + 1}`;
      const replyText =
        typeof body.song.reply === 'string'
          ? body.song.reply
          : `Generated ${selectedMode} package for ${profile.displayName}.`;

      onAppendMessage({
        id: userId,
        role: 'user',
        engineMode: selectedMode,
        content: userContent,
        createdAt: now,
      });
      onAppendMessage({
        id: engineId,
        role: 'engine',
        engineMode: selectedMode,
        content: replyText,
        createdAt: now,
      });

      const bundle = {
        messageId: engineId,
        artist_id: plan.artist_id,
        provider:
          body.provider === 'openrouter' || body.provider === 'anthropic'
            ? body.provider
            : 'gemini',
        model: typeof body.model === 'string' ? body.model : 'gemini-helium',
        song: body.song,
        suno_validation: body.suno_validation,
        critic: body.critic,
      } as unknown as ClientAiGenerationBundle;

      onStoreSongResult(bundle);
      setDraft('');
      setConfirmClear(false);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setApiError('Generation cancelled.');
      } else {
        setApiError('Network error while contacting /api/studio.');
      }
    } finally {
      setIsGenerating(false);
      abortRef.current = null;
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setCopyNote('Copied prompt spec to clipboard.');
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      setCopyNote('Clipboard blocked — select text manually to copy.');
    }
  };

  return (
    <div className="flex flex-col gap-5 max-w-4xl mx-auto w-full">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-border-hair">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight text-ink">
            Studio Chat · {profile.displayName}
          </h2>
          <p className="text-sm text-ink-muted mt-1">
            {profile.shortTag} · Thread isolated per artist
          </p>
        </div>
        {messages.length > 0 && (
          <div className="flex items-center gap-2">
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClearThread();
                    setConfirmClear(false);
                  }}
                  className="min-h-[44px] px-4 rounded-lg bg-alert text-canvas text-sm font-semibold hover:opacity-90 transition-opacity"
                >
                  Confirm clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[44px] px-4 rounded-lg border border-border-hair text-ink text-sm font-medium hover:bg-surface-raised transition-colors"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                aria-label={`Clear ${profile.displayName} chat thread`}
                className="min-h-[44px] px-3 rounded-lg border border-border-hair text-ink-muted hover:text-alert hover:border-alert text-sm inline-flex items-center gap-2 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Clear thread</span>
              </button>
            )}
          </div>
        )}
      </div>

      {!apiStatus.configured && apiStatus.loaded && (
        <section
          aria-label="Server provider setup guide"
          className="rounded-xl bg-surface border border-border-hair p-4 flex flex-col gap-2 text-sm text-ink-muted"
        >
          <div className="flex items-center gap-2 text-warn font-medium">
            <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Provider Setup (server-side only)</span>
          </div>
          <p className="leading-relaxed">
            No server LLM key is currently active. Configure one of these environment variables in
            your host <strong className="text-ink">Settings → Secrets</strong> panel (never paste
            API keys into browser storage):
          </p>
          <p className="font-mono text-xs text-ink">
            GEMINI_API_KEY · OPENROUTER_API_KEY · ANTHROPIC_API_KEY
          </p>
          <p className="text-xs text-ink-muted">
            Offline deterministic <strong className="text-ink">Compile Spec</strong>, Blueprint,
            Suno v6 validator, Stress Critic, and Vault remain 100% functional.
          </p>
        </section>
      )}

      {apiError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3.5 rounded-xl bg-surface border border-alert text-sm text-alert"
        >
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <span>{apiError}</span>
        </div>
      )}

      {copyNote && (
        <p role="status" className="text-xs font-mono text-ok">
          {copyNote}
        </p>
      )}

      <div className="flex flex-col gap-4 min-h-[220px]">
        {messages.length === 0 ? (
          <div className="rounded-xl bg-surface border border-border-hair p-6 sm:p-8 text-center">
            <h3 className="font-display text-base font-semibold text-ink">
              Ready to write for {profile.displayName}
            </h3>
            <p className="text-sm text-ink-muted mt-2 max-w-lg mx-auto leading-relaxed">
              {profile.lyricVoice} Send a direction note to generate with the server AI Producer
              (when configured) or compile an exact deterministic prompt spec offline.
            </p>
            <p className="text-xs font-mono text-neutral mt-4">
              Micro-subgenres: {profile.microSubgenres.join(' · ')}
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const resultBundle = songResults[msg.id];
            return (
              <article
                key={msg.id}
                className={`rounded-xl p-4 border ${
                  msg.role === 'user'
                    ? 'bg-surface-raised border-border-hair sm:ml-12'
                    : 'bg-surface border-border-hair sm:mr-4'
                }`}
              >
                <div className="flex items-center justify-between gap-3 mb-2">
                  <span className="text-xs font-mono text-ink-muted">
                    {msg.role === 'user'
                      ? 'Direction'
                      : resultBundle
                        ? `AI Producer · ${msg.engineMode} · ${resultBundle.provider}`
                        : `Deterministic Spec · ${msg.engineMode}`}
                  </span>
                  {msg.role === 'engine' && (
                    <button
                      type="button"
                      onClick={() => handleCopy(msg.id, msg.content)}
                      aria-label="Copy message text"
                      className="min-h-[44px] min-w-[44px] px-3 rounded-lg border border-border-hair text-xs font-medium text-ink hover:border-accent hover:text-accent inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-ok" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
                <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-ink">
                  {msg.content}
                </pre>
                {resultBundle && (
                  <SongResultCard
                    bundle={resultBundle}
                    onApplyToBlueprint={onApplyToBlueprint}
                    onSendToSuno={onSendToSuno}
                    onSaveToVault={onSaveToVault}
                  />
                )}
              </article>
            );
          })
        )}

        {isGenerating && (
          <div
            role="status"
            className="rounded-xl bg-surface border border-border-hair p-4 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 text-sm text-ink-muted">
              <Loader2 className="w-4 h-4 animate-spin text-accent" />
              <span>
                Generating {selectedMode} for {profile.displayName} via {apiStatus.provider}…
              </span>
            </div>
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="min-h-[44px] px-3.5 rounded-lg border border-alert text-alert text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </button>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <section
        aria-label="Prompt compiler and AI producer composer"
        className="rounded-xl bg-surface border border-border-hair p-4 flex flex-col gap-3"
      >
        <div
          role="group"
          aria-label="Engine mode selector"
          className="flex flex-wrap gap-2"
        >
          {ENGINE_MODES.map((mode) => {
            const active = selectedMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setSelectedMode(mode)}
                aria-pressed={active}
                className={`min-h-[44px] px-3.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors border ${
                  active
                    ? 'bg-accent text-accent-ink border-accent'
                    : 'bg-surface-raised text-ink-muted border-border-hair hover:text-ink'
                }`}
              >
                {mode}
              </button>
            );
          })}
        </div>

        <label htmlFor="chat-composer" className="sr-only">
          Studio direction note for {profile.displayName}
        </label>
        <textarea
          id="chat-composer"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={3}
          placeholder={`Add title, scene, mood, or revision notes for ${profile.displayName} (${selectedMode})…`}
          className="w-full rounded-lg bg-surface-raised border border-border-hair px-3.5 py-3 text-base text-ink placeholder:text-neutral resize-y"
        />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span className="text-xs text-ink-muted">
            {apiStatus.configured
              ? `Live server: ${apiStatus.provider} (${apiStatus.model})`
              : 'Server API disconnected · offline spec compiler ready'}
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCompileOffline}
              disabled={isGenerating}
              className="min-h-[44px] px-4 rounded-lg border border-border-hair text-sm font-medium text-ink hover:border-accent hover:text-accent inline-flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap"
            >
              <Wand2 className="w-4 h-4" aria-hidden="true" />
              <span>Compile Spec</span>
            </button>
            <button
              type="button"
              onClick={handleGenerateLive}
              disabled={isGenerating}
              className="min-h-[44px] px-5 rounded-lg bg-accent text-accent-ink text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 transition-opacity whitespace-nowrap"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>Generate with AI</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
