'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Book } from '@/types';
import HikmeChatPanel from '@/components/chat/HikmeChatPanel';
import ChatPearl from '@/components/chat/ChatPearl';

interface ChatBooksContextValue {
  getBooksByIds: (ids: string[]) => Promise<Book[]>;
}

const ChatBooksContext = createContext<ChatBooksContextValue>({
  getBooksByIds: async () => [],
});

export function useChatBooks() {
  return useContext(ChatBooksContext);
}

interface ChatUiSettings {
  enabled: boolean;
  displayName: string;
}

const ChatUiContext = createContext<ChatUiSettings>({ enabled: true, displayName: '' });

export function useChatUiSettings() {
  return useContext(ChatUiContext);
}

export function ChatUiSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<ChatUiSettings>({ enabled: true, displayName: '' });

  useEffect(() => {
    let cancelled = false;
    void fetch('/api/chat/settings')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setSettings({
          enabled: data.enabled !== false,
          displayName: typeof data.displayName === 'string' ? data.displayName : '',
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return <ChatUiContext.Provider value={settings}>{children}</ChatUiContext.Provider>;
}

/** In-memory cache ile kitapları ID'ye göre talep üzerine çeker. */
export function HikmeChatBooksProvider({ children }: { children: ReactNode }) {
  const cacheRef = useRef<Map<string, Book>>(new Map());

  const getBooksByIds = useCallback(async (ids: string[]): Promise<Book[]> => {
    const cache = cacheRef.current;
    const missing = ids.filter((id) => !cache.has(id));

    if (missing.length > 0) {
      try {
        const res = await fetch(`/api/books?ids=${missing.join(',')}`);
        if (res.ok) {
          const data = await res.json();
          const books: Book[] = Array.isArray(data.books) ? data.books : [];
          for (const book of books) {
            cache.set(book.id, book);
          }
        }
      } catch {
        // cache'de olanlarla devam et
      }
    }

    return ids.map((id) => cache.get(id)).filter(Boolean) as Book[];
  }, []);

  return (
    <ChatBooksContext.Provider value={{ getBooksByIds }}>
      {children}
    </ChatBooksContext.Provider>
  );
}

export function GlobalHikmeChatSidebar() {
  return (
    <aside className="site-chat-column" aria-label="Hikme chat">
      <HikmeChatPanel className="h-full" />
    </aside>
  );
}

export function GlobalHikmeChatMobile() {
  const [mobileChatOpen, setMobileChatOpen] = useState(false);

  return (
    <>
      <ChatPearl onClick={() => setMobileChatOpen(true)} />
      {mobileChatOpen && (
        <div className="mobile-chat-overlay fixed inset-0 z-[100] flex flex-col bg-cream p-3 pt-[calc(var(--header-h)+8px)] min-[1180px]:hidden">
          <HikmeChatPanel
            isMobile
            onClose={() => setMobileChatOpen(false)}
            className="h-full"
          />
        </div>
      )}
    </>
  );
}
