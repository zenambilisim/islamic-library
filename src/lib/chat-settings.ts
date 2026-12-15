import { supabaseAdmin } from '@/lib/supabase-server';
import {
  DEFAULT_CHAT_SETTINGS,
  isChatReasoningEffort,
  isChatReplyLength,
  isChatReplyTone,
  type ChatSettings,
} from '@/lib/chat-settings-defaults';
import { clampMaxOutputTokens } from '@/lib/chat-models';

export {
  DEFAULT_CHAT_SETTINGS,
  DEFAULT_CHAT_SYSTEM_PROMPT,
  type ChatSettings,
} from '@/lib/chat-settings-defaults';

export interface ChatSettingsLoadResult {
  settings: ChatSettings;
  missingTable: boolean;
  hasPrevious: boolean;
}

function isMissingTableError(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  const msg = (error.message ?? '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === '42703' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function normalizeChatSettings(raw: Partial<ChatSettings> | null | undefined): ChatSettings {
  const displayName =
    typeof raw?.displayName === 'string' && raw.displayName.trim()
      ? raw.displayName.trim().slice(0, 80)
      : DEFAULT_CHAT_SETTINGS.displayName;
  const systemPrompt =
    typeof raw?.systemPrompt === 'string' && raw.systemPrompt.trim().length >= 20
      ? raw.systemPrompt.trim().slice(0, 16000)
      : DEFAULT_CHAT_SETTINGS.systemPrompt;
  const model =
    typeof raw?.model === 'string' && /^[a-zA-Z0-9._:-]{2,80}$/.test(raw.model.trim())
      ? raw.model.trim()
      : DEFAULT_CHAT_SETTINGS.model;
  const temperature =
    typeof raw?.temperature === 'number' && Number.isFinite(raw.temperature)
      ? clamp(raw.temperature, 0, 2)
      : DEFAULT_CHAT_SETTINGS.temperature;
  const maxTokens =
    typeof raw?.maxTokens === 'number' && Number.isFinite(raw.maxTokens)
      ? clampMaxOutputTokens(model, raw.maxTokens)
      : clampMaxOutputTokens(model, DEFAULT_CHAT_SETTINGS.maxTokens);
  const tone = isChatReplyTone(raw?.tone) ? raw.tone : DEFAULT_CHAT_SETTINGS.tone;
  const length = isChatReplyLength(raw?.length) ? raw.length : DEFAULT_CHAT_SETTINGS.length;
  const reasoningEffort = isChatReasoningEffort(raw?.reasoningEffort) ? raw.reasoningEffort : '';
  const chunkCount =
    typeof raw?.chunkCount === 'number' && Number.isFinite(raw.chunkCount)
      ? Math.round(clamp(raw.chunkCount, 3, 30))
      : DEFAULT_CHAT_SETTINGS.chunkCount;
  const similarityThreshold =
    typeof raw?.similarityThreshold === 'number' && Number.isFinite(raw.similarityThreshold)
      ? clamp(raw.similarityThreshold, 0.05, 0.85)
      : DEFAULT_CHAT_SETTINGS.similarityThreshold;

  return {
    enabled: raw?.enabled !== false,
    displayName,
    systemPrompt,
    temperature,
    maxTokens,
    tone,
    length,
    model,
    reasoningEffort,
    chunkCount,
    similarityThreshold,
  };
}

function rowToSettings(row: Record<string, unknown>): ChatSettings {
  return normalizeChatSettings({
    enabled: row.enabled !== false,
    displayName: typeof row.display_name === 'string' ? row.display_name : undefined,
    systemPrompt: typeof row.system_prompt === 'string' ? row.system_prompt : undefined,
    temperature: typeof row.temperature === 'number' ? row.temperature : Number(row.temperature),
    maxTokens: typeof row.max_tokens === 'number' ? row.max_tokens : Number(row.max_tokens),
    tone: isChatReplyTone(row.reply_tone) ? row.reply_tone : undefined,
    length: isChatReplyLength(row.reply_length) ? row.reply_length : undefined,
    model: typeof row.model === 'string' ? row.model : undefined,
    reasoningEffort: isChatReasoningEffort(row.reasoning_effort) ? row.reasoning_effort : '',
    chunkCount: typeof row.chunk_count === 'number' ? row.chunk_count : Number(row.chunk_count),
    similarityThreshold:
      typeof row.similarity_threshold === 'number'
        ? row.similarity_threshold
        : Number(row.similarity_threshold),
  });
}

let cache: { value: ChatSettingsLoadResult; at: number } | null = null;
const CACHE_MS = 15_000;

export function invalidateChatSettingsCache() {
  cache = null;
}

export async function getChatSettings(): Promise<ChatSettingsLoadResult> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;

  if (!supabaseAdmin) {
    const fallback = { settings: DEFAULT_CHAT_SETTINGS, missingTable: false, hasPrevious: false };
    cache = { value: fallback, at: Date.now() };
    return fallback;
  }

  const { data, error } = await supabaseAdmin.from('chat_settings').select('*').eq('id', 1).maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      const result = { settings: DEFAULT_CHAT_SETTINGS, missingTable: true, hasPrevious: false };
      cache = { value: result, at: Date.now() };
      return result;
    }
    console.error('getChatSettings:', error.message);
    const fallback = { settings: DEFAULT_CHAT_SETTINGS, missingTable: false, hasPrevious: false };
    cache = { value: fallback, at: Date.now() };
    return fallback;
  }

  const row = data as Record<string, unknown> | null;
  const result = {
    settings: row ? rowToSettings(row) : DEFAULT_CHAT_SETTINGS,
    missingTable: false,
    hasPrevious: Boolean(row?.previous_settings),
  };
  cache = { value: result, at: Date.now() };
  return result;
}

