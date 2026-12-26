import { useState, useEffect } from 'react';
import { Key, ShieldCheck, X, CheckCircle2 } from 'lucide-react';
import { Button } from './ui/button';
import {
  getApiKeyStatus,
  fetchServerKeyStatus,
  getCustomApiKey,
  setCustomApiKey,
  ApiKeyStatus,
} from '../services/geminiService';
import { ApiKeyManagerPanel } from './ApiKeyManagerPanel';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onKeyChanged?: () => void;
  selectedModel?: string;
}

export default function ApiKeyModal({
  isOpen,
  onClose,
  onKeyChanged,
  selectedModel,
}: ApiKeyModalProps) {
  const [apiKeyInput, setApiKeyInput] = useState<string>('');
  const [status, setStatus] = useState<ApiKeyStatus>(getApiKeyStatus());
  const [savedSuccessMessage, setSavedSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStatus(getApiKeyStatus());
    setApiKeyInput(getCustomApiKey());
    setSavedSuccessMessage(null);
    fetchServerKeyStatus().then((fresh) => setStatus(fresh));

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSave = () => {
    setCustomApiKey(apiKeyInput);
    const updatedStatus = getApiKeyStatus();
    setStatus(updatedStatus);
    setSavedSuccessMessage(
      apiKeyInput.trim()
        ? 'تم حفظ وتفعيل المفتاح المخصص بنجاح!'
        : 'تم تفعيل المفتاح المدمج في بيئة العمل الافتراضية بنجاح!'
    );
    if (onKeyChanged) onKeyChanged();
    setTimeout(() => {
      setSavedSuccessMessage(null);
    }, 3000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-amber-900 via-slate-900 to-slate-950 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
              <Key size={19} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100">
                إدارة مفتاح Google Gemini API
              </h2>
              <p className="text-[12px] text-amber-200/75">
                المفتاح الداخلي المدمج أو مفتاحك المخصص
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
            aria-label="إغلاق"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-4 text-sm text-slate-700 dark:text-slate-200">
          {savedSuccessMessage && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 rounded-xl text-xs flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
              <span className="font-semibold">{savedSuccessMessage}</span>
            </div>
          )}

          <ApiKeyManagerPanel
            apiKeyInput={apiKeyInput}
            onApiKeyInputChange={setApiKeyInput}
            status={status}
            onStatusChange={setStatus}
            selectedModel={selectedModel}
            onCleared={() => {
              setSavedSuccessMessage('تمت العودة للمفتاح المدمج الافتراضي بنجاح.');
              if (onKeyChanged) onKeyChanged();
              setTimeout(() => setSavedSuccessMessage(null), 3000);
            }}
          />
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <Button
            type="button"
            onClick={onClose}
            variant="outline"
            className="text-xs rounded-xl dark:border-slate-700 dark:text-slate-300"
          >
            إغلاق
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
  );
}
