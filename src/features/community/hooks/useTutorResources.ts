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

  const loadContent = useCallback(async (isCancelled?: () => boolean) => {
    try {
      const content = await communityRepository.loadOfflineCommunityContent();
      if (isCancelled?.()) return;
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
    void loadContent(() => !active);
    return () => {
      active = false;
    };
  }, [lastCatalogSyncAt, loadContent]);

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
  cardKeys?: readonly string[];
  retryQuestion?: string;
  isError?: boolean;
}

const MAX_EPHEMERAL_HISTORY_MESSAGES = 6;
const CARD_SUPPRESSION_TURNS = 3;

const EXPLICIT_RESOURCE_REQUEST_REGEX =
  /\b(?:abre|abrir|muestrame|muestra|ver\s+(?:el|la)?\s*(?:ficha|articulo|diccionario|mapa|recurso|camara)|dame\s+(?:la\s+)?(?:ficha|tarjeta)|ir\s+al?\s+(?:diccionario|mapa|articulo|recurso))\b/i;

export function buildEphemeralTutorHistory(
  messages: readonly TutorChatMessage[],
): TutorHistoryMessage[] {
  const valid = messages.filter((msg) => !msg.isError && msg.text.trim().length > 0);
  return valid.slice(-MAX_EPHEMERAL_HISTORY_MESSAGES).map((msg) => ({
    role: msg.role === 'user' ? 'user' : 'assistant',
    text: msg.text.trim(),
  }));
}

export function collectRecentTutorCardKeys(
  messages: readonly TutorChatMessage[],
  windowTurns: number = CARD_SUPPRESSION_TURNS,
): string[] {
  const recentTutorMsgs = messages
    .filter((msg) => msg.role === 'tutor' && !msg.isError)
    .slice(-windowTurns);
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const msg of recentTutorMsgs) {
    for (const key of msg.cardKeys ?? []) {
      if (key && !seen.has(key)) {
        seen.add(key);
        keys.push(key);
      }
    }
  }
  return keys.slice(0, 12);
}

export interface UseTutorChatOptions {
  isOnline?: boolean;
  isAuthenticated?: boolean;
  sessionKey?: string;
}

export interface TutorChatController {
  messages: TutorChatMessage[];
  loading: boolean;
  requiresAuth: boolean;
  sendQuestionText: (text: string) => void;
  retryQuestion: (text: string) => void;
  cancelInFlight: () => void;
  selectSuggestion: (suggestion: TutorSuggestion) => void;
  resetConversation: () => void;
  hasMessages: boolean;
}

export function useTutorChat(
  options: UseTutorChatOptions = {},
): TutorChatController {
  const isOnline = options.isOnline ?? true;
  const isAuthenticated = options.isAuthenticated ?? true;
  const sessionKey = options.sessionKey ?? (isAuthenticated ? 'auth' : 'anon');

  const [messages, setMessages] = useState<TutorChatMessage[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [requiresAuth, setRequiresAuth] = useState<boolean>(false);

  const messagesRef = useRef<TutorChatMessage[]>([]);
  const lastSessionKeyRef = useRef<string>(sessionKey);
  const nextIdRef = useRef(0);
  const inFlightRef = useRef(false);
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const cancelInFlight = useCallback(() => {
    requestSeqRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    inFlightRef.current = false;
    if (mountedRef.current) {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestSeqRef.current += 1;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      inFlightRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (lastSessionKeyRef.current === sessionKey) return;
    lastSessionKeyRef.current = sessionKey;
    cancelInFlight();
    messagesRef.current = [];
    setMessages([]);
    setRequiresAuth(false);
  }, [cancelInFlight, sessionKey]);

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
      cardKeys?: readonly string[],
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
          cardKeys,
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
      const recentCardKeys = collectRecentTutorCardKeys(messagesRef.current);
      const allowRepeatCards = EXPLICIT_RESOURCE_REQUEST_REGEX.test(clean);
      const recentCardKeySet = new Set(allowRepeatCards ? [] : recentCardKeys);

      const controller = new AbortController();
      abortControllerRef.current = controller;
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;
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

      const pendingUserId = userId;
      try {
        const response = await communityRepository.askTutorOnline(
          clean,
          historyPayload,
          {
            signal: controller.signal,
            recentCardKeys,
          },
        );
        if (!mountedRef.current || requestSeqRef.current !== seq) return;

        const filteredCards = response.cards.filter((card) => {
          const key = `${card.type}:${card.id}`;
          return !recentCardKeySet.has(key);
        });
        const refs = mapTutorCardsToReferences(filteredCards);
        const emittedKeys = filteredCards
          .slice(0, 2)
          .map((card) => `${card.type}:${card.id}`);
        const tutorId = createMessageId('tutor');
        setMessages((prev) => [
          ...prev,
          {
            id: tutorId,
            role: 'tutor',
            text: response.answer,
            references: refs,
            cardKeys: emittedKeys,
          },
        ]);
      } catch (err) {
        if (!mountedRef.current) return;
        if (requestSeqRef.current !== seq || (err instanceof TutorOnlineError && err.code === 'ABORTED')) {
          setMessages((prev) => prev.filter((m) => m.id !== pendingUserId));
          return;
        }
        let replyText = TUTOR_UNAVAILABLE_REPLY;
        let retryQuestion: string | undefined;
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
            if (err.code === 'TIMEOUT' || err.code === 'SERVICE_UNAVAILABLE') {
              retryQuestion = clean;
            }
          }
        } else {
          retryQuestion = clean;
        }
        const tutorId = createMessageId('tutor');
        setMessages((prev) => [
          ...prev.map((m) => (m.id === userId ? { ...m, isError: true } : m)),
          {
            id: tutorId,
            role: 'tutor',
            text: replyText,
            references: [],
            retryQuestion,
            isError: true,
          },
        ]);
      } finally {
        if (requestSeqRef.current === seq) {
          inFlightRef.current = false;
          abortControllerRef.current = null;
          if (mountedRef.current) {
            setLoading(false);
          }
        }
      }
    },
    [appendExchange, createMessageId, isAuthenticated, isOnline],
  );

  const sendQuestionText = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean || inFlightRef.current) return;
      void submitQuestion(clean);
    },
    [submitQuestion],
  );

  const retryQuestion = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean || inFlightRef.current) return;
      void submitQuestion(clean);
    },
    [submitQuestion],
  );

  const selectSuggestion = useCallback(
    (suggestion: TutorSuggestion) => {
      if (inFlightRef.current) return;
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
    cancelInFlight();
    setMessages([]);
    setRequiresAuth(false);
  }, [cancelInFlight]);

  return {
    messages,
    loading,
    requiresAuth,
    sendQuestionText,
    retryQuestion,
    cancelInFlight,
    selectSuggestion,
    resetConversation,
    hasMessages: messages.length > 0,
  };
}
