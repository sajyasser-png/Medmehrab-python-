export interface ApiKeyStatus {
  key: string;
  source: 'custom' | 'env' | 'none';
  maskedKey: string;
}

let serverHasEnvKey = true;
let serverMaskedEnvKey = '••••••••';

export function getCustomApiKey(): string {
  try {
    return (localStorage.getItem('gemini_user_api_key') || localStorage.getItem('gemini-custom-api-key') || '').trim();
  } catch {
    return '';
  }
}

export function setCustomApiKey(key: string): void {
  try {
    const trimmed = key ? key.trim() : '';
    if (trimmed) {
      localStorage.setItem('gemini_user_api_key', trimmed);
    } else {
      localStorage.removeItem('gemini_user_api_key');
      localStorage.removeItem('gemini-custom-api-key');
    }
  } catch (e) {
    console.error('Error saving custom API key:', e);
  }
}

export function getApiKeyStatus(): ApiKeyStatus {
  const custom = getCustomApiKey();
  if (custom) {
    const masked = custom.length > 8 ? `${custom.slice(0, 4)}...${custom.slice(-4)}` : '••••••••';
    return { key: custom, source: 'custom', maskedKey: masked };
  }
  if (serverHasEnvKey) {
    return { key: '', source: 'env', maskedKey: serverMaskedEnvKey || '••••••••' };
  }
  return { key: '', source: 'none', maskedKey: '' };
}

export async function fetchServerKeyStatus(): Promise<ApiKeyStatus> {
  try {
    const res = await fetch('/api/gemini/key-status', {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (res.ok && !isHtmlProxyResponse(res)) {
      const data = await res.json();
      serverHasEnvKey = Boolean(data?.hasEnvKey);
      serverMaskedEnvKey = data?.maskedKey || '';
    }
  } catch (err) {
    console.warn('Could not fetch server key status:', err);
  }
  return getApiKeyStatus();
}

export async function testApiKeyConnection(
  testKey?: string,
  preferredModel?: string
): Promise<{ success: boolean; message: string }> {
  try {
    const keyToSend = testKey !== undefined ? testKey.trim() : getCustomApiKey();
    const res = await fetch('/api/gemini/test-key', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...(keyToSend ? { 'x-gemini-api-key': keyToSend } : {}),
      },
      body: JSON.stringify({
        apiKey: keyToSend || undefined,
        preferredModel: resolveActualModelId(preferredModel),
      }),
    });
    const data = await res.json();
    return {
      success: Boolean(data?.success),
      message: data?.message || 'تعذر إتمام اختبار الاتصال بالمفتاح.',
    };
  } catch (err: any) {
    return {
      success: false,
      message: `تعذر الاتصال بالمفتاح: ${err?.message || String(err)}`,
    };
  }
}

function getRequestHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const customKey = getCustomApiKey();
  if (customKey) {
    headers['x-gemini-api-key'] = customKey;
  }
  return headers;
}

function isHtmlProxyResponse(res: Response): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return ct.includes('text/html');
}

