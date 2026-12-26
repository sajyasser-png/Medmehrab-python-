export type ThemeMode =
  | 'system'
  | 'parchment'
  | 'andalus'
  | 'damascus'
  | 'qayrawan'
  | 'midnight'
  | 'kiswa'
  | 'granada'
  | 'samarkand'
  | 'amethyst'
  // Legacy aliases preserved seamlessly for existing users
  | 'light'
  | 'dark';

export type ResolvedThemeId =
  | 'parchment'
  | 'andalus'
  | 'damascus'
  | 'qayrawan'
  | 'midnight'
  | 'kiswa'
  | 'granada'
  | 'samarkand'
  | 'amethyst';

export type DisplayDensity = 'compact' | 'balanced' | 'comfortable';

export interface ThemeDefinition {
  id: Exclude<ThemeMode, 'light' | 'dark'>;
  name: string;
  subtitle: string;
  category: 'system' | 'light' | 'dark';
  isDark: boolean;
  /** Preview swatch palette strictly for UI theme cards */
  preview: {
    canvas: string;
    surface: string;
    text: string;
    accent: string;
    accentSoft: string;
    border: string;
  };
}

export const THEME_DEFINITIONS: ThemeDefinition[] = [
  {
    id: 'system',
    name: 'تلقائي مع النظام',
    subtitle: 'يتبدل تلقائياً بين الرقّ المذهّب نهاراً والمحراب الليلي ليلاً',
    category: 'system',
    isDark: false,
    preview: {
      canvas: '#f8f6f0',
      surface: '#0f172a',
      text: '#1e293b',
      accent: '#d97706',
      accentSoft: '#fef3c7',
      border: '#cbd5e1',
    },
  },
  // --- Light Collection ---
  {
    id: 'parchment',
    name: 'الرقّ المذهّب',
    subtitle: 'ورق مخطوطات عاجي دافئ مع حبر فحمي وتذهيب كلاسيكي',
    category: 'light',
    isDark: false,
    preview: {
      canvas: '#fcfaf4',
      surface: '#ffffff',
      text: '#1e293b',
      accent: '#d97706',
      accentSoft: '#fef3c7',
      border: '#e7e0d0',
    },
  },
  {
    id: 'andalus',
    name: 'حدائق الأندلس',
    subtitle: 'بياض خزفي أندلسي مع زمرد غرناطة ونقش الزليج الهندسي',
    category: 'light',
    isDark: false,
    preview: {
      canvas: '#f4faf7',
      surface: '#ffffff',
      text: '#132a22',
      accent: '#059669',
      accentSoft: '#d1fae5',
      border: '#cce4d9',
    },
  },
  {
    id: 'damascus',
    name: 'الورد الدمشقي',
    subtitle: 'كتان لؤلؤي ناعم مع عنابي دمشقي رصين وتفاصيل وردية هادئة',
    category: 'light',
    isDark: false,
    preview: {
      canvas: '#fcf7f8',
      surface: '#ffffff',
      text: '#29171e',
      accent: '#be185d',
      accentSoft: '#fce7f3',
      border: '#edd8df',
    },
  },
  {
    id: 'qayrawan',
    name: 'حبر القيروان',
    subtitle: 'رقّ أزرق سماوي صافي مع لازورد ملكي مريح للقراءة الطويلة',
    category: 'light',
    isDark: false,
    preview: {
      canvas: '#f5f8fd',
      surface: '#ffffff',
      text: '#132033',
      accent: '#2563eb',
      accentSoft: '#dbeafe',
      border: '#d3dff2',
    },
  },
  // --- Dark Collection ---
  {
    id: 'midnight',
    name: 'المحراب الليلي',
    subtitle: 'كحلي ليلي هادئ مع ذهب النجوم وتباين بصري متوازن',
    category: 'dark',
    isDark: true,
    preview: {
      canvas: '#08101e',
      surface: '#111c30',
      text: '#f1f5f9',
      accent: '#f59e0b',
      accentSoft: '#451a03',
      border: '#1e293b',
    },
  },
  {
    id: 'kiswa',
    name: 'الكسوة والذهب',
    subtitle: 'سواد عقيقي مهيب مطرّز بخيوط الذهب الخالص عيار ٢٤',
    category: 'dark',
    isDark: true,
    preview: {
      canvas: '#09090b',
      surface: '#131317',
      text: '#fafafa',
      accent: '#eab308',
      accentSoft: '#422006',
      border: '#27272a',
    },
  },
  {
    id: 'granada',
    name: 'ليالي غرناطة',
    subtitle: 'أخضر سروي عميق مع يشم متوهج يريح العين ليلاً',
    category: 'dark',
    isDark: true,
    preview: {
      canvas: '#05120e',
      surface: '#0b2019',
      text: '#ecfdf5',
      accent: '#10b981',
      accentSoft: '#064e3b',
      border: '#133a2d',
    },
  },
  {
    id: 'samarkand',
    name: 'قباب سمرقند',
    subtitle: 'ليلة تيمورية بلون اللازورد مع فيروز قباب سمرقند المضيء',
    category: 'dark',
    isDark: true,
    preview: {
      canvas: '#06101c',
      surface: '#0d1d30',
      text: '#ecfeff',
      accent: '#06b6d4',
      accentSoft: '#164e63',
      border: '#16324f',
    },
  },
  {
    id: 'amethyst',
    name: 'السديم البنفسجي',
    subtitle: 'بنفسجي ملكي داكن مع لمسات أرجوانية ناعمة وأناقة حديثة',
    category: 'dark',
    isDark: true,
    preview: {
      canvas: '#0c0714',
      surface: '#171026',
      text: '#faf5ff',
      accent: '#a855f7',
      accentSoft: '#4c1d95',
      border: '#2d1f47',
    },
  },
];

export const DISPLAY_DENSITIES: {
  id: DisplayDensity;
  label: string;
  desc: string;
}[] = [
  { id: 'compact', label: 'مكثف', desc: 'مساحة عمل أوسع للبرمجة' },
  { id: 'balanced', label: 'متوازن', desc: 'نسب ذهبية واضحة (موصى به)' },
  { id: 'comfortable', label: 'مريح', desc: 'خطوط وأزرار أكبر للقراءة' },
];

export function normalizeThemeMode(raw?: string | null): ThemeMode {
  if (!raw) return 'system';
  if (raw === 'light') return 'parchment';
  if (raw === 'dark') return 'midnight';
  const match = THEME_DEFINITIONS.find((t) => t.id === raw);
  return match ? match.id : 'system';
}

export function resolveThemeId(mode: ThemeMode, systemPrefersDark: boolean): ResolvedThemeId {
  const normalized = normalizeThemeMode(mode);
  if (normalized === 'system') {
    return systemPrefersDark ? 'midnight' : 'parchment';
  }
  return normalized as ResolvedThemeId;
}

export function getThemeDefinition(id: ThemeMode): ThemeDefinition {
  const normalized = normalizeThemeMode(id);
  return THEME_DEFINITIONS.find((t) => t.id === normalized) || THEME_DEFINITIONS[0];
}
