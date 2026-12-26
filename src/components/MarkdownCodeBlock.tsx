import React, { useState } from 'react';
import { Copy, Check, Code2 } from 'lucide-react';

interface MarkdownCodeBlockProps {
  inline?: boolean;
  className?: string;
  children?: React.ReactNode;
  node?: unknown;
}

export function MarkdownCodeBlock({ inline, className, children, node: _node, ...props }: MarkdownCodeBlockProps) {
  const match = /language-(\w+)/.exec(className || '');
  const [copied, setCopied] = useState(false);
  const codeString = String(children ?? '').replace(/\n$/, '');

  const handleCopy = () => {
    navigator.clipboard.writeText(codeString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!inline && match) {
    const language = match[1].toUpperCase();
    return (
      <div className="relative group my-3.5 rounded-xl overflow-hidden border border-slate-700/80 shadow-sm bg-[#0f172a]" dir="ltr">
        <div className="flex items-center justify-between px-3.5 py-1.5 bg-slate-900/95 border-b border-slate-800 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5 font-mono font-semibold text-slate-300">
            <Code2 size={13} className="text-sky-400" />
            <span>{language}</span>
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 hover:bg-emerald-600 text-slate-300 hover:text-white transition-colors text-[11px] font-medium"
            title="نسخ الكود"
          >
            {copied ? (
              <>
                <Check size={12} className="text-white" />
                <span>تم النسخ</span>
              </>
            ) : (
              <>
                <Copy size={12} />
                <span>نسخ</span>
              </>
            )}
          </button>
        </div>
        <pre className="!bg-[#0f172a] !text-slate-100 !p-4 !m-0 overflow-x-auto text-[13px] font-mono leading-relaxed">
          <code className={className} {...props}>
            {children}
          </code>
        </pre>
      </div>
    );
  }

  return (
    <code
      className={`bg-slate-100 dark:bg-slate-800 text-amber-700 dark:text-amber-300 px-1.5 py-0.5 rounded text-[12px] font-mono ${className || ''}`}
      {...props}
    >
      {children}
    </code>
  );
}
