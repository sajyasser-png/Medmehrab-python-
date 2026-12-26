/**
 * Smart browser storage & audio caching utilities for مكتبة مداد الرحمن.
 * - Quota-safe localStorage wrapper that evicts only disposable caches on QuotaExceededError.
 * - Lifecycle flush hook (`pagehide`, `beforeunload`, `visibilitychange`) so debounced edits survive tab closes.
 * - Smart Arabic/English audio filename extractor from message content.
 * - LRU-bounded IndexedDB cache for prepared Gemini TTS WAV clips.
 */

const AUDIO_DB_NAME = 'midad-audio-cache';
const AUDIO_STORE_NAME = 'clips';
const AUDIO_DB_VERSION = 1;
const MAX_AUDIO_CLIPS = 25;
const MAX_AUDIO_BYTES = 28 * 1024 * 1024; // ~28 MB smart cap

export const STORAGE_KEYS = {
  LAST_OUTPUT: 'gemini-lab-last-output',
  ACTIVE_TAB: 'gemini-lab-active-tab',
  FOCUSED_PANE: 'gemini-lab-focused-pane',
  DRAFT_PREFIX: 'gemini-lab-draft-',
  CHAT_SCROLL_PREFIX: 'chat_scroll_',
  EDITOR_SCROLL_PREFIX: 'scroll_pos_',
} as const;

export function safeLocalStorageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeLocalStorageRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
}

function evictDisposableCaches(protectedKey: string): boolean {
  let freedAny = false;
  try {
    // Priority 1: Last execution output (often contains base64 charts)
    if (protectedKey !== STORAGE_KEYS.LAST_OUTPUT && localStorage.getItem(STORAGE_KEYS.LAST_OUTPUT) !== null) {
      localStorage.removeItem(STORAGE_KEYS.LAST_OUTPUT);
      freedAny = true;
    }

    // Priority 2: Old chat & editor scroll positions
    const keysToDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || k === protectedKey) continue;
      if (k.startsWith(STORAGE_KEYS.CHAT_SCROLL_PREFIX) || k.startsWith(STORAGE_KEYS.EDITOR_SCROLL_PREFIX)) {
        keysToDelete.push(k);
      }
    }
    for (const k of keysToDelete) {
      localStorage.removeItem(k);
      freedAny = true;
    }
  } catch {
    // Ignore eviction errors
  }
  return freedAny;
}

export function safeLocalStorageSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    // Quota hit or transient restriction: evict only disposable caches, never API keys/files/chats
    const freed = evictDisposableCaches(key);
    if (!freed) return false;
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Persists debounced state right before the tab is hidden, reloaded, or closed.
 */
export function persistOnPageExit(flushFn: () => void): () => void {
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      flushFn();
    }
  };
  window.addEventListener('pagehide', flushFn);
  window.addEventListener('beforeunload', flushFn);
  document.addEventListener('visibilitychange', onVisibilityChange);
  return () => {
    window.removeEventListener('pagehide', flushFn);
    window.removeEventListener('beforeunload', flushFn);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}

/**
 * Safely read & parse JSON from localStorage with fallback.
 */
