import React, { useMemo, Suspense, lazy } from 'react';
import {
  User,
  Copy,
  Check,
  Trash2,
  Globe,
  ExternalLink,
  FileCode,
  Play,
  Download,
  RotateCcw,
  Volume2,
  VolumeX,
  Edit3,
  Music,
  MoreHorizontal,
  Loader2,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import { rehypeFixDomProps } from '../lib/rehypeFixDomProps';
import { rehypeGeminiCursor } from '../lib/rehypeGeminiCursor';
import { MarkdownCodeBlock } from './MarkdownCodeBlock';
import {
  GeminiSparkleIcon,
  GeminiWritingCursor,
  GeminiDraftingIndicator,
} from './GeminiSparkle';
import { findSurahByNameOrNumber, QURAN_SURAHS_META } from '../services/quranApiService';
import { extractAudioFileName } from '../lib/smartStorage';
import type { Message } from './ChatPane';

const QuranAudioPlayer = lazy(() => import('./QuranAudioPlayer'));

const REHYPE_PLUGINS_STATIC = [rehypeRaw, rehypeFixDomProps];
const REHYPE_PLUGINS_STREAMING = [rehypeRaw, rehypeFixDomProps, rehypeGeminiCursor];

const STATIC_MARKDOWN_COMPONENTS = {
  code: MarkdownCodeBlock,
  pre: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  audio: ({ node: _node, src, ...props }: any) => (
    <div
      className="my-2.5 p-3 bg-slate-50 dark:bg-slate-800/90 rounded-xl border border-slate-200/80 dark:border-slate-700 shadow-2xs text-right"
      dir="rtl"
    >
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
          console.warn('Audio element load error caught gracefully:', src);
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
            <span>تحميل مباشر MP3</span>
          </a>
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 font-medium hover:underline"
          >
            <ExternalLink size={11} />
            <span>فتح في صفحة جديدة</span>
          </a>
        </div>
      )}
    </div>
  ),
  a: ({ node: _node, href, children, ...props }: any) => {
    const isAudio =
      href &&
      (href.endsWith('.mp3') ||
        href.endsWith('.wav') ||
        href.includes('/mp3') ||
        href.includes('mp3quran.net'));
    if (isAudio && href) {
      return (
        <span className="inline-block my-1.5 w-full">
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            download
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 font-bold text-xs transition-colors shadow-2xs my-1"
          >
            <Music size={13} className="text-amber-600 dark:text-amber-400" />
            <span>{children || 'تحميل مباشر MP3'}</span>
            <Download size={12} className="mr-1 text-amber-600 dark:text-amber-400" />
          </a>
        </span>
      );
    }
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-blue-600 dark:text-blue-400 hover:underline font-semibold"
        {...props}
      >
        {children}
      </a>
    );
  },
};

export function extractCodeFromMarkdown(text: string): string | null {
  if (!text || !text.includes('```')) return null;
  const matches = Array.from(text.matchAll(/```(?:python|py)?\s*([\s\S]*?)```/gi));
  if (matches.length > 0) {
    return matches.map((m) => m[1].trim()).join('\n\n# --- كود متدفق آخر ---\n\n');
  }
  return null;
}

function detectSurahInMessage(content: string): number | null {
  if (!content) return null;

  if (content.includes('surah') || content.includes('"number"')) {
    try {
      const jsonMatch = content.match(
        /\{[\s\S]*?"(surahNumber|surah_num|surahIdentifier|number)"\s*:\s*(\d+|"[^"]+")[^\}]*\}/
      );
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const sNum =
          parsed.surahNumber || parsed.surah_num || parsed.number || parsed.surahIdentifier;
        if (sNum) {
          const resolved = findSurahByNameOrNumber(sNum);
          if (resolved) return resolved;
        }
      }
    } catch {}
  }

  if (!content.includes('سورة')) return null;
  const surahMatches = Array.from(
    content.matchAll(/سورة\s+([\u0600-\u06FFa-zA-Z0-9]+(?:\s+[\u0600-\u06FFa-zA-Z0-9]+)?)/gi)
  );
  for (const m of surahMatches) {
    if (m[1]) {
      const resolved = findSurahByNameOrNumber(m[1]);
      if (resolved) return resolved;
    }
  }

  return null;
}

