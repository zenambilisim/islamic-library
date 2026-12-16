'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { AlertCircle, ArrowLeft, CheckCircle, MessageSquare } from 'lucide-react';
import AdminShell from '@/components/admin/AdminShell';
import AdminFormSection from '@/components/admin/AdminFormSection';
import {
  adminAlertError,
  adminAlertSuccess,
  adminBtnPrimary,
  adminBtnSecondary,
  adminCard,
  adminInput,
  adminLabel,
  adminLinkBack,
  adminLoadingState,
  adminSelect,
  adminTextarea,
} from '@/components/admin/admin-classes';
import {
  CHAT_CHUNK_PRESETS,
  CHAT_LENGTH_MAX_TOKENS,
  CHAT_REPLY_LENGTHS,
  CHAT_REPLY_TONES,
  CHAT_TOKEN_PRESETS,
  CHAT_TONE_TEMPERATURE,
  DEFAULT_CHAT_SETTINGS,
  type ChatSettings,
} from '@/lib/chat-settings-defaults';
import { CHAT_MODEL_OPTIONS, getChatModelCapabilities } from '@/lib/chat-models';

type TestDebugChunk = {
  rank: number;
  id: string;
  bookId: string;
  bookTitle: string;
  pageNumber: number | null;
  similarity: number;
  origin: 'vector' | 'text' | 'intro' | 'description';
  content: string;
};

type TestDebug = {
  embeddingModel: string;
  embeddedQuery: string;
  route: 'catalog' | 'batch' | 'legacy' | 'legacy-nolang' | 'empty';
  rpcs: string[];
  catalogBooks: { id: string; title: string }[];
  sentToModel: boolean;
  sourcesContext: string;
  chunks: TestDebugChunk[];
};

