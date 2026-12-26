import { useState } from 'react';
import {
  Key,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  Eye,
  EyeOff,
  ExternalLink,
  Trash2,
  X,
  CheckCircle2,
} from 'lucide-react';
import { Button } from './ui/button';
import {
  ApiKeyStatus,
  getApiKeyStatus,
  getCustomApiKey,
  setCustomApiKey,
  testApiKeyConnection,
} from '../services/geminiService';

interface ApiKeyManagerPanelProps {
  apiKeyInput: string;
  onApiKeyInputChange: (val: string) => void;
  status: ApiKeyStatus;
  onStatusChange: (status: ApiKeyStatus) => void;
  selectedModel?: string;
  onCleared?: () => void;
  showClearLabel?: string;
}

export function ApiKeyManagerPanel({
  apiKeyInput,
  onApiKeyInputChange,
  status,
  onStatusChange,
  selectedModel,
  onCleared,
  showClearLabel = 'حذف المفتاح المخصص',
}: ApiKeyManagerPanelProps) {
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const keyToTest = apiKeyInput.trim() || undefined;
      const res = await testApiKeyConnection(keyToTest, selectedModel);
      setTestResult(res);
      onStatusChange(getApiKeyStatus());
    } catch (e: any) {
      setTestResult({
        success: false,
        message: e?.message || 'تعذر إتمام اختبار الاتصال بالمفتاح.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleClearCustom = () => {
    onApiKeyInputChange('');
    setCustomApiKey('');
    onStatusChange(getApiKeyStatus());
    setTestResult(null);
    if (onCleared) onCleared();
  };

  return (
    <div className="space-y-5">
      {/* Status Summary Card */}
      <div
        className={`p-4 rounded-xl border flex items-start gap-3.5 ${
          status.source === 'custom'
            ? 'bg-blue-50/80 dark:bg-blue-950/35 border-blue-200 dark:border-blue-900/60'
            : status.source === 'env'
            ? 'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-900/60'
            : 'bg-amber-50/80 dark:bg-amber-950/35 border-amber-200 dark:border-amber-900/60'
        }`}
      >
        <div
          className={`p-2 rounded-lg shrink-0 mt-0.5 ${
            status.source === 'custom'
              ? 'bg-blue-600 text-white'
              : status.source === 'env'
              ? 'bg-emerald-600 text-white'
              : 'bg-amber-500 text-white'
          }`}
        >
          {status.source === 'none' ? <AlertCircle size={18} /> : <ShieldCheck size={18} />}
        </div>

        <div className="flex-1 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-xs text-slate-900 dark:text-slate-100">
              حالة المفتاح الحالي
            </span>
            <span
              className={`text-[11px] font-bold ${
                status.source === 'custom'
                  ? 'text-blue-700 dark:text-blue-300'
                  : status.source === 'env'
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-amber-700 dark:text-amber-300'
              }`}
            >
              {status.source === 'custom' && 'مفتاح مخصص قيد الاستخدام'}
              {status.source === 'env' && 'المفتاح المدمج في البيئة نشط'}
              {status.source === 'none' && 'لم يتم العثور على مفتاح'}
            </span>
          </div>
          <p className="text-[12px] text-slate-600 dark:text-slate-400 leading-relaxed">
            {status.source === 'custom' && (
              <>
                يعمل النظام حالياً بمفتاحك الشخصي:{' '}
                <code className="font-mono bg-blue-100/70 dark:bg-blue-900/50 px-1.5 py-0.5 rounded text-[11px]">
                  {status.maskedKey}
                </code>
              </>
            )}
            {status.source === 'env' && (
              <>
                يعمل النظام تلقائياً بالمفتاح الداخلي المدمج:{' '}
                <code className="font-mono bg-emerald-100/70 dark:bg-emerald-900/50 px-1.5 py-0.5 rounded text-[11px]">
                  {status.maskedKey}
                </code>
              </>
            )}
            {status.source === 'none' &&
              'لم يتم اكتشاف مفتاح بيئة داخلي. أدخل مفتاحك الشخصي أدناه لتشغيل كافة ميزات المنصة.'}
          </p>
        </div>
      </div>

      {/* Custom API Key Input */}
      <div className="space-y-2">
        <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
          إدخال مفتاح مخصص (Custom Gemini API Key):
        </label>
        <div className="relative flex items-center">
          <input
            type={showKey ? 'text' : 'password'}
            value={apiKeyInput}
            onChange={(e) => onApiKeyInputChange(e.target.value)}
            placeholder="AIzaSy..."
            className="w-full text-xs font-mono px-3.5 py-2.5 pr-10 pl-20 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 transition-all"
            dir="ltr"
          />
          <div className="absolute right-3 text-slate-400 pointer-events-none">
            <Key size={15} />
          </div>
          <div className="absolute left-2 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowKey(!showKey)}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md transition-colors"
              title={showKey ? 'إخفاء' : 'إظهار'}
            >
              {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
            {apiKeyInput && (
              <button
                type="button"
                onClick={() => onApiKeyInputChange('')}
                className="p-1.5 text-slate-400 hover:text-rose-500 rounded-md transition-colors"
                title="مسح الحقل"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          اترك الحقل فارغاً لاستخدام المفتاح الداخلي المدمج تلقائياً دون الحاجة لإدخال مفتاحك.
        </p>
      </div>

      {/* Test & Clear Controls */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            onClick={handleTest}
            disabled={testing}
            variant="outline"
            className="text-xs h-9 px-3.5 flex items-center gap-1.5 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl"
          >
            <RefreshCw size={13} className={testing ? 'animate-spin text-amber-600' : ''} />
            <span>{testing ? 'جاري فحص الاتصال...' : 'اختبار اتصال المفتاح الآن'}</span>
          </Button>

          {getCustomApiKey() && (
            <Button
              type="button"
              onClick={handleClearCustom}
              variant="outline"
              className="text-xs h-9 px-3.5 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl flex items-center gap-1.5"
            >
              <Trash2 size={13} />
              <span>{showClearLabel}</span>
            </Button>
          )}
        </div>

        {testResult && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 animate-in fade-in ${
              testResult.success
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
            }`}
          >
            {testResult.success ? (
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{testResult.message}</span>
          </div>
        )}
      </div>

      {/* Help Link Box */}
      <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/80 text-[12px] space-y-1">
        <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
          <span>الحصول على مفتاح مجاني:</span>
          <a
            href="https://aistudio.google.com/app/apikey"
            target="_blank"
            rel="noreferrer"
            className="text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 text-[11px]"
          >
            <span>Google AI Studio</span>
            <ExternalLink size={12} />
          </a>
        </div>
        <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed">
          يمكنك الحصول على مفتاح API مجاني وسريع من Google AI Studio عبر حسابك، ولصقه هنا لرفع حدود الاستخدام.
        </p>
      </div>
    </div>
  );
}