interface ChatMessageItemProps {
  msg: Message;
  isActivelyStreaming: boolean;
  isSparkleAway: boolean;
  isJustLanded: boolean;
  streamingDisplayText: string;
  streamingStatus: string;
  isQuranPlayerOpen: boolean;
  isCopied: boolean;
  isSpeaking: boolean;
  isSpeechLoading: boolean;
  isSpeechReady: boolean;
  activeSpeechModel?: string;
  isCodeApplied: boolean;
  isMenuOpen: boolean;
  canDelete: boolean;
  hasRunCode: boolean;
  activeCursorRef: React.RefObject<HTMLSpanElement | null>;
  onRegisterDock: (msgId: string, el: HTMLDivElement | null) => void;
  onToggleQuranPlayer: (msgId: string) => void;
  onCopy: (msgId: string, content: string) => void;
  onApplyCode: (msgId: string, content: string) => void;
  onRunCodeFromMessage: (msgId: string, content: string) => void;
  onToggleMenu: (msgId: string) => void;
  onCloseMenu: () => void;
  onToggleSpeech: (msgId: string, content: string) => void;
  onDownloadSpeech: (msgId: string, content: string) => void;
  onDownload: (msg: Message) => void;
  onEditUserMessage: (content: string) => void;
  onRegenerate: (msgId: string) => void;
  onDelete: (msgId: string) => void;
}