const ChatSettingsPage = () => {
  const { t, i18n } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [form, setForm] = useState<ChatSettings>(DEFAULT_CHAT_SETTINGS);
  const [customModel, setCustomModel] = useState(false);
  const [missingTable, setMissingTable] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  const [testQuestion, setTestQuestion] = useState('');
  const [testAnswer, setTestAnswer] = useState<string | null>(null);
  const [debugMode, setDebugMode] = useState(false);
  const [testDebug, setTestDebug] = useState<TestDebug | null>(null);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const capabilities = useMemo(() => getChatModelCapabilities(form.model), [form.model]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const res = await fetch('/api/admin/chat-settings', { credentials: 'include' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || t('admin.chatSettings.loadError'));
        if (cancelled) return;
        if (data.settings) {
          const next = data.settings as ChatSettings;
          setForm(next);
          setCustomModel(!CHAT_MODEL_OPTIONS.some((m) => m.id === next.model));
        }
        setMissingTable(Boolean(data.missingTable));
        setHasPrevious(Boolean(data.hasPrevious));
      } catch (err) {
        if (!cancelled) {
          setStatus({
            type: 'error',
            message: err instanceof Error ? err.message : t('admin.chatSettings.loadError'),
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [t]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch('/api/admin/chat-settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMissingTable(Boolean(data.missingTable));
        setStatus({ type: 'error', message: data.error || t('admin.chatSettings.error') });
        return;
      }
      if (data.settings) setForm(data.settings as ChatSettings);
      setMissingTable(false);
      setHasPrevious(Boolean(data.hasPrevious));
      setStatus({ type: 'success', message: t('admin.chatSettings.success') });
    } catch {
      setStatus({ type: 'error', message: t('admin.chatSettings.error') });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    const question = testQuestion.trim();
    if (!question) {
      setStatus({ type: 'error', message: t('admin.chatSettings.testQuestionRequired') });
      return;
    }
    setTesting(true);
    setTestAnswer(null);
    setTestDebug(null);
    setStatus(null);
    try {
      const res = await fetch('/api/admin/chat-settings/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          question,
          language: i18n.language,
          settings: form,
          debug: debugMode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus({ type: 'error', message: data.error || t('admin.chatSettings.testError') });
        return;
      }
      if (debugMode && data.debug && Array.isArray(data.debug.chunks)) {
        setTestDebug(data.debug as TestDebug);
      }
      const text = Array.isArray(data.blocks)
        ? data.blocks
            .filter((b: { type?: string; content?: string }) => b.type === 'text' && b.content)
            .map((b: { content: string }) => b.content)
            .join('\n\n')
        : '';
      setTestAnswer(text || t('admin.chatSettings.testEmpty'));
    } catch {
      setStatus({ type: 'error', message: t('admin.chatSettings.testError') });
    } finally {
      setTesting(false);
    }
  };

  const handleRevert = async () => {
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch('/api/admin/chat-settings/revert', {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus({ type: 'error', message: data.error || t('admin.chatSettings.revertError') });
        return;
      }
      if (data.settings) {
        const next = data.settings as ChatSettings;
        setForm(next);
        setCustomModel(!CHAT_MODEL_OPTIONS.some((m) => m.id === next.model));
      }
      setHasPrevious(Boolean(data.hasPrevious));
      setStatus({ type: 'success', message: t('admin.chatSettings.revertSuccess') });
    } catch {
      setStatus({ type: 'error', message: t('admin.chatSettings.revertError') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminShell className="max-w-3xl">
      <Link href="/admin/dashboard" className={`${adminLinkBack} mb-6`}>
        <ArrowLeft size={16} aria-hidden />
        {t('admin.changePassword.back')}
      </Link>

      <div className={`${adminCard} p-6 md:p-8`}>
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
            <MessageSquare size={20} strokeWidth={1.75} />
          </span>
          <div>
            <h1 className="font-display text-2xl font-medium tracking-tight text-ink">
              {t('admin.chatSettings.title')}
            </h1>
            <p className="mt-1 text-[13px] text-ink-muted">{t('admin.chatSettings.description')}</p>
          </div>
        </div>

        {loading ? (
          <p className={adminLoadingState}>{t('admin.chatSettings.loading')}</p>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
            {missingTable && (
              <p className={`${adminAlertError} flex items-start gap-2`} role="alert">
                <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
                {t('admin.chatSettings.missingTable')}
              </p>
            )}
            {status && (
              <p
                className={`${status.type === 'success' ? adminAlertSuccess : adminAlertError} flex items-start gap-2`}
                role="status"
              >
                {status.type === 'success' ? (
                  <CheckCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
                ) : (
                  <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
                )}
                {status.message}
              </p>
            )}

            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-editorial border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
              <span>
                <span className="block text-sm font-medium text-ink">{t('admin.chatSettings.enabled')}</span>
                <span className="mt-0.5 block text-[12.5px] text-ink-muted">
                  {t('admin.chatSettings.enabledHint')}
                </span>
              </span>
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>

            <AdminFormSection label={t('admin.chatSettings.model')} htmlFor="chat-model">
              <p className="-mt-1 mb-2 text-[12px] text-ink-muted">{t('admin.chatSettings.modelHint')}</p>
              <select
                id="chat-model"
                className={adminSelect}
                value={customModel ? '__custom__' : form.model}
                onChange={(e) => {
                  const value = e.target.value;
                  if (value === '__custom__') {
                    setCustomModel(true);
                    return;
                  }
                  setCustomModel(false);
                  const cap = getChatModelCapabilities(value);
                  setForm((f) => ({
                    ...f,
                    model: value,
                    maxTokens: Math.min(f.maxTokens, cap.maxOutputTokens),
                    reasoningEffort: cap.supportsReasoning
                      ? cap.reasoningEfforts.includes(f.reasoningEffort as (typeof cap.reasoningEfforts)[number])
                        ? f.reasoningEffort
                        : (cap.reasoningEfforts[1] ?? cap.reasoningEfforts[0] ?? '')
                      : '',
                  }));
                }}
              >
                {CHAT_MODEL_OPTIONS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.id})
                  </option>
                ))}
                <option value="__custom__">{t('admin.chatSettings.customModel')}</option>
              </select>
              {customModel && (
                <input
                  className={`${adminInput} mt-2`}
                  value={form.model}
                  onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))}
                  placeholder="gpt-4.1-mini"
                />
              )}
            </AdminFormSection>

            <div>
              <p className={adminLabel}>{t('admin.chatSettings.tone')}</p>
              <p className="-mt-1 mb-2 text-[12px] text-ink-muted">{t('admin.chatSettings.toneHint')}</p>
              <div className="flex flex-wrap gap-2">
                {CHAT_REPLY_TONES.map((tone) => (
                  <button
                    key={tone}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        tone,
                        temperature: capabilities.supportsTemperature
                          ? CHAT_TONE_TEMPERATURE[tone]
                          : f.temperature,
                      }))
                    }
                    className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                      form.tone === tone
                        ? 'bg-ink text-cream'
                        : 'border border-[var(--border)] bg-[var(--surface)] text-ink-muted hover:text-ink'
                    }`}
                  >
                    {t(`admin.chatSettings.tones.${tone}`)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className={adminLabel}>{t('admin.chatSettings.length')}</p>
              <p className="-mt-1 mb-2 text-[12px] text-ink-muted">{t('admin.chatSettings.lengthHint')}</p>
              <div className="flex flex-wrap gap-2">
                {CHAT_REPLY_LENGTHS.map((length) => (
                  <button
                    key={length}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        length,
                        maxTokens: Math.min(CHAT_LENGTH_MAX_TOKENS[length], capabilities.maxOutputTokens),
                      }))
                    }
                    className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                      form.length === length
                        ? 'bg-ink text-cream'
                        : 'border border-[var(--border)] bg-[var(--surface)] text-ink-muted hover:text-ink'
                    }`}
                  >
                    {t(`admin.chatSettings.lengths.${length}`)}
                  </button>
                ))}
              </div>
            </div>

            <AdminFormSection label={t('admin.chatSettings.displayName')} htmlFor="chat-display-name">
              <input
                id="chat-display-name"
                type="text"
                maxLength={80}
                value={form.displayName}
                onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
                className={adminInput}
              />
            </AdminFormSection>

            <AdminFormSection label={t('admin.chatSettings.systemPrompt')} htmlFor="chat-system-prompt">
              <p className="-mt-1 mb-2 text-[12px] text-ink-muted">{t('admin.chatSettings.systemPromptHint')}</p>
              <textarea
                id="chat-system-prompt"
                value={form.systemPrompt}
                onChange={(e) => setForm((f) => ({ ...f, systemPrompt: e.target.value }))}
                className={`${adminTextarea} min-h-[220px]`}
                required
              />
            </AdminFormSection>

            <div>
              <label htmlFor="chat-max-tokens" className={adminLabel}>
                {t('admin.chatSettings.maxTokens')}
              </label>
              <div className="mb-2 flex flex-wrap gap-2">
                {CHAT_TOKEN_PRESETS.filter((n) => n <= capabilities.maxOutputTokens).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, maxTokens: n }))}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                      form.maxTokens === n
                        ? 'bg-ink text-cream'
                        : 'border border-[var(--border)] text-ink-muted'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <input
                id="chat-max-tokens"
                type="number"
                min={256}
                max={capabilities.maxOutputTokens}
                step={64}
                value={form.maxTokens}
                onChange={(e) => setForm((f) => ({ ...f, maxTokens: Number(e.target.value) }))}
                className={adminInput}
              />
              <p className="mt-1 text-[12px] text-ink-muted">
                {t('admin.chatSettings.maxTokensHint', { max: capabilities.maxOutputTokens })}
              </p>
            </div>

            <div>
              <label htmlFor="chat-temperature" className={adminLabel}>
                {t('admin.chatSettings.temperature')} ({form.temperature.toFixed(2)})
              </label>
              <input
                id="chat-temperature"
                type="range"
                min={0}
                max={2}
                step={0.05}
                disabled={!capabilities.supportsTemperature}
                value={form.temperature}
                onChange={(e) => setForm((f) => ({ ...f, temperature: Number(e.target.value) }))}
                className="w-full accent-[var(--accent)] disabled:opacity-40"
              />
              {!capabilities.supportsTemperature && (
                <p className="mt-1 text-[12px] text-ink-muted">{t('admin.chatSettings.temperatureUnsupported')}</p>
              )}
            </div>

            {capabilities.supportsReasoning && (
              <div>
                <p className={adminLabel}>{t('admin.chatSettings.reasoning')}</p>
                <p className="-mt-1 mb-2 text-[12px] text-ink-muted">{t('admin.chatSettings.reasoningHint')}</p>
                <div className="flex flex-wrap gap-2">
                  {capabilities.reasoningEfforts.map((effort) => (
                    <button
                      key={effort}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, reasoningEffort: effort }))}
                      className={`rounded-full px-4 py-2 text-sm font-medium ${
                        form.reasoningEffort === effort
                          ? 'bg-ink text-cream'
                          : 'border border-[var(--border)] bg-[var(--surface)] text-ink-muted'
                      }`}
                    >
                      {t(`admin.chatSettings.reasoningEfforts.${effort}`)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className={adminLabel}>{t('admin.chatSettings.chunkCount')}</p>
              <p className="-mt-1 mb-2 text-[12px] text-ink-muted">{t('admin.chatSettings.chunkCountHint')}</p>
              <div className="mb-2 flex flex-wrap gap-2">
                {CHAT_CHUNK_PRESETS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, chunkCount: n }))}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                      form.chunkCount === n
                        ? 'bg-ink text-cream'
                        : 'border border-[var(--border)] text-ink-muted'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={3}
                max={30}
                value={form.chunkCount}
                onChange={(e) => setForm((f) => ({ ...f, chunkCount: Number(e.target.value) }))}
                className={adminInput}
              />
            </div>

            <div>
              <label htmlFor="chat-threshold" className={adminLabel}>
                {t('admin.chatSettings.similarity')} ({form.similarityThreshold.toFixed(2)})
              </label>
              <p className="-mt-1 mb-2 text-[12px] text-ink-muted">{t('admin.chatSettings.similarityHint')}</p>
              <input
                id="chat-threshold"
                type="range"
                min={0.05}
                max={0.85}
                step={0.01}
                value={form.similarityThreshold}
                onChange={(e) => setForm((f) => ({ ...f, similarityThreshold: Number(e.target.value) }))}
                className="w-full accent-[var(--accent)]"
              />
            </div>

            <AdminFormSection label={t('admin.chatSettings.testQuestion')} htmlFor="chat-test-question">
              <p className="-mt-1 mb-2 text-[12px] text-ink-muted">{t('admin.chatSettings.testHint')}</p>
              <textarea
                id="chat-test-question"
                value={testQuestion}
                onChange={(e) => setTestQuestion(e.target.value)}
                className={`${adminTextarea} min-h-[80px]`}
                placeholder={t('admin.chatSettings.testPlaceholder')}
              />
              <label className="mt-3 flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={debugMode}
                  onChange={(e) => setDebugMode(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
                />
                <span>
                  <span className="block text-sm font-medium text-ink">{t('admin.chatSettings.debugMode')}</span>
                  <span className="mt-0.5 block text-[12.5px] text-ink-muted">
                    {t('admin.chatSettings.debugModeHint')}
                  </span>
                </span>
              </label>
              <button
                type="button"
                className={`${adminBtnSecondary} mt-2`}
                disabled={testing || saving}
                onClick={() => void handleTest()}
              >
                {testing ? t('admin.chatSettings.testing') : t('admin.chatSettings.test')}
              </button>
              {testAnswer && (
                <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3 text-[13px] leading-relaxed text-ink">
                  {testAnswer}
                </pre>
              )}
              {testDebug && (
                <div className="mt-3 space-y-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3 text-[13px] text-ink">
                  <p className="text-[12.5px] text-ink-muted">
                    {testDebug.sentToModel
                      ? t('admin.chatSettings.debugSent')
                      : t('admin.chatSettings.debugNotSent')}
                  </p>
                  <dl className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <dt className="text-[11px] uppercase tracking-wide text-ink-faint">
                        {t('admin.chatSettings.debugEmbedding')}
                      </dt>
                      <dd className="mt-0.5 font-medium">{testDebug.embeddingModel}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] uppercase tracking-wide text-ink-faint">
                        {t('admin.chatSettings.debugRoute')}
                      </dt>
                      <dd className="mt-0.5 font-medium">
                        {t(`admin.chatSettings.debugRoutes.${testDebug.route}`, {
                          defaultValue: testDebug.route,
                        })}
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-[11px] uppercase tracking-wide text-ink-faint">
                        {t('admin.chatSettings.debugQuery')}
                      </dt>
                      <dd className="mt-0.5 whitespace-pre-wrap">{testDebug.embeddedQuery}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-[11px] uppercase tracking-wide text-ink-faint">
                        {t('admin.chatSettings.debugRpcs')}
                      </dt>
                      <dd className="mt-0.5 font-medium">
                        {testDebug.rpcs.length > 0
                          ? testDebug.rpcs.join(', ')
                          : t('admin.chatSettings.debugNoRpc')}
                      </dd>
                    </div>
                    {testDebug.catalogBooks.length > 0 && (
                      <div className="sm:col-span-2">
                        <dt className="text-[11px] uppercase tracking-wide text-ink-faint">
                          {t('admin.chatSettings.debugCatalog')}
                        </dt>
                        <dd className="mt-0.5">{testDebug.catalogBooks.map((book) => book.title).join(', ')}</dd>
                      </div>
                    )}
                  </dl>
                  <div>
                    <p className="text-[11px] uppercase tracking-wide text-ink-faint">
                      {t('admin.chatSettings.debugChunks')} ({testDebug.chunks.length})
                    </p>
                    {testDebug.chunks.length === 0 ? (
                      <p className="mt-1 text-ink-muted">{t('admin.chatSettings.debugEmpty')}</p>
                    ) : (
                      <ol className="mt-2 space-y-2">
                        {testDebug.chunks.map((chunk) => {
                          const pageShown = chunk.pageNumber != null && chunk.pageNumber > 0;
                          return (
                            <li
                              key={`${chunk.rank}-${chunk.id}`}
                              className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elev)] p-3"
                            >
                              <p className="font-medium">
                                {chunk.rank}. {chunk.bookTitle}
                              </p>
                              <p className="mt-1 text-[12px] text-ink-muted">
                                {t('admin.chatSettings.debugSimilarity')}: {chunk.similarity.toFixed(4)}
                                {' · '}
                                {t('admin.chatSettings.debugPage')}:{' '}
                                {pageShown ? chunk.pageNumber : t('admin.chatSettings.debugNoPage')}
                                {!pageShown ? ` (${t('admin.chatSettings.debugPageOmitted')})` : ''}
                                {' · '}
                                {t(`admin.chatSettings.debugOrigins.${chunk.origin}`, {
                                  defaultValue: chunk.origin,
                                })}
                              </p>
                              <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap text-[12.5px] leading-relaxed">
                                {chunk.content}
                              </pre>
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </div>
                  {testDebug.sourcesContext && (
                    <details>
                      <summary className="cursor-pointer text-[12.5px] font-medium text-ink-muted">
                        {t('admin.chatSettings.debugSources')}
                      </summary>
                      <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap text-[12.5px] leading-relaxed">
                        {testDebug.sourcesContext}
                      </pre>
                    </details>
                  )}
                </div>
              )}
            </AdminFormSection>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
              <button
                type="button"
                className={adminBtnSecondary}
                disabled={saving || testing}
                onClick={() => {
                  setForm(DEFAULT_CHAT_SETTINGS);
                  setCustomModel(false);
                  setStatus(null);
                }}
              >
                {t('admin.chatSettings.reset')}
              </button>
              <button
                type="button"
                className={adminBtnSecondary}
                disabled={saving || testing || !hasPrevious}
                onClick={() => void handleRevert()}
              >
                {t('admin.chatSettings.revert')}
              </button>
              <button type="submit" disabled={saving || testing} className={adminBtnPrimary}>
                {saving ? t('admin.chatSettings.saving') : t('admin.chatSettings.save')}
              </button>
            </div>
          </form>
        )}
      </div>
    </AdminShell>
  );
};

export default ChatSettingsPage;
