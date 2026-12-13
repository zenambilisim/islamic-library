import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseConfigured, supabase } from '@/lib/supabase-server';
import {
  getChatSettings,
  normalizeChatSettings,
  saveChatSettings,
} from '@/lib/chat-settings';
import type { ChatSettings } from '@/lib/chat-settings-defaults';
import { CHAT_MODEL_OPTIONS } from '@/lib/chat-models';

export const dynamic = 'force-dynamic';

async function requireAdmin(request: NextRequest) {
  if (!isSupabaseConfigured) {
    return { error: 'Auth yapılandırılmamış.', status: 503 as const };
  }
  const token = request.cookies.get('sb-auth-token')?.value;
  if (!token) {
    return { error: 'Oturum açmanız gerekir.', status: 401 as const };
  }
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return { error: 'Oturum süresi dolmuş olabilir. Lütfen tekrar giriş yapın.', status: 401 as const };
  }
  return { user: data.user };
}

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { settings, missingTable, hasPrevious } = await getChatSettings();
  return NextResponse.json({
    settings,
    missingTable,
    hasPrevious,
    models: CHAT_MODEL_OPTIONS,
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as Partial<ChatSettings>;
    const settings = normalizeChatSettings(body);
    const result = await saveChatSettings(settings, { updatedBy: auth.user.id });
    if (result.error || !result.settings) {
      return NextResponse.json(
        { error: result.error || 'Ayarlar kaydedilemedi.', missingTable: result.missingTable },
        { status: result.missingTable ? 503 : 400 }
      );
    }
    return NextResponse.json({
      settings: result.settings,
      missingTable: false,
      hasPrevious: result.hasPrevious,
    });
  } catch (err) {
    console.error('PATCH /api/admin/chat-settings:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Ayarlar kaydedilemedi.' },
      { status: 500 }
    );
  }
}
