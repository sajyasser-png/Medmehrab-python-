import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Content, Type } from '@google/genai';
import {
  fetchSurahFromApi,
  fetchAyahFromApi,
  fetchHadithFromApi,
  fetchQuranAudioFromApi,
  searchQuranFromApi,
  fetchTafsirFromApi,
  computeAbjadAndArabicStats,
  fetchPrayerTimesAndHijriFromApi,
} from './src/services/quranApiService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_MODEL = 'gemini-3-flash-preview';
const FALLBACK_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-3-flash-preview', 'gemini-4-hydrogen'];
const MODELS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const modelCooldowns = new Map<string, number>();

function getKeyScope(customKey?: string): string {
  const clean = (customKey || '').trim();
  return clean ? `custom:${clean.slice(-8)}` : 'env';
}

function isModelCoolingDown(modelId: string, keyScope: string = 'env'): boolean {
  const mapKey = `${keyScope}:${modelId}`;
  const until = modelCooldowns.get(mapKey);
  if (!until) return false;
  if (Date.now() >= until) {
    modelCooldowns.delete(mapKey);
    return false;
  }
  return true;
}

function recordModelFailure(modelId: string, err: any, keyScope: string = 'env'): void {
  const mapKey = `${keyScope}:${modelId}`;
  const raw = typeof err === 'string' ? err : err?.message || '';
  const lower = raw.toLowerCase();
  if (raw.includes('404') || raw.includes('NOT_FOUND')) {
    modelCooldowns.set(mapKey, Date.now() + 30 * 60 * 1000);
  } else if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED') || lower.includes('quota')) {
    modelCooldowns.set(mapKey, Date.now() + 3 * 60 * 1000);
  } else if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('UPSTREAM_TIMEOUT') || lower.includes('timeout')) {
    modelCooldowns.set(mapKey, Date.now() + 30 * 1000);
  }
}

const INITIAL_FALLBACK_MODEL_IDS: string[] = [
  'gemini-3-flash-preview',
  'gemini-3-pro-preview',
  'gemini-3.1-pro-preview',
  'gemini-3.1-flash-lite-preview',
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
  'gemini-3.8-flash',
  'gemini-3.7-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-image',
  'gemini-3.1-flash-lite-image',
  'gemini-3-pro-image',
  'gemini-nano-banana-2.1',
  'gemini-omni-flash-preview',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash-image',
  'gemini-2.0-flash',
  'gemma-4-26b-a4b-it',
  'gemma-4-31b-it',
  'antigravity-preview-05-2026',
  'antigravity-preview-09-2026',
  'antigravity-preview-latest',
  'deep-research-max-preview-04-2026',
  'deep-research-preview-04-2026',
  'deep-research-pro-preview-12-2025',
  'gemini-embedding-001',
  'gemini-embedding-2',
];

let cachedModels: { id: string; name: string }[] | null = null;
let lastModelsFetchAt = 0;

