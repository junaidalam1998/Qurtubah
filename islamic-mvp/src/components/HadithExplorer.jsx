import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  BookMarked,
  Search,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  Hash,
  Layers,
  Grid,
  X,
  CheckCircle2,
  WifiOff,
  Filter,
  Sparkles,
} from 'lucide-react';

// ============================================================================
// IndexedDB Offline Cache Helpers (DeenHubHadithDB -> hadith_cache)
// ============================================================================
const DB_NAME = 'DeenHubHadithDB';
const DB_VERSION = 1;
const STORE_NAME = 'hadith_cache';

function openHadithDB() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is not supported in this browser.'));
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
    request.onerror = () => reject(request.error || new Error('Failed to open DeenHubHadithDB'));
  });
}

async function getFromDB(key) {
  try {
    const db = await openHadithDB();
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
    const db = await openHadithDB();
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
// CDN Endpoints & Collection Definitions
// ============================================================================
const BASE_URL = 'https://' + 'cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/';
const INFO_URL = 'https://' + 'cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/info.json';

const COLLECTIONS = [
  {
    id: 'bukhari',
    name: 'Sahih al-Bukhari',
    bengaliName: 'সহীহ বুখারী',
  },
  {
    id: 'muslim',
    name: 'Sahih Muslim',
    bengaliName: 'সহীহ মুসলিম',
  },
  {
    id: 'abudawud',
    name: 'Sunan Abu Dawud',
    bengaliName: 'সুনান আবূ দাউদ',
  },
  {
    id: 'tirmidhi',
    name: 'Jami at-Tirmidhi',
    bengaliName: 'জামে আত-তিরমিযী',
  },
];

function extractHadithsArray(json) {
  if (!json) return [];
  if (Array.isArray(json.hadiths)) return json.hadiths;
  if (Array.isArray(json)) return json;
  return [];
}

function normalizeCollectionMetadata(rawInfo, collectionId) {
  const colObj = rawInfo?.[collectionId] || {};
  const meta = colObj.metadata || colObj || {};
  const rawSections = meta.sections || {};
  const sectionDetails = meta.section_details || {};

  const chapters = Object.entries(rawSections)
    .map(([secId, title]) => {
      const cleanTitle = String(title || '').trim();
      const details = sectionDetails[secId] || {};
      return {
        id: String(secId),
        numericId: Number(secId),
        title: cleanTitle,
        firstHadith: details.hadithnumber_first ?? null,
        lastHadith: details.hadithnumber_last ?? null,
        firstArabic: details.arabicnumber_first ?? null,
        lastArabic: details.arabicnumber_last ?? null,
      };
    })
    // Exclude empty section "0" if its title is blank
    .filter((ch) => !(ch.id === '0' && !ch.title))
    .sort((a, b) => a.numericId - b.numericId);

  return {
    collectionName:
      meta.name ||
      COLLECTIONS.find((c) => c.id === collectionId)?.name ||
      collectionId,
    chapters,
    sectionDetails,
  };
}

// ============================================================================
// Main Component
// ============================================================================
export default function HadithExplorer() {
  // Collection & Metadata State
  const [selectedCollection, setSelectedCollection] = useState('bukhari');
  const [infoData, setInfoData] = useState(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [metaError, setMetaError] = useState(null);
  const [metaFromCache, setMetaFromCache] = useState(false);

  // Active Chapter & Hadith State
  const [selectedSectionId, setSelectedSectionId] = useState(null);
  const [hadiths, setHadiths] = useState([]);
  const [loadingSection, setLoadingSection] = useState(true);
  const [sectionError, setSectionError] = useState(null);
  const [sectionFromCache, setSectionFromCache] = useState(false);

  // Language Mode: 'both' | 'bn' | 'en'
  const [langMode, setLangMode] = useState('both');

  // Search, Browser & Jump Controls
  const [chapterSearch, setChapterSearch] = useState('');
  const [isChapterBrowserOpen, setIsChapterBrowserOpen] = useState(false);
  const [withinChapterFilter, setWithinChapterFilter] = useState('');
  const [jumpInput, setJumpInput] = useState('');
  const [jumpNotice, setJumpNotice] = useState(null);
  const [highlightedHadithNum, setHighlightedHadithNum] = useState(null);

  // Copy Feedback State
  const [copiedHadithNum, setCopiedHadithNum] = useState(null);

  // Refs for smooth scrolling to a target Hadith card
  const hadithCardRefs = useRef({});

  const activeCollectionMeta = useMemo(() => {
    return (
      COLLECTIONS.find((c) => c.id === selectedCollection) || COLLECTIONS[0]
    );
  }, [selectedCollection]);

  // 1. Fetch & Cache info.json Metadata
  const loadMetadata = useCallback(async () => {
    setLoadingMeta(true);
    setMetaError(null);
    setMetaFromCache(false);

    const cacheKey = 'hadith_info_v1';

    try {
      const cached = await getFromDB(cacheKey);
      if (cached && typeof cached === 'object') {
        setInfoData(cached);
        setMetaFromCache(true);
        setLoadingMeta(false);
        return;
      }

      const res = await fetch(INFO_URL);
      if (!res.ok) {
        throw new Error(`Failed to fetch Hadith metadata (HTTP ${res.status})`);
      }
      const json = await res.json();
      setInfoData(json);
      await saveToDB(cacheKey, json);
    } catch (err) {
      setMetaError(
        err?.message ||
          'Unable to load collection chapters. Please check your internet connection.'
      );
    } finally {
      setLoadingMeta(false);
    }
  }, []);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  // Normalized Chapters for Active Collection
  const collectionMeta = useMemo(() => {
    if (!infoData) {
      return {
        collectionName: activeCollectionMeta.name,
        chapters: [],
        sectionDetails: {},
      };
    }
    return normalizeCollectionMetadata(infoData, selectedCollection);
  }, [infoData, selectedCollection, activeCollectionMeta.name]);

  const chapters = collectionMeta.chapters;

  // Set default chapter when collection or chapters load
  useEffect(() => {
    if (chapters.length === 0) return;
    const exists = chapters.some((ch) => ch.id === String(selectedSectionId));
    if (!exists) {
      // Prefer section "1" if available, otherwise first available chapter
      const firstSec = chapters.find((ch) => ch.id === '1') || chapters[0];
      setSelectedSectionId(firstSec.id);
    }
  }, [chapters, selectedSectionId]);

  const currentChapterIndex = useMemo(() => {
    return chapters.findIndex((ch) => ch.id === String(selectedSectionId));
  }, [chapters, selectedSectionId]);

  const currentChapter = useMemo(() => {
    if (currentChapterIndex >= 0) return chapters[currentChapterIndex];
    return {
      id: String(selectedSectionId || '1'),
      numericId: Number(selectedSectionId || 1),
      title: 'Chapter',
      firstHadith: null,
      lastHadith: null,
    };
  }, [chapters, currentChapterIndex, selectedSectionId]);

  // Filtered chapters for Chapter Browser / Search
  const filteredChapters = useMemo(() => {
    const q = chapterSearch.trim().toLowerCase();
    if (!q) return chapters;
    return chapters.filter(
      (ch) =>
        ch.title.toLowerCase().includes(q) ||
        String(ch.id) === q ||
        `chapter ${ch.id}`.includes(q) ||
        (ch.firstHadith !== null && String(ch.firstHadith).includes(q)) ||
        (ch.lastHadith !== null && String(ch.lastHadith).includes(q))
    );
  }, [chapters, chapterSearch]);

  // 2. Load Active Chapter in Both Bangla & English via Promise.allSettled()
  const loadChapterHadiths = useCallback(
    async (collectionId, sectionId, targetHadithToScroll = null) => {
      if (!collectionId || !sectionId) return;

      setLoadingSection(true);
      setSectionError(null);
      setSectionFromCache(false);
      hadithCardRefs.current = {};

      const cacheKey = `${collectionId}-sec-${sectionId}`;

      const finalizeLoadedList = (mergedList) => {
        setHadiths(mergedList);
        setLoadingSection(false);
        if (targetHadithToScroll !== null) {
          setTimeout(() => {
            const el = hadithCardRefs.current[targetHadithToScroll];
            if (el) {
              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
              setHighlightedHadithNum(targetHadithToScroll);
            }
          }, 120);
        }
      };

      try {
        const cachedChapter = await getFromDB(cacheKey);
        if (Array.isArray(cachedChapter) && cachedChapter.length > 0) {
          setSectionFromCache(true);
          finalizeLoadedList(cachedChapter);
          return;
        }

        const benUrl = `${BASE_URL}ben-${collectionId}/sections/${sectionId}.json`;
        const engUrl = `${BASE_URL}eng-${collectionId}/sections/${sectionId}.json`;

        const [benResult, engResult] = await Promise.allSettled([
          fetch(benUrl).then((r) => {
            if (!r.ok) throw new Error(`Bengali section HTTP ${r.status}`);
            return r.json();
          }),
          fetch(engUrl).then((r) => {
            if (!r.ok) throw new Error(`English section HTTP ${r.status}`);
            return r.json();
          }),
        ]);

        const benRejected = benResult.status === 'rejected';
        const engRejected = engResult.status === 'rejected';

        if (benRejected && engRejected) {
          throw new Error(
            `Could not load Chapter ${sectionId} (${benResult.reason?.message || 'Network error'})`
          );
        }

        const benHadiths = benRejected ? [] : extractHadithsArray(benResult.value);
        const engHadiths = engRejected ? [] : extractHadithsArray(engResult.value);

        const benMap = new Map(
          benHadiths.map((h) => [String(h.hadithnumber), h])
        );
        const engMap = new Map(
          engHadiths.map((h) => [String(h.hadithnumber), h])
        );

        // Preserve ordered union of hadithnumbers across Bengali and English
        const orderedNumbers = [];
        const seen = new Set();

        for (const h of benHadiths) {
          const key = String(h.hadithnumber);
          if (!seen.has(key)) {
            seen.add(key);
            orderedNumbers.push(key);
          }
        }
        for (const h of engHadiths) {
          const key = String(h.hadithnumber);
          if (!seen.has(key)) {
            seen.add(key);
            orderedNumbers.push(key);
          }
        }

        const merged = orderedNumbers.map((numStr) => {
          const bItem = benMap.get(numStr);
          const eItem = engMap.get(numStr);
          const grades =
            (Array.isArray(eItem?.grades) && eItem.grades.length > 0 && eItem.grades) ||
            (Array.isArray(bItem?.grades) && bItem.grades.length > 0 && bItem.grades) ||
            [];

          return {
            hadithnumber: eItem?.hadithnumber ?? bItem?.hadithnumber ?? numStr,
            arabicnumber: eItem?.arabicnumber ?? bItem?.arabicnumber ?? null,
            bengaliText: (bItem?.text || '').trim(),
            englishText: (eItem?.text || '').trim(),
            grades,
          };
        });

        if (merged.length === 0) {
          throw new Error(`No hadiths found in Chapter ${sectionId}.`);
        }

        await saveToDB(cacheKey, merged);
        finalizeLoadedList(merged);
      } catch (err) {
        setSectionError(
          err?.message || 'Failed to load hadiths for this chapter. Please retry.'
        );
        setLoadingSection(false);
      }
    },
    []
  );

  useEffect(() => {
    if (selectedSectionId) {
      loadChapterHadiths(selectedCollection, selectedSectionId, null);
    }
  }, [selectedCollection, selectedSectionId, loadChapterHadiths]);

  // Filter hadiths within the active chapter
  const visibleHadiths = useMemo(() => {
    const q = withinChapterFilter.trim().toLowerCase();
    if (!q) return hadiths;
    return hadiths.filter(
      (h) =>
        String(h.hadithnumber).toLowerCase().includes(q) ||
        h.bengaliText.toLowerCase().includes(q) ||
        h.englishText.toLowerCase().includes(q)
    );
  }, [hadiths, withinChapterFilter]);

  // 3. Direct Hadith Number Jump (#)
  const handleJumpToHadith = async (e) => {
    e.preventDefault();
    setJumpNotice(null);
    setHighlightedHadithNum(null);

    const parsed = Number(jumpInput.trim());
    if (!jumpInput.trim() || Number.isNaN(parsed)) {
      setJumpNotice({
        type: 'error',
        text: 'Please enter a valid Hadith number.',
      });
      return;
    }

    // Search section_details first for exact range match
    const detailsEntries = Object.entries(collectionMeta.sectionDetails || {});
    let matchedSectionId = null;

    for (const [secId, det] of detailsEntries) {
      const first = Number(det?.hadithnumber_first);
      const last = Number(det?.hadithnumber_last);
      if (!Number.isNaN(first) && !Number.isNaN(last) && parsed >= first && parsed <= last) {
        matchedSectionId = String(secId);
        break;
      }
    }

    // Fallback: check chapters array ranges
    if (!matchedSectionId) {
      for (const ch of chapters) {
        const first = Number(ch.firstHadith);
        const last = Number(ch.lastHadith);
        if (!Number.isNaN(first) && !Number.isNaN(last) && parsed >= first && parsed <= last) {
          matchedSectionId = ch.id;
          break;
        }
      }
    }

    if (!matchedSectionId) {
      // Determine valid collection bounds if available
      let minNum = Infinity;
      let maxNum = -Infinity;
      for (const [, det] of detailsEntries) {
        const f = Number(det?.hadithnumber_first);
        const l = Number(det?.hadithnumber_last);
        if (!Number.isNaN(f) && f < minNum) minNum = f;
        if (!Number.isNaN(l) && l > maxNum) maxNum = l;
      }

      const rangeHint =
        Number.isFinite(minNum) && Number.isFinite(maxNum)
          ? ` Valid range in ${activeCollectionMeta.name}: #${minNum} – #${maxNum}.`
          : '';

      setJumpNotice({
        type: 'error',
        text: `Hadith #${parsed} was not found in ${activeCollectionMeta.name}.${rangeHint}`,
      });
      return;
    }

    setWithinChapterFilter('');
    setJumpNotice({
      type: 'info',
      text: `Jumping to Hadith #${parsed} in Chapter ${matchedSectionId}...`,
    });

    if (String(selectedSectionId) === matchedSectionId) {
      const el = hadithCardRefs.current[parsed] || hadithCardRefs.current[String(parsed)];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setHighlightedHadithNum(parsed);
      } else {
        await loadChapterHadiths(selectedCollection, matchedSectionId, parsed);
      }
    } else {
      setSelectedSectionId(matchedSectionId);
      await loadChapterHadiths(selectedCollection, matchedSectionId, parsed);
    }
  };

  // Switch Collection cleanly
  const handleSelectCollection = (colId) => {
    if (colId === selectedCollection) return;
    setSelectedCollection(colId);
    setSelectedSectionId(null);
    setChapterSearch('');
    setWithinChapterFilter('');
    setJumpNotice(null);
    setHighlightedHadithNum(null);
    setIsChapterBrowserOpen(false);
  };

  // Select Chapter from Dropdown or Browser
  const handleSelectChapter = (secId) => {
    setSelectedSectionId(String(secId));
    setWithinChapterFilter('');
    setJumpNotice(null);
    setHighlightedHadithNum(null);
    setIsChapterBrowserOpen(false);
  };

  // Previous / Next Chapter Navigation
  const canGoPrevChapter = currentChapterIndex > 0;
  const canGoNextChapter =
    currentChapterIndex >= 0 && currentChapterIndex < chapters.length - 1;

  const goToPrevChapter = () => {
    if (!canGoPrevChapter) return;
    const prev = chapters[currentChapterIndex - 1];
    setSelectedSectionId(prev.id);
    setWithinChapterFilter('');
    setJumpNotice(null);
    setHighlightedHadithNum(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goToNextChapter = () => {
    if (!canGoNextChapter) return;
    const next = chapters[currentChapterIndex + 1];
    setSelectedSectionId(next.id);
    setWithinChapterFilter('');
    setJumpNotice(null);
    setHighlightedHadithNum(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Copy Formatted Hadith
  const handleCopyHadith = async (hadith) => {
    const parts = [
      `${activeCollectionMeta.name} • Hadith #${hadith.hadithnumber} (Chapter ${currentChapter.id}: ${currentChapter.title})`,
    ];

    if ((langMode === 'both' || langMode === 'bn') && hadith.bengaliText) {
      parts.push(`\nবাংলা:\n${hadith.bengaliText}`);
    }

    if ((langMode === 'both' || langMode === 'en') && hadith.englishText) {
      parts.push(`\nEnglish:\n${hadith.englishText}`);
    }

    if (Array.isArray(hadith.grades) && hadith.grades.length > 0) {
      const gradeSummary = hadith.grades
        .map((g) => `${g.name || 'Scholar'}: ${g.grade || ''}`.trim())
        .join(' | ');
      parts.push(`\nGrading: ${gradeSummary}`);
    }

    parts.push('\n— DeenHub BD');

    const textToCopy = parts.join('\n');

    try {
      await navigator.clipboard.writeText(textToCopy);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = textToCopy;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }

    setCopiedHadithNum(hadith.hadithnumber);
    setTimeout(() => {
      setCopiedHadithNum((prev) =>
        prev === hadith.hadithnumber ? null : prev
      );
    }, 2000);
  };

  const isOfflineCacheActive = metaFromCache || sectionFromCache;

  return (
    <div className="min-h-screen bg-stone-100 text-stone-800 pb-16 selection:bg-emerald-800 selection:text-amber-200">
      {/* =====================================================================
          Top Emerald & Gold Header Bar
      ===================================================================== */}
      <header className="sticky top-0 z-30 bg-emerald-950 text-white shadow-lg border-b border-emerald-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5">
          {/* Brand Title + Cache Badge + Language Toggle */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-3 border-b border-emerald-900/90">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-800 to-teal-900 border border-amber-400/40 flex items-center justify-center shadow-inner shrink-0">
                  <BookMarked className="w-5 h-5 text-amber-300" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                      Hadith Explorer
                    </h1>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-400/15 text-amber-300 border border-amber-400/30">
                      DeenHub BD
                    </span>
                    {isOfflineCacheActive && (
                      <span
                        title="Cached locally in IndexedDB for instant offline access"
                        className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-900 text-emerald-200 border border-emerald-700/70"
                      >
                        <CheckCircle2 className="w-3 h-3 text-amber-300" />
                        <span>Offline Ready</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-emerald-200/80">
                    Bilingual Bangla &amp; English Hadith Library by Chapter &amp; Number
                  </p>
                </div>
              </div>
            </div>

            {/* Bilingual Display Mode Switcher */}
            <div className="flex items-center gap-1 bg-emerald-900/90 p-1 rounded-xl border border-emerald-800 self-start md:self-auto">
              <button
                type="button"
                onClick={() => setLangMode('both')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  langMode === 'both'
                    ? 'bg-amber-400 text-emerald-950 shadow-sm'
                    : 'text-emerald-100 hover:text-white'
                }`}
              >
                Both (বাংলা + English)
              </button>
              <button
                type="button"
                onClick={() => setLangMode('bn')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  langMode === 'bn'
                    ? 'bg-amber-400 text-emerald-950 shadow-sm'
                    : 'text-emerald-100 hover:text-white'
                }`}
              >
                বাংলা Only
              </button>
              <button
                type="button"
                onClick={() => setLangMode('en')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  langMode === 'en'
                    ? 'bg-amber-400 text-emerald-950 shadow-sm'
                    : 'text-emerald-100 hover:text-white'
                }`}
              >
                English Only
              </button>
            </div>
          </div>

          {/* Collection Switcher Pills */}
          <div className="pt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-emerald-300/90 mr-1 flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-amber-300" />
              <span>Collection:</span>
            </span>
            {COLLECTIONS.map((col) => {
              const active = col.id === selectedCollection;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => handleSelectCollection(col.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition border cursor-pointer ${
                    active
                      ? 'bg-emerald-800 text-amber-300 border-amber-400/50 shadow-sm'
                      : 'bg-emerald-900/60 text-emerald-100 border-emerald-800 hover:bg-emerald-900 hover:text-white'
                  }`}
                >
                  <span>{col.name}</span>{' '}
                  <span className="opacity-75 font-normal">({col.bengaliName})</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* =====================================================================
          Main Content Area
      ===================================================================== */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6">
        {/* Chapter Selector, Browse All Chapters Button & Direct Hadith Jump */}
        <section className="rounded-3xl bg-white p-4 sm:p-6 shadow-sm border border-stone-200/90 mb-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            {/* Chapter Dropdown Selector */}
            <div className="lg:col-span-5">
              <label
                htmlFor="chapter-select"
                className="block text-xs font-bold uppercase tracking-wider text-emerald-900 mb-1.5"
              >
                Chapter / Book ({chapters.length} Chapters)
              </label>
              <select
                id="chapter-select"
                value={selectedSectionId || ''}
                onChange={(e) => handleSelectChapter(e.target.value)}
                disabled={loadingMeta || chapters.length === 0}
                className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 hover:bg-stone-100/80 border border-stone-300 text-sm font-medium text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 disabled:opacity-50"
              >
                {chapters.length === 0 ? (
                  <option value="">Loading chapters...</option>
                ) : (
                  chapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      Chapter {ch.id}: {ch.title}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Browse All Chapters Toggle */}
            <div className="lg:col-span-3">
              <button
                type="button"
                onClick={() => setIsChapterBrowserOpen((prev) => !prev)}
                className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition cursor-pointer ${
                  isChapterBrowserOpen
                    ? 'bg-emerald-950 text-amber-300 border-emerald-950'
                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-950 border-emerald-200'
                }`}
              >
                {isChapterBrowserOpen ? (
                  <>
                    <X className="w-4 h-4" />
                    <span>Close Chapter Grid</span>
                  </>
                ) : (
                  <>
                    <Grid className="w-4 h-4 text-emerald-700" />
                    <span>Browse All Chapters</span>
                  </>
                )}
              </button>
            </div>

            {/* Direct Hadith Number Jump (#) */}
            <div className="lg:col-span-4">
              <form onSubmit={handleJumpToHadith} className="flex items-center gap-2">
                <div className="relative flex-1">
                  <label htmlFor="hadith-jump-input" className="sr-only">
                    Jump to Hadith Number
                  </label>
                  <Hash className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="hadith-jump-input"
                    type="number"
                    min="1"
                    value={jumpInput}
                    onChange={(e) => setJumpInput(e.target.value)}
                    placeholder="Jump to Hadith # (e.g. 1, 50)"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-stone-50 border border-stone-300 text-sm text-stone-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-amber-300 text-sm font-bold shadow-xs transition cursor-pointer shrink-0"
                >
                  Go
                </button>
              </form>
            </div>
          </div>

          {/* Jump Feedback Notice */}
          {jumpNotice && (
            <div
              className={`mt-3.5 px-4 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2 ${
                jumpNotice.type === 'error'
                  ? 'bg-red-50 text-red-800 border border-red-200'
                  : 'bg-emerald-50 text-emerald-900 border border-emerald-200'
              }`}
            >
              <span>{jumpNotice.text}</span>
              <button
                type="button"
                onClick={() => setJumpNotice(null)}
                className="text-current opacity-70 hover:opacity-100 cursor-pointer"
                aria-label="Dismiss notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Collapsible Chapter / Subject Browser Grid */}
          {isChapterBrowserOpen && (
            <div className="mt-5 pt-5 border-t border-stone-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-base font-bold text-emerald-950">
                    {activeCollectionMeta.name} — All Chapters &amp; Subjects
                  </h2>
                  <p className="text-xs text-stone-500">
                    Filter by keyword (e.g., Prayer, Fasting, Zakat, Marriage) or chapter number
                  </p>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={chapterSearch}
                    onChange={(e) => setChapterSearch(e.target.value)}
                    placeholder="Filter chapters..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-stone-50 border border-stone-300 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              {filteredChapters.length === 0 ? (
                <div className="p-6 text-center text-sm text-stone-500 bg-stone-50 rounded-2xl border border-stone-200">
                  No chapters match &ldquo;{chapterSearch}&rdquo;.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-96 overflow-y-auto pr-1">
                  {filteredChapters.map((ch) => {
                    const isSelected = String(ch.id) === String(selectedSectionId);
                    const hasRange =
                      ch.firstHadith !== null && ch.lastHadith !== null;

                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => handleSelectChapter(ch.id)}
                        className={`p-3.5 rounded-2xl text-left border transition flex flex-col justify-between gap-2 cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-950 text-white border-emerald-950 shadow-md'
                            : 'bg-stone-50/80 hover:bg-emerald-50/70 text-stone-800 border-stone-200 hover:border-emerald-400'
                        }`}
                      >
                        <div>
                          <span
                            className={`inline-block text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md mb-1.5 ${
                              isSelected
                                ? 'bg-amber-400/20 text-amber-300'
                                : 'bg-emerald-100 text-emerald-900'
                            }`}
                          >
                            Chapter {ch.id}
                          </span>
                          <div className="text-sm font-semibold leading-snug">
                            {ch.title}
                          </div>
                        </div>

                        <div
                          className={`text-xs font-medium ${
                            isSelected ? 'text-emerald-200' : 'text-stone-500'
                          }`}
                        >
                          {hasRange
                            ? `Hadiths #${ch.firstHadith} – #${ch.lastHadith}`
                            : 'Tap to view chapter'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Metadata Error Banner */}
        {metaError && !loadingMeta && (
          <div className="rounded-2xl bg-white border border-red-200 p-6 text-center shadow-sm mb-6">
            <AlertCircle className="w-7 h-7 text-red-600 mx-auto mb-2" />
            <p className="text-sm font-semibold text-stone-900">{metaError}</p>
            <button
              type="button"
              onClick={loadMetadata}
              className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-900 text-white text-xs font-bold hover:bg-emerald-800 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-300" />
              <span>Retry Metadata</span>
            </button>
          </div>
        )}

        {/* Active Chapter Banner + Top Prev/Next + Within-Chapter Filter */}
        <section className="rounded-3xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 text-white p-5 sm:p-7 shadow-lg border border-emerald-800 mb-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-950/70 text-amber-300 border border-amber-400/30">
                  {activeCollectionMeta.name}
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-white/10 text-emerald-100">
                  Chapter {currentChapter.id}
                  {chapters.length > 0 ? ` of ${chapters.length}` : ''}
                </span>
                {currentChapter.firstHadith !== null &&
                  currentChapter.lastHadith !== null && (
                    <span className="text-xs text-emerald-200/90 font-medium">
                      Hadiths #{currentChapter.firstHadith} – #{currentChapter.lastHadith}
                    </span>
                  )}
              </div>

              <h2 className="text-xl sm:text-2xl font-bold text-white leading-snug">
                {currentChapter.title}
              </h2>
            </div>

            {/* Top Previous / Next Chapter Buttons */}
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={goToPrevChapter}
                disabled={!canGoPrevChapter || loadingSection}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-950/80 hover:bg-emerald-950 text-white text-xs font-semibold border border-emerald-700/80 transition disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 text-amber-300" />
                <span>Previous Chapter</span>
              </button>

              <button
                type="button"
                onClick={goToNextChapter}
                disabled={!canGoNextChapter || loadingSection}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-emerald-950 text-xs font-bold transition disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                <span>Next Chapter</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick Search Within Active Chapter */}
          <div className="mt-5 pt-4 border-t border-emerald-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Filter className="w-4 h-4 text-emerald-300/80 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={withinChapterFilter}
                onChange={(e) => setWithinChapterFilter(e.target.value)}
                placeholder="Search keyword or Hadith # in this chapter..."
                className="w-full pl-10 pr-8 py-2 rounded-xl bg-emerald-950/70 text-white placeholder-emerald-300/60 border border-emerald-700/80 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-400/70"
              />
              {withinChapterFilter && (
                <button
                  type="button"
                  onClick={() => setWithinChapterFilter('')}
                  aria-label="Clear chapter filter"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-emerald-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="text-xs text-emerald-200/90 font-medium">
              Showing{' '}
              <span className="text-amber-300 font-bold">
                {visibleHadiths.length}
              </span>{' '}
              of {hadiths.length} Hadiths in this chapter
            </div>
          </div>
        </section>

        {/* ===================================================================
            Error State with Retry Button
        =================================================================== */}
        {sectionError && !loadingSection && (
          <div className="rounded-3xl bg-white border border-red-200 p-8 text-center shadow-sm my-6">
            <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-3">
              {typeof navigator !== 'undefined' && !navigator.onLine ? (
                <WifiOff className="w-6 h-6" />
              ) : (
                <AlertCircle className="w-6 h-6" />
              )}
            </div>
            <h3 className="text-lg font-bold text-stone-900">
              Unable to Load Hadiths
            </h3>
            <p className="text-sm text-stone-600 max-w-md mx-auto mt-1.5">
              {sectionError}
            </p>
            <button
              type="button"
              onClick={() =>
                loadChapterHadiths(selectedCollection, selectedSectionId, null)
              }
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-sm font-semibold shadow-sm transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-amber-300" />
              <span>Retry Loading Chapter</span>
            </button>
          </div>
        )}

        {/* ===================================================================
            Skeleton Loading Cards
        =================================================================== */}
        {loadingSection && (
          <div className="space-y-4" aria-busy="true" aria-label="Loading Hadiths">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="rounded-2xl bg-white p-6 border border-stone-200/80 shadow-sm animate-pulse"
              >
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-stone-100">
                  <div className="h-7 w-44 bg-stone-200 rounded-xl" />
                  <div className="h-8 w-20 bg-stone-200 rounded-xl" />
                </div>
                <div className="space-y-2.5 mb-5">
                  <div className="h-4 bg-stone-200 rounded w-full" />
                  <div className="h-4 bg-stone-200 rounded w-11/12" />
                  <div className="h-4 bg-stone-200 rounded w-4/5" />
                </div>
                <div className="pt-4 border-t border-stone-100 space-y-2.5">
                  <div className="h-4 bg-stone-200 rounded w-11/12" />
                  <div className="h-4 bg-stone-200 rounded w-3/4" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ===================================================================
            Hadith Cards List
        =================================================================== */}
        {!loadingSection && !sectionError && (
          <>
            {visibleHadiths.length === 0 ? (
              <div className="rounded-2xl bg-white border border-stone-200 p-8 text-center shadow-sm">
                <p className="text-sm font-semibold text-stone-800">
                  No Hadiths match your filter &ldquo;{withinChapterFilter}&rdquo; in
                  this chapter.
                </p>
                <button
                  type="button"
                  onClick={() => setWithinChapterFilter('')}
                  className="mt-3 px-4 py-2 rounded-xl bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 transition cursor-pointer"
                >
                  Reset Chapter Filter
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {visibleHadiths.map((hadith) => {
                  const isCopied = copiedHadithNum === hadith.hadithnumber;
                  const isHighlighted =
                    String(highlightedHadithNum) === String(hadith.hadithnumber);

                  const showBn =
                    (langMode === 'both' || langMode === 'bn') &&
                    Boolean(hadith.bengaliText);
                  const showEn =
                    (langMode === 'both' || langMode === 'en') &&
                    Boolean(hadith.englishText);

                  return (
                    <article
                      key={`${selectedCollection}-${selectedSectionId}-${hadith.hadithnumber}`}
                      ref={(el) => {
                        hadithCardRefs.current[hadith.hadithnumber] = el;
                        hadithCardRefs.current[String(hadith.hadithnumber)] = el;
                      }}
                      className={`rounded-2xl bg-white p-5 sm:p-7 border transition-all duration-300 shadow-sm ${
                        isHighlighted
                          ? 'ring-2 ring-emerald-500 bg-emerald-50/40 border-emerald-400'
                          : 'border-stone-200/90 hover:border-emerald-300/80'
                      }`}
                    >
                      {/* Top Badge Row: Collection + Hadith # on Left, Chapter Tag & Copy on Right */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-stone-100">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-950 text-amber-300 text-xs font-bold tracking-wide">
                            <span>{activeCollectionMeta.name}</span>
                            <span>•</span>
                            <span>Hadith #{hadith.hadithnumber}</span>
                          </span>

                          {hadith.arabicnumber && (
                            <span className="text-[11px] font-medium text-stone-400">
                              Arabic Ref #{hadith.arabicnumber}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-stone-100 text-stone-600 border border-stone-200/80 max-w-[240px] truncate">
                            Ch. {currentChapter.id}: {currentChapter.title}
                          </span>

                          <button
                            type="button"
                            onClick={() => handleCopyHadith(hadith)}
                            aria-label={`Copy Hadith ${hadith.hadithnumber}`}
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

                      {/* Bilingual Hadith Text Body */}
                      <div className="space-y-4">
                        {showBn && (
                          <div>
                            {langMode === 'both' && (
                              <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-emerald-800 mb-1">
                                বাংলা অনুবাদ
                              </span>
                            )}
                            <p
                              lang="bn"
                              className="text-base sm:text-[17px] text-stone-900 leading-relaxed"
                            >
                              {hadith.bengaliText}
                            </p>
                          </div>
                        )}

                        {showBn && showEn && langMode === 'both' && (
                          <hr className="border-stone-100" />
                        )}

                        {showEn && (
                          <div>
                            {langMode === 'both' && (
                              <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-1">
                                English Translation
                              </span>
                            )}
                            <p className="text-sm sm:text-[16px] text-stone-700 leading-relaxed">
                              {hadith.englishText}
                            </p>
                          </div>
                        )}

                        {!showBn && !showEn && (
                          <p className="text-sm text-stone-500 italic">
                            Translation unavailable in the selected language mode for this
                            entry.
                          </p>
                        )}
                      </div>

                      {/* Scholar Gradings Footer */}
                      {Array.isArray(hadith.grades) && hadith.grades.length > 0 && (
                        <div className="mt-5 pt-3.5 border-t border-stone-100 flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500">
                            <Sparkles className="w-3 h-3 text-amber-500" />
                            <span>Grading:</span>
                          </span>
                          {hadith.grades.map((g, gIdx) => (
                            <span
                              key={`${hadith.hadithnumber}-grade-${gIdx}`}
                              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-emerald-950 border border-amber-300/70"
                            >
                              {g.name ? `${g.name}: ` : ''}
                              {g.grade || 'Authentic'}
                            </span>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ===================================================================
            Bottom Previous / Next Chapter Pagination
        =================================================================== */}
        <nav
          aria-label="Chapter Pagination"
          className="mt-8 pt-6 border-t border-stone-200 flex items-center justify-between gap-4"
        >
          <button
            type="button"
            onClick={goToPrevChapter}
            disabled={!canGoPrevChapter || loadingSection}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-white hover:bg-emerald-950 text-stone-800 hover:text-white border border-stone-300 hover:border-emerald-950 text-sm font-semibold shadow-sm transition disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 text-amber-500" />
            <span>Previous Chapter</span>
          </button>

          <div className="hidden sm:flex flex-col items-center text-center max-w-xs">
            <span className="text-xs font-bold text-emerald-950 truncate w-full">
              Chapter {currentChapter.id}: {currentChapter.title}
            </span>
            <span className="text-[11px] text-stone-500">
              {activeCollectionMeta.name}
            </span>
          </div>

          <button
            type="button"
            onClick={goToNextChapter}
            disabled={!canGoNextChapter || loadingSection}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-emerald-950 hover:bg-emerald-900 text-white border border-emerald-900 text-sm font-semibold shadow-sm transition disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <span>Next Chapter</span>
            <ChevronRight className="w-4 h-4 text-amber-300" />
          </button>
        </nav>
      </main>
    </div>
  );
}