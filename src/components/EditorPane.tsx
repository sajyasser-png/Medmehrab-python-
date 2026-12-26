import React, { useState, useRef, useMemo, useEffect } from 'react';
import Editor from '@monaco-editor/react';
import { Copy, Check, Trash2, FileCode, Maximize2, Minimize2 } from 'lucide-react';
import { CODE_SNIPPETS } from '../data/codeSnippets';
import { DisplayDensity } from '../lib/themes';

interface EditorPaneProps {
  code: string;
  onChange: (value: string | undefined) => void;
  fileName?: string;
  isFocused?: boolean;
  onToggleFocus?: () => void;
  effectiveTheme?: 'light' | 'dark';
  displayDensity?: DisplayDensity;
}

function EditorPane({
  code,
  onChange,
  fileName = 'script.py',
  isFocused,
  onToggleFocus,
  effectiveTheme = 'dark',
  displayDensity = 'balanced',
}: EditorPaneProps) {
  const [copied, setCopied] = useState(false);
  const [selectedSnippetId, setSelectedSnippetId] = useState<string>('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [pendingSnippet, setPendingSnippet] = useState<{
    id: string;
    title: string;
    code: string;
  } | null>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const scrollSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileNameRef = useRef(fileName);
  fileNameRef.current = fileName;

  useEffect(() => {
    return () => {
      if (scrollSaveTimerRef.current) clearTimeout(scrollSaveTimerRef.current);
    };
  }, []);

  const handleEditorDidMount = (editor: any) => {
    const savedScroll = localStorage.getItem(`scroll_pos_${fileName}`);
    if (savedScroll) {
      setTimeout(() => {
        editor.setScrollTop(parseInt(savedScroll, 10));
      }, 100);
    }

    editor.onDidScrollChange((e: any) => {
      const scrollTop = e.scrollTop;
      const scrollHeight = e.scrollHeight;
      const clientHeight = editor.getLayoutInfo().height;

      const ratio =
        scrollHeight > clientHeight
          ? Math.min(1, Math.max(0, scrollTop / (scrollHeight - clientHeight)))
          : 1;

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${ratio})`;
      }

      if (scrollSaveTimerRef.current) clearTimeout(scrollSaveTimerRef.current);
      const currentFile = fileNameRef.current;
      scrollSaveTimerRef.current = setTimeout(() => {
        try {
          localStorage.setItem(`scroll_pos_${currentFile}`, Math.round(scrollTop).toString());
        } catch {}
      }, 250);
    });
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClearCode = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 3500);
      return;
    }
    onChange('');
    setConfirmClear(false);
  };

  const handleInsertSnippet = (snippetId: string) => {
    if (!snippetId) return;
    const snippet = CODE_SNIPPETS.find((s) => s.id === snippetId);
    if (snippet) {
      if (!code.trim()) {
        onChange(snippet.code);
      } else {
        setPendingSnippet(snippet);
      }
    }
    setSelectedSnippetId('');
  };

  const { lineCount, charCount } = useMemo(() => {
    if (!code) return { lineCount: 0, charCount: 0 };
    let lines = 1;
    for (let i = 0; i < code.length; i++) {
      if (code.charCodeAt(i) === 10) lines++;
    }
    return { lineCount: lines, charCount: code.length };
  }, [code]);

  const editorFontSize =
    displayDensity === 'compact' ? 13 : displayDensity === 'comfortable' ? 14.5 : 13.5;

  return (
    <div className="h-full flex flex-col bg-white dark:bg-slate-950">
      {/* Editor Sub-Header Toolbar (Theme-aware & Proportional) */}
      <div
        className="h-[var(--ui-subbar-h,42px)] bg-slate-50/95 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 px-3 flex items-center justify-between text-slate-700 dark:text-slate-300 shrink-0 select-none text-xs gap-2 overflow-x-auto scrollbar-none"
        dir="rtl"
      >
        <div className="flex items-center gap-2 shrink-0 min-w-0">
          <span className="flex items-center gap-1.5 font-mono text-amber-700 dark:text-amber-300 font-semibold text-xs max-w-[150px] sm:max-w-[210px] truncate">
            <FileCode size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="truncate">{fileName}</span>
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 hidden lg:inline tabular-nums">
            · {lineCount} سطر · {charCount} حرف
          </span>
        </div>

        {/* Toolbar Quick Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <select
            value={selectedSnippetId}
            onChange={(e) => handleInsertSnippet(e.target.value)}
            className="h-8 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-200 px-2.5 outline-none focus:border-amber-500 cursor-pointer max-w-[140px] sm:max-w-[200px] truncate"
          >
            <option value="">نماذج وأكواد</option>
            {CODE_SNIPPETS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>

          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />

          <button
            type="button"
            onClick={handleCopyCode}
            className="h-8 px-2.5 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors flex items-center gap-1.5 text-xs shrink-0 whitespace-nowrap"
            title="نسخ الكود"
          >
            {copied ? <Check size={14} className="text-emerald-600 dark:text-emerald-400" /> : <Copy size={14} />}
            <span className="hidden md:inline">{copied ? 'تم النسخ' : 'نسخ'}</span>
          </button>

          <button
            type="button"
            onClick={handleClearCode}
            className={`h-8 px-2 rounded-lg transition-colors flex items-center gap-1.5 text-xs shrink-0 whitespace-nowrap ${
              confirmClear
                ? 'bg-rose-600 text-white font-bold'
                : 'hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400'
            }`}
            title="مسح الكود"
          >
            <Trash2 size={14} />
            {confirmClear && <span>تأكيد المسح؟</span>}
          </button>

          {onToggleFocus && (
            <>
              <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />
              <button
                type="button"
                onClick={onToggleFocus}
                className="h-8 w-8 flex items-center justify-center hover:bg-amber-100/70 dark:hover:bg-amber-900/40 rounded-lg text-amber-700 dark:text-amber-400 transition-colors shrink-0"
                title={isFocused ? 'خروج من وضع التركيز' : 'التركيز العميق'}
              >
                {isFocused ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Inline Snippet Replacement Confirmation Banner */}
      {pendingSnippet && (
        <div
          className="px-3 py-2 bg-amber-50 dark:bg-amber-950/90 border-b border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-100 text-xs flex items-center justify-between gap-2"
          dir="rtl"
        >
          <span className="truncate">
            سيتم استبدال المحتوى الحالي بنموذج: <strong>{pendingSnippet.title}</strong>
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onChange(pendingSnippet.code);
                setPendingSnippet(null);
              }}
              className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-md font-bold text-xs"
            >
              تأكيد الاستبدال
            </button>
            <button
              type="button"
              onClick={() => setPendingSnippet(null)}
              className="px-2.5 py-1 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-300 rounded-md text-xs"
            >
              إلغاء
            </button>
          </div>
        </div>
      )}

      {/* Scroll Progress Bar (Compositor-only scaleX) */}
      <div className="h-0.5 w-full bg-slate-200 dark:bg-slate-800 shrink-0 overflow-hidden" dir="ltr">
        <div
          ref={progressBarRef}
          className="h-full w-full bg-amber-600 dark:bg-amber-500 origin-left transition-transform duration-150 ease-out will-change-transform"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>

      {/* Main Monaco Editor synced to active Light/Dark Theme */}
      <div className="flex-1 w-full relative">
        <Editor
          height="100%"
          defaultLanguage="python"
          theme={effectiveTheme === 'dark' ? 'vs-dark' : 'vs'}
          value={code}
          onChange={onChange}
          onMount={handleEditorDidMount}
          options={{
            minimap: { enabled: false },
            fontSize: editorFontSize,
            lineHeight: Math.round(editorFontSize * 1.55),
            fontFamily: "'JetBrains Mono', 'Courier New', monospace",
            padding: { top: 14, bottom: 14 },
            scrollBeyondLastLine: false,
            smoothScrolling: true,
            tabSize: 4,
            automaticLayout: true,
          }}
        />
      </div>
    </div>
  );
}

export default React.memo(EditorPane);