function settingsToRow(settings: ChatSettings, extra: Record<string, unknown> = {}) {
  return {
    id: 1,
    enabled: settings.enabled,
    display_name: settings.displayName,
    system_prompt: settings.systemPrompt,
    temperature: settings.temperature,
    max_tokens: settings.maxTokens,
    reply_tone: settings.tone,
    reply_length: settings.length,
    model: settings.model,
    reasoning_effort: settings.reasoningEffort || null,
    chunk_count: settings.chunkCount,
    similarity_threshold: settings.similarityThreshold,
    updated_at: new Date().toISOString(),
    ...extra,
  };
}

export async function saveChatSettings(
  patch: ChatSettings,
  opts?: { updatedBy?: string }
): Promise<{ settings: ChatSettings | null; error: string | null; missingTable: boolean; hasPrevious: boolean }> {
  if (!supabaseAdmin) {
    return { settings: null, error: 'Auth yapılandırılmamış.', missingTable: false, hasPrevious: false };
  }

  const settings = normalizeChatSettings(patch);
  const { data: existing } = await supabaseAdmin.from('chat_settings').select('*').eq('id', 1).maybeSingle();
  const previous = existing ? rowToSettings(existing as Record<string, unknown>) : null;

  const { data, error } = await supabaseAdmin
    .from('chat_settings')
    .upsert(
      settingsToRow(settings, {
        previous_settings: previous,
        updated_by: opts?.updatedBy ?? null,
      })
    )
    .select('*')
    .single();

  if (error) {
    if (isMissingTableError(error)) {
      return {
        settings: null,
        error: 'chat_settings tablosu eksik veya güncel değil. docs/chat-settings.sql dosyasını Supabase SQL Editor’de çalıştırın.',
        missingTable: true,
        hasPrevious: false,
      };
    }
    return { settings: null, error: error.message, missingTable: false, hasPrevious: Boolean(previous) };
  }

  invalidateChatSettingsCache();
  const saved = data ? rowToSettings(data as Record<string, unknown>) : settings;
  cache = { value: { settings: saved, missingTable: false, hasPrevious: Boolean(previous) }, at: Date.now() };
  return { settings: saved, error: null, missingTable: false, hasPrevious: Boolean(previous) };
}

export async function revertChatSettings(opts?: { updatedBy?: string }) {
  if (!supabaseAdmin) {
    return { settings: null, error: 'Auth yapılandırılmamış.', missingTable: false, hasPrevious: false };
  }

  const { data, error } = await supabaseAdmin.from('chat_settings').select('*').eq('id', 1).maybeSingle();
  if (error) {
    return {
      settings: null,
      error: isMissingTableError(error)
        ? 'chat_settings tablosu bulunamadı.'
        : error.message,
      missingTable: isMissingTableError(error),
      hasPrevious: false,
    };
  }

  const previousRaw = (data as Record<string, unknown> | null)?.previous_settings;
  if (!previousRaw || typeof previousRaw !== 'object') {
    return { settings: null, error: 'Geri alınacak önceki ayar yok.', missingTable: false, hasPrevious: false };
  }

  return saveChatSettings(normalizeChatSettings(previousRaw as Partial<ChatSettings>), opts);
}
