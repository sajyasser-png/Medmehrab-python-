import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { Panel, Group as PanelGroup, Separator as PanelResizeHandle } from 'react-resizable-panels';
import {
  Play,
  Code,
  Terminal,
  Download,
  Save,
  RefreshCw,
  Sliders,
  FileText,
  Maximize2,
  Minimize2,
  Key,
  Database,
  MoreVertical,
  BookOpen,
  Palette,
} from 'lucide-react';
import { Button } from './components/ui/button';
import EditorPane from './components/EditorPane';
import ChatPane from './components/ChatPane';
import { ExternalInputPayload } from './components/ChatInputForm';
import OutputPane from './components/OutputPane';
import Sidebar from './components/Sidebar';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import ThemeToggle from './components/ThemeToggle';
import { GeminiSparkleIcon } from './components/GeminiSparkle';
import { useTheme } from './hooks/useTheme';
import {
  STORAGE_KEYS,
  safeLocalStorageGet,
  safeLocalStorageSet,
  safeLocalStorageRemove,
  persistOnPageExit,
  readJsonStorage,
} from './lib/smartStorage';

const SettingsModal = lazy(() => import('./components/SettingsModal'));
const SmartTextFetcherModal = lazy(() => import('./components/SmartTextFetcherModal'));
const ApiKeyModal = lazy(() => import('./components/ApiKeyModal'));
const ThemeStudioModal = lazy(() => import('./components/ThemeStudioModal'));

import {
  executePythonCode,
  fetchAvailableModels,
  getSavedModelsList,
  DEFAULT_MODEL_ID,
  ModelOption,
  AdvancedSettings,
  DEFAULT_SETTINGS,
  resolveActualModelId,
  getApiKeyStatus,
  fetchServerKeyStatus,
  ApiKeyStatus,
} from './services/geminiService';

export interface ProjectFile {
  id: string;
  name: string;
  content: string;
}

const DEFAULT_FILES: ProjectFile[] = [
  {
    id: '1',
    name: 'المخطوطة_الأولى.txt',
    content:
      'بسم الله الرحمن الرحيم\n\nأهلاً بك في منصة "مداد الرحمن".\nيمكنك هنا كتابة نصوصك أو استخدام المساعد الذكي للاستفسار عن القرآن، الحديث، أو البحث في العلوم الإسلامية المختلفة.\n\nاستخدم نافذة "المداد الذكي" للبدء!',
  },
];