function ChatMessageItem({
  msg,
  isActivelyStreaming,
  isSparkleAway,
  isJustLanded,
  streamingDisplayText,
  streamingStatus,
  isQuranPlayerOpen,
  isCopied,
  isSpeaking,
  isSpeechLoading,
  isSpeechReady,
  activeSpeechModel,
  isCodeApplied,
  isMenuOpen,
  canDelete,
  hasRunCode,
  activeCursorRef,
  onRegisterDock,
  onToggleQuranPlayer,
  onCopy,
  onApplyCode,
  onRunCodeFromMessage,
  onToggleMenu,
  onCloseMenu,
  onToggleSpeech,
  onDownloadSpeech,
  onDownload,
  onEditUserMessage,
  onRegenerate,
  onDelete,
}: ChatMessageItemProps) {
  const renderedContent = isActivelyStreaming ? streamingDisplayText : msg.content;

  const detectedSurahNum = useMemo(
    () => (isActivelyStreaming || msg.role !== 'model' ? null : detectSurahInMessage(msg.content)),
    [isActivelyStreaming, msg.role, msg.content]
  );

  const hasCode = useMemo(
    () => (isActivelyStreaming ? false : extractCodeFromMarkdown(msg.content) !== null),
    [isActivelyStreaming, msg.content]
  );

  const detectedSurahName = useMemo(
    () =>
      detectedSurahNum
        ? QURAN_SURAHS_META.find((s) => s.number === detectedSurahNum)?.name
        : undefined,
    [detectedSurahNum]
  );

  const audioFileName = useMemo(
    () => (isSpeechReady || isSpeaking ? extractAudioFileName(msg.content) : ''),
    [isSpeechReady, isSpeaking, msg.content]
  );

  const markdownComponents = useMemo(() => {
    if (!isActivelyStreaming) return STATIC_MARKDOWN_COMPONENTS;
    return {
      ...STATIC_MARKDOWN_COMPONENTS,
      span: ({ node: _node, ...props }: any) => {
        if (props['data-gemini-cursor'] || props['dataGeminiCursor']) {
          return <GeminiWritingCursor ref={activeCursorRef} />;
        }
        return <span {...props} />;
      },
    };
  }, [isActivelyStreaming, activeCursorRef]);

  return (
    <div
      className={`chat-msg-contain flex gap-2.5 sm:gap-3 ${
        msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'
      }`}
      dir="rtl"
    >
      <div
        ref={(el) => {
          if (msg.role === 'model') {
            onRegisterDock(msg.id, el);
          }
        }}
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 border transition-colors duration-200 ${
          msg.role === 'user'
            ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-900/60'
            : isSparkleAway
            ? 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-300/80 dark:border-sky-700/70 shadow-[0_0_10px_rgba(56,189,248,0.22)]'
            : isJustLanded
            ? 'bg-gradient-to-br from-sky-50 via-indigo-50 to-amber-50 dark:from-slate-800 dark:to-slate-900 border-sky-300 dark:border-sky-600 shadow-[0_0_12px_rgba(56,189,248,0.3)]'
            : 'bg-white dark:bg-slate-800 border-slate-200/80 dark:border-slate-700'
        }`}
      >
        {msg.role === 'user' ? (
          <User size={15} />
        ) : isSparkleAway ? (
          <span
            className="w-1.5 h-1.5 rounded-full bg-sky-400/70"
            aria-hidden="true"
          />
        ) : (
          <GeminiSparkleIcon size={17} className={isJustLanded ? 'gemini-dock-arrive' : ''} />
        )}
      </div>

      <div
        className={`min-w-0 break-words [overflow-wrap:anywhere] text-[length:var(--ui-chat-text,14.5px)] leading-[var(--ui-chat-leading,1.82)] group/msg ${
          msg.role === 'user'
            ? 'w-fit max-w-[84%] sm:max-w-[72%] px-4 py-2.5 bg-amber-50/90 dark:bg-amber-950/35 text-slate-900 dark:text-amber-50 rounded-2xl rounded-tr-sm border border-amber-200/70 dark:border-amber-900/50'
            : 'flex-1 py-0.5 text-slate-800 dark:text-slate-100'
        }`}
      >
        {msg.role === 'user' ? (
          <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{msg.content}</p>
        ) : (
          <>
            <div
              className="markdown-body prose prose-slate dark:prose-invert prose-sm max-w-none text-right break-words [overflow-wrap:anywhere] min-w-0"
              dir="rtl"
            >
              {!renderedContent && isActivelyStreaming ? (
                <GeminiDraftingIndicator ref={activeCursorRef} statusText={streamingStatus} />
              ) : (
                <ReactMarkdown
                  rehypePlugins={
                    isActivelyStreaming && renderedContent
                      ? REHYPE_PLUGINS_STREAMING
                      : REHYPE_PLUGINS_STATIC
                  }
                  components={markdownComponents}
                >
                  {renderedContent}
                </ReactMarkdown>
              )}
            </div>

            {/* Lazy-loaded Embedded Quran Audio Player */}
            {detectedSurahNum &&
              (isQuranPlayerOpen || msg.content.includes('"numberOfAyahs"')) && (
                <div className="mt-3 pt-2 border-t border-amber-200 dark:border-amber-900/50">
                  <Suspense
                    fallback={
                      <div className="p-3 rounded-xl border border-amber-200/70 dark:border-slate-800 bg-amber-50/40 dark:bg-slate-800/50 text-xs text-amber-800 dark:text-amber-300 font-medium">
                        جاري تحميل مشغل التلاوة...
                      </div>
                    }
                  >
                    <QuranAudioPlayer surahNumber={detectedSurahNum} surahName={detectedSurahName} />
                  </Suspense>
                </div>
              )}

            {/* Google Search Grounding Sources */}
            {msg.groundingMetadata &&
              ((msg.groundingMetadata.webSearchQueries &&
                msg.groundingMetadata.webSearchQueries.length > 0) ||
                (msg.groundingMetadata.groundingChunks &&
                  msg.groundingMetadata.groundingChunks.length > 0)) && (
                <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-1.5 font-bold text-sky-700 dark:text-sky-400 mb-2">
                    <Globe size={13} className="shrink-0" />
                    <span>مصادر واستعلامات الويب المباشرة</span>
                  </div>

                  {msg.groundingMetadata.webSearchQueries &&
                    msg.groundingMetadata.webSearchQueries.length > 0 && (
                      <div className="mb-2 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        <span className="font-semibold text-slate-600 dark:text-slate-300 ml-1.5">
                          الاستعلامات التي تم البحث عنها:
                        </span>
                        {msg.groundingMetadata.webSearchQueries.map((q, idx) => (
                          <React.Fragment key={idx}>
                            {idx > 0 && (
                              <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-600">
                                ·
                              </span>
                            )}
                            <span className="text-slate-700 dark:text-slate-200">{q}</span>
                          </React.Fragment>
                        ))}
                      </div>
                    )}

                  {msg.groundingMetadata.groundingChunks &&
                    msg.groundingMetadata.groundingChunks.length > 0 && (
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 text-[11px] block mb-1.5 font-semibold">
                          المصادر المقتبس منها:
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {msg.groundingMetadata.groundingChunks.map((chunk, idx) => {
                            const uri = chunk.web?.uri;
                            const title = chunk.web?.title || uri;
                            if (!uri) return null;
                            let domain = '';
                            try {
                              domain = new URL(uri).hostname;
                            } catch {
                              domain = uri;
                            }
                            return (
                              <a
                                key={idx}
                                href={uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between gap-1.5 bg-slate-50 dark:bg-slate-800/80 hover:bg-sky-50 dark:hover:bg-slate-700/80 p-2 rounded-lg border border-slate-200/80 dark:border-slate-700 text-sky-700 dark:text-sky-300 transition-colors truncate group"
                              >
                                <div className="truncate flex flex-col">
                                  <span className="font-semibold text-[11px] truncate group-hover:underline">
                                    {title}
                                  </span>
                                  <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                                    {domain}
                                  </span>
                                </div>
                                <ExternalLink size={12} className="shrink-0 text-sky-500 dark:text-sky-400" />
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    )}
                </div>
              )}
          </>
        )}

        {/* Quiet Ghost Message Action Toolbar (Crisp h-8 text-xs controls) */}
        {msg.content !== '' && !isActivelyStreaming && (
          <div
            className={`mt-2.5 pt-1.5 flex items-center gap-1.5 flex-wrap text-xs relative ${
              msg.role === 'user'
                ? 'justify-end text-amber-800/80 dark:text-amber-300/80'
                : 'border-t border-slate-100 dark:border-slate-800/80 justify-start text-slate-600 dark:text-slate-400'
            }`}
          >
            {detectedSurahNum && (
              <button
                type="button"
                onClick={() => onToggleQuranPlayer(msg.id)}
                className="h-8 flex items-center gap-1.5 px-2.5 rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 transition-colors font-semibold whitespace-nowrap"
                title="فتح مشغل القرآن الكريم والاستماع للتلاوة الصوتية بالكامل"
              >
                <Music size={13} className="text-amber-600 dark:text-amber-400" />
                <span>
                  {isQuranPlayerOpen
                    ? 'إغلاق التلاوة'
                    : `تلاوة ${detectedSurahName || `سورة ${detectedSurahNum}`}`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onCopy(msg.id, msg.content)}
              className="h-8 flex items-center gap-1.5 px-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors font-medium whitespace-nowrap"
              title="نسخ نص الرسالة"
            >
              {isCopied ? (
                <>
                  <Check size={13} className="text-emerald-500" />
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">تم</span>
                </>
              ) : (
                <>
                  <Copy size={13} />
                  <span>نسخ</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onToggleSpeech(msg.id, msg.content)}
              className={`h-8 flex items-center gap-1.5 px-2.5 rounded-lg transition-colors font-medium whitespace-nowrap ${
                isSpeaking
                  ? 'bg-amber-100/90 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300'
                  : isSpeechLoading
                  ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
              title={
                isSpeaking
                  ? `إيقاف قراءة Gemini${activeSpeechModel ? ` (${activeSpeechModel})` : ''}`
                  : isSpeechLoading
                  ? 'جاري توليد الصوت عبر نماذج Gemini...'
                  : 'استماع بصوت Gemini الذكي'
              }
            >
              {isSpeechLoading ? (
                <>
                  <Loader2 size={13} className="animate-spin text-amber-600 dark:text-amber-400" />
                  <span>تحضير...</span>
                </>
              ) : isSpeaking ? (
                <>
                  <VolumeX size={13} className="text-amber-600 dark:text-amber-400" />
                  <span>إيقاف</span>
                </>
              ) : (
                <>
                  <Volume2 size={13} />
                  <span>استماع</span>
                </>
              )}
            </button>

            {(isSpeechReady || isSpeaking) && !isSpeechLoading && (
              <button
                type="button"
                onClick={() => onDownloadSpeech(msg.id, msg.content)}
                className="h-8 flex items-center gap-1.5 px-2.5 rounded-lg text-amber-700 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/70 transition-colors font-semibold whitespace-nowrap"
                title={`تنزيل الصوت: ${audioFileName}`}
                aria-label={`تنزيل الصوت: ${audioFileName}`}
              >
                <Download size={13} />
                <span>تنزيل الصوت</span>
              </button>
            )}

            {hasCode && (
              <button
                type="button"
                onClick={() => onApplyCode(msg.id, msg.content)}
                className="h-8 flex items-center gap-1.5 px-2.5 rounded-lg text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/50 transition-colors font-semibold whitespace-nowrap"
                title="نقل الكود إلى المحرر"
              >
                <FileCode size={13} />
                <span>{isCodeApplied ? 'تم الوضع' : 'للمحرر'}</span>
              </button>
            )}

            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => onToggleMenu(msg.id)}
                className={`h-8 w-8 flex items-center justify-center rounded-lg transition-colors ${
                  isMenuOpen
                    ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
                title="خيارات إضافية"
                aria-expanded={isMenuOpen}
              >
                <MoreHorizontal size={15} />
              </button>

              {isMenuOpen && (
                <div
                  className={`absolute bottom-9 z-30 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 space-y-0.5 text-xs font-semibold animate-in fade-in zoom-in-95 duration-100 ${
                    msg.role === 'user' ? 'left-0' : 'right-0'
                  }`}
                >
                  {hasCode && hasRunCode && (
                    <button
                      type="button"
                      onClick={() => {
                        onCloseMenu();
                        onRunCodeFromMessage(msg.id, msg.content);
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
                      onCloseMenu();
                      onToggleSpeech(msg.id, msg.content);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-right"
                  >
                    {isSpeechLoading ? (
                      <Loader2 size={12} className="animate-spin text-amber-600" />
                    ) : isSpeaking ? (
                      <VolumeX size={12} className="text-amber-600" />
                    ) : (
                      <Volume2 size={12} />
                    )}
                    <span>
                      {isSpeechLoading
                        ? 'إلغاء تحضير الصوت'
                        : isSpeaking
                        ? 'إيقاف صوت Gemini'
                        : 'قراءة بصوت Gemini'}
                    </span>
                  </button>

                  {(isSpeechReady || isSpeaking) && !isSpeechLoading && (
                    <button
                      type="button"
                      onClick={() => {
                        onCloseMenu();
                        onDownloadSpeech(msg.id, msg.content);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 transition-colors text-right"
                      title={audioFileName}
                    >
                      <Download size={12} />
                      <span>تنزيل الصوت (.wav)</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      onCloseMenu();
                      onDownload(msg);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-right"
                  >
                    <Download size={12} />
                    <span>حفظ كملف نص/كود</span>
                  </button>

                  {msg.role === 'user' ? (
                    <button
                      type="button"
                      onClick={() => {
                        onCloseMenu();
                        onEditUserMessage(msg.content);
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
                        onCloseMenu();
                        onRegenerate(msg.id);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-right"
                    >
                      <RotateCcw size={12} />
                      <span>إعادة السؤال</span>
                    </button>
                  )}

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => {
                        onCloseMenu();
                        onDelete(msg.id);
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
}

export default React.memo(ChatMessageItem);