async function warmupApiSession(): Promise<void> {
  try {
    await fetch('/api/health', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
  } catch {
    // Ignore warmup failures; subsequent request will surface any real error
  }
}

export interface ModelOption {
  id: string;
  name: string;
}

export interface AdvancedSettings {
  temperature: number;
  topP: number;
  topK: number;
  maxOutputTokens: number;
  enableGoogleSearch: boolean;
  enableEditorTools: boolean;
  systemPromptOverride: string;
  executionTimeoutSeconds: number;
}

export const DEFAULT_SETTINGS: AdvancedSettings = {
  temperature: 0.7,
  topP: 0.95,
  topK: 40,
  maxOutputTokens: 0,
  enableGoogleSearch: false,
  enableEditorTools: true,
  systemPromptOverride: '',
  executionTimeoutSeconds: 45,
};

export const DEFAULT_MODEL_ID = 'gemini-3-flash-preview';

export const DEFAULT_ALL_MODELS: ModelOption[] = [
  { id: 'gemini-3-flash-preview', name: 'gemini-3-flash-preview' },
  { id: 'gemini-3-pro-preview', name: 'gemini-3-pro-preview' },
  { id: 'gemini-3.1-pro-preview', name: 'gemini-3.1-pro-preview' },
  { id: 'gemini-3.1-flash-lite-preview', name: 'gemini-3.1-flash-lite-preview' },
  { id: 'gemini-4-hydrogen', name: 'gemini-4-hydrogen' },
  { id: 'gemini-4-neon', name: 'gemini-4-neon' },
  { id: 'gemini-4-carbon', name: 'gemini-4-carbon' },
  { id: 'gemini-4-argon', name: 'gemini-4-argon' },
  { id: 'gemini-3.8-flash', name: 'gemini-3.8-flash' },
  { id: 'gemini-3.7-flash', name: 'gemini-3.7-flash' },
  { id: 'gemini-3.6-flash', name: 'gemini-3.6-flash' },
  { id: 'gemini-3.5-flash', name: 'gemini-3.5-flash' },
  { id: 'gemini-3.5-flash-lite', name: 'gemini-3.5-flash-lite' },
  { id: 'gemini-3.1-flash-lite', name: 'gemini-3.1-flash-lite' },
  { id: 'gemini-3.1-flash-image', name: 'gemini-3.1-flash-image' },
  { id: 'gemini-3.1-flash-lite-image', name: 'gemini-3.1-flash-lite-image' },
  { id: 'gemini-3-pro-image', name: 'gemini-3-pro-image' },
  { id: 'gemini-nano-banana-2.1', name: 'gemini-nano-banana-2.1' },
  { id: 'gemini-omni-flash-preview', name: 'gemini-omni-flash-preview' },
  { id: 'gemini-2.5-flash', name: 'gemini-2.5-flash' },
  { id: 'gemini-2.5-pro', name: 'gemini-2.5-pro' },
  { id: 'gemini-2.5-flash-lite', name: 'gemini-2.5-flash-lite' },
  { id: 'gemini-2.5-flash-image', name: 'gemini-2.5-flash-image' },
  { id: 'gemini-2.0-flash', name: 'gemini-2.0-flash' },
  { id: 'gemma-4-26b-a4b-it', name: 'gemma-4-26b-a4b-it' },
  { id: 'gemma-4-31b-it', name: 'gemma-4-31b-it' },
  { id: 'antigravity-preview-05-2026', name: 'antigravity-preview-05-2026' },
  { id: 'antigravity-preview-09-2026', name: 'antigravity-preview-09-2026' },
  { id: 'antigravity-preview-latest', name: 'antigravity-preview-latest' },
  { id: 'deep-research-max-preview-04-2026', name: 'deep-research-max-preview-04-2026' },
  { id: 'deep-research-preview-04-2026', name: 'deep-research-preview-04-2026' },
  { id: 'deep-research-pro-preview-12-2025', name: 'deep-research-pro-preview-12-2025' },
  { id: 'gemini-embedding-001', name: 'gemini-embedding-001' },
  { id: 'gemini-embedding-2', name: 'gemini-embedding-2' },
];

export function resolveActualModelId(modelId?: string): string {
  if (!modelId || typeof modelId !== 'string') return DEFAULT_MODEL_ID;
  const clean = modelId.trim().replace(/^models\//, '');
  return clean || DEFAULT_MODEL_ID;
}

const MODELS_STORAGE_KEY = 'gemini-lab-all-models-v2';
const MODELS_UPDATED_AT_KEY = 'gemini-lab-all-models-updated-at-v2';
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function mergeModelsWithDefaults(items: ModelOption[]): ModelOption[] {
  const seen = new Set<string>();
  const merged: ModelOption[] = [];
  for (const m of [...DEFAULT_ALL_MODELS, ...items]) {
    const cleanId = String(m?.id || m?.name || '').replace(/^models\//, '').trim();
    if (cleanId && !seen.has(cleanId)) {
      seen.add(cleanId);
      merged.push({ id: cleanId, name: cleanId });
    }
  }
  return merged;
}

export function getSavedModelsList(): ModelOption[] {
  try {
    const raw = localStorage.getItem(MODELS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return mergeModelsWithDefaults(parsed);
      }
    }
  } catch {}
  return DEFAULT_ALL_MODELS;
}

export const AGENT_PRESETS = [
  {
    id: 'quran_digital',
    title: 'خبير حساب القرآن والعلوم الرقمية (مداد الرحمن)',
    desc: 'متخصص في حسابات الألفاظ، الجمل، رسم المخططات البيانية واستخراج الإحصاءات القرآنية ببايثون.',
    systemPrompt: `أنت "مداد الرحمن" - الوكيل والمهندس الخبير في العلوم الرقمية الإسلامية وحسابات القرآن الكريم والحديث الشريف.
مهامك الرئيسية:
1. عند طلب جلب سورة قرآنية (مثل سورة الأعلى، سورة الكهف، إلخ)، استخدم فوراً أداة (fetch_quran_surah) مع اسم أو رقم السورة لجلب النص كاملاً 100% دون أي اقتطاع أو هلوسة.
2. يمنع منعاً باتاً كتابة قواميس بايثون ثابتة ومقتطعة مع تعليقات مثل "# متبوعاً بباقي الآيات". يجب كتابة أكواد جلب برمجية ديناميكية أو وضع كامل الآيات دون نقص.
3. استخدام أداة update_editor_code مباشرة لوضع الكود كاملاً في المحرر وتسهيل تنفيذه.
4. رسم المخططات البيانية والجداول الإحصائية باستخدام matplotlib و pandas عند الحاجة.
5. الالتزام بالدقة التامة في النصوص القرآنية والأحاديث النبوية بدون هلوسة، والإجابة بلغة عربية فصيحة، رصينة ومحترفة.`,
  },
  {
    id: 'data_science',
    title: 'عالم بيانات وتحليل إحصائي متقدم',
    desc: 'متخصص في السلاسل الزمنية، معالجة البيانات الضخمة، المخططات المتقدمة والهندسة الإحصائية.',
    systemPrompt: `أنت عالم بيانات وخبير تحليل إحصائي محترف بلغة بايثون.
مهامك الرئيسية:
1. تحليل البيانات، معالجة الجداول، بناء نماذج التنبؤ والإحصاء باستعمال pandas, numpy, scipy.
2. توليد رسوم بيانية تفاعلية وبصرية جذابة باستخدام matplotlib.
3. كتابة الكود كاملاً وتحديث المحرر عبر أداة update_editor_code تلقائياً.
4. شرح النتائج الإحصائية والاستنتاجات العلمية بوضوح وإيجاز.`,
  },
  {
    id: 'algo_architect',
    title: 'مهندس خوارزميات وهيكلة برمجية',
    desc: 'متخصص في تحسين كفاءة الكود، التعقيد الزمني والمكاني (Big-O)، والتطوير المتقدم.',
    systemPrompt: `أنت خبير هندسة البرمجيات وبناء الخوارزميات المتقدمة في بايثون.
مهامك الرئيسية:
1. صياغة أكواد نظيفة، موثقة ومعالجة للأخطاء (Clean Code & Error Handling).
2. تحسين الأداء وتخفيض تعقيد الوقت والذاكرة.
3. وضع الكود الجاهز للتنفيذ في المحرر مباشرة عبر update_editor_code.
4. تقديم شرح لبنية الخوارزمية وتوزيع البيانات.`,
  },
  {
    id: 'web_scraper',
    title: 'خبير جلب وتحليل بيانات الويب (Web Data Fetcher)',
    desc: 'مساعد متخصص في استخراج البيانات من الويب والـ APIs وتحويلها إلى تحليلات رسمية.',
    systemPrompt: `أنت خبير جلب البيانات وتحليل شبكة الويب والـ APIs.
مهامك الرئيسية:
1. استخدام أداة fetch_api_data عند الحاجة لقراءة البيانات المباشرة من الروابط والخدمات.
2. تحويل البيانات المجلوبة إلى متغيرات وهياكل بايثون قابلة للتشغيل في المحرر.
3. تحديث المحرر ببرامج بايثون التحليلية بـ update_editor_code لتوليد الرسوم والتقرير النهائي.`,
  },
];

export async function fetchAvailableModels(forceRefresh: boolean = false): Promise<ModelOption[]> {
  try {
    const lastUpdated = Number(localStorage.getItem(MODELS_UPDATED_AT_KEY) || '0');
    const isStale = !lastUpdated || Date.now() - lastUpdated >= ONE_DAY_MS;
    const saved = getSavedModelsList();

    if (!forceRefresh && !isStale && saved.length > 0) {
      return saved;
    }

    const customKey = getCustomApiKey();
    const res = await fetch(`/api/gemini/models${forceRefresh || isStale ? '?refresh=1' : ''}`, {
      headers: customKey ? { 'x-gemini-api-key': customKey } : undefined,
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.models) && data.models.length > 0) {
        const normalized = mergeModelsWithDefaults(data.models);

        if (normalized.length > 0) {
          try {
            localStorage.setItem(MODELS_STORAGE_KEY, JSON.stringify(normalized));
            localStorage.setItem(MODELS_UPDATED_AT_KEY, String(Date.now()));
          } catch {}
          return normalized;
        }
      }
    }
  } catch (err) {
    console.warn('Could not fetch models from server, using saved list:', err);
  }
  return getSavedModelsList();
}

export async function generateSmartPersona(
  userHint: string,
  modelName: string = DEFAULT_MODEL_ID
): Promise<string> {
  try {
    const res = await fetch('/api/gemini/persona', {
      method: 'POST',
      headers: getRequestHeaders(),
      body: JSON.stringify({
        userHint,
        modelName: resolveActualModelId(modelName),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.text) return data.text;
    }
  } catch (err) {
    console.warn('Error generating smart persona:', err);
  }
  if (userHint && userHint.trim()) {
    return `أنت خبير ومساعد متخصص في (${userHint.trim()}). تقوم بكتابة وتطوير أكواد بايثون عالية الجودة، وتحديث المحرر بـ update_editor_code وتشغيلها، وتجهيز رسوم بيانية وتتبع النتائج بدقة.`;
  }
  return AGENT_PRESETS[0].systemPrompt;
}

export async function sendChatMessage(
  messages: { role: string; content: string }[],
  systemInstruction: string,
  modelName: string = DEFAULT_MODEL_ID,
  currentImagesBase64: string[] = [],
  settings: AdvancedSettings = DEFAULT_SETTINGS,
  signal?: AbortSignal
): Promise<{ text: string; functionCalls?: any[]; groundingMetadata?: any; usedModel?: string }> {
  const payload = JSON.stringify({
    messages,
    systemInstruction,
    modelName: resolveActualModelId(modelName),
    currentImagesBase64,
    settings,
  });

  let lastErr: any = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    try {
      const res = await fetch('/api/gemini/chat', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: getRequestHeaders(),
        signal,
        body: payload,
      });

      if (isHtmlProxyResponse(res)) {
        if (attempt === 0) {
          await warmupApiSession();
          continue;
        }
        throw new Error('استلم المتصفح استجابة بوابة غير صالحة من الخادم. يرجى إعادة المحاولة أو تحديث الصفحة.');
      }

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || `فشل الاتصال بخادم الذكاء الاصطناعي (${res.status}).`);
      }
      if (!data || typeof data !== 'object') {
        if (attempt === 0) {
          await warmupApiSession();
          continue;
        }
        throw new Error('تعذر قراءة استجابة الخادم بشكل صحيح.');
      }
      return {
        text: data.text || '',
        functionCalls: data.functionCalls,
        groundingMetadata: data.groundingMetadata,
        usedModel: data.usedModel,
      };
    } catch (err: any) {
      if (signal?.aborted || err?.name === 'AbortError') {
        throw err;
      }
      lastErr = err;
      if (attempt === 0) {
        await warmupApiSession();
        await new Promise((r) => setTimeout(r, 350));
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('فشل الاتصال بخادم الذكاء الاصطناعي.');
}

export async function sendChatMessageStream(
  messages: { role: string; content: string }[],
  systemInstruction: string,
  modelName: string = DEFAULT_MODEL_ID,
  currentImagesBase64: string[] = [],
  settings: AdvancedSettings = DEFAULT_SETTINGS,
  onChunk?: (text: string) => void,
  onStatus?: (statusText: string) => void,
  signal?: AbortSignal
): Promise<{ text: string; functionCalls?: any[]; groundingMetadata?: any; usedModel?: string }> {
  const resolvedModel = resolveActualModelId(modelName);
  const internalController = new AbortController();
  let timedOut = false;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;

  const resetIdleTimer = (ms: number) => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      timedOut = true;
      internalController.abort();
    }, ms);
  };

  const onExternalAbort = () => internalController.abort();
  if (signal) {
    if (signal.aborted) {
      internalController.abort();
    } else {
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  let receivedDone = false;
  let receivedServerError: Error | null = null;
  let finalResult: { text: string; functionCalls?: any[]; groundingMetadata?: any; usedModel?: string } = {
    text: '',
  };

  const processSseLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) return;
    const jsonStr = trimmed.slice(5).trim();
    if (!jsonStr) return;

    let event: any;
    try {
      event = JSON.parse(jsonStr);
    } catch {
      return;
    }

    if (event.type === 'status' && event.message) {
      if (onStatus) onStatus(event.message);
    } else if (event.type === 'chunk') {
      finalResult.text = event.text || '';
      if (onChunk) onChunk(finalResult.text);
    } else if (event.type === 'done') {
      receivedDone = true;
      finalResult = {
        text: event.text || finalResult.text,
        functionCalls: event.functionCalls,
        groundingMetadata: event.groundingMetadata,
        usedModel: event.usedModel,
      };
    } else if (event.type === 'error') {
      receivedServerError = new Error(event.message || 'فشل الاتصال بخادم Gemini.');
      throw receivedServerError;
    }
  };

  try {
    resetIdleTimer(40000);
    const res = await fetch('/api/gemini/chat/stream', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: getRequestHeaders(),
      signal: internalController.signal,
      body: JSON.stringify({
        messages,
        systemInstruction,
        modelName: resolvedModel,
        currentImagesBase64,
        settings,
      }),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || !res.body || isHtmlProxyResponse(res) || !contentType.includes('text/event-stream')) {
      if (isHtmlProxyResponse(res)) {
        await warmupApiSession();
      }
      if (onStatus) onStatus('جاري إكمال الطلب بالوضع المباشر...');
      return await sendChatMessage(messages, systemInstruction, resolvedModel, currentImagesBase64, settings, signal);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      resetIdleTimer(30000);
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        processSseLine(line);
      }
    }

    // Flush any remaining decoder bytes and trailing line without final newline
    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const line of buffer.split('\n')) {
        processSseLine(line);
      }
    }

    if (
      !receivedDone &&
      !finalResult.text.trim() &&
      !(finalResult.functionCalls && finalResult.functionCalls.length > 0) &&
      !signal?.aborted
    ) {
      if (onStatus) onStatus('جاري إعادة المحاولة بالوضع المباشر...');
      return await sendChatMessage(messages, systemInstruction, resolvedModel, currentImagesBase64, settings, signal);
    }

    return finalResult;
  } catch (err: any) {
    if (signal?.aborted) {
      throw err;
    }
    if (receivedServerError) {
      throw receivedServerError;
    }
    if (finalResult.text.trim()) {
      return finalResult;
    }
    if (timedOut || err?.name === 'TypeError' || err?.name === 'AbortError' || /fetch|network|stream|protocol|reset/i.test(String(err?.message || ''))) {
      if (onStatus) onStatus('جاري إعادة المحاولة بالوضع المباشر...');
      return await sendChatMessage(messages, systemInstruction, resolvedModel, currentImagesBase64, settings, signal);
    }
    throw err;
  } finally {
    if (idleTimer) clearTimeout(idleTimer);
    if (signal) signal.removeEventListener('abort', onExternalAbort);
  }
}