function resolveModelId(modelId?: string): string {
  if (!modelId || typeof modelId !== 'string') return DEFAULT_MODEL;
  const clean = modelId.trim().replace(/^models\//, '');
  return clean || DEFAULT_MODEL;
}

function getModelSequence(preferredModel?: string, keyScope: string = 'env'): string[] {
  const primary = resolveModelId(preferredModel);
  const rawSeq = [primary];
  for (const fb of FALLBACK_MODELS) {
    if (!rawSeq.includes(fb)) rawSeq.push(fb);
  }
  const healthy = rawSeq.filter((id) => !isModelCoolingDown(id, keyScope));
  const cooled = rawSeq.filter((id) => isModelCoolingDown(id, keyScope));
  return [...healthy, ...cooled];
}

function getAiClient(customKey?: string): GoogleGenAI {
  const apiKey = ((customKey && customKey.trim()) || process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('لم يتم العثور على مفتاح GEMINI_API_KEY. يرجى إدخال مفتاحك المخصص من زر المفتاح (🔑) في شريط الأدوات أو التحقق من إعدادات البيئة.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Dedicated v1beta audio client for Gemini TTS models (SDK 3.x defaults to v1).
const GEMINI_TTS_MODELS: { id: string; api: 'interactions' | 'generateContent' }[] = [
  { id: 'gemini-3.8-flash-lite-tts', api: 'interactions' },
  { id: 'gemini-3.8-flash-tts', api: 'interactions' },
  { id: 'gemini-3.1-flash-tts-preview', api: 'generateContent' },
  { id: 'gemini-2.5-flash-preview-tts', api: 'generateContent' },
  { id: 'gemini-2.5-pro-preview-tts', api: 'generateContent' },
];

const defaultEnvKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
const audioAi = defaultEnvKey
  ? new GoogleGenAI({
      apiKey: defaultEnvKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

function getAudioAiClient(customKey?: string): GoogleGenAI {
  const cleanCustom = (customKey || '').trim();
  if (!cleanCustom && audioAi) return audioAi;
  const apiKey = (cleanCustom || process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('لم يتم العثور على مفتاح GEMINI_API_KEY. يرجى إدخال مفتاحك المخصص من زر المفتاح (🔑) أو التحقق من Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getTtsModelSequence(keyScope: string = 'env') {
  const healthy = GEMINI_TTS_MODELS.filter((m) => !isModelCoolingDown(m.id, keyScope));
  const cooled = GEMINI_TTS_MODELS.filter((m) => isModelCoolingDown(m.id, keyScope));
  return [...healthy, ...cooled];
}

function parseSampleRateFromMime(mimeType?: string): number {
  const match = mimeType?.match(/rate\s*=\s*(\d+)/i);
  const parsed = match ? Number(match[1]) : 24000;
  return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 96000 ? parsed : 24000;
}

function wrapPcmAsWav(pcm: Buffer, sampleRate = 24000, channels = 1, bitsPerSample = 16): Buffer {
  // If buffer already contains a RIFF/WAV header, return as-is.
  if (pcm.length >= 12 && pcm.subarray(0, 4).toString('ascii') === 'RIFF' && pcm.subarray(8, 12).toString('ascii') === 'WAVE') {
    return pcm;
  }
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM audio format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function cleanTextForArabicSpeech(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/```[\s\S]*?```/g, ' مقطع برمجي. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/https?:\/\/\S+/g, ' رابط ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#*_~>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= 3200) return cleaned;
  const slice = cleaned.slice(0, 3200);
  const lastStop = Math.max(slice.lastIndexOf('۔'), slice.lastIndexOf('.'), slice.lastIndexOf('،'), slice.lastIndexOf(' '));
  return lastStop > 2400 ? slice.slice(0, lastStop) : slice;
}

function formatFriendlyGeminiError(err: any): { status: number; message: string } {
  const raw = typeof err === 'string' ? err : err?.message || JSON.stringify(err);
  const status = Number(err?.status || err?.code) || 500;

  if (raw.includes('GEMINI_API_KEY') || raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || status === 401 || status === 403) {
    return {
      status: 403,
      message: 'مفتاح Gemini API غير صالح أو غير مفعّل. يرجى التحقق من المفتاح في لوحة Settings > Secrets.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED') || raw.toLowerCase().includes('quota')) {
    return {
      status: 429,
      message: 'تم تجاوز حد الحصة المؤقتة (429 RESOURCE_EXHAUSTED). يرجى المحاولة بعد قليل أو استخدام مفتاح مدفوع في Settings > Secrets.',
    };
  }
  if (raw.includes('404') || raw.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: 'النموذج المطلوب غير متاح. يرجى اختيار Gemini 4 Hydrogen أو Gemini 3.1 Flash Lite.',
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || status === 503) {
    return {
      status: 503,
      message: 'النموذج يشهد ضغطاً مؤقتاً حالياً (503 UNAVAILABLE). يرجى إعادة المحاولة بعد لحظات.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: raw || 'فشل الاتصال بخادم Gemini.',
  };
}

function shouldRetryWithFallback(err: any): boolean {
  const raw = typeof err === 'string' ? err : err?.message || '';
  const lower = raw.toLowerCase();
  return (
    raw.includes('429') ||
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('404') ||
    raw.includes('NOT_FOUND') ||
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('504') ||
    raw.includes('DEADLINE_EXCEEDED') ||
    raw.includes('PROXY_GENERATION_DISABLED') ||
    raw.includes('UPSTREAM_TIMEOUT') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('etimedout') ||
    lower.includes('econnreset') ||
    lower.includes('fetch failed')
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`UPSTREAM_TIMEOUT: ${label} exceeded ${ms}ms`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function nextChunkWithTimeout<T>(
  iterator: AsyncIterator<T>,
  ms: number,
  label: string
): Promise<IteratorResult<T>> {
  return withTimeout(iterator.next(), ms, label);
}

const FETCH_TOOLS = new Set([
  'fetch_quran_audio',
  'fetch_quran_surah',
  'fetch_quran_ayah',
  'search_quran_word',
  'fetch_quran_tafsir',
  'quran_numerology_abjad',
  'fetch_hadith_data',
  'fetch_prayer_times_hijri',
  'fetch_api_data',
]);

async function executeServerSideToolCall(toolCall: any): Promise<string> {
  const name = toolCall?.name;
  const args = toolCall?.args || {};

  if (name === 'fetch_quran_audio') {
    const surahId = args.surahIdentifier || args.surahNumber || args.surahName || args.surah || 1;
    const reciter = args.reciter || args.edition || 'ar.alafasy';
    const ayahNum = args.ayahNumber;
    try {
      const data = await fetchQuranAudioFromApi(surahId, reciter, ayahNum);
      return JSON.stringify(data);
    } catch (e: any) {
      return 'Error fetching Quran audio: ' + e.message;
    }
  }

  if (name === 'fetch_quran_surah') {
    const surahId = args.surahIdentifier || args.surahNumber || args.surahName || args.surah || 1;
    const edition = args.edition || 'ar.uthmani';
    try {
      const data = await fetchSurahFromApi(surahId, edition);
      return JSON.stringify(data);
    } catch (e: any) {
      return 'Error fetching Surah: ' + e.message;
    }
  }

  if (name === 'fetch_quran_ayah') {
    const surahNum = args.surahNumber || 1;
    const ayahNum = args.ayahNumber || 1;
    const edition = args.edition || 'ar.uthmani';
    try {
      const data = await fetchAyahFromApi(surahNum, ayahNum, edition);
      return JSON.stringify(data);
    } catch (e: any) {
      return 'Error fetching Ayah: ' + e.message;
    }
  }

  if (name === 'search_quran_word') {
    const keyword = args.keyword || args.query || args.word || '';
    const surahScope = args.surahIdentifier || args.surahScope;
    try {
      const data = await searchQuranFromApi(keyword, surahScope);
      return JSON.stringify(data);
    } catch (e: any) {
      return 'Error searching Quran: ' + e.message;
    }
  }

  if (name === 'fetch_quran_tafsir') {
    const surahId = args.surahIdentifier || args.surahNumber || 1;
    const ayahNum = Number(args.ayahNumber) || 1;
    const endAyah = args.endAyah ? Number(args.endAyah) : undefined;
    const edition = args.edition || 'ar.muyassar';
    try {
      const data = await fetchTafsirFromApi(surahId, ayahNum, edition, endAyah);
      return JSON.stringify(data);
    } catch (e: any) {
      return 'Error fetching Tafsir: ' + e.message;
    }
  }

  if (name === 'quran_numerology_abjad') {
    const text = args.text || '';
    const system = args.system === 'maghribi' ? 'maghribi' : 'mashriqi';
    try {
      const data = computeAbjadAndArabicStats(text, system);
      return JSON.stringify(data);
    } catch (e: any) {
      return 'Error computing Abjad numerology: ' + e.message;
    }
  }

  if (name === 'fetch_hadith_data') {
    const book = args.book || 'bukhari';
    const number = Number(args.number) || 1;
    try {
      const data = await fetchHadithFromApi(book, number);
      return JSON.stringify(data);
    } catch (e: any) {
      return 'Error fetching Hadith: ' + e.message;
    }
  }

  if (name === 'fetch_prayer_times_hijri') {
    const city = args.city || 'Makkah';
    const country = args.country || 'Saudi Arabia';
    const method = Number(args.method) || 4;
    try {
      const data = await fetchPrayerTimesAndHijriFromApi(city, country, method);
      return JSON.stringify(data);
    } catch (e: any) {
      return 'Error fetching prayer times: ' + e.message;
    }
  }

  if (name === 'fetch_api_data') {
    const url = args.url;
    if (!url || typeof url !== 'string') return 'Error: no URL provided';
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (!res.ok) throw new Error('Status ' + res.status);
      const text = await res.text();
      return text.length > 180000 ? text.slice(0, 180000) + '\n...[truncated]' : text;
    } catch (e: any) {
      return 'Error fetching URL: ' + e.message;
    }
  }

  return 'Unknown tool';
}

function buildFunctionDeclarations() {
  return [
    {
      name: 'update_editor_code',
      description: 'Updates the source code or text inside the active workspace editor file.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          code: {
            type: Type.STRING,
            description: 'The complete new source code or text to place in the active editor',
          },
        },
        required: ['code'],
      },
    },
    {
      name: 'create_project_file',
      description: 'Creates a new Python script or Arabic manuscript file in the workspace library and optionally switches to it.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          fileName: {
            type: Type.STRING,
            description: "File name with extension e.g. 'abjad_analysis.py' or 'surah_kahf_notes.txt'",
          },
          content: {
            type: Type.STRING,
            description: 'Complete content of the new file',
          },
          activate: {
            type: Type.BOOLEAN,
            description: 'Whether to open and activate the created file immediately (default true)',
          },
        },
        required: ['fileName', 'content'],
      },
    },
    {
      name: 'run_editor_code',
      description: 'Runs the current python code in the IDE and evaluates the results and plots.',
    },
    {
      name: 'open_quran_player',
      description: 'Opens the interactive Quran Audio Recitation Player inside the chat response for a given Surah.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          surahIdentifier: {
            type: Type.STRING,
            description: "Surah number (1-114) or Surah name e.g. 'الكهف', '18'",
          },
        },
        required: ['surahIdentifier'],
      },
    },
    {
      name: 'set_focus_mode',
      description: 'Toggles contemplative reading/writing focus mode (بيئة التدبر الهادئة) in the UI.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          focused: {
            type: Type.BOOLEAN,
            description: 'true to enter calm contemplative chat focus mode, false to return to full workspace layout',
          },
        },
        required: ['focused'],
      },
    },
    {
      name: 'fetch_quran_audio',
      description:
        'Fetches recitation audio streams, reciter info, and ayah audio URLs for any Surah or Ayah in the Quran with support for all major reciters (Alafasy, Abdul Basit, Minshawi, Husary, Sudais, Shuraym, Maher, Warsh, etc.).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          surahIdentifier: {
            type: Type.STRING,
            description: "Surah number (1-114) or Surah name (e.g. '2', 'البقرة', 'يوسف', 'الكهف')",
          },
          reciter: {
            type: Type.STRING,
            description:
              'Reciter ID e.g. ar.alafasy, ar.abdulbasitmurattal, ar.minshawi, ar.husary, ar.saoodshuraym, ar.sudais, ar.mahermuaiqly, ar.ghamadi',
          },
          ayahNumber: {
            type: Type.NUMBER,
            description: 'Optional Ayah number for specific verse audio',
          },
        },
        required: ['surahIdentifier'],
      },
    },
    {
      name: 'fetch_quran_surah',
      description:
        "Fetches complete text and metadata of a Quran Surah (1 to 114, or by Surah name e.g. 'الأعلى', 'سورة الكهف', '87') directly via API 100% complete without truncation.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          surahIdentifier: {
            type: Type.STRING,
            description: "Surah number (1-114) or Surah name in Arabic/English (e.g. '87', 'الأعلى', '18', 'الكهف')",
          },
          edition: {
            type: Type.STRING,
            description: 'Edition/Riwayah identifier (e.g. ar.uthmani, ar.warsh, ar.alafasy)',
          },
        },
        required: ['surahIdentifier'],
      },
    },
    {
      name: 'fetch_quran_ayah',
      description: 'Fetches specific Quran Ayah text directly via API.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          surahNumber: { type: Type.NUMBER },
          ayahNumber: { type: Type.NUMBER },
          edition: { type: Type.STRING },
        },
        required: ['surahNumber', 'ayahNumber'],
      },
    },
    {
      name: 'search_quran_word',
      description:
        'Searches for any Arabic word, root, or phrase across the entire Quran or inside a specific Surah, returning exact matching verses and occurrence counts.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          keyword: { type: Type.STRING, description: "Arabic word or phrase to search e.g. 'الرحمن', 'التقوى', 'تدبر'" },
          surahIdentifier: { type: Type.STRING, description: 'Optional Surah name or number to scope search' },
        },
        required: ['keyword'],
      },
    },
    {
      name: 'fetch_quran_tafsir',
      description:
        'Fetches authentic Quran Tafsir (ar.muyassar for Al-Muyassar, ar.jalalayn for Al-Jalalayn, en.sahih for English translation) for an Ayah or Ayah range alongside the Uthmani verse text.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          surahIdentifier: { type: Type.STRING, description: "Surah number or name e.g. 'الكهف', '18'" },
          ayahNumber: { type: Type.NUMBER, description: 'Starting Ayah number' },
          endAyah: { type: Type.NUMBER, description: 'Optional ending Ayah number (up to 20 ayahs per call)' },
          edition: { type: Type.STRING, description: "Tafsir edition: 'ar.muyassar' (default), 'ar.jalalayn', or 'en.sahih'" },
        },
        required: ['surahIdentifier', 'ayahNumber'],
      },
    },
    {
      name: 'quran_numerology_abjad',
      description:
        'Calculates exact deterministic Arabic Abjad numerology (حساب الجُمل المشرقي أو المغربي), letter counts, dotted vs undotted letters, Noorani letter counts, and per-word values with 100% mathematical precision.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING, description: 'Arabic text, verse, or phrase to compute exact Abjad value and letter statistics' },
          system: { type: Type.STRING, description: "'mashriqi' (default) or 'maghribi'" },
        },
        required: ['text'],
      },
    },
    {
      name: 'fetch_hadith_data',
      description:
        'Fetches Hadith text from authentic books (bukhari, muslim, abudawud, tirmidhi, nasai, ibnmajah, malik, nawawi, qudsi) directly via API.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          book: { type: Type.STRING, description: 'Book identifier e.g. bukhari, muslim, abudawud, tirmidhi, nasai, ibnmajah, nawawi' },
          number: { type: Type.NUMBER, description: 'Hadith number' },
        },
        required: ['book', 'number'],
      },
    },
    {
      name: 'fetch_prayer_times_hijri',
      description:
        'Fetches daily Islamic Prayer Times (Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha) and exact Hijri & Gregorian date for any city and country.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          city: { type: Type.STRING, description: "City name e.g. 'Makkah', 'Riyadh', 'Cairo', 'London'" },
          country: { type: Type.STRING, description: "Country name e.g. 'Saudi Arabia', 'Egypt', 'UK'" },
          method: { type: Type.NUMBER, description: 'Calculation method ID (4 = Umm Al-Qura default, 3 = MWL, 5 = Egypt)' },
        },
        required: ['city', 'country'],
      },
    },
    {
      name: 'fetch_api_data',
      description:
        'Fetches data (JSON/Text) from a web API or URL given the url. Use this BEFORE writing python code if you need external web data, because the Python sandbox lacks internet access.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          url: { type: Type.STRING, description: 'The complete URL to fetch' },
        },
        required: ['url'],
      },
    },
  ];
}

