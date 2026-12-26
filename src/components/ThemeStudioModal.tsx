import { useEffect } from 'react';
import { X, Palette, Sun, Moon, Laptop, Check, Sparkles, SlidersHorizontal } from 'lucide-react';
import {
  THEME_DEFINITIONS,
  DISPLAY_DENSITIES,
  ThemeMode,
  DisplayDensity,
  normalizeThemeMode,
} from '../lib/themes';

interface ThemeStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  themeMode: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
  displayDensity: DisplayDensity;
  onDensityChange: (density: DisplayDensity) => void;
}

export default function ThemeStudioModal({
  isOpen,
  onClose,
  themeMode,
  onThemeChange,
  displayDensity,
  onDensityChange,
}: ThemeStudioModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeMode = normalizeThemeMode(themeMode);
  const systemTheme = THEME_DEFINITIONS.find((t) => t.id === 'system')!;
  const lightThemes = THEME_DEFINITIONS.filter((t) => t.category === 'light');
  const darkThemes = THEME_DEFINITIONS.filter((t) => t.category === 'dark');

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-950/70 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0">
              <Palette size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                استوديو المظهر ونسب العرض
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                اختر ثيم المنصة واضبط كثافة العناصر لتناسب شاشتك بوضوح تام
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
            aria-label="إغلاق"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Studio Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-6">
          {/* Smart Display Density Controls */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs sm:text-[13px] font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <SlidersHorizontal size={15} className="text-amber-600 dark:text-amber-400" />
                <span>توازن وحجم العناصر (نسبة العرض الذكية)</span>
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {DISPLAY_DENSITIES.map((item) => {
                const active = displayDensity === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onDensityChange(item.id)}
                    className={`p-3 rounded-xl border text-right transition-all flex items-start justify-between gap-2 ${
                      active
                        ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-500 text-slate-900 dark:text-amber-100 ring-1 ring-amber-500/40'
                        : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:border-amber-400'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="text-[13px] font-bold block">{item.label}</span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 block">
                        {item.desc}
                      </span>
                    </div>
                    {active && (
                      <span className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                        <Check size={12} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Auto System Theme */}
          <section className="space-y-2.5">
            <button
              type="button"
              onClick={() => onThemeChange('system')}
              className={`w-full p-3.5 rounded-xl border text-right transition-all flex items-center justify-between gap-3 ${
                activeMode === 'system'
                  ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-500 ring-1 ring-amber-500/40'
                  : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80 hover:border-amber-400'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#fcfaf4] via-[#d97706]/30 to-[#0f172a] border border-slate-300 dark:border-slate-600 flex items-center justify-center shrink-0 text-slate-800 dark:text-white">
                  <Laptop size={17} />
                </div>
                <div className="min-w-0">
                  <span className="text-[13px] font-bold text-slate-900 dark:text-slate-100 block">
                    {systemTheme.name}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block truncate">
                    {systemTheme.subtitle}
                  </span>
                </div>
              </div>
              {activeMode === 'system' && (
                <span className="w-6 h-6 rounded-full bg-amber-600 text-white flex items-center justify-center shrink-0">
                  <Check size={13} />
                </span>
              )}
            </button>
          </section>

          {/* Light Themes Gallery */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs sm:text-[13px] font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Sun size={15} className="text-amber-600 dark:text-amber-400" />
                <span>المجموعة النهارية الفاتحة ({lightThemes.length})</span>
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {lightThemes.map((theme) => {
                const active = activeMode === theme.id;
                const p = theme.preview;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onThemeChange(theme.id)}
                    className={`rounded-2xl border p-3 text-right transition-all flex flex-col gap-2.5 group ${
                      active
                        ? 'border-amber-500 ring-2 ring-amber-500/35 bg-amber-50/40 dark:bg-slate-800/80'
                        : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/40 hover:border-amber-400'
                    }`}
                  >
                    {/* Visual Mini Workspace Card Preview */}
                    <div
                      className="w-full h-20 rounded-xl border p-2.5 flex flex-col justify-between overflow-hidden relative"
                      style={{
                        backgroundColor: p.canvas,
                        borderColor: p.border,
                        color: p.text,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-sm"
                            style={{ backgroundColor: p.accent }}
                          />
                          <span className="text-[11px] font-bold opacity-90">{theme.name}</span>
                        </div>
                        <span
                          className="text-[10px] font-bold px-2 py-0.5 rounded-md text-white"
                          style={{ backgroundColor: p.accent }}
                        >
                          تشغيل
                        </span>
                      </div>

                      <div className="flex items-end justify-between gap-2">
                        <div
                          className="px-2 py-1 rounded-lg border text-[10px] font-medium truncate"
                          style={{
                            backgroundColor: p.accentSoft,
                            borderColor: p.border,
                            color: p.text,
                          }}
                        >
                          بسم الله الرحمن الرحيم
                        </div>
                        <div className="flex gap-1 shrink-0">
                          <span
                            className="w-3 h-3 rounded-full border"
                            style={{ backgroundColor: p.surface, borderColor: p.border }}
                          />
                          <span
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: p.accent }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start justify-between gap-2 px-0.5">
                      <div className="min-w-0">
                        <span className="text-[13px] font-bold text-slate-900 dark:text-slate-100 block">
                          {theme.name}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 leading-snug block mt-0.5">
                          {theme.subtitle}
                        </span>
                      </div>
                      {active && (
                        <span className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                          <Check size={12} />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Dark Themes Gallery */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs sm:text-[13px] font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Moon size={15} className="text-amber-600 dark:text-amber-400" />
                <span>المجموعة الليلية الهادئة ({darkThemes.length})</span>
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {darkThemes.map((theme) => {
                const active = activeMode === theme.id;
                const p = theme.preview;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onThemeChange(theme.id)}
                    className={`rounded-2xl border p-3 text-right transition-all flex flex-col gap-2.5 group ${
                      active
                        ? 'border-amber-500 ring-2 ring-amber-500/35 bg-amber-50/40 dark:bg-slate-800/80'
                        : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/40 hover:border-amber-400'
                    }`}
                  >
                    {/* Visual Mini Dark Workspace Card Preview */}
                    <div
                      className="w-full h-20 rounded-xl border p-2.5 flex flex-col justify-between overflow-hidden relative"
                      style={{
                        backgroundColor: p.canvas,
                        borderColor: p.border,
                        color: p.text,
                      }}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] font-bold truncate" style={{ color: p.text }}>
                          {theme.name}
                        </span>
                        <span
                          className="text-[10px] font-bold px-2 py-0.5 rounded-md text-white shrink-0"
                          style={{ backgroundColor: p.accent }}
                        >
                          المداد
                        </span>
                      </div>

                      <div className="flex items-end justify-between gap-2">
                        <div
                          className="px-2 py-1 rounded-lg border text-[10px] font-medium truncate"
                          style={{
                            backgroundColor: p.surface,
                            borderColor: p.border,
                            color: p.text,
                          }}
                        >
                          تلاوة وتدبر ذكي
                        </div>
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: p.accent }}
                        />
                      </div>
                    </div>

                    <div className="flex items-start justify-between gap-2 px-0.5">
                      <div className="min-w-0">
                        <span className="text-[13px] font-bold text-slate-900 dark:text-slate-100 block">
                          {theme.name}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 leading-snug block mt-0.5">
                          {theme.subtitle}
                        </span>
                      </div>
                      {active && (
                        <span className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                          <Check size={12} />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Sparkles size={13} className="text-amber-600 dark:text-amber-400 shrink-0" />
            <span>يُحفظ الثيم ونسبة العرض تلقائياً في ذاكرة المتصفح</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors shrink-0"
          >
            تم
          </button>
        </div>
      </div>
    </div>
  );
}