export function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const GENERIC_PREFIXES = [
  /^(?:مرحبا|مرحباً|أهلا|أهلاً|اهلا)(?:\s+(?:بك|بكم|وسهلا|وسهلاً|يا\s+\S+))*[\s!،,.:؛\-–—]*/i,
  /^(?:السلام عليكم(?:\s+ورحمة الله(?:\s+وبركاته)?)?|وعليكم السلام|بالطبع|بكل سرور|بالتأكيد|حسنا|حسناً|تفضل|نعم|طيب|بناءً على طلبك|إليك|اليك|هذا هو|هذه هي)[\s!،,.:؛\-–—]*/i,
  /^(?:sure|certainly|of course|here is|here's|hello|hi there)[\s!,.:\-–—]*/i,
];

function stripMarkdownAndClean(raw: string): string {
  let s = raw
    // Strip URLs
    .replace(/https?:\/\/\S+/gi, ' ')
    // Strip HTML tags
    .replace(/<[^>]+>/g, ' ')
    // Strip Markdown images & links keeping label
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // Strip Markdown markers
    .replace(/[*_`~#>|]+/g, ' ')
    // Strip Arabic diacritics for cleaner OS filenames
    .replace(/[\u064B-\u065F\u0670]/g, '')
    // Remove filesystem-forbidden chars & stray symbols, keep Arabic/Latin letters, digits, spaces, hyphen
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s\-_]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const rx of GENERIC_PREFIXES) {
    s = s.replace(rx, '').trim();
  }
  return s;
}

/**
 * Extracts a concise, human-readable title from a message/reply for downloading its audio file.
 * Always returns a safe filename ending in `.wav`.
 */
export function extractAudioFileName(text: string, fallback: string = 'تسجيل_مداد_الرحمن'): string {
  if (!text || !text.trim()) return `${fallback}.wav`;

  // Remove fenced code blocks first so titles come from human prose
  const withoutCode = text.replace(/```[\s\S]*?```/g, '\n');

  let candidate = '';

  // 1. Prefer first Markdown heading (# Title)
  const headingMatch = withoutCode.match(/^\s{0,3}#{1,6}\s+(.+)$/m);
  if (headingMatch?.[1]) {
    candidate = stripMarkdownAndClean(headingMatch[1]);
  }

  // 2. Otherwise prefer first meaningful bold phrase (**Title**)
  if (candidate.length < 4) {
    const boldMatches = Array.from(withoutCode.matchAll(/\*\*([^*\n]{4,70})\*\*/g));
    for (const m of boldMatches) {
      const cleaned = stripMarkdownAndClean(m[1] || '');
      if (cleaned.length >= 4 && !/^(?:تنبيه|ملاحظة|خطأ|مثال)$/.test(cleaned)) {
        candidate = cleaned;
        break;
      }
    }
  }

  // 3. Otherwise pick the first meaningful line
  if (candidate.length < 4) {
    const lines = withoutCode.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || /^[-=*_]{3,}$/.test(trimmed)) continue;
      const cleaned = stripMarkdownAndClean(trimmed);
      if (cleaned.length >= 4) {
        candidate = cleaned;
        break;
      }
    }
  }

  // 4. Trim cleanly on a word boundary to max 48 chars
  const MAX_LEN = 48;
  if (candidate.length > MAX_LEN) {
    const slice = candidate.slice(0, MAX_LEN);
    const lastSpace = slice.lastIndexOf(' ');
    candidate = (lastSpace > 18 ? slice.slice(0, lastSpace) : slice).trim();
  }

  // Normalize whitespace & hyphens
  const safeBase = candidate
    .replace(/[\s\-_]+/g, ' ')
    .replace(/^[.\s\-_]+|[.\s\-_]+$/g, '')
    .trim();

  return `${safeBase || fallback}.wav`;
}

// --- IndexedDB Audio Clip Cache (Smart LRU) ---

export interface CachedAudioClip {
  key: string;
  blob: Blob;
  model: string;
  voice: string;
  title: string;
  size: number;
  createdAt: number;
  lastAccessedAt: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openAudioDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(AUDIO_DB_NAME, AUDIO_DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) {
          const store = db.createObjectStore(AUDIO_STORE_NAME, { keyPath: 'key' });
          store.createIndex('lastAccessedAt', 'lastAccessedAt', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export async function getCachedAudioClip(key: string): Promise<CachedAudioClip | null> {
  const db = await openAudioDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
      const store = tx.objectStore(AUDIO_STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const entry = req.result as CachedAudioClip | undefined;
        if (entry && entry.blob instanceof Blob) {
          entry.lastAccessedAt = Date.now();
          try {
            store.put(entry);
          } catch {}
          resolve(entry);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setCachedAudioClip(
  key: string,
  payload: { blob: Blob; model: string; voice: string; title: string }
): Promise<void> {
  const db = await openAudioDb();
  if (!db) return;

  const now = Date.now();
  const newEntry: CachedAudioClip = {
    key,
    blob: payload.blob,
    model: payload.model,
    voice: payload.voice,
    title: payload.title,
    size: payload.blob.size,
    createdAt: now,
    lastAccessedAt: now,
  };

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
      const store = tx.objectStore(AUDIO_STORE_NAME);
      store.put(newEntry);

      // Smart LRU eviction check
      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const items = (getAllReq.result as CachedAudioClip[]) || [];
        items.sort((a, b) => (a.lastAccessedAt || 0) - (b.lastAccessedAt || 0));
        let totalBytes = items.reduce((acc, item) => acc + (item.size || 0), 0);
        let remainingCount = items.length;

        for (const item of items) {
          if (remainingCount <= MAX_AUDIO_CLIPS && totalBytes <= MAX_AUDIO_BYTES) break;
          if (item.key === key) continue;
          store.delete(item.key);
          remainingCount -= 1;
          totalBytes -= item.size || 0;
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getAllCachedAudioClipKeys(): Promise<string[]> {
  const db = await openAudioDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readonly');
      const store = tx.objectStore(AUDIO_STORE_NAME);
      const req = store.getAllKeys();
      req.onsuccess = () => {
        const keys = Array.isArray(req.result) ? req.result.map(String) : [];
        resolve(keys);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function removeCachedAudioClipByPrefix(prefix: string): Promise<void> {
  const db = await openAudioDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
      const store = tx.objectStore(AUDIO_STORE_NAME);
      const req = store.getAllKeys();
      req.onsuccess = () => {
        const keys = Array.isArray(req.result) ? req.result.map(String) : [];
        for (const k of keys) {
          if (k.startsWith(prefix)) {
            store.delete(k);
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