function buildTextBridgeToolsPreamble(systemInstruction: string): string {
  const decls = buildFunctionDeclarations()
    .map((d) => `- ${d.name}: ${d.description} | args: ${JSON.stringify((d as any).parameters?.properties ? Object.keys((d as any).parameters.properties) : [])}`)
    .join('\n');
  return `${systemInstruction}

[بروتوكول استدعاء الأدوات العام]:
لديك صلاحية كاملة لاستدعاء الأدوات التالية عند الحاجة. لاستدعاء أي أداة اكتب الوسم التالي بدقة ثم توقف عن الإكمال حتى يصلك الناتج:
<tool_call>{"name":"TOOL_NAME","args":{...}}</tool_call>
قائمة الأدوات المتاحة:
${decls}`;
}

function parseTextBridgeToolCalls(text: string): { cleanText: string; calls: any[] } {
  if (!text || !text.includes('<tool_call>')) {
    return { cleanText: text, calls: [] };
  }
  const calls: any[] = [];
  const cleanText = text.replace(/<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/gi, (_full, jsonBody) => {
    try {
      const parsed = JSON.parse(String(jsonBody).trim());
      if (parsed && typeof parsed.name === 'string') {
        calls.push({
          id: `tb_${Date.now()}_${calls.length}`,
          name: parsed.name,
          args: parsed.args && typeof parsed.args === 'object' ? parsed.args : {},
        });
      }
    } catch {}
    return '';
  }).trim();
  return { cleanText, calls };
}

function isToolOrSystemUnsupportedError(err: any): boolean {
  const raw = String(err?.message || err || '').toLowerCase();
  return (
    raw.includes('function calling') ||
    raw.includes('tool use') ||
    raw.includes('tools are not supported') ||
    raw.includes('developer instruction is not enabled') ||
    raw.includes('system instruction') ||
    (raw.includes('invalid_argument') && (raw.includes('tool') || raw.includes('declaration') || raw.includes('function')))
  );
}

