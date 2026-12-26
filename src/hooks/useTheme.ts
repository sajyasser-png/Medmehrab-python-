import { useState, useEffect } from 'react';
import {
  ThemeMode,
  ResolvedThemeId,
  DisplayDensity,
  THEME_DEFINITIONS,
  normalizeThemeMode,
  resolveThemeId,
  getThemeDefinition,
} from '../lib/themes';
import { safeLocalStorageGet, safeLocalStorageSet } from '../lib/smartStorage';

export type { ThemeMode, ResolvedThemeId, DisplayDensity };

const THEME_STORAGE_KEY = 'gemini-lab-theme';
const DENSITY_STORAGE_KEY = 'gemini-lab-density';

export function useTheme() {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    const saved = safeLocalStorageGet(THEME_STORAGE_KEY);
    return normalizeThemeMode(saved);
  });

  const [displayDensity, setDisplayDensityState] = useState<DisplayDensity>(() => {
    const saved = safeLocalStorageGet(DENSITY_STORAGE_KEY);
    if (saved === 'compact' || saved === 'balanced' || saved === 'comfortable') {
      return saved;
    }
    return 'balanced';
  });

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)').matches : false
  );

  const setThemeMode = (mode: ThemeMode) => {
    setThemeModeState(normalizeThemeMode(mode));
  };

  const setDisplayDensity = (density: DisplayDensity) => {
    setDisplayDensityState(density);
  };

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(mediaQuery.matches);
    const handleChange = (e: MediaQueryListEvent) => {
      setSystemPrefersDark(e.matches);
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  const resolvedThemeId: ResolvedThemeId = resolveThemeId(themeMode, systemPrefersDark);
  const resolvedDef =
    THEME_DEFINITIONS.find((t) => t.id === resolvedThemeId) || getThemeDefinition('parchment');
  const effectiveTheme: 'light' | 'dark' = resolvedDef.isDark ? 'dark' : 'light';

  useEffect(() => {
    safeLocalStorageSet(THEME_STORAGE_KEY, normalizeThemeMode(themeMode));
    const root = document.documentElement;
    root.setAttribute('data-theme', resolvedThemeId);

    if (effectiveTheme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }

    // Update focus-visible ring & dynamic theme-color meta tags
    root.style.setProperty('--theme-accent-focus', resolvedDef.preview.accent);
    const lightMeta = document.querySelector('meta[name="theme-color"][media*="light"]');
    const darkMeta = document.querySelector('meta[name="theme-color"][media*="dark"]');
    if (effectiveTheme === 'light' && lightMeta) {
      lightMeta.setAttribute('content', resolvedDef.preview.accent);
    } else if (effectiveTheme === 'dark' && darkMeta) {
      darkMeta.setAttribute('content', resolvedDef.preview.canvas);
    }
  }, [themeMode, resolvedThemeId, effectiveTheme, resolvedDef]);

  useEffect(() => {
    safeLocalStorageSet(DENSITY_STORAGE_KEY, displayDensity);
    document.documentElement.setAttribute('data-density', displayDensity);
  }, [displayDensity]);

  return {
    themeMode,
    setThemeMode,
    resolvedThemeId,
    effectiveTheme,
    displayDensity,
    setDisplayDensity,
  };
}
