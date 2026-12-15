import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  BookOpen,
  BookMarked,
  Play,
  Pause,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  Search,
  Volume2,
  SkipForward,
  AlertCircle,
  RefreshCw,
  Settings2,
  Sparkles,
  WifiOff,
  CheckCircle2,
  Hash,
  Type,
  Languages,
  X,
} from 'lucide-react';

// ============================================================================
// IndexedDB Offline Cache Helpers (DeenHubQuranDB -> surahs)
// ============================================================================
const DB_NAME = 'DeenHubQuranDB';
const DB_VERSION = 1;
const STORE_NAME = 'surahs';

function openQuranDB() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is not supported in this environment.'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
  });
}

async function getFromDB(key) {
  try {
    const db = await openQuranDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);

      req.onsuccess = () => {
        resolve(req.result ? req.result.payload : null);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

async function saveToDB(key, payload) {
  try {
    const db = await openQuranDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put({
        id: key,
        payload,
        updatedAt: Date.now(),
      });

      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return false;
  }
}

// ============================================================================
// Basmalah Stripping & Unicode Normalization Utility
// ============================================================================
const ISTIADHA_TEXT = 'أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ';
const BASMALAH_TEXT = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

function stripLeadingBasmalah(arabicText, surahNum, numberInSurah) {
  if (!arabicText || numberInSurah !== 1 || surahNum === 1 || surahNum === 9) {
    return arabicText;
  }

  const exactPrefixes = [
    'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
    'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
    'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
    'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
    'بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ',
    'بسم الله الرحمن الرحيم',
  ];

  let cleaned = arabicText.trim();

  for (const prefix of exactPrefixes) {
    if (cleaned.startsWith(prefix)) {
      cleaned = cleaned.slice(prefix.length).trim();
      return cleaned;
    }
  }

  const basmalahRegex =
    /^\s*ب[\u064B-\u065F\u0670\u0640]*س[\u064B-\u065F\u0670\u0640]*م[\u064B-\u065F\u0670\u0640]*\s+[ٱا][\u064B-\u065F\u0670\u0640]*ل[\u064B-\u065F\u0670\u0640]*ل[\u064B-\u065F\u0670\u0640]*ه[\u064B-\u065F\u0670\u0640]*\s+[ٱا][\u064B-\u065F\u0670\u0640]*ل[\u064B-\u065F\u0670\u0640]*ر[\u064B-\u065F\u0670\u0640]*ح[\u064B-\u065F\u0670\u0640]*م[\u064B-\u065F\u0670\u0640]*[ٰا]?[\u064B-\u065F\u0670\u0640]*ن[\u064B-\u065F\u0670\u0640]*\s+[ٱا][\u064B-\u065F\u0670\u0640]*ل[\u064B-\u065F\u0670\u0640]*ر[\u064B-\u065F\u0670\u0640]*ح[\u064B-\u065F\u0670\u0640]*ي[\u064B-\u065F\u0670\u0640]*م[\u064B-\u065F\u0670\u0640]*\s*/u;

  if (basmalahRegex.test(cleaned)) {
    cleaned = cleaned.replace(basmalahRegex, '').trim();
  }

  return cleaned;
}

function toArabicIndicDigits(num) {
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num)
    .split('')
    .map((ch) => (/\d/.test(ch) ? arabicDigits[Number(ch)] : ch))
    .join('');
}

// ============================================================================
// Tafsir Editions, Normalizer & Safe HTML Sanitization
// ============================================================================
const TAFSIR_EDITIONS = {
  bn: {
    lang: 'bn',
    shortLabel: 'বাংলা',
    slug: 'bn-tafsir-abu-bakr-zakaria',
    fallbackSlug: 'bn-tafisr-fathul-majid',
    title: 'তাফসীর আবু বকর যাকারিয়া (বাংলা)',
  },
  en: {
    lang: 'en',
    shortLabel: 'English',
    slug: 'en-tafisr-ibn-kathir',
    fallbackSlug: null,
    title: 'Tafsir Ibn Kathir (English)',
  },
};

function buildTafsirSurahBaseUrl(tafsirSlug, surahNum, ref = 'v1.2.3') {
  return (
    'https://' +
    'cdn.jsdelivr.net/gh/spa5k/tafsir_api@' +
    ref +
    '/tafsir/' +
    tafsirSlug +
    '/' +
    surahNum
  );
}

function normalizeTafsirJson(json, fallbackAyahNum = null) {
  const lookup = {};
  if (!json) return lookup;

  if (Array.isArray(json?.ayahs)) {
    for (const item of json.ayahs) {
      if (!item || typeof item !== 'object') continue;
      const num = Number(item.ayah ?? item.numberInSurah);
      if (!Number.isNaN(num) && num > 0) {
        lookup[num] = item.text || item.tafsir || '';
      }
    }
    return lookup;
  }

  if (Array.isArray(json)) {
    json.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const num = Number(item.ayah ?? item.numberInSurah ?? idx + 1);
      if (!Number.isNaN(num) && num > 0) {
        lookup[num] = item.text || item.tafsir || '';
      }
    });
    return lookup;
  }

  if (typeof json === 'object') {
    if (typeof json.text === 'string') {
      const targetNum = Number(json.ayah ?? json.numberInSurah ?? fallbackAyahNum ?? 1);
      if (!Number.isNaN(targetNum) && targetNum > 0) {
        lookup[targetNum] = json.text;
      }
      return lookup;
    }

    for (const [key, val] of Object.entries(json)) {
      if (/^\d+$/.test(key)) {
        const num = Number(key);
        if (num > 0) {
          lookup[num] =
            typeof val === 'string'
              ? val
              : val && typeof val === 'object'
              ? val.text || val.tafsir || ''
              : '';
        }
      }
    }
  }

  return lookup;
}

function sanitizeTafsirParagraphs(rawHtmlOrText) {
  if (!rawHtmlOrText || typeof rawHtmlOrText !== 'string') return [];

  let normalized = rawHtmlOrText
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|h[1-6]|li|blockquote)\s*>/gi, '\n\n')
    .replace(/<\s*(p|div|h[1-6]|li|blockquote)[^>]*>/gi, '');

  if (typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(`<div>${normalized}</div>`, 'text/html');
      normalized = doc.body.textContent || '';
    } catch {
      normalized = normalized.replace(/<[^>]+>/g, '');
    }
  } else {
    normalized = normalized.replace(/<[^>]+>/g, '');
  }

  return normalized
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((block) => block.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean);
}

