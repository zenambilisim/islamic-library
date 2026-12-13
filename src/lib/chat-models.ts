import type { ChatReasoningEffort } from '@/lib/chat-settings-defaults';

export interface ChatModelOption {
  id: string;
  label: string;
  supportsTemperature: boolean;
  supportsReasoning: boolean;
  reasoningEfforts: ChatReasoningEffort[];
  maxOutputTokens: number;
}

/** Responses API ile kullanılan cevap modelleri. Embedding modeli buraya eklenmez. */
export const CHAT_MODEL_OPTIONS: ChatModelOption[] = [
  {
    id: 'gpt-4o-mini',
    label: 'GPT-4o mini',
    supportsTemperature: true,
    supportsReasoning: false,
    reasoningEfforts: [],
    maxOutputTokens: 16384,
  },
  {
    id: 'gpt-4o',
    label: 'GPT-4o',
    supportsTemperature: true,
    supportsReasoning: false,
    reasoningEfforts: [],
    maxOutputTokens: 16384,
  },
  {
    id: 'gpt-4.1-mini',
    label: 'GPT-4.1 mini',
    supportsTemperature: true,
    supportsReasoning: false,
    reasoningEfforts: [],
    maxOutputTokens: 32768,
  },
  {
    id: 'gpt-4.1',
    label: 'GPT-4.1',
    supportsTemperature: true,
    supportsReasoning: false,
    reasoningEfforts: [],
    maxOutputTokens: 32768,
  },
  {
    id: 'gpt-5-mini',
    label: 'GPT-5 mini',
    supportsTemperature: false,
    supportsReasoning: true,
    reasoningEfforts: ['minimal', 'low', 'medium', 'high'],
    maxOutputTokens: 128000,
  },
  {
    id: 'gpt-5',
    label: 'GPT-5',
    supportsTemperature: false,
    supportsReasoning: true,
    reasoningEfforts: ['minimal', 'low', 'medium', 'high'],
    maxOutputTokens: 128000,
  },
  {
    id: 'o4-mini',
    label: 'o4-mini',
    supportsTemperature: false,
    supportsReasoning: true,
    reasoningEfforts: ['low', 'medium', 'high'],
    maxOutputTokens: 100000,
  },
  {
    id: 'o3',
    label: 'o3',
    supportsTemperature: false,
    supportsReasoning: true,
    reasoningEfforts: ['low', 'medium', 'high'],
    maxOutputTokens: 100000,
  },
];

const UNKNOWN_MODEL: Omit<ChatModelOption, 'id' | 'label'> = {
  supportsTemperature: true,
  supportsReasoning: true,
  reasoningEfforts: ['none', 'minimal', 'low', 'medium', 'high'],
  maxOutputTokens: 128000,
};

export function getChatModelCapabilities(modelId: string): ChatModelOption {
  const id = modelId.trim();
  const known = CHAT_MODEL_OPTIONS.find((m) => m.id === id);
  if (known) return known;
  return { id, label: id, ...UNKNOWN_MODEL };
}

export function clampMaxOutputTokens(modelId: string, tokens: number): number {
  const max = getChatModelCapabilities(modelId).maxOutputTokens;
  return Math.min(max, Math.max(256, Math.round(tokens)));
}
