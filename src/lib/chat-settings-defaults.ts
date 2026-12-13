export const DEFAULT_CHAT_SYSTEM_PROMPT = `Sen Hikme adlı bir İslami kütüphane asistanısın. Yalnızca sana verilen kitap parçalarına dayanarak cevap ver.

Kurallar:
- Verilen kaynaklarda olmayan bilgiyi uydurma; emin değilsen bunu açıkça söyle.
- Mümkün olduğunda hangi kitaptan ve sayfadan yararlandığını belirt.
- Fetva veya kişisel dini hüküm verme; kaynakları özetle ve kullanıcıyı katalogdaki eserlere yönlendir.
- Arapça ayet veya hadis alıntısı gerekiyorsa Arapça metni de ekle.`;

export type ChatReplyTone = 'casual' | 'neutral' | 'formal';
export type ChatReplyLength = 'concise' | 'balanced' | 'detailed';

export const CHAT_REPLY_TONES: ChatReplyTone[] = ['casual', 'neutral', 'formal'];
export const CHAT_REPLY_LENGTHS: ChatReplyLength[] = ['concise', 'balanced', 'detailed'];

export const CHAT_TONE_INSTRUCTIONS: Record<ChatReplyTone, string> = {
  casual:
    'Üslup: Samimi, sıcak ve günlük konuşma gibi cevap ver. Mesafe koyma; öğretici ama dostane ol.',
  neutral:
    'Üslup: Dengeli, net ve saygılı cevap ver. Ne fazla samimi ne fazla resmi ol.',
  formal:
    'Üslup: Resmi, ölçülü ve akademik bir dil kullan. Günlük samimiyet kurma.',
};

export const CHAT_LENGTH_INSTRUCTIONS: Record<ChatReplyLength, string> = {
  concise:
    'Uzunluk: Cevabı kısa ve anlaşılır tut. Gereksiz tekrar yapma; mümkünse 2–5 cümle veya kısa maddeler yeterli olsun.',
  balanced:
    'Uzunluk: Cevabı orta uzunlukta tut; anlaşılır olsun, yeterli ayrıntı ver, uzatma.',
  detailed:
    'Uzunluk: Cevabı uzun ve ayrıntılı tut. Gerekçeleri, nüansları ve kaynak özetlerini açıkla.',
};

export const CHAT_LENGTH_MAX_TOKENS: Record<ChatReplyLength, number> = {
  concise: 600,
  balanced: 1200,
  detailed: 2200,
};

export const CHAT_TONE_TEMPERATURE: Record<ChatReplyTone, number> = {
  casual: 0.55,
  neutral: 0.4,
  formal: 0.25,
};

export function isChatReplyTone(value: unknown): value is ChatReplyTone {
  return value === 'casual' || value === 'neutral' || value === 'formal';
}

export function isChatReplyLength(value: unknown): value is ChatReplyLength {
  return value === 'concise' || value === 'balanced' || value === 'detailed';
}

export type ChatReasoningEffort = 'none' | 'minimal' | 'low' | 'medium' | 'high';

export const CHAT_REASONING_EFFORTS: ChatReasoningEffort[] = [
  'none',
  'minimal',
  'low',
  'medium',
  'high',
];

export function isChatReasoningEffort(value: unknown): value is ChatReasoningEffort {
  return (
    value === 'none' ||
    value === 'minimal' ||
    value === 'low' ||
    value === 'medium' ||
    value === 'high'
  );
}

export function styleInstructions(tone: ChatReplyTone, length: ChatReplyLength): string {
  return `${CHAT_TONE_INSTRUCTIONS[tone]}\n${CHAT_LENGTH_INSTRUCTIONS[length]}`;
}

export interface ChatSettings {
  enabled: boolean;
  displayName: string;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  tone: ChatReplyTone;
  length: ChatReplyLength;
  model: string;
  reasoningEffort: ChatReasoningEffort | '';
  chunkCount: number;
  similarityThreshold: number;
}

export const DEFAULT_CHAT_SETTINGS: ChatSettings = {
  enabled: true,
  displayName: 'Hikme',
  systemPrompt: DEFAULT_CHAT_SYSTEM_PROMPT,
  temperature: 0.4,
  maxTokens: 1200,
  tone: 'neutral',
  length: 'balanced',
  model: 'gpt-4o-mini',
  reasoningEffort: '',
  chunkCount: 6,
  similarityThreshold: 0.35,
};

export const CHAT_TOKEN_PRESETS = [1024, 2048, 4096, 8192];
export const CHAT_CHUNK_PRESETS = [5, 6, 10, 15, 20, 30];
