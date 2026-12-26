import { Sun, Moon, Laptop } from 'lucide-react';
import { ThemeMode } from '../hooks/useTheme';
import { getThemeDefinition, normalizeThemeMode } from '../lib/themes';

interface ThemeToggleProps {
  themeMode: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
  className?: string;
  showLabels?: boolean;
}

export default function ThemeToggle({
  themeMode,
  onThemeChange,
  className = '',
  showLabels = false,
}: ThemeToggleProps) {
  const normalized = normalizeThemeMode(themeMode);
  const currentDef = getThemeDefinition(normalized);
  const isLightActive = normalized !== 'system' && !currentDef.isDark;
  const isDarkActive = normalized !== 'system' && currentDef.isDark;
  const isSystemActive = normalized === 'system';

  return (
    <div
      className={`inline-flex items-center bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 p-0.5 rounded-xl transition-colors select-none ${className}`}
      dir="rtl"
    >
      <button
        type="button"
        onClick={() => onThemeChange('parchment')}
        className={`h-8 flex items-center justify-center gap-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
          isLightActive
            ? 'bg-white text-amber-700 shadow-2xs font-bold'
            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
        }`}
        title="الوضع النهاري (الرقّ المذهّب)"
      >
        <Sun size={14} className={isLightActive ? 'text-amber-600' : ''} />
        {showLabels && <span>نهاري</span>}
      </button>

      <button
        type="button"
        onClick={() => onThemeChange('midnight')}
        className={`h-8 flex items-center justify-center gap-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
          isDarkActive
            ? 'bg-slate-900 text-amber-300 shadow-2xs font-bold border border-slate-700'
            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
        }`}
        title="الوضع الليلي (المحراب الليلي)"
      >
        <Moon size={14} className={isDarkActive ? 'text-amber-400' : ''} />
        {showLabels && <span>ليلي</span>}
      </button>

      <button
        type="button"
        onClick={() => onThemeChange('system')}
        className={`h-8 flex items-center justify-center gap-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
          isSystemActive
            ? 'bg-amber-600 text-white shadow-2xs font-bold'
            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
        }`}
        title="تلقائي بحسب نظام الجهاز"
      >
        <Laptop size={14} />
        {showLabels && <span>تلقائي</span>}
      </button>
    </div>
  );
}
