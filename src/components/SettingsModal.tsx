import { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  Sliders,
  ShieldCheck,
  Cpu,
  RefreshCw,
  Wand2,
  RotateCcw,
  Palette,
  Key,
} from 'lucide-react';
import { Button } from './ui/button';
import {
  AdvancedSettings,
  AGENT_PRESETS,
  DEFAULT_SETTINGS,
  generateSmartPersona,
  getApiKeyStatus,
  fetchServerKeyStatus,
  getCustomApiKey,
  setCustomApiKey,
  ApiKeyStatus,
} from '../services/geminiService';
import ThemeToggle from './ThemeToggle';
import { ThemeMode } from '../hooks/useTheme';
import { ApiKeyManagerPanel } from './ApiKeyManagerPanel';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AdvancedSettings;
  onSaveSettings: (newSettings: AdvancedSettings) => void;
  selectedModel: string;
  themeMode?: ThemeMode;
  onThemeChange?: (mode: ThemeMode) => void;
  onOpenThemeStudio?: () => void;
}

export default function SettingsModal({
  isOpen,
  onClose,
  settings,
  onSaveSettings,
  selectedModel,
  themeMode = 'system',
  onThemeChange,
  onOpenThemeStudio,
}: SettingsModalProps) {
  const [localSettings, setLocalSettings] = useState<AdvancedSettings>(settings);
  const [activeTab, setActiveTab] = useState<'persona' | 'parameters' | 'tools' | 'apiKey'>('persona');
  const [isGeneratingPersona, setIsGeneratingPersona] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState<string>('');
  const [apiKeyStatus, setApiKeyStatus] = useState<ApiKeyStatus>(getApiKeyStatus());

  useEffect(() => {
    if (!isOpen) return;
    setLocalSettings(settings);
    setApiKeyInput(getCustomApiKey());
    setApiKeyStatus(getApiKeyStatus());
    fetchServerKeyStatus().then((fresh) => setApiKeyStatus(fresh));

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, settings, onClose]);

  if (!isOpen) return null;

  const handleApplyPreset = (presetPrompt: string) => {
    setLocalSettings((prev) => ({
      ...prev,
      systemPromptOverride: presetPrompt,
    }));
  };

  const handleAutoGeneratePersona = async () => {
    setIsGeneratingPersona(true);
    try {
      const generatedPrompt = await generateSmartPersona(localSettings.systemPromptOverride, selectedModel);
      setLocalSettings((prev) => ({
        ...prev,
        systemPromptOverride: generatedPrompt,
      }));
    } catch (e) {
      console.error(e);
    } finally {
      setIsGeneratingPersona(false);
    }
  };

  const handleSave = () => {
    setCustomApiKey(apiKeyInput);
    onSaveSettings(localSettings);
    onClose();
  };

  const handleResetDefaults = () => {
    setLocalSettings(DEFAULT_SETTINGS);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl overflow-hidden flex flex-col max-h-[86vh] animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
              <Sliders size={18} />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-100">
                إعدادات التخصيص والمظهر
              </h2>
              <p className="text-xs text-slate-400">
                تخصيص التوجيه، المعايير، الأدوات، ومفتاح API
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
            aria-label="إغلاق"
          >
            <X size={18} />
          </button>
        </div>

        {/* Theme Quick Bar */}
        {onThemeChange && (
          <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Palette size={15} className="text-amber-600 dark:text-amber-400" />
              مظهر المنصة
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <ThemeToggle themeMode={themeMode} onThemeChange={onThemeChange} showLabels={true} />
              {onOpenThemeStudio && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenThemeStudio();
                  }}
                  className="h-8 px-3 rounded-lg bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 dark:hover:bg-amber-900/70 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 text-xs font-bold transition-colors"
                >
                  كل الثيمات والعرض
                </button>
              )}
            </div>
          </div>
        )}

        {/* Segmented Navigation Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 px-6 pt-2.5 gap-1.5 text-xs font-semibold overflow-x-auto scrollbar-none">
          {[
            { id: 'persona' as const, label: 'الخبير والوكيل', icon: Wand2 },
            { id: 'parameters' as const, label: 'معايير التوليد', icon: Cpu },
            { id: 'tools' as const, label: 'الأدوات والبيئة', icon: Sliders },
            { id: 'apiKey' as const, label: 'مفتاح API والاتصال', icon: Key },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-t-xl transition-colors border-b-2 whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-300 border-amber-600 font-bold'
                    : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6 text-sm text-slate-700 dark:text-slate-200">
          {/* TAB 1: PERSONA & AGENT CUSTOMIZATION */}
          {activeTab === 'persona' && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-2.5">
                  اختر وكيل خبير جاهز:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {AGENT_PRESETS.map((preset) => (
                    <button
                      type="button"
                      key={preset.id}
                      onClick={() => handleApplyPreset(preset.systemPrompt)}
                      className="text-right p-3.5 border rounded-xl cursor-pointer hover:border-amber-500 dark:hover:border-amber-500 hover:bg-amber-50/40 dark:hover:bg-slate-800 transition-all bg-white dark:bg-slate-800/70 group border-slate-200 dark:border-slate-700"
                    >
                      <div className="font-bold text-xs text-slate-900 dark:text-slate-100 group-hover:text-amber-700 dark:group-hover:text-amber-300 flex items-center justify-between gap-2">
                        <span>{preset.title}</span>
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold shrink-0">
                          تطبيق
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        {preset.desc}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Sparkles size={14} className="text-amber-500" />
                    توجيه النظام (System Prompt):
                  </label>

                  <button
                    type="button"
                    onClick={handleAutoGeneratePersona}
                    disabled={isGeneratingPersona}
                    className="flex items-center gap-1.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white text-[11px] font-bold px-3.5 py-1.5 rounded-xl shadow-xs transition-all disabled:opacity-50"
                  >
                    {isGeneratingPersona ? (
                      <>
                        <RefreshCw size={13} className="animate-spin" />
                        <span>جاري الصياغة الذكية...</span>
                      </>
                    ) : (
                      <>
                        <Wand2 size={13} />
                        <span>توليد استنباطي تلقائي</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-normal">
                  اكتب ملاحظاتك أو كلماتك المفتاحية (مثلاً: <code className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-amber-700 dark:text-amber-300">حساب الجُمل في سورة الكهف</code>) ثم اضغط زر التوليد التلقائي لصياغة توجيه متكامل.
                </p>

                <textarea
                  value={localSettings.systemPromptOverride}
                  onChange={(e) =>
                    setLocalSettings((prev) => ({
                      ...prev,
                      systemPromptOverride: e.target.value,
                    }))
                  }
                  placeholder="أدخل توجيهات الوكيل الخبير هنا..."
                  rows={6}
                  className="w-full p-3.5 bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100 font-mono leading-relaxed focus:outline-none focus:border-amber-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-amber-500/20 transition-all"
                />
              </div>
            </div>
          )}

          {/* TAB 2: PARAMETERS & TUNING */}
          {activeTab === 'parameters' && (
            <div className="space-y-5">
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                <div className="flex justify-between items-center">
                  <label className="font-bold text-xs text-slate-800 dark:text-slate-200">
                    درجة الإبداع (Temperature)
                  </label>
                  <span className="text-xs font-mono tabular-nums font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800">
                    {localSettings.temperature}
                  </span>
                </div>
                <input
                  type="range"
                  min="0.0"
                  max="1.0"
                  step="0.05"
                  value={localSettings.temperature}
                  onChange={(e) =>
                    setLocalSettings((prev) => ({
                      ...prev,
                      temperature: parseFloat(e.target.value),
                    }))
                  }
                  className="w-full accent-amber-600 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>0.0 دقيق ومنطقي</span>
                  <span>0.5 متوازن</span>
                  <span>1.0 إبداعي</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                  <div className="flex justify-between items-center">
                    <label className="font-bold text-xs text-slate-800 dark:text-slate-200">
                      Top-P
                    </label>
                    <span className="text-xs font-mono tabular-nums font-bold bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 px-2 py-0.5 rounded-md">
                      {localSettings.topP}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="1.0"
                    step="0.05"
                    value={localSettings.topP}
                    onChange={(e) =>
                      setLocalSettings((prev) => ({
                        ...prev,
                        topP: parseFloat(e.target.value),
                      }))
                    }
                    className="w-full accent-amber-600 cursor-pointer"
                  />
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                  <div className="flex justify-between items-center">
                    <label className="font-bold text-xs text-slate-800 dark:text-slate-200">
                      Top-K
                    </label>
                    <span className="text-xs font-mono tabular-nums font-bold bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 px-2 py-0.5 rounded-md">
                      {localSettings.topK}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="100"
                    step="1"
                    value={localSettings.topK}
                    onChange={(e) =>
                      setLocalSettings((prev) => ({
                        ...prev,
                        topK: parseInt(e.target.value),
                      }))
                    }
                    className="w-full accent-amber-600 cursor-pointer"
                  />
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                <label className="block font-bold text-xs text-slate-800 dark:text-slate-200">
                  حد المخرجات الأقصى (Max Output Tokens)
                </label>
                <select
                  value={localSettings.maxOutputTokens}
                  onChange={(e) =>
                    setLocalSettings((prev) => ({
                      ...prev,
                      maxOutputTokens: parseInt(e.target.value, 10),
                    }))
                  }
                  className="w-full p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-amber-500/30 outline-none"
                >
                  <option value={0}>مفتوح حسب الطلب (بلا حد أقصى - إكمال تلقائي متواصل)</option>
                  <option value={4096}>4,096 طوكن</option>
                  <option value={8192}>8,192 طوكن</option>
                  <option value={16384}>16,384 طوكن</option>
                  <option value={32768}>32,768 طوكن</option>
                  <option value={65536}>65,536 طوكن</option>
                  <option value={131072}>131,072 طوكن</option>
                </select>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  عند اختيار الوضع المفتوح (0)، يرفع النظام أي قيود على الطول ويتابع التوليد تلقائياً للآيات والسور والأكواد الطويلة دون اقتطاع.
                </p>
              </div>
            </div>
          )}

          {/* TAB 3: TOOLS & ENVIRONMENT */}
          {activeTab === 'tools' && (
            <div className="space-y-4">
              <label className="flex items-center justify-between gap-4 p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/80 cursor-pointer">
                <div>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-slate-100">
                    البحث المباشر عبر Google Search
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    يتيح للنموذج الوصول لأحدث المعلومات من الويب تلقائياً.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={localSettings.enableGoogleSearch}
                  onChange={(e) =>
                    setLocalSettings((prev) => ({
                      ...prev,
                      enableGoogleSearch: e.target.checked,
                    }))
                  }
                  className="w-5 h-5 accent-amber-600 cursor-pointer rounded shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-4 p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/80 cursor-pointer">
                <div>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-slate-100">
                    تفعيل منظومة أدوات مداد الرحمن الشاملة لكل النماذج
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    تشمل جلب السور والتفسير، البحث القرآني، حساب الجُمل الدقيق، الحديث، المواقيت، التلاوات، والتحكم بالمحرر والملفات.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={localSettings.enableEditorTools}
                  onChange={(e) =>
                    setLocalSettings((prev) => ({
                      ...prev,
                      enableEditorTools: e.target.checked,
                    }))
                  }
                  className="w-5 h-5 accent-amber-600 cursor-pointer rounded shrink-0"
                />
              </label>

              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                <label className="block font-bold text-xs text-slate-800 dark:text-slate-200">
                  مهلة تنفيذ كود بايثون
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[15, 30, 45, 60].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() =>
                        setLocalSettings((prev) => ({
                          ...prev,
                          executionTimeoutSeconds: sec,
                        }))
                      }
                      className={`py-2 text-xs font-bold font-mono tabular-nums rounded-xl border transition-all ${
                        localSettings.executionTimeoutSeconds === sec
                          ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                      }`}
                    >
                      {sec} ثانية
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: API KEY & CONNECTION */}
          {activeTab === 'apiKey' && (
            <ApiKeyManagerPanel
              apiKeyInput={apiKeyInput}
              onApiKeyInputChange={setApiKeyInput}
              status={apiKeyStatus}
              onStatusChange={setApiKeyStatus}
              selectedModel={selectedModel}
              showClearLabel="العودة للمفتاح المدمج"
            />
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            onClick={handleResetDefaults}
            variant="outline"
            className="text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs rounded-xl flex items-center gap-1.5"
          >
            <RotateCcw size={14} />
            <span>إعادة الضبط</span>
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              onClick={onClose}
              variant="outline"
              className="text-xs rounded-xl dark:border-slate-700 dark:text-slate-300"
            >
              إلغاء
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-5 rounded-xl flex items-center gap-1.5 shadow-sm"
            >
              <ShieldCheck size={15} />
              <span>حفظ وتطبيق</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
