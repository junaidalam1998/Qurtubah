import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  RotateCcw,
  Search,
  CheckCircle,
  Circle,
  Clock,
  Sparkles,
  Play,
  Pause,
  Languages,
  RefreshCw,
  TrendingUp,
  Award,
  Target,
  Calendar,
  Layers,
  Headphones,
} from 'lucide-react';

/* ------------------------------------------------------------------ */
/*  CONSTANTS                                                          */
/* ------------------------------------------------------------------ */
const STORAGE_HIFZ_PROGRESS = 'qurtubah_hifz_progress_v1';
const STORAGE_HIFZ_PLAN = 'qurtubah_hifz_plan_v1';
const IDB_NAME = 'DeenHubQuranDB';
const IDB_VERSION = 1;
const IDB_STORE = 'surahs';

const TOTAL_QURAN_AYAHS = 6236;
const TOTAL_PAGES = 604;
const TOTAL_JUZ = 30;
const PAGES_PER_JUZ = TOTAL_PAGES / TOTAL_JUZ; // ~20.1333
const LINES_PER_PAGE = 15;

const JUZ_AMMA_START = 78;
const JUZ_AMMA_COUNT = 37; // Surahs 78..114 inclusive

/* Arabic-Indic numeral helper */
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
function toArabicNumber(n) {
  return String(n)
    .split('')
    .map((d) => (ARABIC_DIGITS[Number(d)] ?? d))
    .join('');
}