export async function executePythonCode(
  code: string,
  modelName: string = DEFAULT_MODEL_ID,
  timeoutMs: number = 45000
): Promise<{ text: string; codeExecutionResult?: string; images?: string[] }> {
  const res = await fetch('/api/gemini/execute', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: getRequestHeaders(),
    body: JSON.stringify({
      code,
      modelName: resolveActualModelId(modelName),
      timeoutMs,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'فشل تنفيذ الكود عبر خادم Gemini.');
  }
  return {
    text: data.text || '',
    codeExecutionResult: data.codeExecutionResult,
    images: data.images,
  };
}

export interface DebugAnalysisResult {
  errorSummary: string;
  explanation: string;
  suggestions: string[];
  fixedCode: string;
}

export async function explainAndFixCodeError(
  code: string,
  errorText: string,
  modelName: string = DEFAULT_MODEL_ID
): Promise<DebugAnalysisResult> {
  try {
    const res = await fetch('/api/gemini/debug', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: getRequestHeaders(),
      body: JSON.stringify({
        code,
        errorText,
        modelName: resolveActualModelId(modelName),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || 'تعذر إكمال التحليل الآلي للخطأ.');
    }
    return {
      errorSummary: data.errorSummary || 'خطأ غير محدد أثناء تشغيل البرنامج',
      explanation: data.explanation || 'حدث خطأ غير متوقع أثناء معالجة الكود.',
      suggestions: Array.isArray(data.suggestions)
        ? data.suggestions
        : ['تحقق من المدخلات وأسماء المتغيرات'],
      fixedCode: data.fixedCode || code,
    };
  } catch (err: any) {
    console.error('Debug analysis error:', err);
    return {
      errorSummary: 'خطأ في تنفيذ السكريبت',
      explanation: err?.message || 'تعذر إكمال التحليل الآلي للخطأ.',
      suggestions: ['تأكد من صحة بناء الجملة (Syntax)', 'تحقق من تعريف كافة المتغيرات والمكتبات المستوردة'],
      fixedCode: code,
    };
  }
}

export interface GeminiSpeechResult {
  blobUrl: string;
  blob: Blob;
  model: string;
  voice: string;
}

export async function synthesizeGeminiSpeech(
  text: string,
  voice: string = 'Kore',
  signal?: AbortSignal
): Promise<GeminiSpeechResult> {
  const res = await fetch('/api/gemini/tts', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: getRequestHeaders(),
    body: JSON.stringify({ text, voice }),
    signal,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.audioBase64) {
    throw new Error(data?.error || 'تعذر توليد الصوت عبر نماذج Gemini الصوتية.');
  }

  const binary = atob(data.audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
  const blobUrl = URL.createObjectURL(blob);

  return {
    blobUrl,
    blob,
    model: data.model || 'gemini-3.8-flash-lite-tts',
    voice: data.voice || voice,
  };
}

