import React, { useState, useEffect } from 'react';
import { Download, Smartphone, Share2, Check, X, Sparkles, Monitor, ExternalLink } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Button } from './ui/button';

interface PWAInstallButtonProps {
  variant?: 'header' | 'menu' | 'banner';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  className = '',
}) => {
  const { isInstallable, isInstalled, isInIframe, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  useEffect(() => {
    if (!showGuideModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuideModal(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showGuideModal]);

  if (isInstalled && variant === 'header') {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuideModal(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        className={
          variant === 'menu'
            ? `w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${className}`
            : `flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all shadow-2xs shrink-0 whitespace-nowrap active:scale-[0.98] ${
                isInstalled
                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                  : 'bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white'
              } ${className}`
        }
        title={isInstalled ? 'المنصة مثبتة وتعمل كتطبيق أصيل' : 'تثبيت المنصة كتطبيق ويب تقدمي (PWA)'}
      >
        {variant === 'menu' ? (
          <>
            <span className="flex items-center gap-2">
              {isInstalled ? (
                <Check size={14} className="text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Smartphone size={14} className="text-amber-600 dark:text-amber-400" />
              )}
              <span>{isInstalled ? 'التطبيق مثبت على الجهاز' : 'تثبيت التطبيق (PWA)'}</span>
            </span>
          </>
        ) : isInstalled ? (
          <>
            <Check size={13} className="text-emerald-600 dark:text-emerald-400" />
            <span className="hidden xs:inline">مثبت</span>
          </>
        ) : (
          <>
            <Download size={13} />
            <span>تثبيت التطبيق</span>
          </>
        )}
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
          dir="rtl"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-amber-900 via-slate-900 to-slate-950 text-white flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
                  <Smartphone size={19} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-100">تثبيت محراب القرآن (PWA)</h3>
                  <p className="text-[11px] text-amber-200/75">
                    تجربة تطبيق مستقل وسريع بدون شريط المتصفح
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
                aria-label="إغلاق"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4 text-xs text-slate-700 dark:text-slate-200">
              {isInstallable && (
                <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-xl space-y-2">
                  <div className="flex items-center gap-2 font-bold text-emerald-800 dark:text-emerald-300">
                    <Sparkles size={15} />
                    <span>جاهز للتثبيت الفوري بنقرة واحدة</span>
                  </div>
                  <Button
                    type="button"
                    onClick={async () => {
                      setShowGuideModal(false);
                      await install();
                    }}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2 h-auto rounded-xl shadow-sm"
                  >
                    تثبيت على جهازك الآن
                  </Button>
                </div>
              )}

              {isInIframe && (
                <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 rounded-xl space-y-2">
                  <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
                    <ExternalLink size={15} className="text-amber-600" />
                    <span>للتثبيت من المتصفح مباشرة:</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    افتح المنصة في تبويب متصفح مستقل لتظهر أيقونة التثبيت في شريط العنوان وقائمة المتصفح.
                  </p>
                  <a
                    href={typeof window !== 'undefined' ? window.location.href : '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs py-2 px-3 rounded-xl shadow-sm transition-colors text-center"
                  >
                    <ExternalLink size={14} />
                    <span>فتح في تبويب متصفح مستقل</span>
                  </a>
                </div>
              )}

              <div className="space-y-3">
                <h4 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Monitor size={15} className="text-amber-600" />
                  من خلال المتصفح (Chrome / Edge / الهاتف):
                </h4>

                <div className="space-y-2 text-slate-600 dark:text-slate-300 text-[12px] leading-relaxed">
                  <div className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-bold flex items-center justify-center shrink-0 text-[11px]">
                      1
                    </span>
                    <span>
                      اضغط على <strong>قائمة المتصفح (⋮)</strong> في أعلى الشاشة.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-bold flex items-center justify-center shrink-0 text-[11px]">
                      2
                    </span>
                    <span>
                      اختر <strong>«تثبيت التطبيق»</strong> أو <strong>«إضافة إلى الشاشة الرئيسية»</strong>.
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-1.5">
                <h4 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 text-[12px]">
                  <Share2 size={14} className="text-blue-500" />
                  لمستخدمي آيفون وآيباد (Safari):
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  اضغط على أيقونة <strong>المشاركة (Share)</strong> ثم اختر{' '}
                  <strong>«إضافة إلى الصفحة الرئيسية»</strong>.
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <Button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs px-4 py-2 h-auto rounded-xl"
              >
                حسناً
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