/* ------------------------------------------------------------------ */
/*  INDEXEDDB HELPERS (shared DeenHubQuranDB)                          */
/* ------------------------------------------------------------------ */
function openQuranDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'surahNumber' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetSurah(surahNumber) {
  try {
    const db = await openQuranDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(surahNumber);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbPutSurah(surahNumber, payload) {
  try {
    const db = await openQuranDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put({ surahNumber, payload, cachedAt: Date.now() });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}


/* ------------------------------------------------------------------ */
/*  LOCALSTORAGE HELPERS                                               */
/* ------------------------------------------------------------------ */
function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_HIFZ_PROGRESS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveProgress(map) {
  try {
    localStorage.setItem(STORAGE_HIFZ_PROGRESS, JSON.stringify(map));
  } catch {
    /* ignore quota errors */
  }
}

function loadPlan() {
  try {
    const raw = localStorage.getItem(STORAGE_HIFZ_PLAN);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function savePlan(plan) {
  try {
    localStorage.setItem(STORAGE_HIFZ_PLAN, JSON.stringify(plan));
  } catch {
    /* ignore */
  }
}


/* ------------------------------------------------------------------ */
/*  AUDIO PLAYER HOOK (single shared Audio instance, cleaned up)       */
/* ------------------------------------------------------------------ */
function useAyahAudio() {
  const audioRef = useRef(null);
  const [playingUrl, setPlayingUrl] = useState(null);

  const stop = useCallback(() => {
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {
        /* ignore */
      }
      audioRef.current = null;
    }
    setPlayingUrl(null);
  }, []);

  const play = useCallback(
    (url) => {
      if (!url) return;
      // Toggle off if same url is already playing
      if (audioRef.current && audioRef.current.src === url) {
        stop();
        return;
      }
      stop();
      const audio = new Audio(url);
      audioRef.current = audio;
      setPlayingUrl(url);
      audio.play().catch(() => {
        setPlayingUrl(null);
        if (audioRef.current === audio) audioRef.current = null;
      });
      audio.onended = () => {
        setPlayingUrl(null);
        if (audioRef.current === audio) audioRef.current = null;
      };
      audio.onerror = () => {
        setPlayingUrl(null);
        if (audioRef.current === audio) audioRef.current = null;
      };
    },
    [stop]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        try {
          audioRef.current.pause();
        } catch {
          /* ignore */
        }
        audioRef.current = null;
      }
    };
  }, []);

  return { playingUrl, play, stop };
}


/* ------------------------------------------------------------------ */
/*  SUB-TAB 1: INTERACTIVE AYAH RECALL TRAINER                         */
/* ------------------------------------------------------------------ */
function RecallTrainer({
  surahList,
  surahNumber,
  setSurahNumber,
  progressMap,
  cycleSurahStatus,
}) {
  const [verses, setVerses] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [recallMode, setRecallMode] = useState('full'); // 'full' | 'hint' | 'blind'
  const [revealed, setRevealed] = useState({}); // { ayahIndex: boolean }
  const [showBengali, setShowBengali] = useState(true);
  const [showEnglish, setShowEnglish] = useState(false);
  const { playingUrl, play, stop } = useAyahAudio();

  const currentSurahMeta = useMemo(
    () => surahList.find((s) => s.number === surahNumber) || null,
    [surahList, surahNumber]
  );

  /* Reset reveal state & stop audio when surah changes */
  useEffect(() => {
    setRevealed({});
    setVerses(null);
    setError(null);
    stop();
  }, [surahNumber, stop]);

  /* Fetch / cache verses: sessionStorage -> IndexedDB -> API */
  useEffect(() => {
    let cancelled = false;

    async function loadVerses() {
      setLoading(true);
      setError(null);

      // 1. sessionStorage
      try {
        const cached = sessionStorage.getItem('qurtubah_surah_' + surahNumber);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && parsed.arabic && parsed.arabic.length) {
            if (!cancelled) {
              setVerses(parsed);
              setLoading(false);
            }
            return;
          }
        }
      } catch {
        /* ignore */
      }

      // 2. IndexedDB
      const idb = await idbGetSurah(surahNumber);
      if (idb && idb.payload && idb.payload.arabic && idb.payload.arabic.length) {
        if (!cancelled) {
          setVerses(idb.payload);
          setLoading(false);
          try {
            sessionStorage.setItem(
              'qurtubah_surah_' + surahNumber,
              JSON.stringify(idb.payload)
            );
          } catch {
            /* ignore */
          }
        }
        return;
      }

      // 3. Fetch from Al-Quran Cloud multi-edition
      try {
        const url =
          'https://' +
          'api.alquran.cloud/v1/surah/' +
          surahNumber +
          '/editions/quran-uthmani,bn.bengali,en.sahih,ar.alafasy';
        const res = await fetch(url);
        if (!res.ok) throw new Error('Network error: ' + res.status);
        const json = await res.json();
        if (json.code !== 200 || !Array.isArray(json.data)) {
          throw new Error('Unexpected API response');
        }
        const [arabicEd, bengaliEd, englishEd, audioEd] = json.data;
        const payload = {
          arabic: arabicEd.ayahs.map((a) => ({
            text: a.text,
            numberInSurah: a.numberInSurah,
            number: a.number,
          })),
          bengali: bengaliEd.ayahs.map((a) => a.text),
          english: englishEd.ayahs.map((a) => a.text),
          audio: audioEd.ayahs.map((a) => a.audio),
        };
        if (!cancelled) {
          setVerses(payload);
          setLoading(false);
        }
        try {
          sessionStorage.setItem(
            'qurtubah_surah_' + surahNumber,
            JSON.stringify(payload)
          );
        } catch {
          /* ignore */
        }
        idbPutSurah(surahNumber, payload);
      } catch (e) {
        if (!cancelled) {
          setError(e.message || 'Failed to load Surah');
          setLoading(false);
        }
      }
    }

    loadVerses();
    return () => {
      cancelled = true;
    };
  }, [surahNumber]);

  /* Derived helpers */
  const toggleReveal = (idx) => {
    setRevealed((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const reHideAll = () => {
    setRevealed({});
    stop();
  };

  const firstWord = (text) => {
    if (!text) return '';
    const trimmed = text.trim();
    const parts = trimmed.split(/\s+/);
    return parts[0] || '';
  };

  const status = progressMap[surahNumber] || 'none';
  const statusLabel =
    status === 'memorized'
      ? 'Memorized'
      : status === 'in_progress'
      ? 'In Progress'
      : 'Not Started';
  const statusColor =
    status === 'memorized'
      ? 'bg-emerald-600 text-white'
      : status === 'in_progress'
      ? 'bg-amber-500 text-white'
      : 'bg-stone-200 text-stone-700';

  const goPrev = () => {
    if (surahNumber > 1) setSurahNumber(surahNumber - 1);
  };
  const goNext = () => {
    if (surahNumber < 114) setSurahNumber(surahNumber + 1);
  };

  /* ---- JSX return will be pasted in Block 6 ---- */

    if (surahList.length === 0) {
    return (
      <div className="bg-white border border-stone-200 rounded-xl p-8 text-center">
        <RefreshCw className="w-6 h-6 mx-auto text-emerald-700 animate-spin" />
        <p className="mt-3 text-sm text-stone-600">Loading Surah metadata…</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Control bar */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center gap-4">
          {/* Surah selector */}
          <div className="flex items-center gap-2 flex-1">
            <button
              onClick={goPrev}
              disabled={surahNumber <= 1}
              className="p-2 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed"
              aria-label="Previous Surah"
            >
              <ChevronLeft className="w-4 h-4 text-stone-700" />
            </button>
            <select
              value={surahNumber}
              onChange={(e) => setSurahNumber(Number(e.target.value))}
              className="flex-1 min-w-0 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {surahList.map((s) => (
                <option key={s.number} value={s.number}>
                  {s.number}. {s.englishName} — {s.name}
                </option>
              ))}
            </select>
            <button
              onClick={goNext}
              disabled={surahNumber >= 114}
              className="p-2 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed"
              aria-label="Next Surah"
            >
              <ChevronRight className="w-4 h-4 text-stone-700" />
            </button>
          </div>

          {/* Status cycle */}
          <button
            onClick={() => cycleSurahStatus(surahNumber)}
            className={
              'inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-colors ' +
              statusColor
            }
            title="Cycle Hifz status for this Surah"
          >
            {status === 'memorized' ? (
              <CheckCircle className="w-4 h-4" />
            ) : status === 'in_progress' ? (
              <Clock className="w-4 h-4" />
            ) : (
              <Circle className="w-4 h-4" />
            )}
            {statusLabel}
          </button>
        </div>

        {/* Recall mode + toggles */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-stone-500 mr-1">
            Recall Mode:
          </span>
          {[
            { key: 'full', label: 'Full View' },
            { key: 'hint', label: 'First-Word Hint' },
            { key: 'blind', label: 'Full Blind Recall' },
          ].map((m) => (
            <button
              key={m.key}
              onClick={() => {
                setRecallMode(m.key);
                setRevealed({});
                stop();
              }}
              className={
                'px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ' +
                (recallMode === m.key
                  ? 'bg-emerald-800 text-emerald-50 border-emerald-800'
                  : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100')
              }
            >
              {m.label}
            </button>
          ))}

          <div className="flex-1" />

          <button
            onClick={() => setShowBengali((v) => !v)}
            className={
              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ' +
              (showBengali
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100')
            }
          >
            <Languages className="w-3.5 h-3.5" />
            বাংলা
          </button>
          <button
            onClick={() => setShowEnglish((v) => !v)}
            className={
              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ' +
              (showEnglish
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100')
            }
          >
            <Languages className="w-3.5 h-3.5" />
            English
          </button>
          <button
            onClick={reHideAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Re-Hide All
          </button>
        </div>
      </div>

      {/* Surah info */}
      {currentSurahMeta && (
        <div className="text-sm text-stone-600 px-1">
          <span className="font-semibold text-stone-800">
            {currentSurahMeta.englishName}
          </span>{' '}
          • {currentSurahMeta.englishNameTranslation} •{' '}
          {currentSurahMeta.numberOfAyahs} Ayahs • {currentSurahMeta.revelationType}
        </div>
      )}

      {/* Loading / error */}
      {loading && (
        <div className="bg-white border border-stone-200 rounded-xl p-8 text-center">
          <RefreshCw className="w-6 h-6 mx-auto text-emerald-700 animate-spin" />
          <p className="mt-3 text-sm text-stone-600">Loading Surah verses…</p>
        </div>
      )}
      {error && !loading && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
          <p className="font-semibold">Could not load this Surah.</p>
          <p className="mt-1">{error}</p>
          <p className="mt-2 text-xs text-red-600">
            Check your connection or try another Surah. Cached Surahs still work offline.
          </p>
        </div>
      )}

      {/* Verses */}
      {!loading && !error && verses && (
        <div className="space-y-3">
          {verses.arabic.map((ayah, idx) => {
            const isRevealed = !!revealed[idx];
            const audioUrl = verses.audio[idx];
            const isPlaying = playingUrl === audioUrl;
            const bengaliText = verses.bengali[idx];
            const englishText = verses.english[idx];

            return (
              <div
                key={ayah.numberInSurah}
                className="bg-white border border-stone-200 rounded-xl p-4 shadow-sm"
              >
                {/* Top row: ayah number + controls */}
                <div className="flex items-center justify-between mb-3">
                  <div className="inline-flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-emerald-800 text-emerald-50 text-xs font-bold">
                      {ayah.numberInSurah}
                    </span>
                    <span className="text-xs text-stone-500">
                      Ayah {ayah.numberInSurah}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {audioUrl && (
                      <button
                        onClick={() => play(audioUrl)}
                        className={
                          'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ' +
                          (isPlaying
                            ? 'bg-amber-500 text-white border-amber-500'
                            : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100')
                        }
                        aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
                      >
                        {isPlaying ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        {isPlaying ? 'Pause' : 'Play'}
                      </button>
                    )}
                    <button
                      onClick={() => toggleReveal(idx)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                    >
                      {isRevealed ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          Hide
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          Reveal
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Arabic text area */}
                <div
                  dir="rtl"
                  className="font-serif text-2xl sm:text-3xl leading-[2.2] text-stone-900 text-right"
                >
                  {recallMode === 'full' && (
                    <span>
                      {ayah.text}{' '}
                      <span className="text-emerald-700 text-xl align-middle">
                        ﴿{toArabicNumber(ayah.numberInSurah)}﴾
                      </span>
                    </span>
                  )}

                  {recallMode === 'hint' && (
                    <>
                      {isRevealed ? (
                        <span>
                          {ayah.text}{' '}
                          <span className="text-emerald-700 text-xl align-middle">
                            ﴿{toArabicNumber(ayah.numberInSurah)}﴾
                          </span>
                        </span>
                      ) : (
                        <button
                          onClick={() => toggleReveal(idx)}
                          className="inline-flex items-baseline gap-2 hover:opacity-80 transition-opacity"
                          title="Click to reveal full Ayah"
                        >
                          <span className="text-stone-800">
                            {firstWord(ayah.text)}
                          </span>
                          <span className="text-stone-400">...</span>
                          <span className="text-emerald-700 text-xl align-middle">
                            ﴿{toArabicNumber(ayah.numberInSurah)}﴾
                          </span>
                        </button>
                      )}
                    </>
                  )}

                  {recallMode === 'blind' && (
                    <>
                      {isRevealed ? (
                        <span>
                          {ayah.text}{' '}
                          <span className="text-emerald-700 text-xl align-middle">
                            ﴿{toArabicNumber(ayah.numberInSurah)}﴾
                          </span>
                        </span>
                      ) : (
                        <button
                          onClick={() => toggleReveal(idx)}
                          className="inline-block w-full text-center"
                          title="Click to reveal full Ayah"
                        >
                          <span className="inline-block blur-md select-none text-stone-400 tracking-widest">
                            {ayah.text}
                          </span>
                          <span className="block mt-2 text-xs text-stone-500 font-sans">
                            Tap to reveal · ﴿{toArabicNumber(ayah.numberInSurah)}﴾
                          </span>
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* Translations */}
                {showBengali && bengaliText && (
                  <div className="mt-3 pt-3 border-t border-stone-100">
                    <p className="text-xs font-semibold uppercase tracking-wide text-teal-700 mb-1">
                      বাংলা
                    </p>
                    <p dir="ltr" className="text-sm text-stone-700 leading-relaxed">
                      {bengaliText}
                    </p>
                  </div>
                )}
                {showEnglish && englishText && (
                  <div className="mt-3 pt-3 border-t border-stone-100">
                    <p className="text-xs font-semibold uppercase tracking-wide text-teal-700 mb-1">
                      English
                    </p>
                    <p dir="ltr" className="text-sm text-stone-700 leading-relaxed">
                      {englishText}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}


/* ------------------------------------------------------------------ */
/*  SUB-TAB 2: 114-SURAH & JUZ AMMA PROGRESS TRACKER                   */
/* ------------------------------------------------------------------ */
function ProgressTracker({
  surahList,
  progressMap,
  cycleSurahStatus,
  onPractice,
}) {
  const [filter, setFilter] = useState('juz_amma');
  const [search, setSearch] = useState('');

  /* KPI calculations */
  const kpis = useMemo(() => {
    let memorizedAyahs = 0;
    let memorizedSurahs = 0;
    let inProgressSurahs = 0;
    let juzAmmaMemorized = 0;
    let juzAmmaInProgress = 0;

    surahList.forEach((s) => {
      const st = progressMap[s.number];
      const ayahs = s.numberOfAyahs || 0;
      if (st === 'memorized') {
        memorizedAyahs += ayahs;
        memorizedSurahs += 1;
        if (s.number >= JUZ_AMMA_START) juzAmmaMemorized += 1;
      } else if (st === 'in_progress') {
        memorizedAyahs += Math.floor(ayahs / 2);
        inProgressSurahs += 1;
        if (s.number >= JUZ_AMMA_START) juzAmmaInProgress += 1;
      }
    });

    const overallPct = Math.min(
      100,
      (memorizedAyahs / TOTAL_QURAN_AYAHS) * 100
    );
    const juzAmmaPct = Math.min(
      100,
      ((juzAmmaMemorized + juzAmmaInProgress * 0.5) / JUZ_AMMA_COUNT) * 100
    );

    return {
      memorizedAyahs,
      memorizedSurahs,
      inProgressSurahs,
      juzAmmaMemorized,
      juzAmmaInProgress,
      overallPct,
      juzAmmaPct,
    };
  }, [surahList, progressMap]);

  /* Filtering */
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return surahList.filter((s) => {
      if (filter === 'juz_amma' && s.number < JUZ_AMMA_START) return false;
      if (filter === 'in_progress' && progressMap[s.number] !== 'in_progress')
        return false;
      if (filter === 'memorized' && progressMap[s.number] !== 'memorized')
        return false;
      if (!q) return true;
      const numMatch = String(s.number).includes(q);
      const nameMatch =
        s.englishName.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        (s.englishNameTranslation || '').toLowerCase().includes(q);
      return numMatch || nameMatch;
    });
  }, [surahList, filter, search, progressMap]);

  const filterPills = [
    { key: 'juz_amma', label: 'Juz Amma (37)' },
    { key: 'all', label: 'All 114 Surahs' },
    { key: 'in_progress', label: 'In Progress' },
    { key: 'memorized', label: 'Memorized' },
  ];

  /* ---- JSX return will be pasted in Block 8 ---- */

    return (
    <div className="space-y-5">
      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-4 shadow-sm">
          <div className="flex items-center gap-2 text-stone-500 text-xs font-semibold uppercase tracking-wide">
            <TrendingUp className="w-4 h-4" />
            Overall Qur'an Hifz
          </div>
          <div className="mt-2 text-3xl font-bold text-emerald-800">
            {kpis.overallPct.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-stone-500">
            {kpis.memorizedAyahs.toLocaleString()} /{' '}
            {TOTAL_QURAN_AYAHS.toLocaleString()} Ayahs
          </div>
          <div className="mt-2 h-2 w-full bg-stone-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 rounded-full transition-all"
              style={{ width: kpis.overallPct + '%' }}
            />
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4 shadow-sm">
          <div className="flex items-center gap-2 text-stone-500 text-xs font-semibold uppercase tracking-wide">
            <Sparkles className="w-4 h-4" />
            Juz Amma (78–114)
          </div>
          <div className="mt-2 text-3xl font-bold text-amber-600">
            {kpis.juzAmmaPct.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-stone-500">
            {kpis.juzAmmaMemorized} memorized · {kpis.juzAmmaInProgress} in
            progress · {JUZ_AMMA_COUNT} total
          </div>
          <div className="mt-2 h-2 w-full bg-stone-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-500 rounded-full transition-all"
              style={{ width: kpis.juzAmmaPct + '%' }}
            />
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4 shadow-sm">
          <div className="flex items-center gap-2 text-stone-500 text-xs font-semibold uppercase tracking-wide">
            <Award className="w-4 h-4" />
            Memorized Surahs
          </div>
          <div className="mt-2 text-3xl font-bold text-emerald-700">
            {kpis.memorizedSurahs}
          </div>
          <div className="mt-1 text-xs text-stone-500">Fully memorized</div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4 shadow-sm">
          <div className="flex items-center gap-2 text-stone-500 text-xs font-semibold uppercase tracking-wide">
            <Clock className="w-4 h-4" />
            In Progress
          </div>
          <div className="mt-2 text-3xl font-bold text-amber-600">
            {kpis.inProgressSurahs}
          </div>
          <div className="mt-1 text-xs text-stone-500">
            Currently being memorized
          </div>
        </div>
      </div>

      {/* Filter + search */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {filterPills.map((p) => (
              <button
                key={p.key}
                onClick={() => setFilter(p.key)}
                className={
                  'px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ' +
                  (filter === p.key
                    ? 'bg-emerald-800 text-emerald-50 border-emerald-800'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100')
                }
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="flex-1" />
          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Surah name or number…"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-stone-200 bg-stone-50 text-sm text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>
      </div>

      {/* Surah grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-xl p-8 text-center text-sm text-stone-500">
          No Surahs match your filter or search.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((s) => {
            const st = progressMap[s.number] || 'none';
            const stLabel =
              st === 'memorized'
                ? 'Memorized'
                : st === 'in_progress'
                ? 'In Progress'
                : 'Not Started';
            const stClasses =
              st === 'memorized'
                ? 'bg-emerald-600 text-white'
                : st === 'in_progress'
                ? 'bg-amber-500 text-white'
                : 'bg-stone-200 text-stone-700';

            return (
              <div
                key={s.number}
                className="bg-white border border-stone-200 rounded-xl p-3 shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    onClick={() => cycleSurahStatus(s.number)}
                    className="flex-1 text-left group"
                    title="Click to cycle Hifz status"
                  >
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-emerald-800 text-emerald-50 text-xs font-bold shrink-0">
                        {s.number}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-stone-800 truncate">
                          {s.englishName}
                        </div>
                        <div
                          className="text-xs text-stone-500 truncate"
                          dir="rtl"
                        >
                          {s.name}
                        </div>
                      </div>
                    </div>
                  </button>
                  <span
                    className={
                      'inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide shrink-0 ' +
                      stClasses
                    }
                  >
                    {stLabel}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-xs text-stone-500">
                    {s.numberOfAyahs} Ayahs
                  </span>
                  <button
                    onClick={() => onPractice(s.number)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Practice
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}


/* ------------------------------------------------------------------ */
/*  SUB-TAB 3: SABAQ / SABQI / MANZIL REVISION PACE CALCULATOR         */
/* ------------------------------------------------------------------ */
const DEFAULT_PLAN = {
  sabaqLinesPerDay: 5,
  currentJuzMemorized: 0,
  manzilCycleDays: 7,
  studyDaysPerWeek: 6,
};

function PaceCalculator() {
  const [plan, setPlan] = useState(() => {
    const saved = loadPlan();
    return saved ? { ...DEFAULT_PLAN, ...saved } : DEFAULT_PLAN;
  });

  /* Persist plan whenever it changes */
  useEffect(() => {
    savePlan(plan);
  }, [plan]);

  const update = (key, value) => {
    setPlan((prev) => ({ ...prev, [key]: value }));
  };

  /* Live calculations */
  const calc = useMemo(() => {
    const {
      sabaqLinesPerDay,
      currentJuzMemorized,
      manzilCycleDays,
      studyDaysPerWeek,
    } = plan;

    // Pages memorized (approx) and remaining
    const memorizedPages = Math.min(
      TOTAL_PAGES,
      currentJuzMemorized * PAGES_PER_JUZ
    );
    const remainingPages = Math.max(0, TOTAL_PAGES - memorizedPages);

    // Sabaq: lines/day -> pages/day
    const linesPerDay = Math.max(1, sabaqLinesPerDay);
    const pagesPerDay = linesPerDay / LINES_PER_PAGE;
    const studyDays = Math.max(1, studyDaysPerWeek);
    const pagesPerWeek = pagesPerDay * studyDays;

    // Calendar days to finish (including rest days)
    const studyDaysNeeded =
      pagesPerDay > 0 ? remainingPages / pagesPerDay : Infinity;
    const calendarDaysNeeded =
      pagesPerWeek > 0 ? (remainingPages / pagesPerWeek) * 7 : Infinity;
    const monthsNeeded = calendarDaysNeeded / 30.4375;

    // Sabqi: recent-revision pages recommended daily before new Sabaq
    const sabqiPagesPerDay = Math.min(
      memorizedPages,
      Math.max(0.5, pagesPerDay * 2)
    );

    // Manzil: full revision cycle across memorized portions
    const cycleDays = Math.max(1, manzilCycleDays);
    const activeStudyDaysInCycle = Math.max(1, (cycleDays / 7) * studyDays);
    const manzilPagesPerDay =
      memorizedPages > 0 ? memorizedPages / activeStudyDaysInCycle : 0;
    const manzilJuzPerDay =
      currentJuzMemorized > 0
        ? currentJuzMemorized / activeStudyDaysInCycle
        : 0;

    return {
      memorizedPages,
      remainingPages,
      pagesPerDay,
      pagesPerWeek,
      studyDaysNeeded,
      calendarDaysNeeded,
      monthsNeeded,
      sabqiPagesPerDay,
      manzilPagesPerDay,
      manzilJuzPerDay,
      activeStudyDaysInCycle,
    };
  }, [plan]);

  const fmt = (n, digits = 1) => {
    if (!isFinite(n)) return '—';
    return Number(n).toFixed(digits);
  };

  /* ---- JSX return will be pasted in Block 10 ---- */

    return (
    <div className="space-y-5">
      {/* Sliders / inputs */}
      <div className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm space-y-6">
        {/* Sabaq lines per day */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="flex items-center gap-2 text-sm font-semibold text-stone-800">
              <BookOpen className="w-4 h-4 text-emerald-700" />
              Daily New Lesson (Sabaq)
            </label>
            <span className="text-sm font-bold text-emerald-800">
              {plan.sabaqLinesPerDay} lines/day
            </span>
          </div>
          <input
            type="range"
            min="1"
            max="30"
            step="1"
            value={plan.sabaqLinesPerDay}
            onChange={(e) => update('sabaqLinesPerDay', Number(e.target.value))}
            className="w-full accent-emerald-700"
          />
          <div className="flex justify-between text-[10px] text-stone-400 mt-1">
            <span>1 line</span>
            <span>30 lines (2 pages)</span>
          </div>
        </div>

        {/* Current Juz memorized */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="flex items-center gap-2 text-sm font-semibold text-stone-800">
              <Layers className="w-4 h-4 text-emerald-700" />
              Current Juz Memorized
            </label>
            <span className="text-sm font-bold text-emerald-800">
              {plan.currentJuzMemorized} / {TOTAL_JUZ} Juz
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="30"
            step="1"
            value={plan.currentJuzMemorized}
            onChange={(e) =>
              update('currentJuzMemorized', Number(e.target.value))
            }
            className="w-full accent-emerald-700"
          />
          <div className="flex justify-between text-[10px] text-stone-400 mt-1">
            <span>0 Juz</span>
            <span>30 Juz</span>
          </div>
        </div>

        {/* Manzil cycle days */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="flex items-center gap-2 text-sm font-semibold text-stone-800">
              <RotateCcw className="w-4 h-4 text-emerald-700" />
              Manzil Revision Cycle
            </label>
            <span className="text-sm font-bold text-emerald-800">
              {plan.manzilCycleDays} days
            </span>
          </div>
          <input
            type="range"
            min="5"
            max="30"
            step="1"
            value={plan.manzilCycleDays}
            onChange={(e) =>
              update('manzilCycleDays', Number(e.target.value))
            }
            className="w-full accent-emerald-700"
          />
          <div className="flex justify-between text-[10px] text-stone-400 mt-1">
            <span>5 days</span>
            <span>30 days</span>
          </div>
        </div>

        {/* Study days per week */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="flex items-center gap-2 text-sm font-semibold text-stone-800">
              <Calendar className="w-4 h-4 text-emerald-700" />
              Active Study Days / Week
            </label>
            <span className="text-sm font-bold text-emerald-800">
              {plan.studyDaysPerWeek} days/week
            </span>
          </div>
          <input
            type="range"
            min="1"
            max="7"
            step="1"
            value={plan.studyDaysPerWeek}
            onChange={(e) =>
              update('studyDaysPerWeek', Number(e.target.value))
            }
            className="w-full accent-emerald-700"
          />
          <div className="flex justify-between text-[10px] text-stone-400 mt-1">
            <span>1 day</span>
            <span>7 days</span>
          </div>
        </div>
      </div>

      {/* Calculated outputs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Sabaq */}
        <div className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm uppercase tracking-wide">
            <Target className="w-4 h-4" />
            Sabaq — Finish Remaining Mushaf
          </div>
          <div className="mt-4 space-y-3">
            <div>
              <div className="text-xs text-stone-500">Remaining Pages</div>
              <div className="text-2xl font-bold text-stone-800">
                {fmt(calc.remainingPages, 1)}
              </div>
              <div className="text-xs text-stone-400">
                of {TOTAL_PAGES} total pages
              </div>
            </div>
            <div className="pt-3 border-t border-stone-100">
              <div className="text-xs text-stone-500">Estimated Months</div>
              <div className="text-2xl font-bold text-emerald-700">
                {fmt(calc.monthsNeeded, 1)}
              </div>
            </div>
            <div className="pt-3 border-t border-stone-100">
              <div className="text-xs text-stone-500">Calendar Days</div>
              <div className="text-2xl font-bold text-stone-800">
                {fmt(calc.calendarDaysNeeded, 0)}
              </div>
              <div className="text-xs text-stone-400">
                ≈ {fmt(calc.studyDaysNeeded, 0)} study days
              </div>
            </div>
          </div>
        </div>

        {/* Sabqi */}
        <div className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 text-teal-800 font-bold text-sm uppercase tracking-wide">
            <Headphones className="w-4 h-4" />
            Sabqi — Recent Revision
          </div>
          <div className="mt-4 space-y-3">
            <div>
              <div className="text-xs text-stone-500">
                Recommended Daily Recitation
              </div>
              <div className="text-2xl font-bold text-teal-700">
                {fmt(calc.sabqiPagesPerDay, 1)} pages
              </div>
              <div className="text-xs text-stone-400">
                ≈ {fmt(calc.sabqiPagesPerDay * LINES_PER_PAGE, 0)} lines
              </div>
            </div>
            <div className="pt-3 border-t border-stone-100 text-xs text-stone-500 leading-relaxed">
              Recite this amount{' '}
              <span className="font-semibold text-stone-700">before</span>{' '}
              beginning your new Sabaq each day to reinforce recently memorized
              portions.
            </div>
          </div>
        </div>

        {/* Manzil */}
        <div className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 text-amber-800 font-bold text-sm uppercase tracking-wide">
            <RefreshCw className="w-4 h-4" />
            Manzil — Full Revision Cycle
          </div>
          <div className="mt-4 space-y-3">
            <div>
              <div className="text-xs text-stone-500">Memorized Pages</div>
              <div className="text-2xl font-bold text-stone-800">
                {fmt(calc.memorizedPages, 1)}
              </div>
              <div className="text-xs text-stone-400">
                {plan.currentJuzMemorized} Juz
              </div>
            </div>
            <div className="pt-3 border-t border-stone-100">
              <div className="text-xs text-stone-500">Daily Pages Quota</div>
              <div className="text-2xl font-bold text-amber-700">
                {fmt(calc.manzilPagesPerDay, 1)} pages
              </div>
              <div className="text-xs text-stone-400">
                over {plan.manzilCycleDays} days (
                {fmt(calc.activeStudyDaysInCycle, 1)} study days)
              </div>
            </div>
            <div className="pt-3 border-t border-stone-100">
              <div className="text-xs text-stone-500">Daily Juz Quota</div>
              <div className="text-2xl font-bold text-stone-800">
                {fmt(calc.manzilJuzPerDay, 2)} Juz
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Formula note */}
      <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 text-xs text-stone-600 leading-relaxed">
        <span className="font-semibold text-stone-800">Method:</span> Based on
        the standard 15-line Madani Mushaf — 20 pages per Juz, 604 pages total,
        6,236 Ayahs. Sabqi quota is estimated at ~2× the daily Sabaq load,
        capped at your total memorized pages. Manzil quota spreads your
        memorized pages across the active study days within your chosen cycle.
      </div>
    </div>
  );
}


/* ------------------------------------------------------------------ */
/*  ROOT COMPONENT                                                     */
/* ------------------------------------------------------------------ */
export default function HifzCompanion() {
  const [activeSubTab, setActiveSubTab] = useState('recall'); // 'recall' | 'progress' | 'pace'
  const [surahList, setSurahList] = useState([]);
  const [surahNumber, setSurahNumber] = useState(114); // An-Nas default
  const [progressMap, setProgressMap] = useState(() => loadProgress());

  /* Persist progress map whenever it changes */
  useEffect(() => {
    saveProgress(progressMap);
  }, [progressMap]);

  /* Load 114-surah metadata: sessionStorage -> IndexedDB -> API */
  useEffect(() => {
    let cancelled = false;

    async function loadSurahList() {
      // 1. sessionStorage
      try {
        const cached = sessionStorage.getItem('qurtubah_surah_list');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length === 114) {
            if (!cancelled) setSurahList(parsed);
            return;
          }
        }
      } catch {
        /* ignore */
      }

      // 2. IndexedDB
      const idb = await idbGetSurah('list');
      if (
        idb &&
        idb.payload &&
        Array.isArray(idb.payload) &&
        idb.payload.length === 114
      ) {
        if (!cancelled) setSurahList(idb.payload);
        try {
          sessionStorage.setItem(
            'qurtubah_surah_list',
            JSON.stringify(idb.payload)
          );
        } catch {
          /* ignore */
        }
        return;
      }

      // 3. Fetch from Al-Quran Cloud
      try {
        const url = 'https://' + 'api.alquran.cloud/v1/surah';
        const res = await fetch(url);
        if (!res.ok) throw new Error('Network error: ' + res.status);
        const json = await res.json();
        if (json.code !== 200 || !Array.isArray(json.data)) {
          throw new Error('Unexpected API response');
        }
        const list = json.data.map((s) => ({
          number: s.number,
          name: s.name,
          englishName: s.englishName,
          englishNameTranslation: s.englishNameTranslation,
          numberOfAyahs: s.numberOfAyahs,
          revelationType: s.revelationType,
        }));
        if (!cancelled) setSurahList(list);
        try {
          sessionStorage.setItem('qurtubah_surah_list', JSON.stringify(list));
        } catch {
          /* ignore */
        }
        idbPutSurah('list', list);
      } catch {
        /* leave surahList empty; RecallTrainer shows loading state */
      }
    }

    loadSurahList();
    return () => {
      cancelled = true;
    };
  }, []);

  /* Shared status cycler — single source of truth for both sub-tabs */
  const cycleSurahStatus = useCallback((num) => {
    setProgressMap((prev) => {
      const cur = prev[num] || 'none';
      const next =
        cur === 'none'
          ? 'in_progress'
          : cur === 'in_progress'
          ? 'memorized'
          : 'none';
      const updated = { ...prev };
      if (next === 'none') {
        delete updated[num];
      } else {
        updated[num] = next;
      }
      return updated;
    });
  }, []);

  /* Jump from ProgressTracker card -> RecallTrainer for that Surah */
  const handlePractice = useCallback((num) => {
    setSurahNumber(num);
    setActiveSubTab('recall');
  }, []);

  const subTabs = [
    { key: 'recall', label: 'Ayah Recall Trainer', icon: BookOpen },
    { key: 'progress', label: 'Progress Tracker', icon: TrendingUp },
    { key: 'pace', label: 'Revision Pace', icon: Calendar },
  ];

  /* ---- JSX return will be pasted in Block 12 ---- */
    return (
    <div className="min-h-screen bg-stone-100">
      {/* Hero banner */}
      <header className="bg-gradient-to-r from-emerald-800 via-emerald-900 to-teal-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-amber-400/50 bg-emerald-950/60 text-amber-300 text-xs font-semibold tracking-wide">
            Qurtubah • قُرْطُبَة
          </div>
          <h1 className="!text-emerald-50 mt-3 text-2xl sm:text-3xl font-bold">
            Hifz Companion
          </h1>
          <p className="mt-2 text-emerald-100/80 text-sm max-w-2xl">
            Memorize, track, and revise the Qur'an with a structured Sabaq,
            Sabqi &amp; Manzil routine tailored for daily practice.
          </p>
        </div>
      </header>

      {/* Sub-tab nav */}
      <nav className="bg-white border-b border-stone-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-1 overflow-x-auto">
            {subTabs.map((t) => {
              const Icon = t.icon;
              const active = activeSubTab === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => setActiveSubTab(t.key)}
                  className={
                    'inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ' +
                    (active
                      ? 'border-emerald-700 text-emerald-800'
                      : 'border-transparent text-stone-500 hover:text-stone-800')
                  }
                >
                  <Icon className="w-4 h-4" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeSubTab === 'recall' && (
          <RecallTrainer
            surahList={surahList}
            surahNumber={surahNumber}
            setSurahNumber={setSurahNumber}
            progressMap={progressMap}
            cycleSurahStatus={cycleSurahStatus}
          />
        )}

        {activeSubTab === 'progress' && (
          <ProgressTracker
            surahList={surahList}
            progressMap={progressMap}
            cycleSurahStatus={cycleSurahStatus}
            onPractice={handlePractice}
          />
        )}

        {activeSubTab === 'pace' && <PaceCalculator />}
      </main>
    </div>
  );
}