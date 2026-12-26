import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  History,
  Trash2,
  Clock,
  MessageSquarePlus,
  ChevronDown,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { sendChatMessageStream, AdvancedSettings, DEFAULT_SETTINGS } from '../services/geminiService';
import ChatInputForm, { ExternalInputPayload } from './ChatInputForm';
import ChatMessageItem, { extractCodeFromMarkdown } from './ChatMessageItem';
import {
  GeminiSparkleIcon,
  SparkleReturnFlight,
  SparkleFlightCoords,
} from './GeminiSparkle';
import { findSurahByNameOrNumber, QURAN_SURAHS_META } from '../services/quranApiService';

export interface GroundingChunk {
  web?: {
    uri?: string;
    title?: string;
  };
}

export interface GroundingMetadata {
  webSearchQueries?: string[];
  groundingChunks?: GroundingChunk[];
  groundingSupports?: any[];
  searchEntryPoint?: { renderedContent?: string };
}

export interface Message {
  id: string;
  role: 'user' | 'model';
  content: string;
  groundingMetadata?: GroundingMetadata;
}

export interface ChatSession {
  id: string;
  title: string;
  updatedAt: number;
  messages: Message[];
}

interface ChatPaneProps {
  currentCode: string;
  selectedModel: string;
  projectFiles?: { id: string; name: string; content: string }[];
  output?: string;
  images?: string[];
  onUpdateCode: (code: string) => void;
  onCreateFile?: (fileName: string, content: string, activate?: boolean) => void;
  onRunCode?: (code?: string) => Promise<void>;
  settings?: AdvancedSettings;
  onOpenSmartFetcher?: () => void;
  isFocused?: boolean;
  onToggleFocus?: () => void;
  onSetFocusMode?: (focused: boolean) => void;
  onOpenApiKeyModal?: () => void;
  externalPromptRequest?: ExternalInputPayload | null;
}

const DEFAULT_WELCOME_MESSAGE: Message = {
  id: 'welcome-1',
  role: 'model',
  content:
    'مرحباً بك! أنا "مداد الرحمن" والوكيل المخصص لبرمجة Python والعلوم الرقمية الإسلامية وتحليل البيانات.\n\nكيف يمكنني مساعدتك اليوم؟ يمكنك إخباري لتعديل الكود في المحرر فوراً، أو تجربة وتنفيذ حزم بايثون، واستخراج الإحصاءات، ورسم المخططات البيانية.',
};

const QUICK_START_PROMPTS = [
  'اجلب سورة الكهف كاملة مع مشغل التلاوة',
  'احسب القيمة العددية (حساب الجمل) لسورة الإخلاص',
  'اكتب كود بايثون لرسم مخطط تكرار الحروف العربية',
  'ابحث عن حديث في صحيح البخاري رقم 1 مع الشرح',
];

