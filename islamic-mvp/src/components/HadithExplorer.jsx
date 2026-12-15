// src/components/HadithExplorer.jsx
import { useEffect, useState } from 'react';
import {
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Search,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { fetchWithCache } from '../utils/apiCache';

const BOOKS = [
  { id: 'bukhari', label: 'Sahih al-Bukhari' },
  { id: 'muslim', label: 'Sahih Muslim' },
];

const LANGUAGES = [
  { code: 'ben', label: 'Bengali' },
  { code: 'eng', label: 'English' },
];

function extractHadithBody(payload) {
  if (!payload || typeof payload !== 'object') return null;

  const entry =
    payload.hadith && typeof payload.hadith === 'object'
      ? payload.hadith
      : Array.isArray(payload.hadiths) && payload.hadiths.length > 0
      ? payload.hadiths[0]
      : payload;

  if (!entry || typeof entry !== 'object') return null;

  const text =
    entry.text ||
    entry.body ||
    entry.hadith_text ||
    entry.translation ||
    entry.content ||
    '';

  const narrator =
    entry.narrator ||
    entry.grades?.[0]?.name ||
    entry.reference?.book ||
    entry.chapter ||
    '';

  const number = entry.hadithnumber ?? entry.number ?? entry.id ?? null;

  return {
    text: typeof text === 'string' ? text.trim() : '',
    narrator: typeof narrator === 'string' ? narrator.trim() : '',
    number,
  };
}

export default function HadithExplorer() {
  const [book, setBook] = useState('bukhari');
  const [lang, setLang] = useState('ben');
  const [hadithNum, setHadithNum] = useState(1);
  const [jumpInput, setJumpInput] = useState('1');

  const [hadithData, setHadithData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryTick, setRetryTick] = useState(0);

  const edition = `${lang}-${book}`;

  useEffect(() => {
    setJumpInput(String(hadithNum));
  }, [hadithNum]);

  useEffect(() => {
    let active = true;

    async function loadHadith() {
      setLoading(true);
      setError('');

      const cacheKey = `hadith_${edition}_${hadithNum}`;
      const url = `https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/${edition}/${hadithNum}.json`;

      try {
        const json = await fetchWithCache(cacheKey, url, null);
        if (!active) return;

        const parsed = extractHadithBody(json);
        if (!parsed || !parsed.text) {
          throw new Error('Hadith text not found for this number.');
        }

        setHadithData(parsed);
      } catch (err) {
        if (!active) return;
        setHadithData(null);
        setError(err?.message || 'Unable to load Hadith.');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadHadith();

    return () => {
      active = false;
    };
  }, [edition, hadithNum, retryTick]);

  function handleJumpSubmit(e) {
    e.preventDefault();
    const parsed = parseInt(jumpInput, 10);
    if (!Number.isNaN(parsed) && parsed >= 1) {
      setHadithNum(parsed);
      setJumpInput(String(parsed));
    } else {
      setJumpInput(String(hadithNum));
    }
  }

  const currentBookLabel = BOOKS.find((b) => b.id === book)?.label || 'Sahih al-Bukhari';
  const currentLangLabel = LANGUAGES.find((l) => l.code === lang)?.label || 'Bengali';

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 border-b border-stone-200 pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-emerald-800 text-xs font-semibold uppercase tracking-wide">
            <BookMarked className="w-4 h-4 shrink-0" />
            <span>Hadith Explorer · {edition}</span>
          </div>
          <h2 className="text-xl font-bold text-stone-900 mt-1">
            {currentBookLabel} — #{hadithNum}
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Language: {currentLangLabel} · Cached permanently in browser storage
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl bg-stone-100 p-1 border border-stone-200">
            {BOOKS.map((item) => {
              const active = book === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setBook(item.id)}
                  aria-pressed={active}
                  className={`rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-emerald-900 text-white shadow-2xs'
                      : 'text-stone-700 hover:text-stone-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="inline-flex rounded-xl bg-stone-100 p-1 border border-stone-200">
            {LANGUAGES.map((item) => {
              const active = lang === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setLang(item.code)}
                  aria-pressed={active}
                  className={`rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-emerald-900 text-white shadow-2xs'
                      : 'text-stone-700 hover:text-stone-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-stone-50 border border-stone-200 p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={hadithNum <= 1 || loading}
            onClick={() => setHadithNum((n) => Math.max(1, n - 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => setHadithNum((n) => n + 1)}
            className="inline-flex items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleJumpSubmit} className="flex items-center gap-2">
          <label htmlFor="hadith-jump-input" className="text-xs font-medium text-stone-600">
            Jump to #
          </label>
          <input
            id="hadith-jump-input"
            type="number"
            min={1}
            value={jumpInput}
            onChange={(e) => setJumpInput(e.target.value)}
            className="w-24 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-900 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Go</span>
          </button>
        </form>
      </div>

      {loading && (
        <div className="rounded-2xl border border-stone-200 bg-stone-50 p-6 animate-pulse space-y-3">
          <div className="h-4 w-32 rounded bg-stone-200" />
          <div className="h-4 w-full rounded bg-stone-200" />
          <div className="h-4 w-11/12 rounded bg-stone-200" />
          <div className="h-4 w-4/5 rounded bg-stone-200" />
        </div>
      )}

      {!loading && error && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50 border border-red-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm text-red-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800 cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {!loading && !error && hadithData && (
        <article
          lang={lang === 'ben' ? 'bn' : 'en'}
          className="rounded-2xl border border-stone-200 bg-stone-50/70 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3">
            <span className="inline-flex items-center rounded-full bg-emerald-900 px-3 py-1 text-xs font-bold text-white tabular-nums">
              {currentBookLabel} · Hadith {hadithData.number ?? hadithNum}
            </span>
            <span className="text-xs font-medium text-stone-500 uppercase tracking-wide">
              {edition}
            </span>
          </div>

          {hadithData.narrator && (
            <p className="text-xs sm:text-sm font-semibold text-emerald-900 bg-emerald-50/90 border border-emerald-200/80 rounded-xl px-3.5 py-2">
              {hadithData.narrator}
            </p>
          )}

          <p className="text-sm sm:text-base leading-relaxed text-stone-800 whitespace-pre-line">
            {hadithData.text}
          </p>
        </article>
      )}
    </div>
  );
}