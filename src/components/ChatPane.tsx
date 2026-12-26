import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { User, Copy, Check, Plus, History, Trash2, Clock, MessageSquarePlus, ChevronDown, Globe, Search, ExternalLink, FileCode, Play, Download, RotateCcw, Volume2, VolumeX, Edit3, Music, MoreHorizontal, Maximize2, Minimize2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import { rehypeFixDomProps } from '../lib/rehypeFixDomProps';
import { rehypeGeminiCursor } from '../lib/rehypeGeminiCursor';
import { sendChatMessageStream, AdvancedSettings, DEFAULT_SETTINGS } from '../services/geminiService';
import QuranAudioPlayer from './QuranAudioPlayer';
import ChatInputForm, { ExternalInputPayload } from './ChatInputForm';
import { MarkdownCodeBlock } from './MarkdownCodeBlock';
import {
  GeminiSparkleIcon,
  GeminiWritingCursor,
  GeminiDraftingIndicator,
  SparkleReturnFlight,
  SparkleFlightCoords,
} from './GeminiSparkle';
import { findSurahByNameOrNumber, QURAN_SURAHS_META } from '../services/quranApiService';

function detectSurahInMessage(content: string): number | null {
  if (!content) return null;

  try {
    const jsonMatch = content.match(/\{[\s\S]*?"(surahNumber|surah_num|surahIdentifier|number)"\s*:\s*(\d+|"[^"]+")[^\}]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      const sNum = parsed.surahNumber || parsed.surah_num || parsed.number || parsed.surahIdentifier;
      if (sNum) {
        const resolved = findSurahByNameOrNumber(sNum);
        if (resolved) return resolved;
      }
    }
  } catch(e) {}

  const surahMatches = Array.from(content.matchAll(/سورة\s+([\u0600-\u06FFa-zA-Z0-9]+(?:\s+[\u0600-\u06FFa-zA-Z0-9]+)?)/gi));
  for (const m of surahMatches) {
    if (m[1]) {
      const resolved = findSurahByNameOrNumber(m[1]);
      if (resolved) return resolved;
    }
  }

  return null;
}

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
  content: 'مرحباً بك! أنا "مداد الرحمن" والوكيل المخصص لبرمجة Python والعلوم الرقمية الإسلامية وتحليل البيانات.\n\nكيف يمكنني مساعدتك اليوم؟ يمكنك إخباري لتعديل الكود في المحرر فوراً، أو تجربة وتنفيد حزم بايثون، استخراج إحصاءات، ورسم المخططات البيانية.'
};

export default function ChatPane({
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
  externalPromptRequest = null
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
    } catch (e) {}
    
    // Default initial session
    const initSession: ChatSession = {
      id: 'session_' + Date.now(),
      title: 'محادثة رئيسية جديدة',
      updatedAt: Date.now(),
      messages: [DEFAULT_WELCOME_MESSAGE]
    };
    return [initSession];
  });

  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    try {
      const savedId = localStorage.getItem('gemini-lab-active-session');
      if (savedId && sessions.some(s => s.id === savedId)) return savedId;
    } catch (e) {}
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

  // Advanced Message Action States
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [appliedCodeMsgId, setAppliedCodeMsgId] = useState<string | null>(null);
  const [activeQuranPlayerMsgIds, setActiveQuranPlayerMsgIds] = useState<{[msgId: string]: boolean}>({});
  const [openMenuMsgId, setOpenMenuMsgId] = useState<string | null>(null);

  // Sparkle Cursor Launch -> Live Writing -> Smart Return Flight Choreography
  const originDockRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const activeCursorRef = useRef<HTMLSpanElement | null>(null);
  const lastCursorPointRef = useRef<{ x: number; y: number } | null>(null);
  const prevStreamingIdRef = useRef<string | null>(null);
  const [returningFlight, setReturningFlight] = useState<SparkleFlightCoords | null>(null);
  const [justLandedMsgId, setJustLandedMsgId] = useState<string | null>(null);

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

  // Active Session Helper
  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];
  const messages = activeSession ? activeSession.messages : [DEFAULT_WELCOME_MESSAGE];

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

  // Helper to extract code blocks from markdown text
  const extractCode = (text: string): string | null => {
    const matches = Array.from(text.matchAll(/```(?:python|py)?\s*([\s\S]*?)```/gi));
    if (matches.length > 0) {
      return matches.map(m => m[1].trim()).join('\n\n# --- كود متدفق آخر ---\n\n');
    }
    return null;
  };

  // Text-To-Speech SpeechSynthesis
  const handleToggleSpeech = (msgId: string, text: string) => {
    if (!('speechSynthesis' in window)) {
      return;
    }
    if (speakingMsgId === msgId) {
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
  };

  // Apply Code to Editor
  const handleApplyCodeToEditor = (msgId: string, text: string) => {
    const code = extractCode(text);
    if (code) {
      onUpdateCode(code);
      setAppliedCodeMsgId(msgId);
      setTimeout(() => setAppliedCodeMsgId(null), 2500);
    }
  };

  // Run Code directly
  const handleRunCodeFromMessage = async (msgId: string, text: string) => {
    const code = extractCode(text);
    if (code) {
      onUpdateCode(code);
      setAppliedCodeMsgId(msgId);
      if (onRunCode) {
        await onRunCode(code);
      }
    }
  };

  // Download Message as File
  const handleDownloadMessage = (msg: Message) => {
    const code = extractCode(msg.content);
    const textToDownload = code || msg.content;
    const ext = code ? 'py' : 'txt';
    const blob = new Blob([textToDownload], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `midad_${msg.role}_${Date.now()}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Delete Single Message
  const handleDeleteSingleMessage = (msgId: string) => {
    updateActiveSessionMessages(prev => prev.filter(m => m.id !== msgId));
  };

  // Regenerate/Re-ask Message
  const handleRegenerateMessage = (msgId: string) => {
    const idx = messages.findIndex(m => m.id === msgId);
    if (idx === -1) return;
    let userMsgText = '';
    for (let i = idx - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        userMsgText = messages[i].content;
        break;
      }
    }
    if (userMsgText) {
      setExternalInput({ text: userMsgText, id: Date.now() });
    }
  };

  // Sync to LocalStorage
  useEffect(() => {
    try {
      localStorage.setItem('gemini-lab-chat-sessions', JSON.stringify(sessions));
      localStorage.setItem('gemini-lab-active-session', activeSessionId);
    } catch (e) {}
  }, [sessions, activeSessionId]);

  // Smooth frame-rate-independent typewriter renderer with guaranteed visible star writing & clean drain
  useEffect(() => {
    if (!streamingMessageId) {
      targetStreamTextRef.current = '';
      displayedStreamLengthRef.current = 0;
      streamFinishedRef.current = false;
      setStreamingDisplayText('');
      return;
    }

    let rafId = 0;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    let lastTs = performance.now();
    let carryChars = 0;
    let drainResolved = false;

    const finishDrain = () => {
      if (drainResolved) return;
      drainResolved = true;
      if (drainResolverRef.current) {
        const resolve = drainResolverRef.current;
        drainResolverRef.current = null;
        resolve();
      }
    };

    const tick = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;

      const target = targetStreamTextRef.current;
      const currentLen = displayedStreamLengthRef.current;

      if (abortedByUserRef.current) {
        finishDrain();
        return;
      }

      if (currentLen < target.length) {
        const diff = target.length - currentLen;
        // Keep writing smoothly visible (~95-280 chars/s for short/medium replies, faster adaptive catchup for huge Surahs)
        const charsPerSec = streamFinishedRef.current
          ? Math.max(95, diff / 0.95)
          : diff > 240
            ? diff * 4.5
            : Math.max(80, diff * 3.2);

        carryChars += charsPerSec * dtSec;
        const step = Math.floor(carryChars);
        if (step >= 1) {
          carryChars -= step;
          const nextLen = Math.min(target.length, currentLen + step);
          displayedStreamLengthRef.current = nextLen;
          setStreamingDisplayText(target.slice(0, nextLen));
        }
      } else if (streamFinishedRef.current && target.length > 0 && !settleTimer) {
        // Brief pause on the final character so the user sees the star finish the word before returning home
        settleTimer = setTimeout(finishDrain, 110);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (settleTimer) clearTimeout(settleTimer);
    };
  }, [streamingMessageId]);

  // Create new session
  const handleCreateNewChat = () => {
    const newSession: ChatSession = {
      id: 'session_' + Date.now(),
      title: 'محادثة جديدة',
      updatedAt: Date.now(),
      messages: [DEFAULT_WELCOME_MESSAGE]
    };
    setSessions(prev => [newSession, ...prev]);
    setActiveSessionId(newSession.id);
    setIsHistoryOpen(false);
  };

  // Delete session
  const handleDeleteSession = (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (sessions.length <= 1) {
      // Reset the only session
      const resetSession: ChatSession = {
        id: 'session_' + Date.now(),
        title: 'محادثة جديدة',
        updatedAt: Date.now(),
        messages: [DEFAULT_WELCOME_MESSAGE]
      };
      setSessions([resetSession]);
      setActiveSessionId(resetSession.id);
      return;
    }

    const updated = sessions.filter(s => s.id !== sessionId);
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
      messages: [DEFAULT_WELCOME_MESSAGE]
    };
    setSessions([newSession]);
    setActiveSessionId(newSession.id);
    setConfirmClearHistory(false);
    setIsHistoryOpen(false);
  };

  // Update active session messages
  const updateActiveSessionMessages = (updater: (prevMessages: Message[]) => Message[], customTitle?: string) => {
    setSessions(prevSessions => {
      return prevSessions.map(sess => {
        if (sess.id === activeSessionId) {
          const newMsgs = updater(sess.messages);
          let newTitle = sess.title;
          if (customTitle) {
            newTitle = customTitle;
          } else if (sess.title === 'محادثة جديدة' || sess.title === 'محادثة رئيسية جديدة') {
            const firstUserMsg = newMsgs.find(m => m.role === 'user');
            if (firstUserMsg) {
              newTitle = firstUserMsg.content.trim().slice(0, 32) + (firstUserMsg.content.length > 32 ? '...' : '');
            }
          }
          return {
            ...sess,
            title: newTitle,
            updatedAt: Date.now(),
            messages: newMsgs
          };
        }
        return sess;
      });
    });
  };

  const handleStopStreaming = () => {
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
  };

  const handleSendMessage = async (text: string, attachedFilesList: { name: string; content: string }[]) => {
    if ((!text.trim() && attachedFilesList.length === 0) || isLoading || isSubmittingRef.current) return;

    isSubmittingRef.current = true;
    const userMsgContent = text + (attachedFilesList.length > 0 ? `\n\n[تم إرفاق ${attachedFilesList.length} ملفات]` : '');
    const userMessage: Message = {
      id: `user_${Date.now()}`,
      role: 'user',
      content: userMsgContent,
    };

    let attachmentsSnippet = '';
    if (attachedFilesList.length > 0) {
      attachmentsSnippet = '\n\nالمرفقات المضافة من قبل المستخدم (محتوى الملفات):\n' + attachedFilesList.map(f => `--- بداية ملف ${f.name} ---\n${f.content.substring(0, 100000)}\n--- نهاية ملف ${f.name} ---`).join('\n\n');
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

    // Clean any stale empty model messages and append the new user + single active streaming placeholder
    updateActiveSessionMessages(prev => [
      ...prev.filter(m => !(m.role === 'model' && (!m.content || !m.content.trim()))),
      userMessage,
      { id: botMessageId, role: 'model', content: '' }
    ]);

    try {
      const cappedOutput = output.length > 20000 ? output.substring(output.length - 20000) : output;
      const filesSummary = projectFiles.length > 0
        ? projectFiles.map((f) => `- ${f.name} (${f.content.length} حرف)`).join('\n')
        : 'ملف وحيد مفتوح حالياً';
      const systemContext = `ملفات المشروع المفتوحة في المكتبة:
${filesSummary}

كود بايثون أو النص الحالي في المحرر النشط:
\`\`\`python
${currentCode}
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
      
      const chatHistory = messages
        .filter(m => m.content && m.content.trim() !== '')
        .map(m => ({ role: m.role, content: m.content }));
      chatHistory.push({ role: 'user', content: text + attachmentsSnippet });

      // REAL-TIME STREAMING INVOCATION
      const response = await sendChatMessageStream(
        chatHistory,
        systemContext,
        selectedModel,
        images,
        settings,
        (streamedText) => {
          targetStreamTextRef.current = streamedText;
        },
        (statusMsg) => {
          setStreamingStatus(statusMsg);
        },
        controller.signal
      );

      let finalResponseText = response.text || targetStreamTextRef.current || "";
      if (response.functionCalls && response.functionCalls.length > 0) {
        let madeChanges = false;
        let createdFiles = false;
        let ranCode = false;
        let openedPlayer = false;
        let latestCode = currentCode;

        for (const call of response.functionCalls) {
          if (call.name === 'update_editor_code') {
            const newCode = (call.args as any)?.code;
            if (newCode !== undefined) {
              onUpdateCode(newCode);
              latestCode = newCode;
              madeChanges = true;
            }
          }
          if (call.name === 'create_project_file' && onCreateFile) {
            const fileName = String((call.args as any)?.fileName || `script_${Date.now()}.py`);
            const fileContent = String((call.args as any)?.content ?? '');
            const activate = (call.args as any)?.activate !== false;
            onCreateFile(fileName, fileContent, activate);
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
          if (call.name === 'set_focus_mode' && onSetFocusMode) {
            onSetFocusMode(Boolean((call.args as any)?.focused));
          }
          if (call.name === 'run_editor_code' && onRunCode) {
            ranCode = true;
            await onRunCode(latestCode);
          }
        }

        if (!finalResponseText.trim()) {
          if (madeChanges && ranCode) finalResponseText = "لقد قمت بتحديث الكود وتشغيله. يمكنك مشاهدة النتائج الآن في لوحة المخرجات!";
          else if (createdFiles && ranCode) finalResponseText = "تم إنشاء الملف الجديد في المكتبة وتشغيله في لوحة المخرجات!";
          else if (createdFiles) finalResponseText = "تم إنشاء الملف الجديد وإضافته إلى مكتبة المشروع بنجاح.";
          else if (madeChanges) finalResponseText = "تم تحديث الكود في المحرر بناءً على طلبك.";
          else if (ranCode) finalResponseText = "قمت بإعطاء أمر تشغيل الكود، النتائج ستظهر أمامك للحظات.";
          else if (openedPlayer) finalResponseText = "تم فتح مشغل التلاوة القرآنية التفاعلي أسفل الرسالة.";
          else finalResponseText = "تم تنفيذ الإجراء المطلوب.";
        } else {
          finalResponseText += "\n\n*(تم تنفيذ الإجراءات والتحديثات تلقائياً في الواجهة)*";
        }
      }

      const resolvedText = finalResponseText || "سأستمر في مساعدتك.";
      targetStreamTextRef.current = resolvedText;
      streamFinishedRef.current = true;

      // Let the typewriter finish visibly writing the text with the Gemini star cursor before returning home
      if (!abortedByUserRef.current && displayedStreamLengthRef.current < resolvedText.length) {
        await new Promise<void>((resolve) => {
          const safety = setTimeout(() => {
            if (drainResolverRef.current) {
              drainResolverRef.current = null;
            }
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
        updateActiveSessionMessages(prev =>
          partial
            ? prev.map(m => m.id === botMessageId ? { ...m, content: `${partial}\n\n*(تم إيقاف التوليد)*` } : m)
            : prev.filter(m => m.id !== botMessageId)
        );
      } else {
        displayedStreamLengthRef.current = resolvedText.length;
        setStreamingDisplayText(resolvedText);
        updateActiveSessionMessages(prev => 
          prev.map(m => m.id === botMessageId ? {
            ...m,
            content: resolvedText,
            groundingMetadata: response.groundingMetadata
          } : m)
        );
      }

    } catch (error: any) {
      if (error?.name === 'AbortError' || abortedByUserRef.current) {
        const typedSoFar = targetStreamTextRef.current.slice(0, displayedStreamLengthRef.current).trim();
        const partial = (typedSoFar || targetStreamTextRef.current || '').trim();
        updateActiveSessionMessages(prev =>
          partial
            ? prev.map(m => m.id === botMessageId ? { ...m, content: `${partial}\n\n*(تم إيقاف التوليد)*` } : m)
            : prev.filter(m => m.id !== botMessageId)
        );
      } else {
        const errMsg = error?.message || 'تعذر جلب الاستجابة.';
        let extraNote = '';
        if (errMsg.includes('مفتاح') || errMsg.includes('API_KEY') || errMsg.includes('403')) {
          extraNote = '\n\n💡 **تنبيه:** يمكنك التحقق من المفتاح المدمج في بيئة العمل أو إدخال مفتاحك الشخصي عبر زر المفتاح (🔑) أعلى الشاشة.';
        } else if (errMsg.includes('429') || errMsg.includes('Quota') || errMsg.includes('RESOURCE_EXHAUSTED')) {
          extraNote = '\n\n💡 **تنبيه:** تم تجاوز الحصة المؤقتة. جرب نموذجاً أسرع مثل `gemini-3.1-flash-lite` أو أدخل مفتاحاً مخصصاً.';
        }
        updateActiveSessionMessages(prev => 
          prev.map(m => m.id === botMessageId ? { ...m, content: `**خطأ في الاتصال:** ${errMsg}${extraNote}` } : m)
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
  };

  return (
    <div className="flex flex-col h-full bg-white/95 dark:bg-slate-900/95 justify-between relative" dir="rtl">
      
      {/* Sub-Header: Chat Sessions, Model Badge & Focus Mode (Compact Single Line) */}
      <div className="px-2.5 sm:px-3 py-1.5 bg-slate-50/90 dark:bg-slate-950/80 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 gap-2 overflow-x-auto scrollbar-none shrink-0 z-20" dir="rtl">
        
        {/* Left: Chat Sessions Dropdown Toggle & Deep Focus Button */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsHistoryOpen(!isHistoryOpen)}
            className="h-7 flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-slate-800 dark:text-slate-200 px-2.5 rounded-lg shadow-2xs transition-all font-bold hover:bg-amber-50/40 dark:hover:bg-slate-700 text-[11px]"
            title="عرض سجل المحادثات والذاكرة"
          >
            <History size={12} className="text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="truncate max-w-[85px] sm:max-w-[140px]">{activeSession?.title || 'المحادثات'}</span>
            <ChevronDown size={11} className={`text-slate-400 transition-transform shrink-0 ${isHistoryOpen ? 'rotate-180' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleCreateNewChat}
            className="h-7 flex items-center gap-1 bg-amber-600 hover:bg-amber-700 text-white px-2.5 rounded-lg shadow-2xs transition-all font-bold text-[11px] whitespace-nowrap"
            title="بدء محادثة جديدة وحفظ الحالية تلقائياً"
          >
            <Plus size={12} />
            <span>جديدة</span>
          </button>

          {/* Contemplative Focus Mode Toggle */}
          {onToggleFocus && (
            <button
              type="button"
              onClick={onToggleFocus}
              className={`h-7 flex items-center gap-1 px-2.5 rounded-lg text-[11px] font-bold transition-all shadow-2xs border ${
                isFocused 
                  ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-700' 
                  : 'bg-white dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-slate-700 dark:text-amber-200 border-slate-200 dark:border-slate-700'
              }`}
              title={isFocused ? 'إنهاء وضع التدبر والعودة لتخطيط العمل' : 'تفعيل وضع التدبر الهادئ (إخفاء كل المشتتات)'}
            >
              {isFocused ? <Minimize2 size={11} /> : <Maximize2 size={11} className="text-amber-600 dark:text-amber-400" />}
              <span>{isFocused ? 'إنهاء التدبر' : 'وضع التدبر'}</span>
            </button>
          )}
        </div>

        {/* Right: Active Model & Live Sparkle Status */}
        <div className="flex items-center gap-2 shrink-0">
          <span 
            className="text-[11px] text-slate-500 dark:text-slate-400 font-mono font-medium max-w-[125px] sm:max-w-[190px] truncate"
            title="النموذج المعتمد حالياً"
            dir="ltr"
          >
            {selectedModel}
          </span>
          {(isLoading || returningFlight) && (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-[11px] text-sky-600 dark:text-sky-400 font-semibold whitespace-nowrap">
                {returningFlight ? 'اكتمل' : 'يكتب الآن'}
              </span>
            </>
          )}
        </div>
      </div>

      {/* History Sessions Drawer Dropdown */}
      {isHistoryOpen && (
        <div className="absolute top-[42px] right-2.5 left-2.5 z-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="p-3 bg-slate-900 dark:bg-slate-950 text-white flex justify-between items-center text-xs font-bold border-b border-slate-800">
            <span className="flex items-center gap-1.5 tabular-nums">
              <History size={14} className="text-amber-400" />
              سجل المحادثات والذاكرة المحفوظة ({sessions.length})
            </span>
            <button
              onClick={handleClearAllSessions}
              className={`text-[11px] font-medium flex items-center gap-1 transition-colors px-2 py-0.5 rounded ${
                confirmClearHistory
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-400 hover:text-red-400'
              }`}
            >
              <Trash2 size={12} />
              {confirmClearHistory ? 'تأكيد المسح النهائي؟' : 'مسح السجل بالكامل'}
            </button>
          </div>

          <div className="max-h-60 overflow-y-auto p-2 space-y-1">
            {sessions.map(sess => (
              <div
                key={sess.id}
                onClick={() => {
                  setActiveSessionId(sess.id);
                  setIsHistoryOpen(false);
                }}
                className={`p-2.5 rounded-lg border text-xs cursor-pointer flex items-center justify-between transition-all ${
                  sess.id === activeSessionId
                    ? 'bg-blue-50/80 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 font-bold text-blue-900 dark:text-blue-300'
                    : 'bg-white dark:bg-slate-800/80 border-slate-100 dark:border-slate-700/60 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 overflow-hidden">
                  <MessageSquarePlus size={14} className={sess.id === activeSessionId ? "text-blue-600 dark:text-blue-400" : "text-slate-400"} />
                  <div className="truncate">
                    <p className="truncate font-semibold">{sess.title}</p>
                    <p className="text-[10px] text-slate-400 font-normal flex items-center gap-1 mt-0.5">
                      <Clock size={10} />
                      {new Date(sess.updatedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })} • {sess.messages.length} رسائل
                    </p>
                  </div>
                </div>

                <button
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

      {/* Return Flight Portal when Gemini Sparkle finishes writing and flies back home */}
      {returningFlight && (
        <SparkleReturnFlight flight={returningFlight} onComplete={handleFlightComplete} />
      )}

      {/* Messages Scroll View */}
      <div ref={messagesContainerRef} className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 sm:py-6">
        <div className={`space-y-5 sm:space-y-6 ${isFocused ? 'max-w-3xl mx-auto' : 'w-full'}`}>
        {messages
          .filter(msg => (msg.content && msg.content.trim() !== '') || (isLoading && msg.id === streamingMessageId))
          .map((msg) => {
          const isActivelyStreaming = isLoading && msg.id === streamingMessageId;
          const isSparkleAway = isActivelyStreaming || returningFlight?.messageId === msg.id;
          const isJustLanded = justLandedMsgId === msg.id;
          const renderedContent = isActivelyStreaming
            ? streamingDisplayText
            : msg.content;
          const detectedSurahNum = !isActivelyStreaming ? detectSurahInMessage(msg.content) : null;

          return (
          <div key={msg.id} className={`flex gap-2.5 sm:gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`} dir="rtl">
             <div
               ref={(el) => {
                 if (msg.role === 'model') {
                   originDockRefs.current[msg.id] = el;
                 }
               }}
               className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 sm:mt-1 border transition-all duration-300 ${
                 msg.role === 'user'
                   ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                   : isSparkleAway
                   ? 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-300/80 dark:border-sky-700/70 shadow-[0_0_10px_rgba(56,189,248,0.22)]'
                   : isJustLanded
                   ? 'bg-gradient-to-br from-sky-50 via-indigo-50 to-amber-50 dark:from-slate-800 dark:to-slate-900 border-sky-300 dark:border-sky-600 shadow-[0_0_12px_rgba(56,189,248,0.35)]'
                   : 'bg-gradient-to-br from-sky-50 via-indigo-50 to-purple-50 dark:from-slate-800 dark:via-slate-800 dark:to-slate-900 border-sky-200/70 dark:border-sky-800/60 shadow-2xs'
               }`}
             >
               {msg.role === 'user' ? (
                 <User size={15} />
               ) : isSparkleAway ? (
                 <span className="w-2 h-2 rounded-full bg-sky-400/50 dark:bg-sky-400/40 animate-ping" aria-hidden="true" />
               ) : (
                 <GeminiSparkleIcon
                   size={16}
                   className={isJustLanded ? 'gemini-dock-arrive' : ''}
                 />
               )}
             </div>
             <div className={`w-full max-w-[94%] sm:max-w-[86%] min-w-0 break-words [overflow-wrap:anywhere] px-4 py-3 text-[13.5px] sm:text-[14.5px] leading-[1.85] group/msg ${
               msg.role === 'user'
                 ? 'bg-slate-100/90 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 rounded-2xl rounded-tr-sm border border-slate-200/70 dark:border-slate-700/70'
                 : 'bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-100 rounded-2xl rounded-tl-sm border border-slate-200/80 dark:border-slate-800 shadow-2xs'
             }`}>
               {msg.role === 'user' ? (
                 <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{msg.content}</p>
               ) : (
                 <>
                   <div className="markdown-body prose prose-slate dark:prose-invert prose-sm max-w-none text-right break-words [overflow-wrap:anywhere] min-w-0" dir="rtl">
                      {!renderedContent && isActivelyStreaming ? (
                        <GeminiDraftingIndicator ref={activeCursorRef} statusText={streamingStatus} />
                      ) : (
                        <>
                          <ReactMarkdown
                            rehypePlugins={
                              isActivelyStreaming && renderedContent
                                ? [rehypeRaw, rehypeFixDomProps, rehypeGeminiCursor]
                                : [rehypeRaw, rehypeFixDomProps]
                            }
                            components={{
                              code: MarkdownCodeBlock,
                              pre: ({ children }) => <>{children}</>,
                              span: ({ node, ...props }: any) => {
                                if (props['data-gemini-cursor'] || props['dataGeminiCursor']) {
                                  return <GeminiWritingCursor ref={activeCursorRef} />;
                                }
                                return <span {...props} />;
                              },
                            audio: ({ node, src, ...props }) => {
                              return (
                                <div className="my-2.5 p-3 bg-slate-50 dark:bg-slate-800/90 rounded-xl border border-slate-200/80 dark:border-slate-700 shadow-2xs text-right" dir="rtl">
                                  <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300 text-xs mb-1.5">
                                    <Music size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
                                    <span>المشغل الصوتي المباشر</span>
                                  </div>
                                  <audio
                                    controls
                                    preload="metadata"
                                    className="w-full h-10 rounded-lg outline-none"
                                    src={src}
                                    onError={() => {
                                      console.warn("Audio element load error caught gracefully:", src);
                                    }}
                                    {...props}
                                  />
                                  {src && (
                                    <div className="mt-2 flex items-center justify-between gap-2 text-[11px] flex-wrap">
                                      <a
                                        href={src}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        download
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors shadow-2xs"
                                      >
                                        <Download size={12} />
                                        <span>رابط التحميل المباشر MP3</span>
                                      </a>
                                      <a
                                        href={src}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 font-medium hover:underline"
                                      >
                                        <ExternalLink size={11} />
                                        <span>فتح الملف في صفحة جديدة</span>
                                      </a>
                                    </div>
                                  )}
                                </div>
                              );
                            },
                            a: ({ node, href, children, ...props }) => {
                              const isAudio = href && (href.endsWith('.mp3') || href.endsWith('.wav') || href.includes('/mp3') || href.includes('mp3quran.net'));
                              if (isAudio && href) {
                                return (
                                  <span className="inline-block my-1.5 w-full">
                                    <a
                                      href={href}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      download
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 font-bold text-xs transition-all shadow-2xs my-1"
                                    >
                                      <Music size={13} className="text-amber-600 dark:text-amber-400" />
                                      <span>{children || 'رابط التحميل المباشر MP3'}</span>
                                      <Download size={12} className="mr-1 text-amber-600 dark:text-amber-400" />
                                    </a>
                                  </span>
                                );
                              }
                              return (
                                <a href={href} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 hover:underline font-semibold" {...props}>
                                  {children}
                                </a>
                              );
                            }
                          }}
                          >
                            {renderedContent}
                          </ReactMarkdown>
                        </>
                      )}
                   </div>

                   {/* Embedded Quran Audio Player & Complete Reader */}
                   {detectedSurahNum && (activeQuranPlayerMsgIds[msg.id] || (msg.role === 'model' && msg.content.includes('"numberOfAyahs"'))) && (
                     <div className="mt-3 pt-2 border-t border-amber-200 dark:border-amber-900/50">
                       <QuranAudioPlayer
                         surahNumber={detectedSurahNum}
                         surahName={QURAN_SURAHS_META.find(s => s.number === detectedSurahNum)?.name}
                       />
                     </div>
                   )}

                   {/* Interactive Google Search Grounding Card */}
                   {msg.groundingMetadata && (
                     ((msg.groundingMetadata.webSearchQueries && msg.groundingMetadata.webSearchQueries.length > 0) ||
                      (msg.groundingMetadata.groundingChunks && msg.groundingMetadata.groundingChunks.length > 0)) && (
                       <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                         <div className="flex items-center gap-1.5 font-bold text-blue-600 dark:text-blue-400 mb-2">
                           <Globe size={13} className="animate-pulse text-blue-500" />
                           <span>مصادر واستعلامات الويب المباشرة (Google Search Grounding)</span>
                         </div>

                         {msg.groundingMetadata.webSearchQueries && msg.groundingMetadata.webSearchQueries.length > 0 && (
                           <div className="mb-2">
                             <span className="text-slate-500 dark:text-slate-400 text-[10px] block mb-1 font-semibold">الاستعلامات المبحث عنها حياً:</span>
                             <div className="flex flex-wrap gap-1.5">
                               {msg.groundingMetadata.webSearchQueries.map((q, idx) => (
                                 <span key={idx} className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-2.5 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 text-[11px] font-medium shadow-2xs">
                                   <Search size={10} className="text-blue-500 shrink-0" />
                                   {q}
                                 </span>
                               ))}
                             </div>
                           </div>
                         )}

                         {msg.groundingMetadata.groundingChunks && msg.groundingMetadata.groundingChunks.length > 0 && (
                           <div>
                             <span className="text-slate-500 dark:text-slate-400 text-[10px] block mb-1 font-semibold">المصادر المقتبس منها من الويب:</span>
                             <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-1">
                               {msg.groundingMetadata.groundingChunks.map((chunk, idx) => {
                                 const uri = chunk.web?.uri;
                                 const title = chunk.web?.title || uri;
                                 if (!uri) return null;
                                 let domain = '';
                                 try { domain = new URL(uri).hostname; } catch(e) { domain = uri; }
                                 return (
                                   <a
                                     key={idx}
                                     href={uri}
                                     target="_blank"
                                     rel="noopener noreferrer"
                                     className="flex items-center justify-between gap-1.5 bg-blue-50/70 dark:bg-slate-800/80 hover:bg-blue-100 dark:hover:bg-slate-700/80 p-2 rounded-lg border border-blue-200/60 dark:border-slate-700 text-blue-700 dark:text-blue-300 transition-all truncate group shadow-2xs"
                                   >
                                     <div className="truncate flex flex-col">
                                       <span className="font-semibold text-[11px] truncate group-hover:underline">{title}</span>
                                       <span className="text-[9px] text-slate-400 dark:text-slate-500 truncate">{domain}</span>
                                     </div>
                                     <ExternalLink size={12} className="shrink-0 text-blue-500 dark:text-blue-400" />
                                   </a>
                                 );
                               })}
                             </div>
                           </div>
                         )}
                       </div>
                     )
                   )}
                 </>
               )}

               {/* Compact Message Action Toolbar (Max 2-3 primary actions + More menu) */}
               {msg.content !== '' && !(isLoading && msg.id === streamingMessageId) && (
                 <div className={`mt-2.5 pt-1.5 border-t flex items-center gap-1.5 flex-wrap text-[11px] relative ${
                   msg.role === 'user' 
                     ? 'border-slate-200/60 dark:border-slate-700/60 justify-end text-slate-500' 
                     : 'border-slate-200/70 dark:border-slate-800/80 justify-start text-slate-500'
                 }`}>
                   {/* Primary Quran Audio Player Button (when a Surah is detected) */}
                   {detectedSurahNum && (
                     <button
                       type="button"
                       onClick={() => {
                         setActiveQuranPlayerMsgIds(prev => ({
                           ...prev,
                           [msg.id]: !prev[msg.id]
                         }));
                       }}
                       className="h-7 flex items-center gap-1.5 px-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900 border border-amber-200/90 dark:border-amber-800 text-amber-800 dark:text-amber-300 transition-colors font-bold"
                       title="فتح مشغل القرآن الكريم والاستماع للتلاوة الصوتية بالكامل"
                     >
                       <Music size={12} className="text-amber-600 dark:text-amber-400" />
                       <span>
                         {activeQuranPlayerMsgIds[msg.id]
                           ? 'إغلاق التلاوة'
                           : `تلاوة ${QURAN_SURAHS_META.find(s => s.number === detectedSurahNum)?.name || `سورة ${detectedSurahNum}`}`}
                       </span>
                     </button>
                   )}

                   {/* Copy Button */}
                   <button
                     type="button"
                     onClick={() => {
                       navigator.clipboard.writeText(msg.content);
                       setCopiedMsgId(msg.id);
                       setTimeout(() => setCopiedMsgId(null), 2000);
                     }}
                     className="h-7 flex items-center gap-1 px-2.5 rounded-lg bg-slate-100/80 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors font-medium"
                     title="نسخ نص الرسالة"
                   >
                     {copiedMsgId === msg.id ? (
                       <>
                         <Check size={12} className="text-emerald-500" />
                         <span className="text-emerald-600 dark:text-emerald-400 font-bold">تم النسخ</span>
                       </>
                     ) : (
                       <>
                         <Copy size={12} />
                         <span>نسخ</span>
                       </>
                     )}
                   </button>

                   {/* Apply Code to Editor (If Code Block Present) */}
                   {extractCode(msg.content) && (
                     <button
                       type="button"
                       onClick={() => handleApplyCodeToEditor(msg.id, msg.content)}
                       className="h-7 flex items-center gap-1 px-2.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 transition-colors font-semibold"
                       title="نقل الكود إلى المحرر"
                     >
                       <FileCode size={12} />
                       <span>{appliedCodeMsgId === msg.id ? 'تم الوضع' : 'للمحرر'}</span>
                     </button>
                   )}

                   {/* Compact More Actions Dropdown */}
                   <div className="relative" onClick={(e) => e.stopPropagation()}>
                     <button
                       type="button"
                       onClick={() => setOpenMenuMsgId(openMenuMsgId === msg.id ? null : msg.id)}
                       className={`h-7 w-7 flex items-center justify-center rounded-lg transition-colors ${
                         openMenuMsgId === msg.id
                           ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                           : 'bg-slate-100/70 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300'
                       }`}
                       title="خيارات إضافية"
                       aria-expanded={openMenuMsgId === msg.id}
                     >
                       <MoreHorizontal size={14} />
                     </button>

                     {openMenuMsgId === msg.id && (
                       <div
                         className={`absolute bottom-8 z-30 w-44 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 space-y-0.5 text-[11px] font-semibold animate-in fade-in zoom-in-95 duration-100 ${
                           msg.role === 'user' ? 'left-0' : 'right-0'
                         }`}
                       >
                         {extractCode(msg.content) && onRunCode && (
                           <button
                             type="button"
                             onClick={() => {
                               setOpenMenuMsgId(null);
                               handleRunCodeFromMessage(msg.id, msg.content);
                             }}
                             className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition-colors text-right"
                           >
                             <Play size={12} className="fill-current" />
                             <span>تشغيل الكود بالمحرر</span>
                           </button>
                         )}

                         <button
                           type="button"
                           onClick={() => {
                             setOpenMenuMsgId(null);
                             handleToggleSpeech(msg.id, msg.content);
                           }}
                           className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-right"
                         >
                           {speakingMsgId === msg.id ? <VolumeX size={12} className="text-amber-600" /> : <Volume2 size={12} />}
                           <span>{speakingMsgId === msg.id ? 'إيقاف القراءة الصوتية' : 'قراءة صوتية'}</span>
                         </button>

                         <button
                           type="button"
                           onClick={() => {
                             setOpenMenuMsgId(null);
                             handleDownloadMessage(msg);
                           }}
                           className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-right"
                         >
                           <Download size={12} />
                           <span>حفظ كملف</span>
                         </button>

                         {msg.role === 'user' ? (
                           <button
                             type="button"
                             onClick={() => {
                               setOpenMenuMsgId(null);
                               setExternalInput({ text: msg.content, id: Date.now() });
                             }}
                             className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-right"
                           >
                             <Edit3 size={12} />
                             <span>تعديل وإعادة الإرسال</span>
                           </button>
                         ) : (
                           <button
                             type="button"
                             onClick={() => {
                               setOpenMenuMsgId(null);
                               handleRegenerateMessage(msg.id);
                             }}
                             className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-right"
                           >
                             <RotateCcw size={12} />
                             <span>إعادة السؤال</span>
                           </button>
                         )}

                         {messages.length > 1 && (
                           <button
                             type="button"
                             onClick={() => {
                               setOpenMenuMsgId(null);
                               handleDeleteSingleMessage(msg.id);
                             }}
                             className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors text-right"
                           >
                             <Trash2 size={12} />
                             <span>حذف الرسالة</span>
                           </button>
                         )}
                       </div>
                     )}
                   </div>
                 </div>
               )}
             </div>
          </div>
        );
        })}

        {/* Quick-Start Suggestions when session is new */}
        {messages.length <= 1 && !isLoading && (
          <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2" dir="rtl">
            {[
              'اجلب سورة الكهف كاملة مع مشغل التلاوة',
              'احسب القيمة العددية (حساب الجمل) لسورة الإخلاص',
              'اكتب كود بايثون لرسم مخطط تكرار الحروف العربية',
              'ابحث عن حديث في صحيح البخاري رقم 1 مع الشرح',
            ].map((promptText, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSendMessage(promptText, [])}
                className="text-right px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 hover:border-amber-400 dark:hover:border-amber-600 hover:bg-amber-50/40 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-all flex items-center justify-between gap-2 group"
              >
                <span className="truncate">{promptText}</span>
                <GeminiSparkleIcon size={13} className="opacity-60 group-hover:opacity-100 shrink-0 transition-opacity" />
              </button>
            ))}
          </div>
        )}

        <div ref={endOfMessagesRef} />
        </div>
      </div>

      {/* Input Area (Isolated Component for smooth, zero-lag typing) */}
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