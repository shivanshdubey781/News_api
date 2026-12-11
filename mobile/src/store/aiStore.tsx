import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import type { Article, AiMessage } from '../types';

interface AiStoreValue {
  isOpen: boolean;
  context: Article | null;
  messages: AiMessage[];
  open: (article?: Article) => void;
  close: () => void;
  setContext: (article: Article | null) => void;
  clearMessages: () => void;
  addMessage: (msg: AiMessage) => void;
  updateLastAssistantMessage: (content: string, done?: boolean) => void;
  setLastMessageCitations: (citations: import('../types').Citation[], unverified?: boolean) => void;
}

const AiStoreContext = createContext<AiStoreValue>({
  isOpen: false,
  context: null,
  messages: [],
  open: () => {},
  close: () => {},
  setContext: () => {},
  clearMessages: () => {},
  addMessage: () => {},
  updateLastAssistantMessage: () => {},
  setLastMessageCitations: () => {},
});

export function AiStoreProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [context, setContext] = useState<Article | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const msgRef = useRef(messages);
  msgRef.current = messages;

  const open = useCallback((article?: Article) => {
    if (context?.id !== article?.id) setMessages([]);
    setContext(article ?? null);
    setIsOpen(true);
  }, [context?.id]);

  const close = useCallback(() => setIsOpen(false), []);

  const clearMessages = useCallback(() => setMessages([]), []);

  const addMessage = useCallback((msg: AiMessage) => {
    setMessages((prev) => [...prev, msg]);
  }, []);

  const updateLastAssistantMessage = useCallback(
    (token: string, _done?: boolean) => {
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (!last || last.role !== 'assistant') return prev;
        return [
          ...prev.slice(0, -1),
          { ...last, content: last.content + token, isStreaming: !_done },
        ];
      });
    },
    [],
  );

  const setLastMessageCitations = useCallback(
    (citations: import('../types').Citation[], unverified?: boolean) => {
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (!last || last.role !== 'assistant') return prev;
        const isUnverified = typeof unverified === 'boolean' ? unverified : false;
        return [
          ...prev.slice(0, -1),
          { ...last, citations, unverified: isUnverified, isStreaming: false },
        ];
      });
    },
    [],
  );

  return (
    <AiStoreContext.Provider
      value={{
        isOpen,
        context,
        messages,
        open,
        close,
        setContext,
        clearMessages,
        addMessage,
        updateLastAssistantMessage,
        setLastMessageCitations,
      }}
    >
      {children}
    </AiStoreContext.Provider>
  );
}

export const useAiStore = () => useContext(AiStoreContext);