function ChatPane({
  currentCode,
  selectedModel,
  projectFiles = [],
  output = '',
  images = [],
  onUpdateCode,
  onCreateFile,
  onRunCode,
  settings = DEFAULT_SETTINGS,
  onOpenSmartFetcher,
  isFocused = false,
  onToggleFocus,
  onSetFocusMode,
  externalPromptRequest = null,
}: ChatPaneProps) {
  // Storage initialization for Chat Sessions (clean up any leftover empty model placeholders)
  const [sessions, setSessions] = useState<ChatSession[]>(() => {
    try {
      const saved = localStorage.getItem('gemini-lab-chat-sessions');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((sess: ChatSession) => ({
            ...sess,
            messages: Array.isArray(sess.messages)
              ? sess.messages.filter((m) => !(m.role === 'model' && (!m.content || !m.content.trim())))
              : [DEFAULT_WELCOME_MESSAGE],
          }));
        }
      }
    } catch {}

    return [
      {
        id: 'session_' + Date.now(),
        title: 'محادثة رئيسية جديدة',
        updatedAt: Date.now(),
        messages: [DEFAULT_WELCOME_MESSAGE],
      },
    ];
  });

  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    try {
      const savedId = localStorage.getItem('gemini-lab-active-session');
      if (savedId && sessions.some((s) => s.id === savedId)) return savedId;
    } catch {}
    return sessions[0]?.id || 'session_' + Date.now();
  });

  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);
  const [confirmClearHistory, setConfirmClearHistory] = useState<boolean>(false);
  const [externalInput, setExternalInput] = useState<ExternalInputPayload | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [streamingStatus, setStreamingStatus] = useState<string>('جاري صياغة وكتابة الرد لحظياً...');
  const [streamingDisplayText, setStreamingDisplayText] = useState<string>('');

  const endOfMessagesRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isSubmittingRef = useRef<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const targetStreamTextRef = useRef<string>('');
  const displayedStreamLengthRef = useRef<number>(0);
  const streamFinishedRef = useRef<boolean>(false);
  const abortedByUserRef = useRef<boolean>(false);
  const drainResolverRef = useRef<(() => void) | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Advanced Message Action States
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [appliedCodeMsgId, setAppliedCodeMsgId] = useState<string | null>(null);
  const [activeQuranPlayerMsgIds, setActiveQuranPlayerMsgIds] = useState<Record<string, boolean>>({});
  const [openMenuMsgId, setOpenMenuMsgId] = useState<string | null>(null);

  // Refs for stable callbacks (keeps React.memo effective on ChatMessageItem & ChatInputForm)
  const activeSession = sessions.find((s) => s.id === activeSessionId) || sessions[0];
  const messages = useMemo(
    () => (activeSession ? activeSession.messages : [DEFAULT_WELCOME_MESSAGE]),
    [activeSession]
  );
  const visibleMessages = useMemo(
    () =>
      messages.filter(
        (msg) => (msg.content && msg.content.trim() !== '') || (isLoading && msg.id === streamingMessageId)
      ),
    [messages, isLoading, streamingMessageId]
  );

  const latestStateRef = useRef({
    currentCode,
    selectedModel,
    projectFiles,
    output,
    images,
    settings,
    messages,
    activeSessionId,
    isLoading,
    speakingMsgId,
    onUpdateCode,
    onCreateFile,
    onRunCode,
    onSetFocusMode,
  });
  latestStateRef.current = {
    currentCode,
    selectedModel,
    projectFiles,
    output,
    images,
    settings,
    messages,
    activeSessionId,
    isLoading,
    speakingMsgId,
    onUpdateCode,
    onCreateFile,
    onRunCode,
    onSetFocusMode,
  };

  // Sparkle Cursor Launch -> Live Writing -> Smart Return Flight Choreography
  const originDockRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const activeCursorRef = useRef<HTMLSpanElement | null>(null);
  const lastCursorPointRef = useRef<{ x: number; y: number } | null>(null);
  const prevStreamingIdRef = useRef<string | null>(null);
  const [returningFlight, setReturningFlight] = useState<SparkleFlightCoords | null>(null);
  const [justLandedMsgId, setJustLandedMsgId] = useState<string | null>(null);

  useEffect(() => {
    if (externalPromptRequest && externalPromptRequest.text) {
      setExternalInput(externalPromptRequest);
    }
  }, [externalPromptRequest]);

  useEffect(() => {
    if (!isHistoryOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsHistoryOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isHistoryOpen]);

  useEffect(() => {
    if (!openMenuMsgId) return;
    const closeMenu = () => setOpenMenuMsgId(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuMsgId(null);
    };
    window.addEventListener('click', closeMenu);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuMsgId]);

  useLayoutEffect(() => {
    const container = messagesContainerRef.current;
    if (container) {
      const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
      if (distanceFromBottom < 220 || isLoading) {
        container.scrollTop = container.scrollHeight;
      }
    }

    if (isLoading && streamingMessageId && activeCursorRef.current) {
      const r = activeCursorRef.current.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        lastCursorPointRef.current = {
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
        };
      }
    }

    const prevId = prevStreamingIdRef.current;
    if (prevId && !isLoading) {
      const dockEl = originDockRefs.current[prevId];
      const fromPt = lastCursorPointRef.current;
      lastCursorPointRef.current = null;
      prevStreamingIdRef.current = null;

      if (dockEl && fromPt) {
        const toRect = dockEl.getBoundingClientRect();
        if (toRect.width > 0 && toRect.height > 0) {
          setReturningFlight({
            messageId: prevId,
            fromX: fromPt.x,
            fromY: fromPt.y,
            toX: toRect.left + toRect.width / 2,
            toY: toRect.top + toRect.height / 2,
          });
        }
      }
    } else if (isLoading && streamingMessageId) {
      prevStreamingIdRef.current = streamingMessageId;
    } else if (!isLoading) {
      prevStreamingIdRef.current = null;
    }
  }, [messages, isLoading, streamingMessageId, streamingDisplayText]);

  const handleFlightComplete = useCallback((messageId: string) => {
    setReturningFlight(null);
    setJustLandedMsgId(messageId);
    setTimeout(() => {
      setJustLandedMsgId((curr) => (curr === messageId ? null : curr));
    }, 480);
  }, []);

  const handleRegisterDock = useCallback((msgId: string, el: HTMLDivElement | null) => {
    if (el) {
      originDockRefs.current[msgId] = el;
    } else {
      delete originDockRefs.current[msgId];
    }
  }, []);

  // Update active session messages (stable reference)
  const updateActiveSessionMessages = useCallback(
    (updater: (prevMessages: Message[]) => Message[], customTitle?: string) => {
      const targetSessionId = latestStateRef.current.activeSessionId;
      setSessions((prevSessions) =>
        prevSessions.map((sess) => {
          if (sess.id !== targetSessionId) return sess;
          const newMsgs = updater(sess.messages);
          let newTitle = sess.title;
          if (customTitle) {
            newTitle = customTitle;
          } else if (sess.title === 'محادثة جديدة' || sess.title === 'محادثة رئيسية جديدة') {
            const firstUserMsg = newMsgs.find((m) => m.role === 'user');
            if (firstUserMsg) {
              newTitle =
                firstUserMsg.content.trim().slice(0, 32) +
                (firstUserMsg.content.length > 32 ? '...' : '');
            }
          }
          return {
            ...sess,
            title: newTitle,
            updatedAt: Date.now(),
            messages: newMsgs,
          };
        })
      );
    },
    []
  );

  // Debounced LocalStorage sync (prevents main-thread stalls on rapid updates)
  useEffect(() => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      try {
        localStorage.setItem('gemini-lab-chat-sessions', JSON.stringify(sessions));
        localStorage.setItem('gemini-lab-active-session', activeSessionId);
      } catch {}
    }, 400);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [sessions, activeSessionId]);

  // Message Action Callbacks (all memoized for ChatMessageItem)
  const handleToggleQuranPlayer = useCallback((msgId: string) => {
    setActiveQuranPlayerMsgIds((prev) => ({ ...prev, [msgId]: !prev[msgId] }));
  }, []);

  const handleCopyMessage = useCallback((msgId: string, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedMsgId(msgId);
    setTimeout(() => setCopiedMsgId((curr) => (curr === msgId ? null : curr)), 2000);
  }, []);

  const handleToggleSpeech = useCallback((msgId: string, text: string) => {
    if (!('speechSynthesis' in window)) return;
    if (latestStateRef.current.speakingMsgId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const cleanText = text.replace(/```[\s\S]*?```/g, ' كود برمجي ').replace(/[#*`_]/g, '');
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'ar-SA';
    utterance.rate = 1.0;
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utterance);
  }, []);

  const handleApplyCodeToEditor = useCallback((msgId: string, text: string) => {
    const code = extractCodeFromMarkdown(text);
    if (code) {
      latestStateRef.current.onUpdateCode(code);
      setAppliedCodeMsgId(msgId);
      setTimeout(() => setAppliedCodeMsgId((curr) => (curr === msgId ? null : curr)), 2500);
    }
  }, []);

  const handleRunCodeFromMessage = useCallback(async (msgId: string, text: string) => {
    const code = extractCodeFromMarkdown(text);
    if (code) {
      latestStateRef.current.onUpdateCode(code);
      setAppliedCodeMsgId(msgId);
      if (latestStateRef.current.onRunCode) {
        await latestStateRef.current.onRunCode(code);
      }
    }
  }, []);

  const handleDownloadMessage = useCallback((msg: Message) => {
    const code = extractCodeFromMarkdown(msg.content);
    const textToDownload = code || msg.content;
    const ext = code ? 'py' : 'txt';
    const blob = new Blob([textToDownload], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `midad_${msg.role}_${Date.now()}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleDeleteSingleMessage = useCallback(
    (msgId: string) => {
      updateActiveSessionMessages((prev) => prev.filter((m) => m.id !== msgId));
    },
    [updateActiveSessionMessages]
  );

  const handleRegenerateMessage = useCallback((msgId: string) => {
    const currentMessages = latestStateRef.current.messages;
    const idx = currentMessages.findIndex((m) => m.id === msgId);
    if (idx === -1) return;
    let userMsgText = '';
    for (let i = idx - 1; i >= 0; i--) {
      if (currentMessages[i].role === 'user') {
        userMsgText = currentMessages[i].content;
        break;
      }
    }
    if (userMsgText) {
      setExternalInput({ text: userMsgText, id: Date.now() });
    }
  }, []);

  const handleEditUserMessage = useCallback((content: string) => {
    setExternalInput({ text: content, id: Date.now() });
  }, []);

  const handleToggleMenu = useCallback((msgId: string) => {
    setOpenMenuMsgId((curr) => (curr === msgId ? null : msgId));
  }, []);

  const handleCloseMenu = useCallback(() => {
    setOpenMenuMsgId(null);
  }, []);

  // Smooth frame-rate-independent typewriter renderer with visible Gemini star writing & clean drain
  useEffect(() => {
    if (!streamingMessageId) {
      targetStreamTextRef.current = '';
      displayedStreamLengthRef.current = 0;
      streamFinishedRef.current = false;
      setStreamingDisplayText('');
      return;
    }

    let rafId = 0;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    let lastTs = performance.now();
    let carryChars = 0;
    let drainResolved = false;
    let disposed = false;

    const finishDrain = () => {
      if (drainResolved) return;
      drainResolved = true;
      if (drainResolverRef.current) {
        const resolve = drainResolverRef.current;
        drainResolverRef.current = null;
        resolve();
      }
    };

    const scheduleNext = () => {
      if (disposed || drainResolved) return;
      rafId = requestAnimationFrame(tick);
      if (fallbackTimer) clearTimeout(fallbackTimer);
      fallbackTimer = setTimeout(() => {
        if (!disposed && !drainResolved) {
          cancelAnimationFrame(rafId);
          tick(performance.now());
        }
      }, 120);
    };

    const tick = (now: number) => {
      if (disposed || drainResolved) return;
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }

      const dtSec = Math.min(0.08, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;

      const target = targetStreamTextRef.current;
      const currentLen = displayedStreamLengthRef.current;

      if (abortedByUserRef.current) {
        finishDrain();
        return;
      }

      if (currentLen < target.length) {
        const diff = target.length - currentLen;
        const charsPerSec = streamFinishedRef.current
          ? Math.max(110, diff / 0.85)
          : diff > 240
          ? diff * 4.8
          : Math.max(90, diff * 3.4);

        carryChars += charsPerSec * dtSec;
        const step = Math.floor(carryChars);
        if (step >= 1) {
          carryChars -= step;
          const nextLen = Math.min(target.length, currentLen + step);
          displayedStreamLengthRef.current = nextLen;
          setStreamingDisplayText(target.slice(0, nextLen));
        }
      } else if (streamFinishedRef.current && target.length > 0 && !settleTimer) {
        settleTimer = setTimeout(finishDrain, 110);
      }

      scheduleNext();
    };

    scheduleNext();
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (fallbackTimer) clearTimeout(fallbackTimer);
      if (settleTimer) clearTimeout(settleTimer);
    };
  }, [streamingMessageId]);

  const handleCreateNewChat = () => {
    const newSession: ChatSession = {
      id: 'session_' + Date.now(),
      title: 'محادثة جديدة',
      updatedAt: Date.now(),
      messages: [DEFAULT_WELCOME_MESSAGE],
    };
    setSessions((prev) => [newSession, ...prev]);
    setActiveSessionId(newSession.id);
    setIsHistoryOpen(false);
  };

  const handleDeleteSession = (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (sessions.length <= 1) {
      const resetSession: ChatSession = {
        id: 'session_' + Date.now(),
        title: 'محادثة جديدة',
        updatedAt: Date.now(),
        messages: [DEFAULT_WELCOME_MESSAGE],
      };
      setSessions([resetSession]);
      setActiveSessionId(resetSession.id);
      return;
    }

    const updated = sessions.filter((s) => s.id !== sessionId);
    setSessions(updated);
    if (activeSessionId === sessionId) {
      setActiveSessionId(updated[0].id);
    }
  };

  const handleClearAllSessions = () => {
    if (!confirmClearHistory) {
      setConfirmClearHistory(true);
      setTimeout(() => setConfirmClearHistory(false), 4000);
      return;
    }
    const newSession: ChatSession = {
      id: 'session_' + Date.now(),
      title: 'محادثة جديدة',
      updatedAt: Date.now(),
      messages: [DEFAULT_WELCOME_MESSAGE],
    };
    setSessions([newSession]);
    setActiveSessionId(newSession.id);
    setConfirmClearHistory(false);
    setIsHistoryOpen(false);
  };

  const handleStopStreaming = useCallback(() => {
    abortedByUserRef.current = true;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (drainResolverRef.current) {
      const resolve = drainResolverRef.current;
      drainResolverRef.current = null;
      resolve();
    }
  }, []);

  const handleSendMessage = useCallback(
    async (text: string, attachedFilesList: { name: string; content: string }[]) => {
      const state = latestStateRef.current;
      if ((!text.trim() && attachedFilesList.length === 0) || state.isLoading || isSubmittingRef.current) {
        return;
      }

      isSubmittingRef.current = true;
      const userMsgContent =
        text + (attachedFilesList.length > 0 ? `\n\n[تم إرفاق ${attachedFilesList.length} ملفات]` : '');
      const userMessage: Message = {
        id: `user_${Date.now()}`,
        role: 'user',
        content: userMsgContent,
      };

      let attachmentsSnippet = '';
      if (attachedFilesList.length > 0) {
        attachmentsSnippet =
          '\n\nالمرفقات المضافة من قبل المستخدم (محتوى الملفات):\n' +
          attachedFilesList
            .map((f) => `--- بداية ملف ${f.name} ---\n${f.content.substring(0, 100000)}\n--- نهاية ملف ${f.name} ---`)
            .join('\n\n');
      }

      const botMessageId = `model_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      targetStreamTextRef.current = '';
      displayedStreamLengthRef.current = 0;
      streamFinishedRef.current = false;
      abortedByUserRef.current = false;
      drainResolverRef.current = null;
      setStreamingDisplayText('');
      setStreamingStatus('جاري الاتصال بـ Gemini وصياغة الرد لحظياً...');
      setExternalInput(null);
      setIsLoading(true);
      setStreamingMessageId(botMessageId);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      updateActiveSessionMessages((prev) => [
        ...prev.filter((m) => !(m.role === 'model' && (!m.content || !m.content.trim()))),
        userMessage,
        { id: botMessageId, role: 'model', content: '' },
      ]);

      try {
        const cappedOutput =
          state.output.length > 20000 ? state.output.substring(state.output.length - 20000) : state.output;
        const filesSummary =
          state.projectFiles.length > 0
            ? state.projectFiles.map((f) => `- ${f.name} (${f.content.length} حرف)`).join('\n')
            : 'ملف وحيد مفتوح حالياً';
        const systemContext = `ملفات المشروع المفتوحة في المكتبة:
${filesSummary}

كود بايثون أو النص الحالي في المحرر النشط:
\`\`\`python
${state.currentCode}
\`\`\`

نص المخرجات الحالي في شاشة العرض:
\`\`\`text
${cappedOutput}
\`\`\`

أنت "مداد الرحمن" - المهندس والباحث الخبير في علوم القرآن والحديث واللغة العربية والتحليل الإحصائي وهندسة بايثون المتقدمة.
لك صلاحيات كاملة لاستخدام منظومة الأدوات المتكاملة والتحكم في الواجهة والملفات والمحرر.

تنبيهات وقواعد أساسية حازمة:
1. الأدوات الشرعية والعلمية المتاحة لك:
   - جلب سورة كاملة: (fetch_quran_surah) أو آية: (fetch_quran_ayah) أو تلاوة صوتية: (fetch_quran_audio).
   - البحث القرآني الدقيق: (search_quran_word) للبحث عن أي كلمة أو جذر في كامل المصحف أو سورة محددة.
   - التفسير المعتمد: (fetch_quran_tafsir) لجلب التفسير الميسر أو الجلالين مع النص العثماني.
   - حساب الجُمل والإحصاء الدقيق: (quran_numerology_abjad) لحساب القيمة العددية (مشرقي/مغربي)، الحروف المنقوطة والمهملة، والنورانية بدقة رياضية 100% دون أي تخمين.
   - الحديث ومواقيت الصلاة والتقويم الهجري: (fetch_hadith_data)، و(fetch_prayer_times_hijri)، و(fetch_api_data).
2. أدوات المحرر والملفات والواجهة:
   - (update_editor_code) لتحديث الملف النشط، و(create_project_file) لإنشاء ملف جديد في المكتبة دون مسح عمل المستخدم، و(run_editor_code) لتشغيل الكود وعرض النتائج والرسوم البيانية.
   - (open_quran_player) لفتح مشغل التلاوة التفاعلي لسورة محددة، و(set_focus_mode) لتفعيل أو إغلاق بيئة التدبر الهادئة.
3. حد المخرجات مفتوح حسب الطلب (Unbounded Output): عند طلب عرض السور كاملة أو التقارير أو الشيفرات المطوّلة، أكمل النص 100% دون أي اختصار أو اقتطاع أو تعليقات مثل "# متبوعاً بباقي الآيات".
4. بيئة بايثون (Sandbox): تعمل محلياً بدون إنترنت مباشر، لذلك اجلب البيانات أولاً بأدوات الجلب ثم ضمّنها مباشرة داخل كود بايثون عند استدعاء (update_editor_code) أو (create_project_file).
5. الخطوط العربية للمخطوطات: عند طلب عرض النصوص بخطوط عربية محددة، استخدم \`<span style="font-family: 'اسم الخط', serif; font-size: 1.5em; line-height: 2;">النص هنا</span>\` من الخطوط المحملة ('Amiri', 'Scheherazade New', 'Lateef', 'Aref Ruqaa', 'Reem Kufi', 'Noto Nastaliq Urdu', 'Lalezar', 'Qahiri', 'Tajawal').`;

        const chatHistory = state.messages
          .filter((m) => m.content && m.content.trim() !== '')
          .map((m) => ({ role: m.role, content: m.content }));
        chatHistory.push({ role: 'user', content: text + attachmentsSnippet });

        const response = await sendChatMessageStream(
          chatHistory,
          systemContext,
          state.selectedModel,
          state.images,
          state.settings,
          (streamedText) => {
            targetStreamTextRef.current = streamedText;
          },
          (statusMsg) => {
            setStreamingStatus(statusMsg);
          },
          controller.signal
        );

        let finalResponseText = response.text || targetStreamTextRef.current || '';
        if (response.functionCalls && response.functionCalls.length > 0) {
          let madeChanges = false;
          let createdFiles = false;
          let ranCode = false;
          let openedPlayer = false;
          let latestCode = state.currentCode;

          for (const call of response.functionCalls) {
            if (call.name === 'update_editor_code') {
              const newCode = (call.args as any)?.code;
              if (newCode !== undefined) {
                state.onUpdateCode(newCode);
                latestCode = newCode;
                madeChanges = true;
              }
            }
            if (call.name === 'create_project_file' && state.onCreateFile) {
              const fileName = String((call.args as any)?.fileName || `script_${Date.now()}.py`);
              const fileContent = String((call.args as any)?.content ?? '');
              const activate = (call.args as any)?.activate !== false;
              state.onCreateFile(fileName, fileContent, activate);
              if (activate) latestCode = fileContent;
              createdFiles = true;
            }
            if (call.name === 'open_quran_player') {
              const surahArg = (call.args as any)?.surahIdentifier;
              if (surahArg !== undefined) {
                const sNum = findSurahByNameOrNumber(surahArg);
                if (sNum) {
                  setActiveQuranPlayerMsgIds((prev) => ({ ...prev, [botMessageId]: true }));
                  if (!finalResponseText.includes('سورة')) {
                    const sMeta = QURAN_SURAHS_META.find((s) => s.number === sNum);
                    if (sMeta) {
                      finalResponseText += `${finalResponseText ? '\n\n' : ''}تم فتح مشغل التلاوة لسورة ${sMeta.name}.`;
                    }
                  }
                  openedPlayer = true;
                }
              }
            }
            if (call.name === 'set_focus_mode' && state.onSetFocusMode) {
              state.onSetFocusMode(Boolean((call.args as any)?.focused));
            }
            if (call.name === 'run_editor_code' && state.onRunCode) {
              ranCode = true;
              await state.onRunCode(latestCode);
            }
          }

          if (!finalResponseText.trim()) {
            if (madeChanges && ranCode)
              finalResponseText = 'تم تحديث الكود وتشغيله. يمكنك مشاهدة النتائج الآن في لوحة المخرجات.';
            else if (createdFiles && ranCode)
              finalResponseText = 'تم إنشاء الملف الجديد في المكتبة وتشغيله في لوحة المخرجات.';
            else if (createdFiles)
              finalResponseText = 'تم إنشاء الملف الجديد وإضافته إلى مكتبة المشروع بنجاح.';
            else if (madeChanges) finalResponseText = 'تم تحديث الكود في المحرر بناءً على طلبك.';
            else if (ranCode) finalResponseText = 'تم إرسال أمر تشغيل الكود وستظهر النتائج الآن.';
            else if (openedPlayer)
              finalResponseText = 'تم فتح مشغل التلاوة القرآنية التفاعلي أسفل الرسالة.';
            else finalResponseText = 'تم تنفيذ الإجراء المطلوب.';
          } else {
            finalResponseText += '\n\n*(تم تنفيذ الإجراءات والتحديثات تلقائياً في الواجهة)*';
          }
        }

        const resolvedText = finalResponseText || 'سأستمر في مساعدتك.';
        targetStreamTextRef.current = resolvedText;
        streamFinishedRef.current = true;

        if (!abortedByUserRef.current && displayedStreamLengthRef.current < resolvedText.length) {
          await new Promise<void>((resolve) => {
            const safety = setTimeout(() => {
              if (drainResolverRef.current) drainResolverRef.current = null;
              resolve();
            }, 2600);
            drainResolverRef.current = () => {
              clearTimeout(safety);
              resolve();
            };
          });
        }

        if (abortedByUserRef.current) {
          const partial = targetStreamTextRef.current.slice(0, displayedStreamLengthRef.current).trim();
          updateActiveSessionMessages((prev) =>
            partial
              ? prev.map((m) =>
                  m.id === botMessageId ? { ...m, content: `${partial}\n\n*(تم إيقاف التوليد)*` } : m
                )
              : prev.filter((m) => m.id !== botMessageId)
          );
        } else {
          displayedStreamLengthRef.current = resolvedText.length;
          setStreamingDisplayText(resolvedText);
          updateActiveSessionMessages((prev) =>
            prev.map((m) =>
              m.id === botMessageId
                ? {
                    ...m,
                    content: resolvedText,
                    groundingMetadata: response.groundingMetadata,
                  }
                : m
            )
          );
        }
      } catch (error: any) {
        if (error?.name === 'AbortError' || abortedByUserRef.current) {
          const typedSoFar = targetStreamTextRef.current
            .slice(0, displayedStreamLengthRef.current)
            .trim();
          const partial = (typedSoFar || targetStreamTextRef.current || '').trim();
          updateActiveSessionMessages((prev) =>
            partial
              ? prev.map((m) =>
                  m.id === botMessageId ? { ...m, content: `${partial}\n\n*(تم إيقاف التوليد)*` } : m
                )
              : prev.filter((m) => m.id !== botMessageId)
          );
        } else {
          const errMsg = error?.message || 'تعذر جلب الاستجابة.';
          let extraNote = '';
          if (errMsg.includes('مفتاح') || errMsg.includes('API_KEY') || errMsg.includes('403')) {
            extraNote =
              '\n\n**تنبيه:** يمكنك التحقق من المفتاح المدمج في بيئة العمل أو إدخال مفتاحك الشخصي عبر زر المفتاح أعلى الشاشة.';
          } else if (
            errMsg.includes('429') ||
            errMsg.includes('Quota') ||
            errMsg.includes('RESOURCE_EXHAUSTED')
          ) {
            extraNote =
              '\n\n**تنبيه:** تم تجاوز الحصة المؤقتة. جرب نموذجاً أسرع مثل `gemini-3.1-flash-lite` أو أدخل مفتاحاً مخصصاً.';
          }
          updateActiveSessionMessages((prev) =>
            prev.map((m) =>
              m.id === botMessageId
                ? { ...m, content: `**خطأ في الاتصال:** ${errMsg}${extraNote}` }
                : m
            )
          );
        }
      } finally {
        abortControllerRef.current = null;
        drainResolverRef.current = null;
        streamFinishedRef.current = false;
        isSubmittingRef.current = false;
        setStreamingMessageId(null);
        setIsLoading(false);
      }
    },
    [updateActiveSessionMessages]
  );

  return (
    <div
      className="flex flex-col h-full bg-white/95 dark:bg-slate-900/95 justify-between relative"
      dir="rtl"
    >
      {/* Sub-Header: Sessions & Contemplative Focus Mode */}
      <div
        className="px-2.5 sm:px-3 py-1.5 bg-slate-50/90 dark:bg-slate-950/80 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 gap-2 overflow-x-auto scrollbar-none shrink-0 z-20"
        dir="rtl"
      >
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsHistoryOpen(!isHistoryOpen)}
            className="h-7 flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-slate-800 dark:text-slate-200 px-2.5 rounded-lg transition-colors font-bold hover:bg-amber-50/40 dark:hover:bg-slate-700 text-[11px] whitespace-nowrap"
            title="عرض سجل المحادثات والذاكرة"
          >
            <History size={12} className="text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="truncate max-w-[95px] sm:max-w-[160px]">
              {activeSession?.title || 'المحادثات'}
            </span>
            <ChevronDown
              size={11}
              className={`text-slate-400 transition-transform shrink-0 ${
                isHistoryOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <button
            type="button"
            onClick={handleCreateNewChat}
            className="h-7 flex items-center gap-1 bg-amber-600 hover:bg-amber-700 text-white px-2.5 rounded-lg transition-colors font-bold text-[11px] whitespace-nowrap"
            title="بدء محادثة جديدة وحفظ الحالية تلقائياً"
          >
            <Plus size={12} />
            <span>جديدة</span>
          </button>

          {onToggleFocus && (
            <button
              type="button"
              onClick={onToggleFocus}
              className={`h-7 flex items-center gap-1 px-2.5 rounded-lg text-[11px] font-bold transition-colors border whitespace-nowrap ${
                isFocused
                  ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-700'
                  : 'bg-white dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-slate-700 dark:text-amber-200 border-slate-200 dark:border-slate-700'
              }`}
              title={
                isFocused
                  ? 'إنهاء وضع التدبر والعودة لتخطيط العمل'
                  : 'تفعيل وضع التدبر الهادئ (إخفاء كل المشتتات)'
              }
            >
              {isFocused ? (
                <Minimize2 size={11} />
              ) : (
                <Maximize2 size={11} className="text-amber-600 dark:text-amber-400" />
              )}
              <span>{isFocused ? 'إنهاء التدبر' : 'وضع التدبر'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 text-[11px]">
          {isFocused && (
            <span
              className="text-slate-500 dark:text-slate-400 font-mono font-medium max-w-[140px] sm:max-w-[200px] truncate"
              title="النموذج المعتمد حالياً"
              dir="ltr"
            >
              {selectedModel}
            </span>
          )}
          {(isLoading || returningFlight) && (
            <span className="text-sky-600 dark:text-sky-400 font-semibold whitespace-nowrap">
              {returningFlight ? 'اكتمل' : 'يكتب الآن'}
            </span>
          )}
        </div>
      </div>

      {/* History Sessions Drawer Dropdown */}
      {isHistoryOpen && (
        <div className="absolute top-[42px] right-2.5 left-2.5 z-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="p-3 bg-slate-900 dark:bg-slate-950 text-white flex justify-between items-center text-xs font-bold border-b border-slate-800">
            <span className="flex items-center gap-1.5 tabular-nums">
              <History size={14} className="text-amber-400" />
              سجل المحادثات ({sessions.length})
            </span>
            <button
              type="button"
              onClick={handleClearAllSessions}
              className={`text-[11px] font-medium flex items-center gap-1 transition-colors px-2 py-0.5 rounded ${
                confirmClearHistory ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-red-400'
              }`}
            >
              <Trash2 size={12} />
              {confirmClearHistory ? 'تأكيد المسح النهائي؟' : 'مسح السجل بالكامل'}
            </button>
          </div>

          <div className="max-h-60 overflow-y-auto p-2 space-y-1">
            {sessions.map((sess) => (
              <div
                key={sess.id}
                onClick={() => {
                  setActiveSessionId(sess.id);
                  setIsHistoryOpen(false);
                }}
                className={`p-2.5 rounded-lg border text-xs cursor-pointer flex items-center justify-between transition-colors ${
                  sess.id === activeSessionId
                    ? 'bg-amber-50/80 dark:bg-slate-800 border-amber-300 dark:border-amber-700 font-bold text-amber-900 dark:text-amber-200'
                    : 'bg-white dark:bg-slate-800/80 border-slate-100 dark:border-slate-700/60 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 overflow-hidden">
                  <MessageSquarePlus
                    size={14}
                    className={
                      sess.id === activeSessionId
                        ? 'text-amber-600 dark:text-amber-400 shrink-0'
                        : 'text-slate-400 shrink-0'
                    }
                  />
                  <div className="truncate">
                    <p className="truncate font-semibold">{sess.title}</p>
                    <p className="text-[10px] text-slate-400 font-normal flex items-center gap-1 mt-0.5 tabular-nums">
                      <Clock size={10} />
                      {new Date(sess.updatedAt).toLocaleTimeString('ar-EG', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      · {sess.messages.length} رسائل
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => handleDeleteSession(sess.id, e)}
                  className="p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded transition-colors"
                  title="حذف المحادثة"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Return Flight Portal */}
      {returningFlight && (
        <SparkleReturnFlight flight={returningFlight} onComplete={handleFlightComplete} />
      )}

      {/* Messages Scroll View */}
      <div ref={messagesContainerRef} className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 sm:py-6">
        <div className={`space-y-5 sm:space-y-6 ${isFocused ? 'max-w-3xl mx-auto' : 'w-full'}`}>
          {visibleMessages.map((msg) => {
            const isActivelyStreaming = isLoading && msg.id === streamingMessageId;
            return (
              <ChatMessageItem
                key={msg.id}
                msg={msg}
                isActivelyStreaming={isActivelyStreaming}
                isSparkleAway={isActivelyStreaming || returningFlight?.messageId === msg.id}
                isJustLanded={justLandedMsgId === msg.id}
                streamingDisplayText={isActivelyStreaming ? streamingDisplayText : ''}
                streamingStatus={isActivelyStreaming ? streamingStatus : ''}
                isQuranPlayerOpen={Boolean(activeQuranPlayerMsgIds[msg.id])}
                isCopied={copiedMsgId === msg.id}
                isSpeaking={speakingMsgId === msg.id}
                isCodeApplied={appliedCodeMsgId === msg.id}
                isMenuOpen={openMenuMsgId === msg.id}
                canDelete={messages.length > 1}
                hasRunCode={Boolean(onRunCode)}
                activeCursorRef={activeCursorRef}
                onRegisterDock={handleRegisterDock}
                onToggleQuranPlayer={handleToggleQuranPlayer}
                onCopy={handleCopyMessage}
                onApplyCode={handleApplyCodeToEditor}
                onRunCodeFromMessage={handleRunCodeFromMessage}
                onToggleMenu={handleToggleMenu}
                onCloseMenu={handleCloseMenu}
                onToggleSpeech={handleToggleSpeech}
                onDownload={handleDownloadMessage}
                onEditUserMessage={handleEditUserMessage}
                onRegenerate={handleRegenerateMessage}
                onDelete={handleDeleteSingleMessage}
              />
            );
          })}

          {messages.length <= 1 && !isLoading && (
            <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2" dir="rtl">
              {QUICK_START_PROMPTS.map((promptText, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSendMessage(promptText, [])}
                  className="text-right px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 hover:border-amber-400 dark:hover:border-amber-600 hover:bg-amber-50/40 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors flex items-center justify-between gap-2 group"
                >
                  <span className="truncate">{promptText}</span>
                  <GeminiSparkleIcon
                    size={13}
                    className="opacity-60 group-hover:opacity-100 shrink-0 transition-opacity"
                  />
                </button>
              ))}
            </div>
          )}

          <div ref={endOfMessagesRef} />
        </div>
      </div>

      {/* Isolated Input Form */}
      <ChatInputForm
        isLoading={isLoading}
        onSendMessage={handleSendMessage}
        onStopStreaming={handleStopStreaming}
        onOpenSmartFetcher={onOpenSmartFetcher}
        externalInput={externalInput}
      />
    </div>
  );
}

export default React.memo(ChatPane);