export default function App() {
  const {
    themeMode,
    setThemeMode,
    effectiveTheme,
    displayDensity,
    setDisplayDensity,
  } = useTheme();

  const [availableModels, setAvailableModels] = useState<ModelOption[]>(() => getSavedModelsList());
  const [isRefreshingModels, setIsRefreshingModels] = useState<boolean>(false);
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    const userPicked = localStorage.getItem('gemini-lab-model-user-picked') === '1';
    const saved = localStorage.getItem('gemini-lab-selected-model');
    return userPicked && saved ? resolveActualModelId(saved) : DEFAULT_MODEL_ID;
  });

  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState<boolean>(false);
  const [apiKeyStatus, setApiKeyStatus] = useState<ApiKeyStatus>(() => getApiKeyStatus());

  const handleUpdateApiKeyStatus = () => {
    setApiKeyStatus(getApiKeyStatus());
  };

  useEffect(() => {
    fetch('/api/health', { credentials: 'same-origin', cache: 'no-store' }).catch(() => {});
    fetchServerKeyStatus().then((status) => setApiKeyStatus(status));
  }, []);

  const handleModelChange = (newModel: string) => {
    setSelectedModel(newModel);
    localStorage.setItem('gemini-lab-selected-model', newModel);
    localStorage.setItem('gemini-lab-model-user-picked', '1');
  };

  const [files, setFiles] = useState<ProjectFile[]>(() => {
    const parsed = readJsonStorage<ProjectFile[] | null>('gemini-lab-files', null);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_FILES;
  });
  const [activeFileId, setActiveFileId] = useState<string>(() => {
    const saved = safeLocalStorageGet('gemini-lab-active');
    return saved || '1';
  });

  const activeFile = files.find((f) => f.id === activeFileId) || files[0];

  const [initialOutput] = useState<{ output: string; images: string[]; executionTimeMs: number | null }>(() => {
    const saved = readJsonStorage<{ output?: string; images?: string[]; executionTimeMs?: number | null } | null>(
      STORAGE_KEYS.LAST_OUTPUT,
      null
    );
    return {
      output: typeof saved?.output === 'string' ? saved.output : '',
      images: Array.isArray(saved?.images) ? saved.images : [],
      executionTimeMs: typeof saved?.executionTimeMs === 'number' ? saved.executionTimeMs : null,
    };
  });
  const [output, setOutput] = useState<string>(initialOutput.output);
  const [images, setImages] = useState<string[]>(initialOutput.images);
  const [executionTimeMs, setExecutionTimeMs] = useState<number | null>(initialOutput.executionTimeMs);
  const [isRunning, setIsRunning] = useState<boolean>(false);

  // Responsive Mobile Tab State & Single-Mount Viewport Detection
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [activeMobileTab, setActiveMobileTab] = useState<'editor' | 'chat' | 'output' | 'files'>(() => {
    const saved = safeLocalStorageGet(STORAGE_KEYS.ACTIVE_TAB);
    if (saved === 'editor' || saved === 'chat' || saved === 'output' || saved === 'files') {
      return saved;
    }
    return 'chat';
  });
  const [focusedPane, setFocusedPane] = useState<'editor' | 'chat' | 'output' | null>(() => {
    const saved = safeLocalStorageGet(STORAGE_KEYS.FOCUSED_PANE);
    if (saved === 'editor' || saved === 'chat' || saved === 'output') {
      return saved;
    }
    return null;
  });

  // Unified Tools & Settings Popover
  const [isToolsMenuOpen, setIsToolsMenuOpen] = useState<boolean>(false);
  const toolsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isToolsMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setIsToolsMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsToolsMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isToolsMenuOpen]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const [settings, setSettings] = useState<AdvancedSettings>(() => {
    try {
      const saved = localStorage.getItem('gemini-lab-settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        const userCustomized = localStorage.getItem('gemini-lab-settings-user-saved') === '1';
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          maxOutputTokens: userCustomized ? (parsed.maxOutputTokens ?? 0) : 0,
        };
      }
    } catch {}
    return DEFAULT_SETTINGS;
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isThemeStudioOpen, setIsThemeStudioOpen] = useState<boolean>(false);
  const [isSmartFetcherOpen, setIsSmartFetcherOpen] = useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(
    () => safeLocalStorageGet('gemini-lab-sidebar-collapsed') === '1'
  );
  const [externalChatPrompt, setExternalChatPrompt] = useState<ExternalInputPayload | null>(null);

  useEffect(() => {
    safeLocalStorageSet('gemini-lab-sidebar-collapsed', isSidebarCollapsed ? '1' : '0');
  }, [isSidebarCollapsed]);

  useEffect(() => {
    safeLocalStorageSet('gemini-lab-settings', JSON.stringify(settings));
  }, [settings]);

  // Persist last active page/tab & focus mode so reloading returns user to the exact same screen
  useEffect(() => {
    safeLocalStorageSet(STORAGE_KEYS.ACTIVE_TAB, activeMobileTab);
  }, [activeMobileTab]);

  useEffect(() => {
    if (focusedPane) {
      safeLocalStorageSet(STORAGE_KEYS.FOCUSED_PANE, focusedPane);
    } else {
      safeLocalStorageRemove(STORAGE_KEYS.FOCUSED_PANE);
    }
  }, [focusedPane]);

  // Smart quota-guarded persistence for last execution output & bounded charts
  const outputSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (isRunning) return;
    if (outputSaveTimerRef.current) clearTimeout(outputSaveTimerRef.current);
    outputSaveTimerRef.current = setTimeout(() => {
      if (!output && images.length === 0) {
        safeLocalStorageRemove(STORAGE_KEYS.LAST_OUTPUT);
        return;
      }
      const cappedOutput = output.length > 120000 ? output.slice(-120000) : output;
      let serialized = JSON.stringify({
        output: cappedOutput,
        images,
        executionTimeMs,
      });
      // Drop base64 images from cache if serialized payload exceeds ~800KB to preserve quota
      if (serialized.length > 800_000 && images.length > 0) {
        serialized = JSON.stringify({
          output: cappedOutput,
          images: [],
          executionTimeMs,
        });
      }
      safeLocalStorageSet(STORAGE_KEYS.LAST_OUTPUT, serialized);
    }, 350);
    return () => {
      if (outputSaveTimerRef.current) clearTimeout(outputSaveTimerRef.current);
    };
  }, [output, images, executionTimeMs, isRunning]);

  // Refresh available models silently on startup (24h cache) without overriding user/default model preference
  useEffect(() => {
    const loadModels = async () => {
      setIsRefreshingModels(true);
      try {
        const fetched = await fetchAvailableModels();
        if (fetched && fetched.length > 0) {
          setAvailableModels(fetched);
        }
      } catch (err) {
        console.error('Error updating models list:', err);
      } finally {
        setIsRefreshingModels(false);
      }
    };

    loadModels();
  }, []);

  const filesSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestAppStateRef = useRef({
    activeFileId,
    activeFile,
    files,
    selectedModel,
    availableModels,
    settings,
    isRunning,
  });
  latestAppStateRef.current = {
    activeFileId,
    activeFile,
    files,
    selectedModel,
    availableModels,
    settings,
    isRunning,
  };

  const flushFilesState = useCallback(() => {
    if (filesSaveTimerRef.current) {
      clearTimeout(filesSaveTimerRef.current);
      filesSaveTimerRef.current = null;
    }
    try {
      safeLocalStorageSet('gemini-lab-files', JSON.stringify(latestAppStateRef.current.files));
      safeLocalStorageSet('gemini-lab-active', latestAppStateRef.current.activeFileId);
    } catch {}
  }, []);

  useEffect(() => {
    if (filesSaveTimerRef.current) clearTimeout(filesSaveTimerRef.current);
    filesSaveTimerRef.current = setTimeout(() => {
      try {
        safeLocalStorageSet('gemini-lab-files', JSON.stringify(files));
        safeLocalStorageSet('gemini-lab-active', activeFileId);
      } catch {}
      filesSaveTimerRef.current = null;
    }, 300);
    return () => {
      if (filesSaveTimerRef.current) {
        clearTimeout(filesSaveTimerRef.current);
        filesSaveTimerRef.current = null;
      }
    };
  }, [files, activeFileId]);

  useEffect(() => persistOnPageExit(flushFilesState), [flushFilesState]);

  const updateActiveFileContent = useCallback((newContent: string) => {
    const id = latestAppStateRef.current.activeFileId;
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, content: newContent } : f)));
  }, []);

  const handleEditorChange = useCallback(
    (val: string | undefined) => updateActiveFileContent(val || ''),
    [updateActiveFileContent]
  );

  const handleCreateProjectFile = useCallback(
    (fileName: string, content: string, activate: boolean = true) => {
      const cleanName = (fileName || `midad_${Date.now()}.py`).trim();
      setFiles((prev) => {
        const existing = prev.find((f) => f.name === cleanName);
        if (existing) {
          if (activate) setActiveFileId(existing.id);
          return prev.map((f) => (f.id === existing.id ? { ...f, content } : f));
        }
        const newId = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        if (activate) setActiveFileId(newId);
        return [...prev, { id: newId, name: cleanName, content }];
      });
    },
    []
  );

  const handleAddFile = useCallback(() => {
    const newId = Date.now().toString();
    setFiles((prev) => [
      ...prev,
      {
        id: newId,
        name: `script_${prev.length + 1}.py`,
        content: '# New script\n',
      },
    ]);
    setActiveFileId(newId);
  }, []);

  const handleDeleteFile = useCallback((id: string) => {
    setFiles((prev) => {
      if (prev.length <= 1) return prev;
      const newFiles = prev.filter((f) => f.id !== id);
      if (latestAppStateRef.current.activeFileId === id) {
        setActiveFileId(newFiles[0].id);
      }
      return newFiles;
    });
  }, []);

  const handleRenameFile = useCallback((id: string, newName: string) => {
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, name: newName } : f)));
  }, []);

  const handleDuplicateFile = useCallback((id: string) => {
    setFiles((prev) => {
      const fileToDup = prev.find((f) => f.id === id);
      if (!fileToDup) return prev;
      const newId = Date.now().toString();
      setActiveFileId(newId);
      return [
        ...prev,
        {
          id: newId,
          name: fileToDup.name.replace(/\.py$/i, '') + '_copy.py',
          content: fileToDup.content,
        },
      ];
    });
  }, []);

  const handleOpenSmartFetcher = useCallback(() => setIsSmartFetcherOpen(true), []);
  const handleOpenApiKeyModal = useCallback(() => setIsApiKeyModalOpen(true), []);
  const handleToggleChatFocus = useCallback(
    () => setFocusedPane((prev) => (prev === 'chat' ? null : 'chat')),
    []
  );
  const handleToggleEditorFocus = useCallback(
    () => setFocusedPane((prev) => (prev === 'editor' ? null : 'editor')),
    []
  );
  const handleSetChatFocusMode = useCallback(
    (focused: boolean) => setFocusedPane(focused ? 'chat' : null),
    []
  );

  const handleDownloadCode = () => {
    const blob = new Blob([activeFile.content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunCode = useCallback(async (codeToRun?: string | React.MouseEvent) => {
    const state = latestAppStateRef.current;
    const code = typeof codeToRun === 'string' ? codeToRun : state.activeFile.content;
    if (typeof code !== 'string' || !code.trim() || state.isRunning) return;
    setIsRunning(true);
    setExecutionTimeMs(null);
    const startedAt = performance.now();
    if (window.innerWidth < 768) {
      setActiveMobileTab('output');
    }
    let currentOutput = `> جاري التنفيذ (${state.activeFile.name}) باستخدام ${
      state.availableModels.find((m) => m.id === state.selectedModel)?.name || state.selectedModel
    }...\n`;
    setOutput(currentOutput);
    setImages([]);

    const feedbackTimeout1 = setTimeout(() => {
      currentOutput += `\n> (الرجاء الانتظار، جاري معالجة الكود...)`;
      setOutput(currentOutput);
    }, 10000);

    const feedbackTimeout2 = setTimeout(() => {
      currentOutput += `\n> (ما زلنا ننتظر النتيجة، يبدو أن التنفيذ يستغرق وقتاً أطول من المعتاد...)`;
      setOutput(currentOutput);
    }, 25000);

    try {
      const timeoutMs = (state.settings.executionTimeoutSeconds || 45) * 1000;
      const result = await executePythonCode(code, state.selectedModel, timeoutMs);
      setExecutionTimeMs(Math.round(performance.now() - startedAt));
      let newOutput = result.text;
      if (result.codeExecutionResult) {
        newOutput += '\n\n' + result.codeExecutionResult;
      }
      setOutput(newOutput);
      if (result.images) {
        setImages(result.images);
      }
    } catch (err: any) {
      setExecutionTimeMs(Math.round(performance.now() - startedAt));
      const errorMessage = err.message || JSON.stringify(err);
      const stack = err.stack
        ? `\n\n**تفاصيل الخطأ (Stack Trace):**\n\`\`\`text\n${err.stack}\n\`\`\``
        : '';
      setOutput(`**خطأ في التنفيذ:**\n\n${errorMessage}${stack}`);
    } finally {
      clearTimeout(feedbackTimeout1);
      clearTimeout(feedbackTimeout2);
      setIsRunning(false);
    }
  }, []);

  const handleExportResults = () => {
    if (!output && images.length === 0) return;
    let exportContent = `# نتائج تنفيذ ${activeFile.name}\n\n`;
    exportContent += output;

    const blob = new Blob([exportContent], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `results_${activeFile.name.replace('.py', '')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleEnterContemplativeMode = () => {
    if (focusedPane === 'chat') {
      setFocusedPane(null);
    } else {
      setFocusedPane('chat');
      setActiveMobileTab('chat');
    }
  };

  return (
    <div
      className="flex flex-col h-dvh min-h-0 w-full bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans overflow-hidden transition-colors duration-300 relative"
      dir="rtl"
    >
      <div
        className="fixed inset-0 bg-arabesque-pattern pointer-events-none opacity-55 dark:opacity-40"
        aria-hidden="true"
      />

      {/* Serene, Unified 3-Zone Top Bar */}
      {!focusedPane && (
        <header className="min-h-[var(--ui-header-h,54px)] py-1.5 border-b border-slate-200/80 dark:border-slate-800/90 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md flex items-center justify-between gap-3 px-3 sm:px-5 shrink-0 select-none z-30 relative">
          {/* Zone 1: Brand Mark & Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0 min-w-0">
            <img
              src="/pwa-192x192.png?v=4"
              alt="مكتبة مداد الرحمن"
              width={34}
              height={34}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-cover border border-amber-500/35 shrink-0 bg-[#111c30]"
            />
            <h1 className="text-[15px] sm:text-[17px] font-bold tracking-tight whitespace-nowrap text-slate-900 dark:text-amber-50 font-serif">
              مكتبة مداد الرحمن
            </h1>
          </div>

          {/* Zone 2: Desktop Model Selector (clean centered slot, full readable name) */}
          <div className="hidden md:flex items-center justify-center flex-1 min-w-0 max-w-sm">
            <select
              value={selectedModel}
              onChange={(e) => handleModelChange(e.target.value)}
              className="h-9 w-full max-w-[270px] text-[13px] px-3 bg-slate-50 dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700 rounded-xl text-slate-800 dark:text-amber-100 outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-amber-500 font-medium cursor-pointer truncate transition-colors"
              dir="ltr"
              title="اختيار نموذج الذكاء الاصطناعي"
            >
              {availableModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          {/* Zone 3: Primary Action (contextual on mobile) & Compact Utilities */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Button
              onClick={handleRunCode}
              className={`h-9 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white rounded-xl items-center gap-1.5 px-3.5 text-xs font-bold border-0 whitespace-nowrap transition-colors ${
                activeMobileTab === 'editor' || activeMobileTab === 'output'
                  ? 'flex'
                  : 'hidden md:flex'
              }`}
              disabled={isRunning}
              title="تشغيل المخطوطة الحالية"
            >
              <Play size={13} className="rotate-180 fill-white shrink-0" />
              <span>{isRunning ? 'جاري...' : 'تشغيل'}</span>
            </Button>

            <button
              type="button"
              onClick={() => setIsThemeStudioOpen(true)}
              className="h-9 w-9 sm:w-auto sm:px-3 flex items-center justify-center gap-1.5 rounded-xl border border-amber-300/80 dark:border-amber-700/80 bg-amber-50/90 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-950/80 text-amber-800 dark:text-amber-200 text-xs font-semibold transition-colors shrink-0 whitespace-nowrap"
              title="استوديو الثيمات ونسب العرض"
              aria-label="استوديو الثيمات ونسب العرض"
            >
              <Palette size={15} />
              <span className="hidden lg:inline">الثيمات</span>
            </button>

            <button
              type="button"
              onClick={() => setIsApiKeyModalOpen(true)}
              className={`h-9 w-9 sm:w-auto sm:px-3 flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors shrink-0 whitespace-nowrap ${
                apiKeyStatus.source === 'custom'
                  ? 'bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                  : apiKeyStatus.source === 'env'
                  ? 'bg-emerald-50/80 hover:bg-emerald-100/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/80'
                  : 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700'
              }`}
              title="إدارة مفتاح Google Gemini API"
              aria-label="إدارة مفتاح Google Gemini API"
            >
              <Key size={15} />
              <span className="hidden lg:inline">المفتاح</span>
            </button>

            {/* Unified Tools, Model (mobile), Theme & Settings Popover */}
            <div className="relative" ref={toolsMenuRef}>
              <button
                type="button"
                onClick={() => setIsToolsMenuOpen((prev) => !prev)}
                className={`h-9 w-9 flex items-center justify-center rounded-xl border transition-colors ${
                  isToolsMenuOpen
                    ? 'bg-amber-50 dark:bg-slate-800 border-amber-400 text-amber-700 dark:text-amber-300'
                    : 'bg-white dark:bg-slate-800/90 border-slate-200/90 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
                title="القائمة والإعدادات والمظهر"
                aria-label="القائمة والإعدادات والمظهر"
                aria-expanded={isToolsMenuOpen}
              >
                <MoreVertical size={16} />
              </button>

              {isToolsMenuOpen && (
                <div className="absolute left-0 top-11 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-2.5 space-y-1 z-50 animate-in fade-in zoom-in-95 duration-150">
                  {/* Mobile Model Selector (full readable width, never truncated) */}
                  <div className="md:hidden px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-1.5">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300 block">
                      النموذج النشط
                    </span>
                    <select
                      value={selectedModel}
                      onChange={(e) => handleModelChange(e.target.value)}
                      className="h-9 w-full text-xs px-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-amber-100 outline-none focus:border-amber-500 font-medium"
                      dir="ltr"
                    >
                      {availableModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Theme Row */}
                  <div className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-2">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300 block">
                      الوضع السريع والمظهر
                    </span>
                    <ThemeToggle
                      themeMode={themeMode}
                      onThemeChange={setThemeMode}
                      showLabels
                      className="w-full justify-between"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setIsToolsMenuOpen(false);
                        setIsThemeStudioOpen(true);
                      }}
                      className="w-full h-8 flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors"
                    >
                      <Palette size={13} />
                      <span>استوديو الثيمات ونسب العرض (9 ثيمات)</span>
                    </button>
                  </div>

                  <div className="h-px bg-slate-100 dark:bg-slate-800 my-1" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsToolsMenuOpen(false);
                      handleEnterContemplativeMode();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-800 transition-colors text-right"
                  >
                    <BookOpen size={15} className="text-amber-600 dark:text-amber-400" />
                    <span>بيئة التدبر الهادئة</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsToolsMenuOpen(false);
                      setIsSmartFetcherOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-right"
                  >
                    <Database size={15} className="text-amber-600 dark:text-amber-400" />
                    <span>جلب السور والأحاديث</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsToolsMenuOpen(false);
                      handleDownloadCode();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-right"
                  >
                    <Download size={15} className="text-amber-600 dark:text-amber-400" />
                    <span>حفظ المخطوطة الحالية</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      setIsRefreshingModels(true);
                      try {
                        const fetched = await fetchAvailableModels(true);
                        if (fetched && fetched.length > 0) setAvailableModels(fetched);
                      } finally {
                        setIsRefreshingModels(false);
                        setIsToolsMenuOpen(false);
                      }
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-right"
                  >
                    <RefreshCw
                      size={15}
                      className={`text-amber-600 dark:text-amber-400 ${
                        isRefreshingModels ? 'animate-spin' : ''
                      }`}
                    />
                    <span>تحديث قائمة النماذج</span>
                  </button>

                  <PWAInstallButton variant="menu" />

                  <div className="h-px bg-slate-100 dark:bg-slate-800 my-1" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsToolsMenuOpen(false);
                      setIsSettingsOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-bold text-slate-800 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-slate-800 transition-colors text-right"
                  >
                    <Sliders size={15} className="text-amber-600 dark:text-amber-400" />
                    <span>الإعدادات المتقدمة</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
      )}

      {/* Calm Editorial Underline Tabs (Mobile only — 44px touch-friendly) */}
      {!focusedPane && (
        <nav
          aria-label="أقسام مساحة العمل"
          className="flex md:hidden bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 px-2 items-stretch shrink-0 text-[13px] font-semibold z-10 relative"
          dir="rtl"
        >
          {(
            [
              { id: 'chat', label: 'المداد', icon: 'sparkle' },
              { id: 'editor', label: 'المخطوطة', icon: 'code' },
              { id: 'output', label: 'النتائج', icon: 'terminal' },
              { id: 'files', label: 'المكتبة', icon: 'files' },
            ] as const
          ).map((tab) => {
            const isActive = activeMobileTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveMobileTab(tab.id)}
                className={`flex-1 h-11 flex items-center justify-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${
                  isActive
                    ? 'border-amber-600 text-amber-700 dark:text-amber-300 font-bold'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {tab.icon === 'sparkle' && (
                  <GeminiSparkleIcon size={14} variant={isActive ? 'gold' : 'gemini'} />
                )}
                {tab.icon === 'code' && <Code size={14} />}
                {tab.icon === 'terminal' && <Terminal size={14} />}
                {tab.icon === 'files' && <FileText size={14} />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Main Workspace */}
      <main className="flex-1 min-h-0 flex overflow-hidden relative z-10">
        {isDesktop ? (
          focusedPane === 'chat' ? (
            <div className="flex-1 min-h-0 w-full h-full flex flex-col overflow-hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm relative">
              <ChatPane
                currentCode={activeFile.content}
                selectedModel={selectedModel}
                projectFiles={files}
                onUpdateCode={updateActiveFileContent}
                onCreateFile={handleCreateProjectFile}
                onRunCode={handleRunCode}
                output={output}
                images={images}
                settings={settings}
                onOpenSmartFetcher={handleOpenSmartFetcher}
                isFocused={true}
                onToggleFocus={handleToggleChatFocus}
                onSetFocusMode={handleSetChatFocusMode}
                onOpenApiKeyModal={handleOpenApiKeyModal}
                externalPromptRequest={externalChatPrompt}
              />
            </div>
          ) : (
            <div className="flex flex-1 min-h-0 w-full h-full overflow-hidden relative">
              {!focusedPane && (
                <Sidebar
                  files={files}
                  activeFileId={activeFileId}
                  onFileSelect={setActiveFileId}
                  onFileAdd={handleAddFile}
                  onFileDelete={handleDeleteFile}
                  onFileRename={handleRenameFile}
                  onFileDuplicate={handleDuplicateFile}
                  isCollapsed={isSidebarCollapsed}
                  onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
                />
              )}
              <div className="flex-1 min-h-0 overflow-hidden h-full relative">
                <PanelGroup orientation="horizontal" className="h-full w-full">
                  {/* Editor & Chat Panel Group */}
                  {focusedPane !== 'output' && (
                    <Panel defaultSize={66} minSize={32}>
                      <PanelGroup
                        orientation="vertical"
                        className="h-full w-full border-r border-slate-200/80 dark:border-slate-800"
                      >
                        {/* Editor Area */}
                        <Panel defaultSize={50} minSize={20}>
                          <div className="h-full min-h-0 flex flex-col overflow-hidden bg-white dark:bg-slate-950 relative">
                            <div className="flex-1 min-h-0 w-full h-full relative z-10" dir="ltr">
                              <EditorPane
                                code={activeFile.content}
                                onChange={handleEditorChange}
                                fileName={activeFile.name}
                                isFocused={focusedPane === 'editor'}
                                onToggleFocus={handleToggleEditorFocus}
                                effectiveTheme={effectiveTheme}
                                displayDensity={displayDensity}
                              />
                            </div>
                          </div>
                        </Panel>

                        {!focusedPane && <ResizeHandleHorizontal />}

                        {/* Chat Area (Single clean header owned by ChatPane) */}
                        {focusedPane !== 'editor' && (
                          <Panel defaultSize={50} minSize={22}>
                            <div className="h-full min-h-0 flex flex-col overflow-hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm relative">
                              <ChatPane
                                currentCode={activeFile.content}
                                selectedModel={selectedModel}
                                projectFiles={files}
                                onUpdateCode={updateActiveFileContent}
                                onCreateFile={handleCreateProjectFile}
                                onRunCode={handleRunCode}
                                output={output}
                                images={images}
                                settings={settings}
                                onOpenSmartFetcher={handleOpenSmartFetcher}
                                isFocused={false}
                                onToggleFocus={handleToggleChatFocus}
                                onSetFocusMode={handleSetChatFocusMode}
                                onOpenApiKeyModal={handleOpenApiKeyModal}
                                externalPromptRequest={externalChatPrompt}
                              />
                            </div>
                          </Panel>
                        )}
                      </PanelGroup>
                    </Panel>
                  )}

                  {!focusedPane && <ResizeHandleVertical />}

                  {/* Output Panel */}
                  {focusedPane !== 'editor' && (
                    <Panel defaultSize={34} minSize={20}>
                      <div className="h-full min-h-0 flex flex-col overflow-hidden bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800">
                        <div className="h-[var(--ui-subbar-h,42px)] px-3.5 border-b border-slate-200/80 dark:border-slate-800 font-bold text-[13px] flex items-center justify-between text-slate-800 dark:text-amber-100 bg-slate-50/90 dark:bg-slate-900/90 shrink-0">
                          <div className="flex items-center gap-2">
                            <Terminal size={15} className="text-amber-600 dark:text-amber-400" />
                            <span>النتائج</span>
                          </div>
                          <div className="flex items-center gap-1">
                            {(output || images.length > 0) && (
                              <button
                                type="button"
                                onClick={handleExportResults}
                                className="h-8 w-8 flex items-center justify-center hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-300 transition-colors"
                                title="تصدير النتائج"
                              >
                                <Save size={15} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setFocusedPane(focusedPane === 'output' ? null : 'output')
                              }
                              className="h-8 w-8 flex items-center justify-center hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-300 transition-colors"
                              title={focusedPane === 'output' ? 'خروج من وضع التركيز' : 'تكبير النافذة'}
                            >
                              {focusedPane === 'output' ? (
                                <Minimize2 size={15} />
                              ) : (
                                <Maximize2 size={15} />
                              )}
                            </button>
                          </div>
                        </div>
                        <div className="flex-1 min-h-0 overflow-hidden">
                          <OutputPane
                            output={output}
                            images={images}
                            executionTimeMs={executionTimeMs}
                            currentCode={activeFile.content}
                            onApplyFix={updateActiveFileContent}
                            selectedModel={selectedModel}
                          />
                        </div>
                      </div>
                    </Panel>
                  )}
                </PanelGroup>
              </div>
            </div>
          )
        ) : (
          <div className="flex flex-1 min-h-0 w-full h-full overflow-hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm relative">
            {!focusedPane && activeMobileTab === 'editor' && (
              <div className="w-full h-full min-h-0 flex flex-col overflow-hidden bg-white dark:bg-slate-950 z-10 relative">
                <div className="flex-1 min-h-0 w-full h-full relative" dir="ltr">
                  <EditorPane
                    code={activeFile.content}
                    onChange={handleEditorChange}
                    fileName={activeFile.name}
                    effectiveTheme={effectiveTheme}
                    displayDensity={displayDensity}
                  />
                </div>
              </div>
            )}

            {(focusedPane === 'chat' || activeMobileTab === 'chat') && (
              <div className="w-full h-full min-h-0 flex flex-col overflow-hidden bg-transparent z-10 relative">
                <ChatPane
                  currentCode={activeFile.content}
                  selectedModel={selectedModel}
                  projectFiles={files}
                  onUpdateCode={updateActiveFileContent}
                  onCreateFile={handleCreateProjectFile}
                  onRunCode={handleRunCode}
                  output={output}
                  images={images}
                  settings={settings}
                  onOpenSmartFetcher={handleOpenSmartFetcher}
                  isFocused={focusedPane === 'chat'}
                  onToggleFocus={handleToggleChatFocus}
                  onSetFocusMode={handleSetChatFocusMode}
                  onOpenApiKeyModal={handleOpenApiKeyModal}
                  externalPromptRequest={externalChatPrompt}
                />
              </div>
            )}

            {!focusedPane && activeMobileTab === 'output' && (
              <div className="w-full h-full min-h-0 flex flex-col overflow-hidden bg-transparent z-10 relative">
                <div className="h-[var(--ui-subbar-h,42px)] px-3.5 border-b border-slate-200/80 dark:border-slate-800 font-bold text-[13px] flex items-center justify-between text-slate-800 dark:text-amber-100 bg-slate-50/90 dark:bg-slate-900/90 shrink-0">
                  <div className="flex items-center gap-2">
                    <Terminal size={15} className="text-amber-600 dark:text-amber-400" />
                    <span>النتائج</span>
                  </div>
                  {(output || images.length > 0) && (
                    <button
                      type="button"
                      onClick={handleExportResults}
                      className="h-8 w-8 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-300 rounded-lg transition-colors"
                      title="تصدير النتائج"
                    >
                      <Save size={15} />
                    </button>
                  )}
                </div>
                <div className="flex-1 min-h-0 overflow-hidden">
                  <OutputPane
                    output={output}
                    images={images}
                    executionTimeMs={executionTimeMs}
                    currentCode={activeFile.content}
                    onApplyFix={updateActiveFileContent}
                    selectedModel={selectedModel}
                  />
                </div>
              </div>
            )}

            {!focusedPane && activeMobileTab === 'files' && (
              <div className="w-full h-full min-h-0 flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-900">
                <Sidebar
                  files={files}
                  activeFileId={activeFileId}
                  onFileSelect={(id) => {
                    setActiveFileId(id);
                    setActiveMobileTab('editor');
                  }}
                  onFileAdd={handleAddFile}
                  onFileDelete={handleDeleteFile}
                  onFileRename={handleRenameFile}
                  onFileDuplicate={handleDuplicateFile}
                  className="w-full h-full bg-white dark:bg-slate-900 flex flex-col flex-1"
                />
              </div>
            )}
          </div>
        )}
      </main>

      {/* Lazy-Loaded Modals */}
      <Suspense fallback={null}>
        {isThemeStudioOpen && (
          <ThemeStudioModal
            isOpen={isThemeStudioOpen}
            onClose={() => setIsThemeStudioOpen(false)}
            themeMode={themeMode}
            onThemeChange={setThemeMode}
            displayDensity={displayDensity}
            onDensityChange={setDisplayDensity}
          />
        )}

        {isSettingsOpen && (
          <SettingsModal
            isOpen={isSettingsOpen}
            onClose={() => {
              setIsSettingsOpen(false);
              handleUpdateApiKeyStatus();
            }}
            settings={settings}
            onSaveSettings={(newSettings) => {
              localStorage.setItem('gemini-lab-settings-user-saved', '1');
              setSettings(newSettings);
            }}
            selectedModel={selectedModel}
            themeMode={themeMode}
            onThemeChange={setThemeMode}
            onOpenThemeStudio={() => setIsThemeStudioOpen(true)}
          />
        )}

        {isApiKeyModalOpen && (
          <ApiKeyModal
            isOpen={isApiKeyModalOpen}
            onClose={() => setIsApiKeyModalOpen(false)}
            onKeyChanged={handleUpdateApiKeyStatus}
            selectedModel={selectedModel}
          />
        )}

        {isSmartFetcherOpen && (
          <SmartTextFetcherModal
            isOpen={isSmartFetcherOpen}
            onClose={() => setIsSmartFetcherOpen(false)}
            onInsertCodeToEditor={(code) => {
              updateActiveFileContent(code);
              setActiveMobileTab('editor');
            }}
            onInsertTextToEditor={(text) => {
              updateActiveFileContent(text);
              setActiveMobileTab('editor');
            }}
            onSendToChat={(promptText) => {
              setExternalChatPrompt({ text: promptText, id: Date.now() });
              setActiveMobileTab('chat');
              if (focusedPane && focusedPane !== 'chat') {
                setFocusedPane('chat');
              }
            }}
          />
        )}
      </Suspense>

      {/* Offline Status Indicator */}
      <OfflineIndicator />
    </div>
  );
}

function ResizeHandleVertical() {
  return (
    <PanelResizeHandle className="w-1.5 bg-slate-200/75 dark:bg-slate-800/80 hover:bg-amber-400/80 dark:hover:bg-amber-500/80 transition-colors cursor-col-resize flex flex-col justify-center items-center group">
      <div className="h-9 w-1 bg-slate-400/70 dark:bg-slate-600 rounded-full group-hover:bg-white transition-colors" />
    </PanelResizeHandle>
  );
}

function ResizeHandleHorizontal() {
  return (
    <PanelResizeHandle className="h-1.5 bg-slate-200/75 dark:bg-slate-800/80 hover:bg-amber-400/80 dark:hover:bg-amber-500/80 transition-colors cursor-row-resize flex flex-row justify-center items-center group">
      <div className="w-9 h-1 bg-slate-400/70 dark:bg-slate-600 rounded-full group-hover:bg-white transition-colors" />
    </PanelResizeHandle>
  );
}
