import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseConfigured, supabase } from '@/lib/supabase-server';
import { generateChatBlocks, isChatRagConfigured } from '@/lib/chat-rag';
import { normalizeChatSettings } from '@/lib/chat-settings';
import type { ChatSettings } from '@/lib/chat-settings-defaults';

export const runtime = 'nodejs';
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

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!isChatRagConfigured()) {
    return NextResponse.json({ error: 'Chat servisi yapılandırılmamış.' }, { status: 503 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    question?: unknown;
    language?: unknown;
    settings?: Partial<ChatSettings>;
    debug?: unknown;
  };
  const question = typeof body.question === 'string' ? body.question.trim() : '';
  if (!question) {
    return NextResponse.json({ error: 'Test sorusu gerekli.' }, { status: 400 });
  }

  const settings = normalizeChatSettings(body.settings ?? {});
  const language = typeof body.language === 'string' ? body.language : 'tr';
  const debug = body.debug === true;

  try {
    const started = Date.now();
    if (debug) {
      const result = await generateChatBlocks({
        message: question,
        language,
        settingsOverride: settings,
        ignoreEnabled: true,
        includeDebug: true,
      });
      return NextResponse.json({
        blocks: result.blocks,
        debug: result.debug,
        elapsedMs: Date.now() - started,
        model: settings.model,
      });
    }

    const blocks = await generateChatBlocks({
      message: question,
      language,
      settingsOverride: settings,
      ignoreEnabled: true,
    });
    return NextResponse.json({
      blocks,
      elapsedMs: Date.now() - started,
      model: settings.model,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Test başarısız.';
    console.error('POST /api/admin/chat-settings/test:', err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
