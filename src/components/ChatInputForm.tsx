import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Send, Paperclip, X, Database } from 'lucide-react';
import { Button } from './ui/button';
import {
  safeLocalStorageGet,
  safeLocalStorageSet,
  safeLocalStorageRemove,
  persistOnPageExit,
} from '../lib/smartStorage';

export interface ExternalInputPayload {
  text: string;
  id: number;
}

interface ChatInputFormProps {
  isLoading: boolean;
  onSendMessage: (text: string, attachedFiles: { name: string; content: string }[]) => void;
  onStopStreaming?: () => void;
  onOpenSmartFetcher?: () => void;
  externalInput?: ExternalInputPayload | string | null;
  draftKey?: string;
}

export function ChatInputForm({
  isLoading,
  onSendMessage,
  onStopStreaming,
  onOpenSmartFetcher,
  externalInput = null,
  draftKey = 'gemini-lab-draft-default',
}: ChatInputFormProps) {
  const [input, setInput] = useState<string>(() => safeLocalStorageGet(draftKey) || '');
  const [attachedFiles, setAttachedFiles] = useState<{ name: string; content: string }[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<string>(input);
  const draftKeyRef = useRef<string>(draftKey);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevDraftKeyRef = useRef<string>(draftKey);

  inputRef.current = input;
  draftKeyRef.current = draftKey;

  const flushDraft = useCallback(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const key = draftKeyRef.current;
    const val = inputRef.current;
    if (val) {
      safeLocalStorageSet(key, val);
    } else {
      safeLocalStorageRemove(key);
    }
  }, []);

  // Switch draft when switching chat sessions
  useEffect(() => {
    if (prevDraftKeyRef.current !== draftKey) {
      // Flush previous session draft before switching
      const prevKey = prevDraftKeyRef.current;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (inputRef.current) {
        safeLocalStorageSet(prevKey, inputRef.current);
      } else {
        safeLocalStorageRemove(prevKey);
      }

      prevDraftKeyRef.current = draftKey;
      const restored = safeLocalStorageGet(draftKey) || '';
      inputRef.current = restored;
      setInput(restored);
    }
  }, [draftKey]);

  // Debounced draft save
  useEffect(() => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      if (input) {
        safeLocalStorageSet(draftKey, input);
      } else {
        safeLocalStorageRemove(draftKey);
      }
      saveTimerRef.current = null;
    }, 200);
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [input, draftKey]);

  // Always flush draft right before tab close/hide/reload
  useEffect(() => persistOnPageExit(flushDraft), [flushDraft]);

  // Sync external input if provided (e.g. from regenerate, edit, or smart fetcher)
  useEffect(() => {
    if (!externalInput) return;
    const nextText = typeof externalInput === 'string' ? externalInput : externalInput.text;
    if (nextText) {
      setInput(nextText);
      safeLocalStorageSet(draftKeyRef.current, nextText);
      setTimeout(() => textInputRef.current?.focus(), 0);
    }
  }, [externalInput]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      Array.from(e.target.files).forEach(file => {
        const reader = new FileReader();
        reader.onload = (event) => {
          const content = event.target?.result as string;
          setAttachedFiles(prev => [...prev, { name: file.name, content }]);
        };
        reader.readAsText(file);
      });
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if ((!input.trim() && attachedFiles.length === 0) || isLoading) return;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    safeLocalStorageRemove(draftKey);
    onSendMessage(input, attachedFiles);
    setInput('');
    setAttachedFiles([]);
  };

  return (
    <div className="shrink-0 relative z-20 px-3 sm:px-6 pt-2.5 sm:pt-3 pb-[max(0.65rem,env(safe-area-inset-bottom))] bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-slate-200/70 dark:border-slate-800/90">
      <div className="max-w-3xl mx-auto">
        {attachedFiles.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2" dir="rtl">
            {attachedFiles.map((f, i) => (
              <div key={i} className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium">
                <span className="truncate max-w-[160px] font-mono">{f.name}</span>
                <button
                  type="button"
                  onClick={() => setAttachedFiles(prev => prev.filter((_, idx) => idx !== i))}
                  className="text-slate-400 hover:text-rose-500 p-0.5 select-none transition-colors"
                  title="إزالة الملف"
                >
                  <X size={13} strokeWidth={2.5} />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="flex-1 relative">
            <input
              ref={textInputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="اسأل المداد الذكي أو اطلب تحليل آية أو تعديل كود..."
              className="w-full h-[var(--ui-input-h,46px)] bg-slate-50 dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700 rounded-2xl pl-24 pr-4 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-colors"
              dir="rtl"
            />
            <div className="absolute left-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {onOpenSmartFetcher && (
                <button
                  type="button"
                  onClick={onOpenSmartFetcher}
                  className="h-9 w-9 flex items-center justify-center text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-slate-700 rounded-xl transition-colors"
                  title="جلب نصوص السور والأحاديث"
                  aria-label="جلب نصوص السور والأحاديث"
                >
                  <Database size={17} />
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-9 w-9 flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors"
                title="إرفاق ملف"
                aria-label="إرفاق ملف"
              >
                <Paperclip size={17} />
              </button>
            </div>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              className="hidden"
              multiple
              accept=".txt,.csv,.json,.md,.xml,.log,.py"
            />
          </div>

          {isLoading && onStopStreaming ? (
            <Button
              type="button"
              size="icon"
              onClick={onStopStreaming}
              title="إيقاف التوليد المباشر"
              className="h-[var(--ui-input-h,46px)] w-[var(--ui-input-h,46px)] bg-rose-600 hover:bg-rose-700 text-white shrink-0 rounded-2xl border-0 transition-colors"
            >
              <span className="w-3.5 h-3.5 rounded-xs bg-white block" />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon"
              disabled={isLoading || (!input.trim() && attachedFiles.length === 0)}
              className="h-[var(--ui-input-h,46px)] w-[var(--ui-input-h,46px)] bg-amber-600 hover:bg-amber-700 disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 text-white shrink-0 rounded-2xl border-0 transition-colors"
              title="إرسال"
            >
              <Send size={17} className="rotate-180" />
            </Button>
          )}
        </form>
      </div>
    </div>
  );
}

export default React.memo(ChatInputForm);
