import React, { useState, useRef, useEffect } from 'react';
import { Send, Paperclip, X, Database } from 'lucide-react';
import { Button } from './ui/button';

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
}

export function ChatInputForm({
  isLoading,
  onSendMessage,
  onStopStreaming,
  onOpenSmartFetcher,
  externalInput = null
}: ChatInputFormProps) {
  const [input, setInput] = useState<string>('');
  const [attachedFiles, setAttachedFiles] = useState<{ name: string; content: string }[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);

  // Sync external input if provided (e.g. from regenerate, edit, or smart fetcher)
  useEffect(() => {
    if (!externalInput) return;
    const nextText = typeof externalInput === 'string' ? externalInput : externalInput.text;
    if (nextText) {
      setInput(nextText);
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

    onSendMessage(input, attachedFiles);
    setInput('');
    setAttachedFiles([]);
  };

  return (
    <div className="p-2.5 sm:p-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-slate-200/80 dark:border-slate-800">
      {attachedFiles.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2" dir="rtl">
          {attachedFiles.map((f, i) => (
            <div key={i} className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] shadow-2xs font-medium">
              <span className="truncate max-w-[150px] font-mono">{f.name}</span>
              <button
                type="button"
                onClick={() => setAttachedFiles(prev => prev.filter((_, idx) => idx !== i))}
                className="text-slate-400 hover:text-rose-500 p-0.5 select-none transition-colors"
                title="إزالة الملف"
              >
                <X size={12} strokeWidth={2.5} />
              </button>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        {isLoading && onStopStreaming ? (
          <Button
            type="button"
            size="icon"
            onClick={onStopStreaming}
            title="إيقاف التوليد المباشر"
            className="h-9 w-9 bg-rose-600 hover:bg-rose-700 text-white shrink-0 rounded-xl shadow-xs border-0 transition-all"
          >
            <span className="w-3 h-3 rounded-xs bg-white block" />
          </Button>
        ) : (
          <Button
            type="submit"
            size="icon"
            disabled={isLoading || (!input.trim() && attachedFiles.length === 0)}
            className="h-9 w-9 bg-amber-600 hover:bg-amber-700 disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 text-white shrink-0 rounded-xl shadow-xs border-0 transition-all"
            title="إرسال"
          >
            <Send size={15} className="rotate-180" />
          </Button>
        )}
        <div className="flex-1 relative">
          <input
            ref={textInputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="اسأل المداد الذكي أو اطلب تعديل كود بايثون وحسابه..."
            className="w-full h-9 bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl pl-20 pr-3.5 text-[13px] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
            dir="rtl"
          />
          <div className="absolute left-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
            {onOpenSmartFetcher && (
              <button
                type="button"
                onClick={onOpenSmartFetcher}
                className="p-1.5 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-slate-700 rounded-lg transition-colors"
                title="جلب نصوص السور والآيات والأحاديث المباشرة (توفير التوكنات)"
              >
                <Database size={15} />
              </button>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
              title="إرفاق ملف"
            >
              <Paperclip size={15} />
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
      </form>
    </div>
  );
}

export default React.memo(ChatInputForm);
