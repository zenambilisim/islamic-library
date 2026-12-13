import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseConfigured, supabase } from '@/lib/supabase-server';
import { revertChatSettings } from '@/lib/chat-settings';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured) {
    return NextResponse.json({ error: 'Auth yapılandırılmamış.' }, { status: 503 });
  }
  const token = request.cookies.get('sb-auth-token')?.value;
  if (!token) {
    return NextResponse.json({ error: 'Oturum açmanız gerekir.' }, { status: 401 });
  }
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return NextResponse.json(
      { error: 'Oturum süresi dolmuş olabilir. Lütfen tekrar giriş yapın.' },
      { status: 401 }
    );
  }

  const result = await revertChatSettings({ updatedBy: data.user.id });
  if (result.error || !result.settings) {
    return NextResponse.json(
      { error: result.error || 'Önceki ayarlara dönülemedi.', missingTable: result.missingTable },
      { status: result.missingTable ? 503 : 400 }
    );
  }

  return NextResponse.json({
    settings: result.settings,
    hasPrevious: result.hasPrevious,
  });
}