function buildChatContents(
  messages: { role: string; content: string }[],
  currentImagesBase64: string[] = [],
  prependInstructionToFirstUser?: string
): Content[] {
  const mapped = (messages || [])
    .filter((msg) => msg.content && msg.content.trim().length > 0)
    .map((msg, index, arr) => {
      const parts: any[] = [{ text: msg.content }];
      if (index === arr.length - 1 && msg.role === 'user' && Array.isArray(currentImagesBase64) && currentImagesBase64.length > 0) {
        currentImagesBase64.forEach((img) => {
          try {
            const mimeType = img.split(';')[0].split(':')[1];
            const data = img.split(',')[1];
            if (mimeType && data) {
              parts.push({ inlineData: { data, mimeType } });
            }
          } catch {}
        });
      }
      return {
        role: msg.role === 'user' ? 'user' : 'model',
        parts,
      };
    });

  if (prependInstructionToFirstUser && mapped.length > 0) {
    const firstUser = mapped.find((m) => m.role === 'user') || mapped[0];
    if (firstUser?.parts?.[0]?.text) {
      firstUser.parts[0].text = `[تعليمات النظام والتوجيه]:\n${prependInstructionToFirstUser}\n\n[طلب المستخدم]:\n${firstUser.parts[0].text}`;
    }
  }
  return mapped;
}

