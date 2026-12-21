import { useCallback, useEffect, useRef, useState } from 'react';
import {
  communityRepository,
  TutorOnlineError,
  type TutorHistoryMessage,
} from '@/data/repositories/communityRepository';
import type { PreguntaFrecuente, Recurso } from '@/data/supabase/types';
import { useSyncStore } from '@/store/useSyncStore';
import {
  FALLBACK_FAQ,
  FALLBACK_RESOURCES,
  mapTutorCardsToReferences,
  TUTOR_GUEST_REPLY,
  TUTOR_OFFLINE_REPLY,
  TUTOR_RATE_LIMIT_REPLY,
  TUTOR_UNAVAILABLE_REPLY,
  type TutorReferenceCard,
  type TutorSuggestion,
} from '../constants/tutorResources';

export interface TutorResourcesContentState {
  faq: PreguntaFrecuente[];
  recursos: Recurso[];
  refreshing: boolean;
  refresh: () => Promise<void>;
}

/**
 * Carga FAQ y recursos exclusivamente desde el catálogo local/empaquetado
 * y se actualiza automáticamente cuando termina una sincronización de catálogo.
 */
export function useTutorResourcesContent(): TutorResourcesContentState {
  const lastCatalogSyncAt = useSyncStore((s) => s.lastCatalogSyncAt);
  const [faq, setFaq] = useState<PreguntaFrecuente[]>(() => [...FALLBACK_FAQ]);
  const [recursos, setRecursos] = useState<Recurso[]>(() => [
    ...FALLBACK_RESOURCES,
  ]);
  const [refreshing, setRefreshing] = useState(false);

  const loadContent = useCallback(async () => {
    try {
      const content = await communityRepository.loadOfflineCommunityContent();
      if (Array.isArray(content.faq) && content.faq.length > 0) {
        setFaq(content.faq);
      }
      if (Array.isArray(content.recursos)) {
        setRecursos(content.recursos.length > 0 ? content.recursos : []);
      }
    } catch {
      // Los datos semilla locales permanecen disponibles sin conexión.
    }
  }, []);

  useEffect(() => {
    let active = true;
    void communityRepository
      .loadOfflineCommunityContent()
      .then((content) => {
        if (!active) return;
        if (Array.isArray(content.faq) && content.faq.length > 0) {
          setFaq(content.faq);
        }
        if (Array.isArray(content.recursos) && content.recursos.length > 0) {
          setRecursos(content.recursos);
        }
      })
      .catch(() => {
        // Los datos semilla locales permanecen disponibles sin conexión.
      });
    return () => {
      active = false;
    };
  }, [lastCatalogSyncAt]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadContent();
    } finally {
      setRefreshing(false);
    }
  }, [loadContent]);

  return { faq, recursos, refreshing, refresh };
}

export interface TutorChatMessage {
  id: string;
  role: 'user' | 'tutor';
  text: string;
  references: readonly TutorReferenceCard[];
  isError?: boolean;
}

const MAX_EPHEMERAL_HISTORY_MESSAGES = 6;

export function buildEphemeralTutorHistory(
  messages: readonly TutorChatMessage[],
): TutorHistoryMessage[] {
  const valid = messages.filter((msg) => !msg.isError && msg.text.trim().length > 0);
  return valid.slice(-MAX_EPHEMERAL_HISTORY_MESSAGES).map((msg) => ({
    role: msg.role === 'user' ? 'user' : 'assistant',
    text: msg.text.trim(),
  }));
}

export interface UseTutorChatOptions {
  isOnline?: boolean;
  isAuthenticated?: boolean;
}

export interface TutorChatController {
  messages: TutorChatMessage[];
  input: string;
  loading: boolean;
  requiresAuth: boolean;
  setInput: (value: string) => void;
  sendMessage: () => void;
  selectSuggestion: (suggestion: TutorSuggestion) => void;
  resetConversation: () => void;
  hasMessages: boolean;
}

