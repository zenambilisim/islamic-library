import { NextResponse } from 'next/server';
import { getChatSettings } from '@/lib/chat-settings';

export const dynamic = 'force-dynamic';

/** Public: sohbet panelinin görünürlüğü ve asistan adı. */
export async function GET() {
  const { settings } = await getChatSettings();
  return NextResponse.json({
    enabled: settings.enabled,
    displayName: settings.displayName,
  });
}