// ============================================================================
// Constants & Typography Configurations
// ============================================================================
const ARABIC_FONTS = [
  { id: 'Amiri Quran', label: 'Amiri Quran', sample: 'بِسْمِ ٱللَّهِ' },
  { id: 'Noto Naskh Arabic', label: 'Noto Naskh', sample: 'بِسْمِ ٱللَّهِ' },
  { id: 'Scheherazade New', label: 'Scheherazade', sample: 'بِسْمِ ٱللَّهِ' },
];

const ARABIC_FONT_SIZES = [
  { id: 'S', label: 'S', className: 'text-2xl sm:text-[26px] leading-[2.4]' },
  { id: 'M', label: 'M', className: 'text-[28px] sm:text-[32px] leading-[2.4]' },
  { id: 'L', label: 'L', className: 'text-[32px] sm:text-[38px] leading-[2.4]' },
  { id: 'XL', label: 'XL', className: 'text-[38px] sm:text-[44px] leading-[2.4]' },
];

// ============================================================================
// Main Component
// ============================================================================
export default function QuranReader() {
  // Surah List & Selection
  const [surahList, setSurahList] = useState([]);
  const [selectedSurahNum, setSelectedSurahNum] = useState(1);
  const [surahSearch, setSurahSearch] = useState('');
  const [isSurahMenuOpen, setIsSurahMenuOpen] = useState(false);

  // Active Surah Content & Status
  const [surahData, setSurahData] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingSurah, setLoadingSurah] = useState(true);
  const [error, setError] = useState(null);
  const [isCachedSource, setIsCachedSource] = useState(false);

  // Reading Controls
  const [arabicFont, setArabicFont] = useState('Amiri Quran');
  const [arabicSize, setArabicSize] = useState('M');
  const [showBengali, setShowBengali] = useState(true);
  const [showSahih, setShowSahih] = useState(true);
  const [showYusufAli, setShowYusufAli] = useState(false);
  const [ayahJumpInput, setAyahJumpInput] = useState('');
  const [showMobileSettings, setShowMobileSettings] = useState(false);

  // On-Demand Tafsir State
  const [openTafsirAyahNum, setOpenTafsirAyahNum] = useState(null);
  const [tafsirLang, setTafsirLang] = useState('bn');
  const [tafsirCache, setTafsirCache] = useState({});
  const [loadingTafsirKey, setLoadingTafsirKey] = useState(null);
  const [tafsirErrorByKey, setTafsirErrorByKey] = useState({});

  // Audio Playback State
  const audioRef = useRef(null);
  const [playingAyahNum, setPlayingAyahNum] = useState(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [autoPlayNext, setAutoPlayNext] = useState(true);

  // Clipboard Feedback
  const [copiedAyahNum, setCopiedAyahNum] = useState(null);

  // Refs for DOM scrolling & dropdown outside click
  const ayahRefs = useRef({});
  const dropdownRef = useRef(null);

  // Inject Google Fonts dynamically if not already loaded in index.html
  useEffect(() => {
    const linkId = 'deenhub-quran-google-fonts';
    if (!document.getElementById(linkId)) {
      const link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.href =
        'https://' +
        'fonts.googleapis.com/css2?family=Amiri+Quran&family=Noto+Naskh+Arabic:wght@400;500;600;700&family=Scheherazade+New:wght@400;500;600;700&display=swap';
      document.head.appendChild(link);
    }
  }, []);

  // Close Surah dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsSurahMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 1. Load 114 Surah Directory (IndexedDB first, then AlQuran Cloud API)
  const fetchSurahList = useCallback(async () => {
    setLoadingList(true);
    try {
      const cachedList = await getFromDB('surah_list_v1');
      if (Array.isArray(cachedList) && cachedList.length === 114) {
        setSurahList(cachedList);
        setLoadingList(false);
        return;
      }

      const url = 'https://' + 'api.alquran.cloud/v1/surah';
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} while fetching Surah directory`);
      }
      const json = await response.json();
      if (json.code === 200 && Array.isArray(json.data)) {
        setSurahList(json.data);
        await saveToDB('surah_list_v1', json.data);
      } else {
        throw new Error('Unexpected API format for Surah list');
      }
    } catch (err) {
      console.error('Failed to load Surah list:', err);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    fetchSurahList();
  }, [fetchSurahList]);

  // 2. Load Active Multi-Edition Surah (IndexedDB first, then AlQuran Cloud API)
  const loadSurah = useCallback(async (surahNum) => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    setPlayingAyahNum(null);
    setIsAudioPlaying(false);
    setOpenTafsirAyahNum(null);
    setError(null);
    setLoadingSurah(true);
    setIsCachedSource(false);
    ayahRefs.current = {};

    const cacheKey = `surah_multi_v1_${surahNum}`;

    try {
      const cachedSurah = await getFromDB(cacheKey);
      if (cachedSurah && Array.isArray(cachedSurah.ayahs) && cachedSurah.ayahs.length > 0) {
        setSurahData(cachedSurah);
        setIsCachedSource(true);
        setLoadingSurah(false);
        return;
      }

      const endpoint =
        'https://' +
        'api.alquran.cloud/v1/surah/' +
        surahNum +
        '/editions/quran-uthmani,bn.bengali,en.sahih,en.yusufali,ar.alafasy';

      const response = await fetch(endpoint);
      if (!response.ok) {
        throw new Error(`Unable to load Surah ${surahNum} (Status ${response.status})`);
      }

      const json = await response.json();
      if (json.code !== 200 || !Array.isArray(json.data) || json.data.length < 5) {
        throw new Error('Incomplete edition data returned by AlQuran Cloud.');
      }

      const arabicEd = json.data[0];
      const bengaliEd = json.data[1];
      const sahihEd = json.data[2];
      const yusufEd = json.data[3];
      const audioEd = json.data[4];

      const bengaliMap = new Map(bengaliEd.ayahs.map((a) => [a.numberInSurah, a.text]));
      const sahihMap = new Map(sahihEd.ayahs.map((a) => [a.numberInSurah, a.text]));
      const yusufMap = new Map(yusufEd.ayahs.map((a) => [a.numberInSurah, a.text]));
      const audioMap = new Map(
        audioEd.ayahs.map((a) => [
          a.numberInSurah,
          a.audio || (Array.isArray(a.audioSecondary) && a.audioSecondary[0]) || '',
        ])
      );

      const mergedAyahs = arabicEd.ayahs.map((ayah) => {
        const numInSurah = ayah.numberInSurah;
        return {
          number: ayah.number,
          numberInSurah: numInSurah,
          juz: ayah.juz,
          page: ayah.page,
          ruku: ayah.ruku,
          sajda: ayah.sajda,
          arabic: stripLeadingBasmalah(ayah.text, surahNum, numInSurah),
          bengali: bengaliMap.get(numInSurah) || '',
          sahih: sahihMap.get(numInSurah) || '',
          yusufAli: yusufMap.get(numInSurah) || '',
          audio: audioMap.get(numInSurah) || '',
        };
      });

      const structuredSurah = {
        number: arabicEd.number,
        name: arabicEd.name,
        englishName: arabicEd.englishName,
        englishNameTranslation: arabicEd.englishNameTranslation,
        revelationType: arabicEd.revelationType,
        numberOfAyahs: arabicEd.numberOfAyahs,
        ayahs: mergedAyahs,
      };

      setSurahData(structuredSurah);
      await saveToDB(cacheKey, structuredSurah);
    } catch (err) {
      setError(
        err?.message ||
          'Network error while fetching Surah data. Please check your connection and retry.'
      );
    } finally {
      setLoadingSurah(false);
    }
  }, []);

  useEffect(() => {
    loadSurah(selectedSurahNum);
  }, [selectedSurahNum, loadSurah]);

  // Helper: fetch a URL and return parsed JSON or null if non-OK
  const fetchJsonOrNull = useCallback(async (url) => {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }, []);

  // 3. On-Demand Tafsir Loader (@v1.2.3 -> @main, slug fallback, single-ayah fallback)
  const ensureTafsirLoaded = useCallback(
    async (surahNum, langCode, targetAyahNum = null, forceRefresh = false) => {
      const edition = TAFSIR_EDITIONS[langCode] || TAFSIR_EDITIONS.bn;
      const primarySlug = edition.slug;
      const memoryKey = `${primarySlug}_${surahNum}`;
      const dbKey = 'tafsir_v1_' + primarySlug + '_' + surahNum;

      const existingMap =
        !forceRefresh && tafsirCache[memoryKey] ? tafsirCache[memoryKey] : null;

      // If we already have the Surah map (and either no specific ayah requested or ayah already present)
      if (
        existingMap &&
        (targetAyahNum === null ||
          Object.prototype.hasOwnProperty.call(existingMap, Number(targetAyahNum)))
      ) {
        setTafsirErrorByKey((prev) => {
          const next = { ...prev };
          delete next[memoryKey];
          return next;
        });
        return existingMap;
      }

      setLoadingTafsirKey(memoryKey);
      setTafsirErrorByKey((prev) => {
        const next = { ...prev };
        delete next[memoryKey];
        return next;
      });

      try {
        let mapData = existingMap ? { ...existingMap } : null;

        if (!mapData && !forceRefresh) {
          const cachedFromDb = await getFromDB(dbKey);
          if (cachedFromDb && typeof cachedFromDb === 'object') {
            mapData = { ...cachedFromDb };
          }
        }

        const slugsToTry = [primarySlug];
        if (edition.fallbackSlug && edition.fallbackSlug !== primarySlug) {
          slugsToTry.push(edition.fallbackSlug);
        }
        const refsToTry = ['v1.2.3', 'main'];

        // Try Surah-level endpoint across candidate slugs and tag refs if mapData is empty
        if (!mapData || Object.keys(mapData).length === 0) {
          let foundSurahMap = null;
          for (const slug of slugsToTry) {
            for (const ref of refsToTry) {
              const surahBaseUrl = buildTafsirSurahBaseUrl(slug, surahNum, ref);
              const json = await fetchJsonOrNull(`${surahBaseUrl}.json`);
              const normalized = normalizeTafsirJson(json);
              if (Object.keys(normalized).length > 0) {
                foundSurahMap = normalized;
                break;
              }
            }
            if (foundSurahMap) break;
          }
          if (foundSurahMap) {
            mapData = foundSurahMap;
          }
        }

        // Single-ayah fallback if Surah-level failed/yielded 0 entries or specific ayah is missing
        const ayahNumToFetch = Number(targetAyahNum);
        const needsSingleAyah =
          !Number.isNaN(ayahNumToFetch) &&
          ayahNumToFetch > 0 &&
          (!mapData ||
            Object.keys(mapData).length === 0 ||
            !Object.prototype.hasOwnProperty.call(mapData, ayahNumToFetch));

        if (needsSingleAyah) {
          let singleText = null;
          for (const slug of slugsToTry) {
            for (const ref of refsToTry) {
              const baseUrl = buildTafsirSurahBaseUrl(slug, surahNum, ref);
              const ayahJson = await fetchJsonOrNull(`${baseUrl}/${ayahNumToFetch}.json`);
              if (ayahJson && typeof ayahJson.text === 'string' && ayahJson.text.trim()) {
                singleText = ayahJson.text;
                break;
              }
              const normAyah = normalizeTafsirJson(ayahJson, ayahNumToFetch);
              if (normAyah[ayahNumToFetch]) {
                singleText = normAyah[ayahNumToFetch];
                break;
              }
            }
            if (singleText !== null) break;
          }

          if (singleText !== null) {
            mapData = {
              ...(mapData || {}),
              [ayahNumToFetch]: singleText,
            };
          }
        }

        if (!mapData || Object.keys(mapData).length === 0) {
          throw new Error(
            'Tafsir unavailable offline or network request failed. Please retry.'
          );
        }

        await saveToDB(dbKey, mapData);
        setTafsirCache((prev) => ({ ...prev, [memoryKey]: mapData }));
        setLoadingTafsirKey(null);
        return mapData;
      } catch (err) {
        const message =
          err?.message ||
          'Tafsir unavailable offline or network request failed. Please retry.';
        setTafsirErrorByKey((prev) => ({ ...prev, [memoryKey]: message }));
        setLoadingTafsirKey(null);
        return null;
      }
    },
    [tafsirCache, fetchJsonOrNull]
  );

  // Trigger Tafsir load when opening or switching Tafsir language while open
  useEffect(() => {
    if (openTafsirAyahNum !== null) {
      ensureTafsirLoaded(selectedSurahNum, tafsirLang, openTafsirAyahNum, false);
    }
  }, [openTafsirAyahNum, selectedSurahNum, tafsirLang, ensureTafsirLoaded]);

  const handleToggleTafsir = useCallback(
    (ayahNumber) => {
      setOpenTafsirAyahNum((prev) => {
        if (prev === ayahNumber) {
          return null;
        }
        ensureTafsirLoaded(selectedSurahNum, tafsirLang, ayahNumber, false);
        return ayahNumber;
      });
    },
    [ensureTafsirLoaded, selectedSurahNum, tafsirLang]
  );

  const handleSwitchTafsirLang = useCallback(
    (nextLang) => {
      setTafsirLang(nextLang);
      if (openTafsirAyahNum !== null) {
        ensureTafsirLoaded(selectedSurahNum, nextLang, openTafsirAyahNum, false);
      }
    },
    [ensureTafsirLoaded, openTafsirAyahNum, selectedSurahNum]
  );

  // Filtered Surah List for Searchable Dropdown
  const filteredSurahs = useMemo(() => {
    const q = surahSearch.trim().toLowerCase();
    if (!q) return surahList;
    return surahList.filter(
      (s) =>
        String(s.number) === q ||
        String(s.number).includes(q) ||
        s.englishName.toLowerCase().includes(q) ||
        s.englishNameTranslation.toLowerCase().includes(q) ||
        s.name.includes(q)
    );
  }, [surahList, surahSearch]);

  // Active Surah Meta
  const currentSurahMeta = useMemo(() => {
    if (surahData) return surahData;
    return (
      surahList.find((s) => s.number === selectedSurahNum) || {
        number: selectedSurahNum,
        name: 'سُورَةُ ٱلْفَاتِحَةِ',
        englishName: 'Al-Faatiha',
        englishNameTranslation: 'The Opening',
        revelationType: 'Meccan',
        numberOfAyahs: 7,
      }
    );
  }, [surahData, surahList, selectedSurahNum]);

  // Active Font Size Class
  const activeFontSizeClass = useMemo(() => {
    return (
      ARABIC_FONT_SIZES.find((item) => item.id === arabicSize)?.className ||
      ARABIC_FONT_SIZES[1].className
    );
  }, [arabicSize]);

  // Smooth Scroll to Specific Ayah
  const scrollToAyah = useCallback((ayahNumber) => {
    const targetEl = ayahRefs.current[ayahNumber];
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []);

  // Handle Ayah Jump Form / Select
  const handleAyahJump = (e) => {
    e.preventDefault();
    const num = parseInt(ayahJumpInput, 10);
    if (!surahData || Number.isNaN(num)) return;
    if (num >= 1 && num <= surahData.numberOfAyahs) {
      scrollToAyah(num);
    }
  };

  // Play or Pause a Specific Ayah
  const handleToggleAyahAudio = useCallback(
    async (ayah) => {
      const audioEl = audioRef.current;
      if (!audioEl || !ayah.audio) return;

      if (playingAyahNum === ayah.numberInSurah) {
        if (isAudioPlaying) {
          audioEl.pause();
          setIsAudioPlaying(false);
        } else {
          try {
            await audioEl.play();
            setIsAudioPlaying(true);
          } catch {
            setIsAudioPlaying(false);
          }
        }
        return;
      }

      setPlayingAyahNum(ayah.numberInSurah);
      setIsAudioPlaying(true);
      scrollToAyah(ayah.numberInSurah);

      audioEl.src = ayah.audio;
      audioEl.load();
      try {
        await audioEl.play();
      } catch {
        setIsAudioPlaying(false);
      }
    },
    [playingAyahNum, isAudioPlaying, scrollToAyah]
  );

  // Audio Ended Handler -> Auto-Advance to Next Ayah
  const handleAudioEnded = useCallback(async () => {
    if (!surahData || playingAyahNum === null) {
      setIsAudioPlaying(false);
      return;
    }

    if (!autoPlayNext) {
      setIsAudioPlaying(false);
      return;
    }

    const nextAyahNum = playingAyahNum + 1;
    const nextAyah = surahData.ayahs.find((a) => a.numberInSurah === nextAyahNum);

    if (nextAyah && nextAyah.audio && audioRef.current) {
      setPlayingAyahNum(nextAyah.numberInSurah);
      setIsAudioPlaying(true);
      scrollToAyah(nextAyah.numberInSurah);

      audioRef.current.src = nextAyah.audio;
      audioRef.current.load();
      try {
        await audioRef.current.play();
      } catch {
        setIsAudioPlaying(false);
      }
    } else {
      setIsAudioPlaying(false);
      setPlayingAyahNum(null);
    }
  }, [surahData, playingAyahNum, autoPlayNext, scrollToAyah]);

  // Copy Ayah Arabic + Active Translations + Reference
  const handleCopyAyah = async (ayah) => {
    const lines = [ayah.arabic];

    if (showBengali && ayah.bengali) {
      lines.push(`\nবাংলা: ${ayah.bengali}`);
    }
    if (showSahih && ayah.sahih) {
      lines.push(`\nSahih International: ${ayah.sahih}`);
    }
    if (showYusufAli && ayah.yusufAli) {
      lines.push(`\nYusuf Ali: ${ayah.yusufAli}`);
    }

    lines.push(
      `\n— Surah ${currentSurahMeta.englishName} (${selectedSurahNum}:${ayah.numberInSurah}) | DeenHub BD`
    );

    const formattedText = lines.join('\n');

    try {
      await navigator.clipboard.writeText(formattedText);
      setCopiedAyahNum(ayah.numberInSurah);
      setTimeout(() => {
        setCopiedAyahNum((prev) => (prev === ayah.numberInSurah ? null : prev));
      }, 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = formattedText;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedAyahNum(ayah.numberInSurah);
      setTimeout(() => {
        setCopiedAyahNum((prev) => (prev === ayah.numberInSurah ? null : prev));
      }, 2000);
    }
  };

  // Navigate Previous / Next Surah
  const goToSurah = (num) => {
    if (num < 1 || num > 114) return;
    setSelectedSurahNum(num);
    setAyahJumpInput('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const atLeastOneTranslationActive = showBengali || showSahih || showYusufAli;
  const activeTafsirEdition = TAFSIR_EDITIONS[tafsirLang] || TAFSIR_EDITIONS.bn;
  const activeTafsirKey = `${activeTafsirEdition.slug}_${selectedSurahNum}`;

  return (
    <div className="min-h-screen bg-stone-100 text-stone-800 pb-16 selection:bg-emerald-800 selection:text-amber-200">
      {/* Shared Single Audio Element */}
      <audio
        ref={audioRef}
        preload="none"
        onEnded={handleAudioEnded}
        onPause={() => setIsAudioPlaying(false)}
        onPlay={() => setIsAudioPlaying(true)}
        onError={() => setIsAudioPlaying(false)}
      />

      {/* =====================================================================
          Top Emerald Header & Sticky Control Bar
      ===================================================================== */}
      <header className="sticky top-0 z-30 bg-emerald-950 text-white shadow-lg border-b border-emerald-800/80">
        {/* Brand & Status Sub-bar */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-3 pb-2.5 flex items-center justify-between gap-3 border-b border-emerald-900/90">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-800 to-teal-900 border border-amber-400/40 flex items-center justify-center shadow-inner">
              <BookOpen className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                  Al-Qur&apos;an Al-Kareem
                </h1>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-400/15 text-amber-300 border border-amber-400/30">
                  DeenHub BD
                </span>
              </div>
              <p className="text-[11px] text-emerald-200/80">
                Uthmani Script • বাংলা ও English • Mishary Alafasy Audio
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Offline Ready / Cache Status Badge */}
            {isCachedSource && !loadingSurah && (
              <span
                title="Loaded instantaneously from IndexedDB offline cache"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-900/90 text-emerald-200 border border-emerald-700/70"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-300" />
                <span className="hidden md:inline">Offline Cached</span>
              </span>
            )}

            {/* Auto-Play Next Ayah Toggle */}
            <button
              type="button"
              onClick={() => setAutoPlayNext((prev) => !prev)}
              title="Automatically play the next Ayah when current recitation ends"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition border ${
                autoPlayNext
                  ? 'bg-emerald-800/90 text-amber-300 border-amber-400/40 shadow-sm'
                  : 'bg-emerald-900/60 text-emerald-300/70 border-emerald-800 hover:text-white'
              }`}
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Auto-play</span>
              <span className="text-[10px] uppercase font-bold">
                {autoPlayNext ? 'ON' : 'OFF'}
              </span>
            </button>

            {/* Mobile Settings Drawer Button */}
            <button
              type="button"
              onClick={() => setShowMobileSettings((prev) => !prev)}
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-900 text-amber-300 border border-emerald-700 hover:bg-emerald-800 transition"
              aria-label="Toggle reading settings"
            >
              <Settings2 className="w-4 h-4" />
              <span>Settings</span>
            </button>
          </div>
        </div>

        {/* Primary Controls Bar */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            {/* Left Group: Searchable Surah Selector + Ayah Jump */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 flex-1">
              {/* Searchable Surah Dropdown */}
              <div className="relative flex-1 min-w-[230px]" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsSurahMenuOpen((prev) => !prev)}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-emerald-900/90 hover:bg-emerald-800/90 text-left border border-emerald-700/80 focus:outline-none focus:ring-2 focus:ring-amber-400/70 transition"
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-amber-400/20 text-amber-300 text-xs font-bold shrink-0">
                      {currentSurahMeta.number}
                    </span>
                    <div className="truncate">
                      <span className="text-sm font-semibold text-white">
                        {currentSurahMeta.englishName}
                      </span>{' '}
                      <span className="text-xs text-amber-300/90 font-medium">
                        ({currentSurahMeta.name})
                      </span>
                      <span className="text-xs text-emerald-300/80 hidden sm:inline">
                        {' '}
                        — {currentSurahMeta.numberOfAyahs} Ayahs
                      </span>
                    </div>
                  </div>
                  <ChevronRight
                    className={`w-4 h-4 text-amber-300 shrink-0 transition-transform ${
                      isSurahMenuOpen ? 'rotate-90' : ''
                    }`}
                  />
                </button>

                {/* Dropdown Panel */}
                {isSurahMenuOpen && (
                  <div className="absolute left-0 right-0 mt-2 bg-white text-stone-800 rounded-2xl shadow-2xl border border-stone-200 overflow-hidden z-50">
                    <div className="p-2.5 bg-stone-50 border-b border-stone-200">
                      <div className="relative">
                        <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={surahSearch}
                          onChange={(e) => setSurahSearch(e.target.value)}
                          placeholder="Search Surah by name, meaning, or number (1-114)..."
                          autoFocus
                          className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                        />
                      </div>
                    </div>

                    <div className="max-h-72 overflow-y-auto divide-y divide-stone-100">
                      {loadingList && surahList.length === 0 ? (
                        <div className="p-4 text-center text-sm text-stone-500">
                          Loading 114 Surahs...
                        </div>
                      ) : filteredSurahs.length === 0 ? (
                        <div className="p-4 text-center text-sm text-stone-500">
                          No Surah matches &ldquo;{surahSearch}&rdquo;
                        </div>
                      ) : (
                        filteredSurahs.map((surah) => {
                          const isSelected = surah.number === selectedSurahNum;
                          return (
                            <button
                              key={surah.number}
                              type="button"
                              onClick={() => {
                                setSelectedSurahNum(surah.number);
                                setIsSurahMenuOpen(false);
                                setSurahSearch('');
                                setAyahJumpInput('');
                              }}
                              className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition ${
                                isSelected
                                  ? 'bg-emerald-50 text-emerald-950 font-semibold'
                                  : 'hover:bg-stone-50 text-stone-800'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                                    isSelected
                                      ? 'bg-emerald-800 text-amber-300'
                                      : 'bg-stone-100 text-stone-600'
                                  }`}
                                >
                                  {surah.number}
                                </span>
                                <div className="truncate">
                                  <div className="text-sm truncate">
                                    {surah.number}. {surah.englishName}{' '}
                                    <span className="text-emerald-800 font-medium">
                                      ({surah.name})
                                    </span>{' '}
                                    <span className="text-xs text-stone-500 font-normal">
                                      — {surah.numberOfAyahs} Ayahs
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-stone-500">
                                    {surah.englishNameTranslation} • {surah.revelationType}
                                  </div>
                                </div>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Ayah Quick Jump */}
              <form
                onSubmit={handleAyahJump}
                className="flex items-center bg-emerald-900/90 border border-emerald-700/80 rounded-xl overflow-hidden shrink-0"
              >
                <label htmlFor="ayah-jump-select" className="sr-only">
                  Jump to Ayah
                </label>
                <div className="pl-2.5 pr-1 text-amber-300/90 flex items-center">
                  <Hash className="w-3.5 h-3.5" />
                </div>
                <select
                  id="ayah-jump-select"
                  value={ayahJumpInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAyahJumpInput(val);
                    const num = parseInt(val, 10);
                    if (!Number.isNaN(num)) {
                      scrollToAyah(num);
                    }
                  }}
                  className="bg-transparent text-white text-xs sm:text-sm py-2 pr-2.5 focus:outline-none cursor-pointer"
                >
                  <option value="" className="bg-emerald-950 text-white">
                    Jump Ayah...
                  </option>
                  {Array.from(
                    { length: currentSurahMeta.numberOfAyahs || 7 },
                    (_, idx) => idx + 1
                  ).map((num) => (
                    <option key={num} value={num} className="bg-emerald-950 text-white">
                      Ayah {num}
                    </option>
                  ))}
                </select>
              </form>
            </div>

            {/* Right Group (Desktop): Font Switcher & Size Controls */}
            <div className="hidden lg:flex items-center gap-2.5">
              {/* Arabic Font Switcher */}
              <div className="flex items-center bg-emerald-900/80 p-1 rounded-xl border border-emerald-800">
                <span className="px-2 text-emerald-300/80" title="Arabic Script Font">
                  <Type className="w-3.5 h-3.5" />
                </span>
                {ARABIC_FONTS.map((font) => (
                  <button
                    key={font.id}
                    type="button"
                    onClick={() => setArabicFont(font.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                      arabicFont === font.id
                        ? 'bg-amber-400 text-emerald-950 font-semibold shadow-sm'
                        : 'text-emerald-100 hover:text-white'
                    }`}
                  >
                    {font.label}
                  </button>
                ))}
              </div>

              {/* Font Size Adjuster */}
              <div className="flex items-center bg-emerald-900/80 p-1 rounded-xl border border-emerald-800">
                {ARABIC_FONT_SIZES.map((sz) => (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() => setArabicSize(sz.id)}
                    className={`w-7 h-7 rounded-lg text-xs font-bold transition ${
                      arabicSize === sz.id
                        ? 'bg-emerald-700 text-amber-300 border border-amber-400/40'
                        : 'text-emerald-200/80 hover:text-white'
                    }`}
                  >
                    {sz.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Translation Pills & Mobile Expanded Settings */}
          <div
            className={`${
              showMobileSettings ? 'flex' : 'hidden lg:flex'
            } flex-col lg:flex-row lg:items-center justify-between gap-3 pt-3 mt-3 border-t border-emerald-900/90`}
          >
            {/* Translation Toggle Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300/90 mr-1">
                <Languages className="w-3.5 h-3.5 text-amber-300" />
                <span>Translations:</span>
              </span>

              <button
                type="button"
                onClick={() => setShowBengali((prev) => !prev)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition border ${
                  showBengali
                    ? 'bg-amber-400 text-emerald-950 border-amber-300 font-semibold shadow-sm'
                    : 'bg-emerald-900/70 text-emerald-200 border-emerald-700/80 hover:border-emerald-500'
                }`}
              >
                বাংলা (Muhiuddin Khan)
              </button>

              <button
                type="button"
                onClick={() => setShowSahih((prev) => !prev)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition border ${
                  showSahih
                    ? 'bg-amber-400 text-emerald-950 border-amber-300 font-semibold shadow-sm'
                    : 'bg-emerald-900/70 text-emerald-200 border-emerald-700/80 hover:border-emerald-500'
                }`}
              >
                English (Sahih Intl)
              </button>

              <button
                type="button"
                onClick={() => setShowYusufAli((prev) => !prev)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition border ${
                  showYusufAli
                    ? 'bg-amber-400 text-emerald-950 border-amber-300 font-semibold shadow-sm'
                    : 'bg-emerald-900/70 text-emerald-200 border-emerald-700/80 hover:border-emerald-500'
                }`}
              >
                English (Yusuf Ali)
              </button>
            </div>

            {/* Mobile Font & Size Controls */}
            <div className="flex lg:hidden flex-wrap items-center gap-2">
              <div className="flex items-center bg-emerald-900/80 p-1 rounded-xl border border-emerald-800">
                {ARABIC_FONTS.map((font) => (
                  <button
                    key={font.id}
                    type="button"
                    onClick={() => setArabicFont(font.id)}
                    className={`px-2 py-1 rounded-lg text-xs font-medium transition ${
                      arabicFont === font.id
                        ? 'bg-amber-400 text-emerald-950 font-semibold'
                        : 'text-emerald-100'
                    }`}
                  >
                    {font.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center bg-emerald-900/80 p-1 rounded-xl border border-emerald-800">
                {ARABIC_FONT_SIZES.map((sz) => (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() => setArabicSize(sz.id)}
                    className={`w-7 h-7 rounded-lg text-xs font-bold transition ${
                      arabicSize === sz.id
                        ? 'bg-emerald-700 text-amber-300 border border-amber-400/40'
                        : 'text-emerald-200'
                    }`}
                  >
                    {sz.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* =====================================================================
          Main Reading Container
      ===================================================================== */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        {/* Surah Header Card */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 text-white p-6 sm:p-8 shadow-xl border border-emerald-800 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/60 border border-amber-400/30 text-amber-300 text-xs font-semibold mb-3">
                <span>Surah {currentSurahMeta.number} of 114</span>
                <span>•</span>
                <span>{currentSurahMeta.revelationType}</span>
                <span>•</span>
                <span>{currentSurahMeta.numberOfAyahs} Ayahs</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {currentSurahMeta.englishName}
              </h2>
              <p className="text-sm sm:text-base text-emerald-200 mt-1">
                {currentSurahMeta.englishNameTranslation}
              </p>
            </div>

            <div className="text-right">
              <p
                dir="rtl"
                style={{ fontFamily: `'${arabicFont}', serif` }}
                className="text-3xl sm:text-4xl text-amber-300 leading-relaxed"
              >
                {currentSurahMeta.name}
              </p>
            </div>
          </div>
        </section>

        {/* ===================================================================
            Dedicated Isti'adha & Basmalah Calligraphic Banner
        =================================================================== */}
        <section
          aria-label="Istiadha and Basmalah"
          className="rounded-3xl bg-white border border-amber-300/60 shadow-sm px-5 py-6 sm:py-7 mb-6 text-center relative overflow-hidden"
        >
          <div className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-widest text-emerald-800/80 mb-3">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Seeking Refuge &amp; Opening</span>
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
          </div>

          {/* Isti'adha (Always Displayed) */}
          <p
            dir="rtl"
            lang="ar"
            style={{ fontFamily: `'${arabicFont}', serif` }}
            className="text-xl sm:text-2xl text-emerald-900 leading-[2.2]"
          >
            {ISTIADHA_TEXT}
          </p>

          {/* Basmalah (Displayed for every Surah except Surah 9 At-Tawbah) */}
          {selectedSurahNum !== 9 && (
            <div className="mt-3 pt-3 border-t border-stone-100">
              <p
                dir="rtl"
                lang="ar"
                style={{ fontFamily: `'${arabicFont}', serif` }}
                className="text-2xl sm:text-3xl text-emerald-950 leading-[2.3]"
              >
                {BASMALAH_TEXT}
              </p>
            </div>
          )}
        </section>

        {/* ===================================================================
            Error State with Retry Button
        =================================================================== */}
        {error && !loadingSurah && (
          <div className="rounded-2xl bg-white border border-red-200 p-6 sm:p-8 text-center shadow-sm my-6">
            <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-3">
              {typeof navigator !== 'undefined' && !navigator.onLine ? (
                <WifiOff className="w-6 h-6" />
              ) : (
                <AlertCircle className="w-6 h-6" />
              )}
            </div>
            <h3 className="text-lg font-bold text-stone-900">
              Could Not Load Surah {selectedSurahNum}
            </h3>
            <p className="text-sm text-stone-600 max-w-md mx-auto mt-1.5">{error}</p>
            <button
              type="button"
              onClick={() => loadSurah(selectedSurahNum)}
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-sm font-semibold shadow-sm transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-amber-300" />
              <span>Retry Loading Surah</span>
            </button>
          </div>
        )}

        {/* ===================================================================
            Skeleton Loading State
        =================================================================== */}
        {loadingSurah && (
          <div className="space-y-4" aria-busy="true" aria-label="Loading Ayahs">
            {[1, 2, 3, 4].map((skeletonIdx) => (
              <div
                key={skeletonIdx}
                className="rounded-2xl bg-white p-6 border border-stone-200/80 shadow-sm animate-pulse"
              >
                <div className="flex items-center justify-between mb-5">
                  <div className="h-7 w-20 bg-stone-200 rounded-lg" />
                  <div className="flex gap-2">
                    <div className="h-8 w-8 bg-stone-200 rounded-lg" />
                    <div className="h-8 w-8 bg-stone-200 rounded-lg" />
                  </div>
                </div>
                <div className="space-y-3 mb-6">
                  <div className="h-7 bg-stone-200 rounded-lg w-full" />
                  <div className="h-7 bg-stone-200 rounded-lg w-4/5 ml-auto" />
                </div>
                <div className="space-y-2.5 pt-4 border-t border-stone-100">
                  <div className="h-4 bg-stone-200 rounded w-11/12" />
                  <div className="h-4 bg-stone-200 rounded w-3/4" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ===================================================================
            Ayah Reading List
        =================================================================== */}
        {!loadingSurah && !error && surahData && (
          <div className="space-y-4">
            {surahData.ayahs.map((ayah) => {
              const isCurrentAyah = playingAyahNum === ayah.numberInSurah;
              const isPlayingNow = isCurrentAyah && isAudioPlaying;
              const isCopied = copiedAyahNum === ayah.numberInSurah;
              const isTafsirOpen = openTafsirAyahNum === ayah.numberInSurah;

              const isTafsirLoading = loadingTafsirKey === activeTafsirKey;
              const tafsirError = tafsirErrorByKey[activeTafsirKey];
              const surahTafsirMap = tafsirCache[activeTafsirKey];
              const rawTafsirText = surahTafsirMap
                ? surahTafsirMap[ayah.numberInSurah]
                : undefined;
              const tafsirParagraphs = sanitizeTafsirParagraphs(rawTafsirText);

              return (
                <article
                  key={ayah.numberInSurah}
                  ref={(el) => {
                    ayahRefs.current[ayah.numberInSurah] = el;
                  }}
                  id={`ayah-${ayah.numberInSurah}`}
                  className={`rounded-2xl bg-white p-5 sm:p-7 border transition-all duration-200 shadow-sm ${
                    isCurrentAyah
                      ? 'ring-2 ring-emerald-500 bg-emerald-50/40 border-emerald-400'
                      : 'border-stone-200/90 hover:border-emerald-300/80'
                  }`}
                >
                  {/* Top Action Bar of Ayah Card */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-stone-100">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex items-center justify-center px-3 py-1 rounded-xl bg-emerald-950 text-amber-300 text-xs font-bold tracking-wide shadow-xs">
                        {selectedSurahNum}:{ayah.numberInSurah}
                      </span>
                      <span className="text-[11px] font-medium text-stone-400 hidden sm:inline">
                        Juz {ayah.juz} • Page {ayah.page}
                      </span>
                      {isPlayingNow && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-900">
                          <Volume2 className="w-3 h-3 text-emerald-700 animate-pulse" />
                          <span>Reciting</span>
                        </span>
                      )}
                    </div>

                    {/* Play/Pause, Tafsir & Copy Buttons */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleAyahAudio(ayah)}
                        disabled={!ayah.audio}
                        aria-label={
                          isPlayingNow
                            ? `Pause Ayah ${ayah.numberInSurah}`
                            : `Play Ayah ${ayah.numberInSurah}`
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                          isPlayingNow
                            ? 'bg-emerald-900 text-amber-300 shadow-sm'
                            : 'bg-stone-100 hover:bg-emerald-900 text-stone-700 hover:text-amber-300'
                        } disabled:opacity-40 disabled:cursor-not-allowed`}
                      >
                        {isPlayingNow ? (
                          <>
                            <Pause className="w-3.5 h-3.5" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            <span>Play</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleTafsir(ayah.numberInSurah)}
                        aria-expanded={isTafsirOpen}
                        aria-label={`Toggle Tafsir for Ayah ${ayah.numberInSurah}`}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                          isTafsirOpen
                            ? 'bg-emerald-900 text-amber-300 shadow-sm'
                            : 'bg-stone-100 hover:bg-emerald-900 text-stone-700 hover:text-amber-300'
                        }`}
                      >
                        <BookMarked className="w-3.5 h-3.5" />
                        <span>Tafsir</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyAyah(ayah)}
                        aria-label={`Copy Ayah ${ayah.numberInSurah}`}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                          isCopied
                            ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                            : 'bg-stone-100 hover:bg-stone-200/80 text-stone-700'
                        }`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Arabic Uthmani Text */}
                  <div className="py-2">
                    <p
                      dir="rtl"
                      lang="ar"
                      style={{ fontFamily: `'${arabicFont}', serif` }}
                      className={`text-right text-stone-950 font-normal tracking-normal ${activeFontSizeClass}`}
                    >
                      {ayah.arabic}{' '}
                      <span className="inline-flex items-center justify-center mx-1 px-2 py-0.5 text-lg sm:text-xl text-emerald-900 bg-amber-300/25 border border-amber-500/40 rounded-full select-none align-middle">
                        ﴿{toArabicIndicDigits(ayah.numberInSurah)}﴾
                      </span>
                    </p>
                  </div>

                  {/* Translations Stack */}
                  {atLeastOneTranslationActive && (
                    <div className="mt-5 pt-4 border-t border-stone-100 space-y-3.5">
                      {showBengali && ayah.bengali && (
                        <div className="pl-3.5 border-l-2 border-emerald-700">
                          <span className="block text-[11px] font-semibold uppercase tracking-wider text-emerald-800 mb-0.5">
                            বাংলা • মুহিউদ্দীন খান
                          </span>
                          <p
                            lang="bn"
                            className="text-base sm:text-[17px] text-stone-800 leading-relaxed"
                          >
                            {ayah.bengali}
                          </p>
                        </div>
                      )}

                      {showSahih && ayah.sahih && (
                        <div className="pl-3.5 border-l-2 border-amber-500">
                          <span className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-0.5">
                            Sahih International
                          </span>
                          <p className="text-sm sm:text-[15.5px] text-stone-700 leading-relaxed">
                            {ayah.sahih}
                          </p>
                        </div>
                      )}

                      {showYusufAli && ayah.yusufAli && (
                        <div className="pl-3.5 border-l-2 border-teal-700">
                          <span className="block text-[11px] font-semibold uppercase tracking-wider text-teal-800 mb-0.5">
                            Abdullah Yusuf Ali
                          </span>
                          <p className="text-sm sm:text-[15px] text-stone-600 leading-relaxed italic">
                            {ayah.yusufAli}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Expandable On-Demand Tafsir Panel */}
                  {isTafsirOpen && (
                    <div
                      role="region"
                      aria-label={`Tafsir for Surah ${selectedSurahNum} Ayah ${ayah.numberInSurah}`}
                      className="mt-5 rounded-2xl bg-emerald-50/60 border border-emerald-200/90 p-4 sm:p-5"
                    >
                      {/* Panel Header */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3.5 border-b border-emerald-200/70">
                        <div className="flex items-center gap-2">
                          <BookMarked className="w-4 h-4 text-emerald-800 shrink-0" />
                          <h3 className="text-xs sm:text-sm font-bold text-emerald-950">
                            {activeTafsirEdition.title} • {selectedSurahNum}:{ayah.numberInSurah}
                          </h3>
                        </div>

                        <div className="flex items-center gap-2">
                          {/* Tafsir Language Toggle Pills */}
                          <div className="flex items-center bg-white p-0.5 rounded-xl border border-emerald-200">
                            <button
                              type="button"
                              onClick={() => handleSwitchTafsirLang('bn')}
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                                tafsirLang === 'bn'
                                  ? 'bg-emerald-900 text-amber-300'
                                  : 'text-stone-700 hover:text-emerald-950'
                              }`}
                            >
                              বাংলা
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSwitchTafsirLang('en')}
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                                tafsirLang === 'en'
                                  ? 'bg-emerald-900 text-amber-300'
                                  : 'text-stone-700 hover:text-emerald-950'
                              }`}
                            >
                              English
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => setOpenTafsirAyahNum(null)}
                            aria-label="Close Tafsir panel"
                            className="p-1.5 rounded-xl bg-white hover:bg-emerald-900 text-stone-600 hover:text-amber-300 border border-emerald-200 transition cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Tafsir Loading Skeleton */}
                      {isTafsirLoading && (
                        <div className="space-y-2.5 py-2 animate-pulse">
                          <div className="h-4 bg-emerald-200/60 rounded w-full" />
                          <div className="h-4 bg-emerald-200/60 rounded w-11/12" />
                          <div className="h-4 bg-emerald-200/60 rounded w-4/5" />
                        </div>
                      )}

                      {/* Tafsir Error State */}
                      {!isTafsirLoading && tafsirError && (
                        <div className="rounded-xl bg-white border border-red-200 p-4 text-center">
                          <p className="text-xs sm:text-sm font-medium text-red-700">
                            {tafsirError}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              ensureTafsirLoaded(
                                selectedSurahNum,
                                tafsirLang,
                                ayah.numberInSurah,
                                true
                              )
                            }
                            className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-semibold transition cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5 text-amber-300" />
                            <span>Retry Tafsir</span>
                          </button>
                        </div>
                      )}

                      {/* Tafsir Commentary Body */}
                      {!isTafsirLoading && !tafsirError && surahTafsirMap && (
                        <div>
                          {tafsirParagraphs.length > 0 ? (
                            <div
                              lang={activeTafsirEdition.lang}
                              className="space-y-3 text-sm sm:text-[15.5px] text-stone-800 leading-relaxed"
                            >
                              {tafsirParagraphs.map((para, pIdx) => (
                                <p key={pIdx}>{para}</p>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs sm:text-sm text-stone-600 italic">
                              Commentary for this Ayah is combined with the preceding/following
                              verse in this edition.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {/* ===================================================================
            Bottom Previous / Next Surah Navigation
        =================================================================== */}
        <nav
          aria-label="Surah Pagination"
          className="mt-8 pt-6 border-t border-stone-200 flex items-center justify-between gap-4"
        >
          <button
            type="button"
            onClick={() => goToSurah(selectedSurahNum - 1)}
            disabled={selectedSurahNum <= 1}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-white hover:bg-emerald-950 text-stone-800 hover:text-white border border-stone-300 hover:border-emerald-950 text-sm font-semibold shadow-sm transition disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 text-amber-500" />
            <span>Previous Surah</span>
          </button>

          <div className="hidden sm:flex flex-col items-center text-center">
            <span className="text-xs font-semibold text-emerald-900">
              {currentSurahMeta.englishName}
            </span>
            <span className="text-[11px] text-stone-500">
              Surah {selectedSurahNum} of 114
            </span>
          </div>

          <button
            type="button"
            onClick={() => goToSurah(selectedSurahNum + 1)}
            disabled={selectedSurahNum >= 114}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-emerald-950 hover:bg-emerald-900 text-white border border-emerald-900 text-sm font-semibold shadow-sm transition disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <span>Next Surah</span>
            <ChevronRight className="w-4 h-4 text-amber-300" />
          </button>
        </nav>
      </main>
    </div>
  );
}