export function useTutorChat(
  options: UseTutorChatOptions = {},
): TutorChatController {
  const isOnline = options.isOnline ?? true;
  const isAuthenticated = options.isAuthenticated ?? true;

  const [messages, setMessages] = useState<TutorChatMessage[]>([]);
  const [input, setInput] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [requiresAuth, setRequiresAuth] = useState<boolean>(false);

  const messagesRef = useRef<TutorChatMessage[]>([]);
  const nextIdRef = useRef(0);
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const createMessageId = useCallback((role: TutorChatMessage['role']) => {
    nextIdRef.current += 1;
    return `${role}-${nextIdRef.current}`;
  }, []);

  const appendExchange = useCallback(
    (
      userText: string,
      tutorText: string,
      references: readonly TutorReferenceCard[],
      isError: boolean = false,
    ) => {
      const userId = createMessageId('user');
      const tutorId = createMessageId('tutor');
      setMessages((prev) => [
        ...prev,
        {
          id: userId,
          role: 'user',
          text: userText,
          references: [],
          isError,
        },
        {
          id: tutorId,
          role: 'tutor',
          text: tutorText,
          references,
          isError,
        },
      ]);
    },
    [createMessageId],
  );

  const submitQuestion = useCallback(
    async (
      questionText: string,
      offlineFallbackReply?: { text: string; references: readonly TutorReferenceCard[] },
    ) => {
      const clean = questionText.trim();
      if (!clean || inFlightRef.current) return;

      if (!isAuthenticated) {
        setRequiresAuth(true);
        appendExchange(clean, TUTOR_GUEST_REPLY, [], true);
        return;
      }

      if (!isOnline) {
        if (offlineFallbackReply) {
          appendExchange(
            clean,
            offlineFallbackReply.text,
            offlineFallbackReply.references,
            false,
          );
          return;
        }
        appendExchange(clean, TUTOR_OFFLINE_REPLY, [], true);
        return;
      }

      const historyPayload = buildEphemeralTutorHistory(messagesRef.current);

      inFlightRef.current = true;
      setRequiresAuth(false);
      setLoading(true);

      const userId = createMessageId('user');
      setMessages((prev) => [
        ...prev,
        {
          id: userId,
          role: 'user',
          text: clean,
          references: [],
        },
      ]);

      try {
        const response = await communityRepository.askTutorOnline(clean, historyPayload);
        if (!mountedRef.current) return;

        const refs = mapTutorCardsToReferences(response.cards);
        const tutorId = createMessageId('tutor');
        setMessages((prev) => [
          ...prev,
          {
            id: tutorId,
            role: 'tutor',
            text: response.answer,
            references: refs,
          },
        ]);
      } catch (err) {
        if (!mountedRef.current) return;
        let replyText = TUTOR_UNAVAILABLE_REPLY;
        if (err instanceof TutorOnlineError) {
          if (err.code === 'UNAUTHORIZED') {
            setRequiresAuth(true);
            replyText = TUTOR_GUEST_REPLY;
          } else if (err.code === 'RATE_LIMITED') {
            replyText = TUTOR_RATE_LIMIT_REPLY;
          } else if (err.code === 'OFFLINE') {
            replyText = TUTOR_OFFLINE_REPLY;
          } else {
            replyText = err.message || TUTOR_UNAVAILABLE_REPLY;
          }
        }
        const tutorId = createMessageId('tutor');
        setMessages((prev) => [
          ...prev,
          {
            id: tutorId,
            role: 'tutor',
            text: replyText,
            references: [],
            isError: true,
          },
        ]);
      } finally {
        inFlightRef.current = false;
        if (mountedRef.current) {
          setLoading(false);
        }
      }
    },
    [appendExchange, createMessageId, isAuthenticated, isOnline],
  );

  const sendMessage = useCallback(() => {
    const clean = input.trim();
    if (!clean || inFlightRef.current) return;
    setInput('');
    void submitQuestion(clean);
  }, [input, submitQuestion]);

  const selectSuggestion = useCallback(
    (suggestion: TutorSuggestion) => {
      if (inFlightRef.current) return;
      setInput('');
      if (!isOnline && isAuthenticated) {
        appendExchange(
          suggestion.question,
          suggestion.reply.text,
          suggestion.reply.references,
        );
        return;
      }
      void submitQuestion(suggestion.question, suggestion.reply);
    },
    [appendExchange, isAuthenticated, isOnline, submitQuestion],
  );

  const resetConversation = useCallback(() => {
    if (inFlightRef.current) return;
    setMessages([]);
    setInput('');
    setRequiresAuth(false);
  }, []);

  return {
    messages,
    input,
    loading,
    requiresAuth,
    setInput,
    sendMessage,
    selectSuggestion,
    resetConversation,
    hasMessages: messages.length > 0,
  };
}
