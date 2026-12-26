import { useState, useEffect } from 'react';
import {
  X,
  BookOpen,
  FileCode,
  MessageSquare,
  Download,
  Globe,
  Search,
  Database,
  Layers,
  CheckCircle2,
} from 'lucide-react';
import {
  QURAN_SURAHS_META,
  HADITH_BOOKS,
  QURAN_EDITIONS,
  fetchSurahFromApi,
  fetchAyahFromApi,
  fetchHadithFromApi,
  generatePythonApiSnippet,
} from '../services/quranApiService';

interface SmartTextFetcherModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertCodeToEditor: (code: string) => void;
  onInsertTextToEditor: (text: string) => void;
  onSendToChat: (promptText: string) => void;
}

export default function SmartTextFetcherModal({
  isOpen,
  onClose,
  onInsertCodeToEditor,
  onInsertTextToEditor,
  onSendToChat,
}: SmartTextFetcherModalProps) {
  const [activeCategory, setActiveCategory] = useState<'surah' | 'ayah' | 'hadith' | 'custom_api'>('surah');

  // Surah Options
  const [selectedSurahNum, setSelectedSurahNum] = useState<number>(1);
  const [selectedEdition, setSelectedEdition] = useState<string>('ar.uthmani');
  const [surahSearchQuery, setSurahSearchQuery] = useState<string>('');

  // Ayah Options
  const [ayahSurahNum, setAyahSurahNum] = useState<number>(1);
  const [ayahNumber, setAyahNumber] = useState<number>(1);

  // Hadith Options
  const [selectedHadithBook, setSelectedHadithBook] = useState<string>('bukhari');
  const [hadithNumber, setHadithNumber] = useState<number>(1);

  // Custom API
  const [customApiUrl, setCustomApiUrl] = useState<string>('https://api.alquran.cloud/v1/surah/1/ar.uthmani');

  // Status
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filteredSurahs = QURAN_SURAHS_META.filter(
    (s) =>
      s.name.includes(surahSearchQuery) ||
      s.englishName.toLowerCase().includes(surahSearchQuery.toLowerCase()) ||
      s.number.toString() === surahSearchQuery
  );

  const currentSurahMeta =
    QURAN_SURAHS_META.find((s) => s.number === selectedSurahNum) || QURAN_SURAHS_META[0];

  const handleGeneratePythonSnippet = () => {
    let code = '';
    if (activeCategory === 'surah') {
      code = generatePythonApiSnippet('surah', {
        surahNumber: selectedSurahNum,
        edition: selectedEdition,
      });
    } else if (activeCategory === 'ayah') {
      code = generatePythonApiSnippet('ayah', {
        surahNumber: ayahSurahNum,
        ayahNumber,
        edition: selectedEdition,
      });
    } else if (activeCategory === 'hadith') {
      code = generatePythonApiSnippet('hadith', {
        book: selectedHadithBook,
        hadithNumber,
      });
    } else {
      code = generatePythonApiSnippet('custom_url', { customUrl: customApiUrl });
    }

    onInsertCodeToEditor(code);
    setStatusMessage('تم إدراج كود بايثون الجلب الذكي بالمحرر بنجاح!');
    setTimeout(() => {
      setStatusMessage(null);
      onClose();
    }, 900);
  };

  const handleFetchDirectTextToEditor = async () => {
    setIsLoading(true);
    setStatusMessage('جاري جلب البيانات مباشرة عبر API...');
    try {
      let rawText = '';
      if (activeCategory === 'surah') {
        const data = await fetchSurahFromApi(selectedSurahNum, selectedEdition);
        if (data) {
          rawText = `# سورة ${data.name} (${data.englishName})\n# عدد الآيات: ${data.numberOfAyahs} | النوع: ${data.revelationType}\n\n`;
          data.ayahs.forEach((a: any) => {
            rawText += `[${a.numberInSurah}] ${a.text}\n`;
          });
        }
      } else if (activeCategory === 'ayah') {
        const data = await fetchAyahFromApi(ayahSurahNum, ayahNumber, selectedEdition);
        if (data) {
          rawText = `# آية من سورة ${data.surah?.name} [${data.numberInSurah}]\n\n${data.text}\n`;
        }
      } else if (activeCategory === 'hadith') {
        const data = await fetchHadithFromApi(selectedHadithBook, hadithNumber);
        if (data) {
          rawText = `# حديث رقم ${data.hadithnumber || hadithNumber} من كتاب ${selectedHadithBook}\n\n${data.text}\n`;
        }
      } else {
        const res = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(customApiUrl)}`);
        rawText = await res.text();
      }

      onInsertTextToEditor(rawText);
      setStatusMessage('تم جلب النص وإدراجه في المحرر بنجاح!');
      setTimeout(() => {
        setStatusMessage(null);
        onClose();
      }, 900);
    } catch (err: any) {
      console.error(err);
      setStatusMessage(`خطأ في الجلب: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendPromptToChat = () => {
    let prompt = '';
    if (activeCategory === 'surah') {
      prompt = `يرجى جلب سورة ${currentSurahMeta.name} (رقم ${selectedSurahNum}) وإجراء تحليل إحصائي شامل لألفاظها وآياتها باستخدام أداة fetch_quran_surah وكتابة كود بايثون تحليلي بالمحرر.`;
    } else if (activeCategory === 'ayah') {
      prompt = `قم بجلب وتحليل الآية رقم ${ayahNumber} من سورة رقم ${ayahSurahNum} مع إحصاء الحروف والكلمات بكود بايثون.`;
    } else if (activeCategory === 'hadith') {
      prompt = `يرجى جلب وتحليل الحديث رقم ${hadithNumber} من كتاب ${selectedHadithBook} عبر أداة fetch_hadith_data.`;
    } else {
      prompt = `أريد قراءة البيانات وتحليلها من الرابط: ${customApiUrl} باستخدام أداة fetch_api_data وتحديث المحرر بكود بايثون لمعالجة البيانات.`;
    }

    onSendToChat(prompt);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
              <Database size={19} />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-100">
                محرك الجلب الذكي للنصوص والبيانات
              </h3>
              <p className="text-[12px] text-slate-400">
                جلب السور والآيات والأحاديث مباشرة عبر API بكفاءة عالية
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="إغلاق"
          >
            <X size={18} />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          {[
            { id: 'surah' as const, label: 'سور القرآن (114)', icon: BookOpen },
            { id: 'ayah' as const, label: 'آية محددة', icon: Layers },
            { id: 'hadith' as const, label: 'كتب الحديث', icon: Database },
            { id: 'custom_api' as const, label: 'رابط API خارجي', icon: Globe },
          ].map((cat) => {
            const Icon = cat.icon;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <Icon size={14} />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {statusMessage && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 rounded-xl text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {activeCategory === 'surah' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    اختر السورة القرآنية:
                  </label>
                  <div className="relative">
                    <Search size={13} className="absolute right-3 top-2.5 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="ابحث باسم السورة أو رقمها..."
                      value={surahSearchQuery}
                      onChange={(e) => setSurahSearchQuery(e.target.value)}
                      className="w-full pr-8 pl-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-amber-500"
                    />
                  </div>
                  <select
                    value={selectedSurahNum}
                    onChange={(e) => setSelectedSurahNum(Number(e.target.value))}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 font-semibold outline-none focus:border-amber-500"
                  >
                    {filteredSurahs.map((s) => (
                      <option key={s.number} value={s.number}>
                        [{s.number}] سورة {s.name} ({s.numberOfAyahs} آية)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    الرواية / المصحف:
                  </label>
                  <select
                    value={selectedEdition}
                    onChange={(e) => setSelectedEdition(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 font-semibold outline-none focus:border-amber-500"
                  >
                    {QURAN_EDITIONS.map((ed) => (
                      <option key={ed.id} value={ed.id}>
                        {ed.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-3.5 bg-amber-50/70 dark:bg-slate-800/70 rounded-xl border border-amber-200/70 dark:border-slate-700 flex items-center justify-between text-xs text-slate-700 dark:text-slate-300">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-full bg-amber-600 text-white font-bold text-xs font-mono tabular-nums flex items-center justify-center shrink-0">
                    {currentSurahMeta.number}
                  </span>
                  <div>
                    <span className="font-bold block">سورة {currentSurahMeta.name}</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {currentSurahMeta.englishName} · {currentSurahMeta.numberOfAyahs} آية ·{' '}
                      {currentSurahMeta.revelationType === 'Meccan' ? 'مكية' : 'مدنية'}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  جاهزة للجلب
                </span>
              </div>
            </div>
          )}

          {activeCategory === 'ayah' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  رقم السورة (1-114):
                </label>
                <input
                  type="number"
                  min={1}
                  max={114}
                  value={ayahSurahNum}
                  onChange={(e) => setAyahSurahNum(Number(e.target.value))}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 outline-none font-mono tabular-nums focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  رقم الآية:
                </label>
                <input
                  type="number"
                  min={1}
                  value={ayahNumber}
                  onChange={(e) => setAyahNumber(Number(e.target.value))}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 outline-none font-mono tabular-nums focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  الرواية:
                </label>
                <select
                  value={selectedEdition}
                  onChange={(e) => setSelectedEdition(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-amber-500"
                >
                  {QURAN_EDITIONS.map((ed) => (
                    <option key={ed.id} value={ed.id}>
                      {ed.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {activeCategory === 'hadith' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  اختر كتاب الحديث الشريف:
                </label>
                <select
                  value={selectedHadithBook}
                  onChange={(e) => setSelectedHadithBook(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 font-semibold outline-none focus:border-amber-500"
                >
                  {HADITH_BOOKS.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.total} حديث)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  رقم الحديث:
                </label>
                <input
                  type="number"
                  min={1}
                  value={hadithNumber}
                  onChange={(e) => setHadithNumber(Number(e.target.value))}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 outline-none font-mono tabular-nums focus:border-amber-500"
                />
              </div>
            </div>
          )}

          {activeCategory === 'custom_api' && (
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                أدخل رابط الـ API المباشر:
              </label>
              <input
                type="text"
                value={customApiUrl}
                onChange={(e) => setCustomApiUrl(e.target.value)}
                placeholder="https://api.example.com/data.json"
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 font-mono outline-none focus:border-amber-500"
                dir="ltr"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                سيقوم المحرك بإنشاء كود بايثون منظم مع التخزين المؤقت وتجنب حظر CORS.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleGeneratePythonSnippet}
            disabled={isLoading}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all disabled:opacity-50"
          >
            <FileCode size={15} />
            <span>إدراج كود بايثون بالمحرر</span>
          </button>

          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              onClick={handleFetchDirectTextToEditor}
              disabled={isLoading}
              className="px-3.5 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <Download size={14} className={isLoading ? 'animate-spin' : ''} />
              <span>جلب النص للمحرر</span>
            </button>

            <button
              type="button"
              onClick={handleSendPromptToChat}
              disabled={isLoading}
              className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors disabled:opacity-50"
            >
              <MessageSquare size={14} />
              <span>إرسال للمداد الذكي</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