function buildGenerationConfig(
  modelId: string,
  systemInstruction: string,
  settings: any = {},
  options: { disableSearchFallback?: boolean; toolMode?: 'native' | 'text-bridge' | 'none' } = {}
): any {
  const { disableSearchFallback = false, toolMode = 'native' } = options;
  const effectiveSystemInstruction =
    settings?.systemPromptOverride && settings.systemPromptOverride.trim()
      ? `${settings.systemPromptOverride.trim()}\n\n--- التعليمات والسياق التقني التشغيلي ---\n${systemInstruction}`
      : systemInstruction;

  const config: any = {};
  if (toolMode !== 'text-bridge') {
    config.systemInstruction = effectiveSystemInstruction;
  }

  // Do not pass deprecated sampling parameters (temperature, topP, topK) to Gemini 4 models
  if (!modelId.startsWith('gemini-4-')) {
    if (typeof settings?.temperature === 'number') config.temperature = settings.temperature;
    if (typeof settings?.topP === 'number') config.topP = settings.topP;
    if (typeof settings?.topK === 'number') config.topK = settings.topK;
  }

  // Open output mode when maxOutputTokens is 0 or omitted; apply explicit cap only if > 0
  if (typeof settings?.maxOutputTokens === 'number' && settings.maxOutputTokens > 0) {
    config.maxOutputTokens = settings.maxOutputTokens;
  }

  const useEditorTools = toolMode === 'native' && settings?.enableEditorTools !== false;
  const useGoogleSearch = toolMode === 'native' && !disableSearchFallback && settings?.enableGoogleSearch === true;

  const toolsConfig: any[] = [];
  if (useEditorTools) {
    toolsConfig.push({
      functionDeclarations: buildFunctionDeclarations(),
    });
  }
  if (useGoogleSearch) {
    toolsConfig.push({ googleSearch: {} });
  }

  if (toolsConfig.length > 0) {
    config.tools = toolsConfig;
    if (useEditorTools && useGoogleSearch) {
      config.toolConfig = { includeServerSideToolInvocations: true };
    }
  }

  return config;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(cors());
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/gemini/models', async (req, res) => {
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const customKey = req.header('x-gemini-api-key');
    const now = Date.now();

    if (!forceRefresh && !customKey && cachedModels && now - lastModelsFetchAt < MODELS_CACHE_TTL_MS) {
      return res.json({ models: cachedModels, updatedAt: lastModelsFetchAt, fromCache: true });
    }

    const uniqueIds = new Set<string>();
    try {
      const ai = getAiClient(customKey);
      const response = await ai.models.list();

      const modelsList: any[] = [];
      if (Array.isArray(response)) {
        modelsList.push(...response);
      } else if (response && typeof (response as any)[Symbol.asyncIterator] === 'function') {
        for await (const m of response as any) {
          modelsList.push(m);
        }
      } else if ((response as any)?.models && Array.isArray((response as any).models)) {
        modelsList.push(...(response as any).models);
      }

      for (const m of modelsList) {
        const cleanId = String(m?.name || m?.id || '').replace(/^models\//, '').trim();
        if (cleanId) {
          uniqueIds.add(cleanId);
        }
      }
    } catch (err) {
      console.warn('Could not fetch live models list from API, falling back to saved list:', err);
    }

    // Merge baseline official models + live API models so preview and newly added models are all present
    for (const id of INITIAL_FALLBACK_MODEL_IDS) {
      uniqueIds.add(id);
    }

    const orderedIds = [
      ...INITIAL_FALLBACK_MODEL_IDS.filter((id) => uniqueIds.has(id)),
      ...Array.from(uniqueIds).filter((id) => !INITIAL_FALLBACK_MODEL_IDS.includes(id)),
    ];
    const models = orderedIds.map((id) => ({ id, name: id }));
    if (!customKey && models.length > 0) {
      cachedModels = models;
      lastModelsFetchAt = now;
    }

    return res.json({ models, updatedAt: now, fromCache: false });
  });

  app.get('/api/gemini/key-status', (_req, res) => {
    const envKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
    const maskedKey = envKey
      ? envKey.length > 8
        ? `${envKey.slice(0, 4)}...${envKey.slice(-4)}`
        : '••••••••'
      : '';
    res.json({ hasEnvKey: Boolean(envKey), maskedKey });
  });

  app.post('/api/gemini/test-key', async (req, res) => {
    try {
      const { apiKey, preferredModel } = req.body || {};
      const headerKey = req.header('x-gemini-api-key');
      const keyToTest = ((apiKey !== undefined ? apiKey : headerKey) || process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
      if (!keyToTest) {
        return res.json({
          success: false,
          message: 'لم يتم العثور على أي مفتاح للاختبار. يرجى إدخال مفتاح API أولاً.',
        });
      }

      const testClient = getAiClient(keyToTest);
      const modelsToTry = getModelSequence(preferredModel);
      let lastErrorMsg = '';

      for (const modelId of modelsToTry) {
        try {
          const probe = await testClient.models.generateContent({
            model: modelId,
            contents: 'مرحبا',
          });
          if (probe) {
            return res.json({
              success: true,
              message: `تم الاتصال واختبار المفتاح بنجاح عبر نموذج (${modelId})!`,
            });
          }
        } catch (err: any) {
          lastErrorMsg = err?.message || String(err);
          if (lastErrorMsg.includes('API_KEY_INVALID') || lastErrorMsg.includes('401') || lastErrorMsg.includes('403')) {
            return res.json({
              success: false,
              message: 'مفتاح API غير صالح أو غير مفعل (خطأ 401/403). يرجى التأكد من نسخه بشكل صحيح من Google AI Studio.',
            });
          }
        }
      }

      if (lastErrorMsg.includes('429') || lastErrorMsg.includes('RESOURCE_EXHAUSTED')) {
        return res.json({
          success: true,
          message: 'المفتاح صحيح ومتصل، لكن تم استهلاك الحد اليومي/الدقيقة المسموح به (429 Quota Exceeded).',
        });
      }

      return res.json({
        success: false,
        message: `تعذر الاتصال بالمفتاح: ${lastErrorMsg}`,
      });
    } catch (err: any) {
      return res.json({
        success: false,
        message: `تعذر الاتصال بالمفتاح: ${err?.message || String(err)}`,
      });
    }
  });

  // Non-streaming chat endpoint
  app.post('/api/gemini/chat', async (req, res) => {
    try {
      const { messages, systemInstruction, modelName, currentImagesBase64, settings } = req.body || {};
      const customKey = req.header('x-gemini-api-key');
      const keyScope = getKeyScope(customKey);
      const ai = getAiClient(customKey);
      const modelsToTry = getModelSequence(modelName, keyScope);
      const searchFallbackOptions = settings?.enableGoogleSearch === true ? [false, true] : [false];
      const isOpenOutput = !settings?.maxOutputTokens || Number(settings.maxOutputTokens) === 0;
      let lastErr: any = null;
      let fatalNonRetryable = false;

      for (const disableSearchFallback of searchFallbackOptions) {
        if (fatalNonRetryable) break;
        for (const candidateModel of modelsToTry) {
          if (fatalNonRetryable) break;
          for (const toolMode of ['native', 'text-bridge'] as const) {
            try {
              const effectiveSys =
                settings?.systemPromptOverride && settings.systemPromptOverride.trim()
                  ? `${settings.systemPromptOverride.trim()}\n\n--- التعليمات والسياق التقني التشغيلي ---\n${systemInstruction || ''}`
                  : (systemInstruction || '');
              const textBridgePreamble = toolMode === 'text-bridge' && settings?.enableEditorTools !== false
                ? buildTextBridgeToolsPreamble(effectiveSys)
                : toolMode === 'text-bridge'
                  ? effectiveSys
                  : undefined;

              const contents: any[] = buildChatContents(messages, currentImagesBase64, textBridgePreamble);
              const config = buildGenerationConfig(candidateModel, systemInstruction || '', settings, {
                disableSearchFallback,
                toolMode,
              });

              let response = await withTimeout(
                ai.models.generateContent({
                  model: candidateModel,
                  contents,
                  config,
                }),
                22000,
                `generateContent(${candidateModel})`
              );

              let accumulatedText = '';
              try {
                accumulatedText = response.text || '';
              } catch {}
              let groundingMetadata = response.candidates?.[0]?.groundingMetadata;
              const clientCalls: any[] = [];

              let loopCount = 0;
              while (loopCount < 5) {
                let turnCalls: any[] = response.functionCalls ? [...response.functionCalls] : [];
                if (toolMode === 'text-bridge' && turnCalls.length === 0 && accumulatedText.includes('<tool_call>')) {
                  const parsed = parseTextBridgeToolCalls(accumulatedText);
                  accumulatedText = parsed.cleanText;
                  turnCalls = parsed.calls;
                }

                const fetchCalls = turnCalls.filter((c: any) => FETCH_TOOLS.has(c.name));
                const nonFetchCalls = turnCalls.filter((c: any) => !FETCH_TOOLS.has(c.name));
                if (nonFetchCalls.length > 0) {
                  clientCalls.push(...nonFetchCalls);
                }
                if (fetchCalls.length === 0) break;

                if (toolMode === 'text-bridge') {
                  const toolResults = await Promise.all(
                    fetchCalls.map(async (call: any) => ({
                      name: call.name,
                      result: await executeServerSideToolCall(call),
                    }))
                  );
                  contents.push({ role: 'model', parts: [{ text: response.text || '' }] });
                  contents.push({
                    role: 'user',
                    parts: [{ text: `<tool_results>${JSON.stringify(toolResults)}</tool_results>\nاستخدم هذه النتائج لإتمام إجابة المستخدم.` }],
                  });
                } else {
                  const modelContent = response.candidates?.[0]?.content;
                  if (modelContent) {
                    contents.push(modelContent);
                  } else {
                    contents.push({
                      role: 'model',
                      parts: fetchCalls.map((c: any) => ({ functionCall: c })),
                    });
                  }

                  const responses = await Promise.all(
                    fetchCalls.map(async (call: any) => ({
                      functionResponse: {
                        id: call.id,
                        name: call.name,
                        response: { result: await executeServerSideToolCall(call) },
                      },
                    }))
                  );

                  contents.push({
                    role: 'user',
                    parts: responses,
                  });
                }

                response = await ai.models.generateContent({
                  model: candidateModel,
                  contents,
                  config,
                });

                try {
                  accumulatedText = response.text || '';
                } catch {}
                if (response.candidates?.[0]?.groundingMetadata) {
                  groundingMetadata = response.candidates[0].groundingMetadata;
                }
                loopCount++;
              }

              if (toolMode === 'text-bridge' && accumulatedText.includes('<tool_call>')) {
                const parsed = parseTextBridgeToolCalls(accumulatedText);
                accumulatedText = parsed.cleanText;
                clientCalls.push(...parsed.calls.filter((c: any) => !FETCH_TOOLS.has(c.name)));
              }

              // Unbounded continuation when MAX_TOKENS reached and open output mode is active
              let continuationCount = 0;
              const maxContinuations = isOpenOutput ? 12 : 3;
              while (
                response.candidates?.[0]?.finishReason === 'MAX_TOKENS' &&
                clientCalls.length === 0 &&
                continuationCount < maxContinuations
              ) {
                continuationCount++;
                const modelContent = response.candidates?.[0]?.content;
                if (modelContent) {
                  contents.push(modelContent);
                } else if (accumulatedText) {
                  contents.push({ role: 'model', parts: [{ text: accumulatedText }] });
                }
                contents.push({
                  role: 'user',
                  parts: [{ text: 'أكمل مباشرة من آخر كلمة توقفت عندها دون أي مقدمات أو تكرار لتتم الإجابة كاملة.' }],
                });
                response = await ai.models.generateContent({
                  model: candidateModel,
                  contents,
                  config,
                });
                try {
                  accumulatedText += response.text || '';
                } catch {}
              }

              return res.json({
                text: accumulatedText,
                functionCalls: clientCalls,
                groundingMetadata,
                usedModel: candidateModel,
              });
            } catch (err: any) {
              lastErr = err;
              recordModelFailure(candidateModel, err, keyScope);
              if (toolMode === 'native' && isToolOrSystemUnsupportedError(err)) {
                continue; // Retry exact same model with text-bridge tool mode
              }
              if (!shouldRetryWithFallback(err)) {
                fatalNonRetryable = true;
                break;
              }
              break; // Break toolMode loop and move to next candidateModel
            }
          }
        }
      }

      const formatted = formatFriendlyGeminiError(lastErr);
      return res.status(formatted.status).json({ error: formatted.message });
    } catch (err: any) {
      const formatted = formatFriendlyGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Streaming SSE chat endpoint
  app.post('/api/gemini/chat/stream', async (req, res) => {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    if (req.httpVersionMajor < 2) {
      res.setHeader('Connection', 'keep-alive');
    }
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof (res as any).flushHeaders === 'function') {
      (res as any).flushHeaders();
    }
    try {
      res.write(': stream-open\n\n');
    } catch {}

    let clientClosed = false;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    const stopHeartbeat = () => {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    };

    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
      stopHeartbeat();
    });

    const sendEvent = (payload: any) => {
      if (clientClosed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    // Periodic SSE comment heartbeat keeps mobile/proxy connections alive while waiting for slow models
    heartbeatTimer = setInterval(() => {
      if (clientClosed || res.writableEnded) {
        stopHeartbeat();
        return;
      }
      try {
        res.write(': keepalive\n\n');
      } catch {
        stopHeartbeat();
      }
    }, 4000);

    try {
      const { messages, systemInstruction, modelName, currentImagesBase64, settings } = req.body || {};
      const customKey = req.header('x-gemini-api-key');
      const keyScope = getKeyScope(customKey);
      const ai = getAiClient(customKey);
      const modelsToTry = getModelSequence(modelName, keyScope);
      const searchFallbackOptions = settings?.enableGoogleSearch === true ? [false, true] : [false];
      const isOpenOutput = !settings?.maxOutputTokens || Number(settings.maxOutputTokens) === 0;
      let lastErr: any = null;
      let succeeded = false;
      let fatalNonRetryable = false;

      sendEvent({ type: 'status', message: 'جاري الاتصال بـ Gemini وصياغة الرد لحظياً...' });

      for (const disableSearchFallback of searchFallbackOptions) {
        if (succeeded || clientClosed || fatalNonRetryable) break;
        for (let modelIdx = 0; modelIdx < modelsToTry.length; modelIdx++) {
          const candidateModel = modelsToTry[modelIdx];
          if (succeeded || clientClosed || fatalNonRetryable) break;
          if (modelIdx > 0) {
            sendEvent({
              type: 'status',
              message: `جاري المتابعة عبر نموذج أسرع (${candidateModel})...`,
            });
          }
          for (const toolMode of ['native', 'text-bridge'] as const) {
            if (succeeded || clientClosed || fatalNonRetryable) break;
            let accumulatedText = '';
            let groundingMetadata: any = null;
            const clientFunctionCalls: any[] = [];
            try {
              const effectiveSys =
                settings?.systemPromptOverride && settings.systemPromptOverride.trim()
                  ? `${settings.systemPromptOverride.trim()}\n\n--- التعليمات والسياق التقني التشغيلي ---\n${systemInstruction || ''}`
                  : (systemInstruction || '');
              const textBridgePreamble = toolMode === 'text-bridge' && settings?.enableEditorTools !== false
                ? buildTextBridgeToolsPreamble(effectiveSys)
                : toolMode === 'text-bridge'
                  ? effectiveSys
                  : undefined;

              const contents: any[] = buildChatContents(messages, currentImagesBase64, textBridgePreamble);
              const config = buildGenerationConfig(candidateModel, systemInstruction || '', settings, {
                disableSearchFallback,
                toolMode,
              });

              const runTurn = async (suppressLiveChunkEmit: boolean = false) => {
                const turnParts: any[] = [];
                const turnFunctionCalls: any[] = [];
                let turnRawText = '';
                let isMaxTokens = false;

                const responseStream = await withTimeout(
                  ai.models.generateContentStream({
                    model: candidateModel,
                    contents,
                    config,
                  }),
                  12000,
                  `generateContentStream(${candidateModel})`
                );

                const iterator = responseStream[Symbol.asyncIterator]();
                let chunkIndex = 0;
                while (!clientClosed) {
                  const timeoutMs = chunkIndex === 0 ? 12000 : 20000;
                  const next = await nextChunkWithTimeout(
                    iterator,
                    timeoutMs,
                    `streamChunk(${candidateModel}#${chunkIndex})`
                  );
                  if (next.done) break;
                  chunkIndex++;
                  const chunk = next.value;
                  if (clientClosed) break;
                  if (chunk.candidates?.[0]?.groundingMetadata) {
                    groundingMetadata = chunk.candidates[0].groundingMetadata;
                  }
                  if (chunk.candidates?.[0]?.content?.parts) {
                    turnParts.push(...chunk.candidates[0].content.parts);
                  }
                  if (chunk.text) {
                    turnRawText += chunk.text;
                    if (!suppressLiveChunkEmit) {
                      accumulatedText += chunk.text;
                      sendEvent({ type: 'chunk', text: accumulatedText });
                    }
                  }
                  if (chunk.functionCalls && chunk.functionCalls.length > 0) {
                    turnFunctionCalls.push(...chunk.functionCalls);
                  }
                  if (chunk.candidates?.[0]?.finishReason === 'MAX_TOKENS') {
                    isMaxTokens = true;
                  }
                }

                if (toolMode === 'text-bridge' && turnFunctionCalls.length === 0 && turnRawText.includes('<tool_call>')) {
                  const parsed = parseTextBridgeToolCalls(turnRawText);
                  turnFunctionCalls.push(...parsed.calls);
                  turnRawText = parsed.cleanText;
                  if (suppressLiveChunkEmit && parsed.cleanText) {
                    accumulatedText += parsed.cleanText;
                    sendEvent({ type: 'chunk', text: accumulatedText });
                  }
                } else if (suppressLiveChunkEmit && turnRawText) {
                  accumulatedText += turnRawText;
                  sendEvent({ type: 'chunk', text: accumulatedText });
                }

                return { turnParts, turnFunctionCalls, isMaxTokens, turnRawText };
              };

              let turnResult = await runTurn(toolMode === 'text-bridge');

              // Handle server-side tools loop without duplicating clientFunctionCalls
              let loopCount = 0;
              while (loopCount < 5 && !clientClosed) {
                const fetchCalls = turnResult.turnFunctionCalls.filter((c: any) => FETCH_TOOLS.has(c.name));
                const nonFetchCalls = turnResult.turnFunctionCalls.filter((c: any) => !FETCH_TOOLS.has(c.name));
                if (nonFetchCalls.length > 0) {
                  clientFunctionCalls.push(...nonFetchCalls);
                }
                if (fetchCalls.length === 0) break;

                const toolNames = fetchCalls.map((c: any) => c.name);
                if (toolNames.includes('fetch_quran_surah') || toolNames.includes('fetch_quran_ayah')) {
                  sendEvent({ type: 'status', message: 'جاري جلب النص القرآني كاملاً من المصدر الموثوق...' });
                } else if (toolNames.includes('search_quran_word')) {
                  sendEvent({ type: 'status', message: 'جاري البحث الدقيق في آيات القرآن الكريم...' });
                } else if (toolNames.includes('fetch_quran_tafsir')) {
                  sendEvent({ type: 'status', message: 'جاري جلب التفسير المعتمد للآيات...' });
                } else if (toolNames.includes('quran_numerology_abjad')) {
                  sendEvent({ type: 'status', message: 'جاري إجراء حساب الجُمل والإحصاء الحرفي الدقيق...' });
                } else if (toolNames.includes('fetch_prayer_times_hijri')) {
                  sendEvent({ type: 'status', message: 'جاري جلب مواقيت الصلاة والتاريخ الهجري...' });
                } else if (toolNames.includes('fetch_quran_audio')) {
                  sendEvent({ type: 'status', message: 'جاري جلب ملفات التلاوة الصوتية...' });
                } else if (toolNames.includes('fetch_hadith_data')) {
                  sendEvent({ type: 'status', message: 'جاري البحث وجلب نص الحديث الشريف...' });
                } else {
                  sendEvent({ type: 'status', message: 'جاري جلب البيانات المطلوبة وتجهيز الرد...' });
                }

                if (toolMode === 'text-bridge') {
                  const toolResults = await Promise.all(
                    fetchCalls.map(async (call: any) => ({
                      name: call.name,
                      result: await executeServerSideToolCall(call),
                    }))
                  );
                  contents.push({ role: 'model', parts: [{ text: turnResult.turnRawText || 'استدعاء أداة' }] });
                  contents.push({
                    role: 'user',
                    parts: [{ text: `<tool_results>${JSON.stringify(toolResults)}</tool_results>\nاستخدم هذه النتائج لإتمام إجابة المستخدم.` }],
                  });
                } else {
                  if (turnResult.turnParts.length > 0) {
                    contents.push({ role: 'model', parts: turnResult.turnParts });
                  } else {
                    contents.push({
                      role: 'model',
                      parts: fetchCalls.map((c: any) => ({ functionCall: c })),
                    });
                  }

                  const toolResponses = await Promise.all(
                    fetchCalls.map(async (call: any) => ({
                      functionResponse: {
                        id: call.id,
                        name: call.name,
                        response: { result: await executeServerSideToolCall(call) },
                      },
                    }))
                  );

                  contents.push({
                    role: 'user',
                    parts: toolResponses,
                  });
                }

                sendEvent({ type: 'status', message: 'جاري عرض وصياغة النتيجة مباشرة...' });
                turnResult = await runTurn(toolMode === 'text-bridge');
                loopCount++;
              }

              // Open-ended auto-continuation when MAX_TOKENS reached
              let continuationCount = 0;
              const maxContinuations = isOpenOutput ? 12 : 3;
              while (
                turnResult.isMaxTokens &&
                clientFunctionCalls.length === 0 &&
                continuationCount < maxContinuations &&
                !clientClosed
              ) {
                continuationCount++;
                sendEvent({ type: 'status', message: 'جاري متابعة التوليد التلقائي دون حد أقصى...' });
                if (turnResult.turnParts.length > 0) {
                  contents.push({ role: 'model', parts: turnResult.turnParts });
                } else if (turnResult.turnRawText) {
                  contents.push({ role: 'model', parts: [{ text: turnResult.turnRawText }] });
                }
                contents.push({
                  role: 'user',
                  parts: [{ text: 'أكمل من حيث توقفت تماماً وبدون أي مقدمات أو اعتذار أو تكرار لتكتمل السورة أو النص.' }],
                });
                turnResult = await runTurn(toolMode === 'text-bridge');
              }

              sendEvent({
                type: 'done',
                text: accumulatedText,
                functionCalls: clientFunctionCalls,
                groundingMetadata,
                usedModel: candidateModel,
              });
              succeeded = true;
              break;
            } catch (err: any) {
              lastErr = err;
              recordModelFailure(candidateModel, err, keyScope);
              // If we already streamed partial text to the client before failing, finish cleanly instead of restarting another model mid-sentence
              if (accumulatedText && !clientClosed) {
                sendEvent({
                  type: 'done',
                  text: accumulatedText,
                  functionCalls: clientFunctionCalls,
                  groundingMetadata,
                  usedModel: candidateModel,
                });
                succeeded = true;
                break;
              }
              if (toolMode === 'native' && isToolOrSystemUnsupportedError(err)) {
                continue; // Retry same model using universal text-bridge tool mode
              }
              if (!shouldRetryWithFallback(err)) {
                fatalNonRetryable = true;
                break;
              }
              break; // Move to next fallback model
            }
          }
        }
      }

      if (!succeeded && !clientClosed) {
        const formatted = formatFriendlyGeminiError(lastErr);
        sendEvent({ type: 'error', message: formatted.message, code: formatted.status });
      }
      stopHeartbeat();
      if (!res.writableEnded) res.end();
    } catch (err: any) {
      stopHeartbeat();
      const formatted = formatFriendlyGeminiError(err);
      sendEvent({ type: 'error', message: formatted.message, code: formatted.status });
      if (!res.writableEnded) res.end();
    }
  });

  // Python code execution endpoint
  app.post('/api/gemini/execute', async (req, res) => {
    try {
      const { code, modelName, timeoutMs = 45000 } = req.body || {};
      if (!code || typeof code !== 'string') {
        return res.status(400).json({ error: 'لا يوجد كود للتنفيذ.' });
      }
      const customKey = req.header('x-gemini-api-key');
      const ai = getAiClient(customKey);
      const modelsToTry = getModelSequence(modelName);
      const prompt = `Please execute the following Python code and return the output.\n\n\`\`\`python\n${code}\n\`\`\`\n\nIf the code generates visualizations or plots, ensure they are returned.`;

      let lastErr: any = null;

      for (const candidateModel of modelsToTry) {
        try {
          const config: any = {
            tools: [{ codeExecution: {} }],
          };
          if (!candidateModel.startsWith('gemini-4-')) {
            config.temperature = 0;
          }

          const generatePromise = ai.models.generateContent({
            model: candidateModel,
            contents: prompt,
            config,
          });

          const timeoutPromise = new Promise<any>((_, reject) => {
            setTimeout(
              () =>
                reject(
                  new Error(
                    'انتهى الوقت المحدد لتشغيل الكود (Timeout). قد يحتوي الكود على حلقة لا نهائية أو يستغرق وقتاً أطول من المسموح به.'
                  )
                ),
              Number(timeoutMs) || 45000
            );
          });

          const response = await Promise.race([generatePromise, timeoutPromise]);

          let text = '';
          try {
            text = response.text || '';
          } catch {}

          let codeExecutionResult = '';
          const images: string[] = [];
          const parts = response.candidates?.[0]?.content?.parts || [];

          for (const part of parts) {
            if (part.inlineData) {
              images.push(`data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`);
            }
            if ((part as any).executableCode) {
              const codeData = (part as any).executableCode.code;
              codeExecutionResult += `### الشفرة المنفذة:\n\`\`\`python\n${codeData}\n\`\`\`\n\n`;
            }
            if ((part as any).codeExecutionResult) {
              const execRes = (part as any).codeExecutionResult;
              codeExecutionResult += `### نتيجة التنفيذ (${execRes.outcome}):\n\`\`\`text\n${execRes.output}\n\`\`\`\n\n`;
            }
          }

          return res.json({ text, codeExecutionResult, images });
        } catch (err: any) {
          lastErr = err;
          if (!shouldRetryWithFallback(err)) break;
        }
      }

      const formatted = formatFriendlyGeminiError(lastErr);
      return res.status(formatted.status).json({ error: formatted.message });
    } catch (err: any) {
      const formatted = formatFriendlyGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Smart persona generator endpoint
  app.post('/api/gemini/persona', async (req, res) => {
    try {
      const { userHint, modelName } = req.body || {};
      const customKey = req.header('x-gemini-api-key');
      const ai = getAiClient(customKey);
      const candidateModel = resolveModelId(modelName);

      const prompt =
        userHint && String(userHint).trim()
          ? `أنت خبير هندسة الأوامر (Prompt Engineering Expert). بناءً على هذه الملاحظات أو الكلمات المفتاحية من المستخدم: "${String(userHint).trim()}"، قم بتوسيعها وصياغة توجيه خبير ذكي جداً (System Instruction) باللغة العربية.
يجب أن يوجه الذكاء الاصطناعي لـ:
1. كتابة أكواد بايثون احترافية دقيقة متصلة بهذا المجال.
2. استخدام أداة update_editor_code لوضع الكود تلقائياً في المحرر.
3. تنفيذ وتوليد رسوم بيانية بـ matplotlib واستخراج نتائج عملية.
اكتب نص التوجيه المباشر فقط بدون مقدمات ولا ختامات ولا علامات تنصيص.`
          : `أنت خبير هندسة الأوامر (Prompt Engineer). قم بتوليد توجيه نظام مخصص وعبقري (System Instruction) لخبير ذكي جداً يدمج بين "حسابات القرآن الكريم والعلوم الرقمية الإسلامية" و"تحليل البيانات البرمجية في بايثون".
يجب أن يشمل التوجيه:
- التخصص في حساب الجمل، إحصاء الحروف، معالجة النصوص، ورسم المخططات البيانية بـ matplotlib.
- استخدام أداة update_editor_code لتحديث المحرر فورياً.
- الدقة والموثوقية العالية في معالجة البيانات والتحليلات.
اكتب نص التوجيه المباشر باللغة العربية الفصيحة فقط بدون أي كلام جانبي.`;

      const response = await ai.models.generateContent({
        model: candidateModel,
        contents: prompt,
      });

      return res.json({ text: response.text?.trim() || '' });
    } catch (err: any) {
      const formatted = formatFriendlyGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Smart debugger endpoint
  app.post('/api/gemini/debug', async (req, res) => {
    try {
      const { code, errorText, modelName } = req.body || {};
      const customKey = req.header('x-gemini-api-key');
      const ai = getAiClient(customKey);
      const modelsToTry = getModelSequence(modelName);

      const prompt = `أنت خبير تصحيح وتنقيح البرامج (Python Debugger) ومساعد ذكي.
تلقيت كود بايثون يحتوي على خطأ أثناء التنفيذ، مع نص الخطأ التالي.

الكود البرمجي:
\`\`\`python
${code || ''}
\`\`\`

نص الخطأ الناتج:
\`\`\`text
${errorText || ''}
\`\`\`

تنبيه هام جداً حول البيئة (Sandbox environment constraint):
بيئة تشغيل بايثون هي بيئة معزولة ولا تملك إمكانية الاتصال بالشبكة الخارجية مباشرة (Network connection disabled). لذلك استخدام urllib.request أو requests يسبب خطأ "Temporary failure in name resolution" أو "URLError".
إذا كان سبب الخطأ هو الاتصال بالشبكة:
يجب عليك في "fixedCode" إزالة الاتصال بالشبكة نهائياً، وتضمين البيانات مباشرة داخل متغير في كود بايثون ليتم تشغيل الكود ورسم المخططات فوراً بدون أخطاء!

قم بتحليل الخطأ وتقديم الشرح والتعديلات اللازمة بصيغة JSON حصراً.`;

      let lastErr: any = null;
      for (const candidateModel of modelsToTry) {
        try {
          const config: any = {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                errorSummary: { type: Type.STRING },
                explanation: { type: Type.STRING },
                suggestions: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                fixedCode: { type: Type.STRING },
              },
              required: ['errorSummary', 'explanation', 'suggestions', 'fixedCode'],
            },
          };
          if (!candidateModel.startsWith('gemini-4-')) {
            config.temperature = 0.2;
          }

          const response = await ai.models.generateContent({
            model: candidateModel,
            contents: prompt,
            config,
          });

          const rawText = (response.text || '{}').trim();
          const parsed = JSON.parse(rawText);
          return res.json({
            errorSummary: parsed.errorSummary || 'خطأ غير محدد أثناء تشغيل البرنامج',
            explanation: parsed.explanation || 'حدث خطأ غير متوقع أثناء معالجة الكود.',
            suggestions: Array.isArray(parsed.suggestions)
              ? parsed.suggestions
              : ['تحقق من المدخلات وأسماء المتغيرات'],
            fixedCode: parsed.fixedCode || code || '',
          });
        } catch (err: any) {
          lastErr = err;
          if (!shouldRetryWithFallback(err)) break;
        }
      }

      const formatted = formatFriendlyGeminiError(lastErr);
      return res.status(formatted.status).json({ error: formatted.message });
    } catch (err: any) {
      const formatted = formatFriendlyGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Gemini-only Text-to-Speech endpoint using ordered Gemini audio model fallback
  app.post('/api/gemini/tts', async (req, res) => {
    try {
      const customKey = typeof req.headers['x-gemini-api-key'] === 'string' ? req.headers['x-gemini-api-key'] : undefined;
      const keyScope = getKeyScope(customKey);
      const { text, voice } = req.body || {};
      const cleanText = cleanTextForArabicSpeech(text || '');

      if (!cleanText) {
        return res.status(400).json({ error: 'لا يوجد نص صالح للقراءة الصوتية.' });
      }

      const allowedVoices = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
      const selectedVoice = typeof voice === 'string' && allowedVoices.has(voice) ? voice : 'Kore';
      const ttsClient = getAudioAiClient(customKey);
      const sequence = getTtsModelSequence(keyScope);
      let lastErr: any = null;

      for (const candidate of sequence) {
        try {
          if (candidate.api === 'interactions') {
            const interaction = await withTimeout(
              ttsClient.interactions.create({
                model: candidate.id,
                input: [
                  {
                    type: 'text',
                    text: cleanText,
                    annotations: [
                      {
                        type: 'speech_metadata',
                        style: 'Clear, calm, articulate Modern Standard Arabic narrator with natural pauses',
                      },
                    ],
                  },
                ],
                response_format: { type: 'audio' },
                generation_config: {
                  speech_config: [
                    {
                      language: 'ar',
                      voice: selectedVoice,
                    },
                  ],
                },
                store: false,
              } as any),
              20000,
              `TTS ${candidate.id}`
            );

            const audio = (interaction as any)?.output_audio;
            if (!audio?.data) {
              throw new Error(`No audio data returned by ${candidate.id}`);
            }
            const rawBytes = Buffer.from(audio.data, 'base64');
            const wavBytes = wrapPcmAsWav(rawBytes, parseSampleRateFromMime(audio.mime_type));
            return res.json({
              audioBase64: wavBytes.toString('base64'),
              mimeType: 'audio/wav',
              model: candidate.id,
              voice: selectedVoice,
            });
          } else {
            const response = await withTimeout(
              ttsClient.models.generateContent({
                model: candidate.id,
                contents: [{ parts: [{ text: cleanText }] }],
                config: {
                  responseModalities: ['AUDIO'],
                  speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: {
                        voiceName: selectedVoice,
                      },
                    },
                  },
                },
              } as any),
              20000,
              `TTS ${candidate.id}`
            );

            const parts = response.candidates?.[0]?.content?.parts || [];
            const audioPart = parts.find((p: any) => p?.inlineData?.data);
            const inlineData = audioPart?.inlineData;
            if (!inlineData?.data) {
              throw new Error(`No inline audio data returned by ${candidate.id}`);
            }
            const rawBytes = Buffer.from(inlineData.data, 'base64');
            const wavBytes = wrapPcmAsWav(rawBytes, parseSampleRateFromMime(inlineData.mimeType));
            return res.json({
              audioBase64: wavBytes.toString('base64'),
              mimeType: 'audio/wav',
              model: candidate.id,
              voice: selectedVoice,
            });
          }
        } catch (err: any) {
          lastErr = err;
          recordModelFailure(candidate.id, err, keyScope);
          if (!shouldRetryWithFallback(err)) {
            const raw = String(err?.message || '');
            if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
              break;
            }
          }
        }
      }

      const formatted = formatFriendlyGeminiError(lastErr || new Error('تعذر توليد الصوت عبر نماذج Gemini الصوتية حالياً.'));
      return res.status(formatted.status).json({ error: formatted.message });
    } catch (err: any) {
      const formatted = formatFriendlyGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      plugins: [
        {
          name: 'midad-disable-hmr-ws',
          enforce: 'post',
          transform(code: string, id: string) {
            if (id.includes('/vite/dist/client/client.mjs')) {
              return {
                code: code
                  .replace('async connect(handlers) {', 'async connect(handlers) { return;')
                  .replace('await wsTransport.disconnect();', 'return;')
                  .replace('wsTransport.send(data);', 'return;'),
                map: null,
              };
            }
            return null;
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      } as any,
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'index.html' ||
            base.startsWith('manifest.')
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
            if (base === 'sw.js') {
              res.setHeader('Service-Worker-Allowed', '/');
              res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            }
            if (base === 'manifest.webmanifest' || base === 'manifest.json') {
              res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            }
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(png|ico|svg|webp|jpg|jpeg)$/i.test(base)) {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          }
        },
      })
    );
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'API endpoint not found' });
    });
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
