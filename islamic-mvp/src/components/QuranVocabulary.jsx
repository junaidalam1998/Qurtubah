import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  Search,
  CheckCircle2,
  Circle,
  Layers,
  Sparkles,
  GraduationCap,
  ArrowRight,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Table2,
  Link2,
  Award,
  X,
  Compass
} from 'lucide-react';
import { QURANIC_VOCAB } from '../data/quranicVocab';

const STORAGE_KEY = 'qurtubah_mastered_vocab';
const ITEMS_PER_PAGE = 24;
const TOTAL_QURANIC_WORDS = 65949;

const BOOKLET_TRACKS = [
  {
    id: 'stage1_particles',
    label: 'Stage 1',
    labelBn: 'পর্যায় ১',
    title: 'Particles & Pronouns',
    titleBn: 'অব্যয় ও সর্বনাম',
    cumulativePercent: 41.1,
    stagePercent: 41.1,
    icon: Sparkles
  },
  {
    id: 'stage2_nouns',
    label: 'Stage 2',
    labelBn: 'পর্যায় ২',
    title: 'Essential Nouns',
    titleBn: 'প্রয়োজনীয় বিশেষ্য',
    cumulativePercent: 60.1,
    stagePercent: 19.0,
    icon: BookOpen
  },
  {
    id: 'stage3_mujarrad',
    label: 'Stage 3',
    labelBn: 'পর্যায় ৩',
    title: 'Triliteral Verbs',
    titleBn: 'ত্রি-অক্ষরী ক্রিয়া',
    cumulativePercent: 76.8,
    stagePercent: 16.7,
    icon: GraduationCap
  },
  {
    id: 'stage4_mazeed',
    label: 'Stage 4',
    labelBn: 'পর্যায় ৪',
    title: 'Derived Verbs',
    titleBn: 'উদ্ভূত ক্রিয়া',
    cumulativePercent: 85.2,
    stagePercent: 8.4,
    icon: Award
  }
];

// Track 0 — the original 36 Core Nahw/Sarf Starter Words (always available instantly).
const STARTER_TRACK = {
  id: 'stage0_starter',
  label: 'Core 36',
  labelBn: 'কোর ৩৬',
  title: 'Nahw / Sarf Starter Words',
  titleBn: 'নাহু / সরফ প্রাথমিক শব্দ',
  cumulativePercent: 0,
  stagePercent: 0,
  icon: Compass
};

function normalizeArabic(str) {
  if (!str) return '';
  return str
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[\u0622\u0623\u0625]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(/\s+/g, ' ')
    .trim();
}

function loadMasteredIds() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return new Set(parsed);
    return new Set();
  } catch {
    return new Set();
  }
}

function saveMasteredIds(idsSet) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...idsSet]));
  } catch {
    // Storage unavailable — degrade gracefully.
  }
}

function buildAyahUrl(surah, ayah) {
  return (
    'https://' +
    'quran.com/api/v4/verses/by_key/' +
    String(surah) +
    ':' +
    String(ayah) +
    '?words=true&word_fields=text_uthmani,transliteration,translation'
  );
}

export default function QuranVocabulary() {
  // Lazy-loaded extended dataset (VOCAB_85_TRACKS, SILAT_UL_FIL, FAALA_CONJUGATION_TABLES).
  const [extended, setExtended] = useState(null);
  const [extendedLoading, setExtendedLoading] = useState(true);

  const [masteredIds, setMasteredIds] = useState(() => loadMasteredIds());

  const [activeView, setActiveView] = useState('study');
  const [selectedTrackId, setSelectedTrackId] = useState('stage1_particles');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // Ayah Breakdown (Quran.com v4) state — preserved from v0.3.
  const [surahInput, setSurahInput] = useState(1);
  const [ayahInput, setAyahInput] = useState(1);
  const [ayahData, setAyahData] = useState(null);
  const [ayahLoading, setAyahLoading] = useState(false);
  const [ayahError, setAyahError] = useState('');

  // Verb conjugation modal target (handled in Part 6B).
  const [selectedVerbModal, setSelectedVerbModal] = useState(null);

  // Lazy-load the ~660-item dataset on mount so the initial render stays instant.
  useEffect(() => {
    let cancelled = false;
    setExtendedLoading(true);

    import('../data/vocab85/quranicVocab85')
      .then((mod) => {
        if (cancelled) return;
        setExtended({
          tracks: Array.isArray(mod.VOCAB_85_TRACKS)
            ? mod.VOCAB_85_TRACKS.reduce((byId, track) => {
                byId[track.id] = Array.isArray(track.items) ? track.items : [];
                return byId;
              }, {})
            : mod.VOCAB_85_TRACKS || {},
          silat: mod.SILAT_UL_FIL || [],
          faala: mod.FAALA_CONJUGATION_TABLES || null
        });
        setExtendedLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setExtended({ tracks: {}, silat: [], faala: null });
        setExtendedLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Persist mastery changes (backward-compatible with v0.3 storage key).
  useEffect(() => {
    saveMasteredIds(masteredIds);
  }, [masteredIds]);

  const toggleMastery = (id) => {
    setMasteredIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isMastered = (id) => masteredIds.has(id);

  const resetProgress = () => {
    if (
      window.confirm(
        'সব মুখস্থকৃত শব্দের অগ্রগতি মুছে ফেলতে চান? / Reset all mastered words?'
      )
    ) {
      setMasteredIds(new Set());
    }
  };

  // Build the combined track list: 4 booklet tracks + Core 36 starter track.
  const allTracks = useMemo(() => [...BOOKLET_TRACKS, STARTER_TRACK], []);

  const starterItems = useMemo(() => {
    if (!Array.isArray(QURANIC_VOCAB)) return [];
    return QURANIC_VOCAB.map((item, idx) => ({
      ...item,
      id: item.id || `starter_${idx + 1}`,
      category: item.category || 'Core Nahw & Sarf'
    }));
  }, []);

  // Unified accessor: returns items for a given track id.
  const getTrackItems = useMemo(() => {
    return (trackId) => {
      if (trackId === 'stage0_starter') return starterItems;
      if (!extended) return [];
      return extended.tracks?.[trackId] || [];
    };
  }, [extended, starterItems]);

  const activeTrack = useMemo(
    () => allTracks.find((t) => t.id === selectedTrackId) || allTracks[0],
    [allTracks, selectedTrackId]
  );

  // Cumulative Qur'an coverage: each booklet track contributes
  // (masteredInTrack / totalInTrack) * stagePercent toward 85.2%.
  const coverage = useMemo(() => {
    let unlockedPercent = 0;
    let totalMastered = 0;
    let totalTracked = 0;
    const perTrack = {};

    BOOKLET_TRACKS.forEach((track) => {
      const items = getTrackItems(track.id);
      const total = items.length;
      const mastered = items.filter((item) => masteredIds.has(item.id)).length;
      const ratio = total > 0 ? mastered / total : 0;
      unlockedPercent += ratio * track.stagePercent;
      totalMastered += mastered;
      totalTracked += total;
      perTrack[track.id] = { mastered, total, ratio };
    });

    // Starter track counts toward mastery totals but not the 85.2% goal.
    const starterMastered = starterItems.filter((item) =>
      masteredIds.has(item.id)
    ).length;
    totalMastered += starterMastered;
    totalTracked += starterItems.length;
    perTrack['stage0_starter'] = {
      mastered: starterMastered,
      total: starterItems.length,
      ratio: starterItems.length > 0 ? starterMastered / starterItems.length : 0
    };

    return {
      totalMastered,
      totalTracked,
      unlockedPercent: Math.min(unlockedPercent, 85.2),
      perTrack
    };
  }, [getTrackItems, starterItems, masteredIds]);

  // Category pills for the active track.
  const categories = useMemo(() => {
    const items = getTrackItems(selectedTrackId);
    const seen = new Set();
    const list = ['ALL'];
    items.forEach((item) => {
      if (item.category && !seen.has(item.category)) {
        seen.add(item.category);
        list.push(item.category);
      }
    });
    return list;
  }, [getTrackItems, selectedTrackId]);

  useEffect(() => {
    setSelectedCategory('ALL');
    setCurrentPage(1);
  }, [selectedTrackId]);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, searchQuery]);

  // Filtered items for Study + Flashcards.
  const filteredItems = useMemo(() => {
    const items = getTrackItems(selectedTrackId);
    const q = normalizeArabic(searchQuery);
    const qLower = searchQuery.trim().toLowerCase();

    return items.filter((item) => {
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) {
        return false;
      }
      if (!q && !qLower) return true;

      const arabicNorm = normalizeArabic(item.arabic || '');
      const arabicRaw = (item.arabic || '').toLowerCase();
      const english = (item.meaningEn || '').toLowerCase();
      const bengali = (item.meaningBn || '').toLowerCase();

      return (
        arabicNorm.includes(q) ||
        arabicRaw.includes(qLower) ||
        english.includes(qLower) ||
        bengali.includes(qLower)
      );
    });
  }, [getTrackItems, selectedTrackId, selectedCategory, searchQuery]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredItems.length / ITEMS_PER_PAGE)
  );
  const safePage = Math.min(currentPage, totalPages);
  const pagedItems = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredItems.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredItems, safePage]);

  const goToPage = (page) =>
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));

  // Fetch Ayah word-by-word breakdown from Quran.com v4.
  const fetchAyah = async () => {
    const surah = parseInt(surahInput, 10);
    const ayah = parseInt(ayahInput, 10);
    if (!surah || !ayah || surah < 1 || surah > 114 || ayah < 1) {
      setAyahError('সূরা ১–১১৪ এবং আয়াত ≥ ১ দিন।');
      return;
    }
    setAyahError('');
    setAyahLoading(true);
    setAyahData(null);
    try {
      const url = buildAyahUrl(surah, ayah);
      const res = await fetch(url);
      if (!res.ok) throw new Error('Bad response');
      const json = await res.json();
      setAyahData(json.verse || null);
    } catch {
      setAyahError(
        'আয়াত লোড করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন। / Could not load Ayah.'
      );
    } finally {
      setAyahLoading(false);
    }
  };

  const unlockedLabel = coverage.unlockedPercent.toFixed(1);

  const modeTabs = [
    { id: 'study', label: 'Study List', labelBn: 'শব্দতালিকা', icon: BookOpen },
    { id: 'flashcards', label: 'Flashcards', labelBn: 'ফ্ল্যাশকার্ড', icon: RotateCcw },
    { id: 'grammar', label: 'Grammar Tables', labelBn: 'ব্যাকরণ সারণি', icon: Table2 },
    { id: 'ayah', label: 'Ayah Breakdown', labelBn: 'আয়াত বিশ্লেষণ', icon: Link2 }
  ];

  return (
    <div className="min-h-screen bg-stone-50 text-stone-800 pb-16">
      <div className="mx-auto w-full max-w-6xl px-3 sm:px-5 pt-4">
        {/* ===================== ROYAL EMERALD HEADER BANNER ===================== */}
        <header className="bg-gradient-to-r from-emerald-800 via-emerald-900 to-teal-800 rounded-2xl p-5 shadow-md border border-amber-400/30">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-400/50 px-3 py-1 text-[11px] font-semibold tracking-wide text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />
                Qurtubah • قُرْطُبَة
              </span>
              <h1 className="mt-3 text-xl sm:text-2xl font-extrabold leading-tight !text-emerald-50">
                85% Qur&apos;anic Arabic Academy
              </h1>
              <p className="mt-1.5 text-sm text-emerald-100/90 leading-snug">
                Master 65,949 Qur&apos;anic word occurrences, verb conjugations
                &amp; Ayah syntax
              </p>
              <p
                className="mt-0.5 text-[13px] text-amber-200/90 leading-snug"
                dir="rtl"
                lang="ar"
              >
                কুরআনের ৮৫% শব্দভাণ্ডার, ক্রিয়া রূপ ও আয়াত বিশ্লেষণ
              </p>
            </div>
            <div className="hidden sm:flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-400/20 border border-amber-400/50">
              <BookOpen className="h-7 w-7 text-amber-300" />
            </div>
          </div>
        </header>

        {/* ===================== LIVE QUR'AN COMPREHENSION METER ===================== */}
        <section
          aria-label="Qur'an Comprehension Meter"
          className="mt-4 rounded-2xl bg-white border border-stone-200 shadow-sm p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-800/10 border border-emerald-800/20">
                <Layers className="h-4 w-4 text-emerald-800" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-stone-800">
                  Live Qur&apos;an Comprehension Meter
                </h2>
                <p className="text-[11px] text-stone-500">
                  আপনি কুরআনের কত অংশ বুঝতে পারছেন
                </p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-extrabold text-emerald-800 leading-none">
                {unlockedLabel}%
              </div>
              <div className="text-[11px] text-stone-500 mt-1">
                {coverage.totalMastered} mastered • {coverage.totalTracked} total
              </div>
            </div>
          </div>

          <div className="mt-3">
            <div className="relative h-3 w-full overflow-hidden rounded-full bg-stone-200">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-700 via-emerald-600 to-amber-400 transition-all duration-500"
                style={{
                  width: `${Math.min(
                    100,
                    (coverage.unlockedPercent / 85.2) * 100
                  )}%`
                }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-stone-500">
              <span>0%</span>
              <span className="font-semibold text-amber-600">
                {unlockedLabel}% unlocked of 85.2% goal ({TOTAL_QURANIC_WORDS.toLocaleString()} words)
              </span>
              <span>85.2%</span>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {BOOKLET_TRACKS.map((track) => {
              const stat = coverage.perTrack[track.id] || {
                mastered: 0,
                total: 0
              };
              const isActive = track.id === selectedTrackId;
              return (
                <div
                  key={track.id}
                  className={`rounded-xl border px-2.5 py-2 ${
                    isActive
                      ? 'border-amber-400/60 bg-amber-50'
                      : 'border-stone-200 bg-stone-50'
                  }`}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">
                    {track.label}
                  </div>
                  <div className="mt-0.5 text-[12px] font-bold text-stone-800 leading-tight">
                    {stat.mastered}/{stat.total}
                  </div>
                  <div className="text-[10px] text-stone-500">
                    +{track.stagePercent}% stage
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ===================== MODE TABS (4 views) ===================== */}
        <section className="mt-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl bg-stone-100 p-1.5 border border-stone-200">
            {modeTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveView(tab.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[12px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-emerald-800 text-emerald-50 shadow-sm'
                      : 'text-stone-600 hover:bg-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="leading-tight">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* ===================== HORIZONTAL TRACK SELECTOR PILLS ===================== */}
        {activeView !== 'grammar' && activeView !== 'ayah' && (
          <section className="mt-4" aria-label="Stage Tracks">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-bold text-stone-800">Stage Tracks</h2>
              <span className="text-[11px] text-stone-500">
                পর্যায় নির্বাচন করুন
              </span>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {allTracks.map((track) => {
                const isActive = track.id === selectedTrackId;
                const Icon = track.icon;
                const stat = coverage.perTrack[track.id] || {
                  mastered: 0,
                  total: 0
                };
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => setSelectedTrackId(track.id)}
                    className={`shrink-0 min-w-[140px] rounded-2xl border p-3 text-left transition-all ${
                      isActive
                        ? 'border-emerald-700 bg-gradient-to-br from-emerald-800 to-teal-800 shadow-md'
                        : 'border-stone-200 bg-white hover:border-amber-400/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider ${
                          isActive ? 'text-amber-300' : 'text-stone-500'
                        }`}
                      >
                        {track.label}
                      </span>
                      <Icon
                        className={`h-3.5 w-3.5 ${
                          isActive ? 'text-amber-300' : 'text-stone-400'
                        }`}
                      />
                    </div>
                    <div
                      className={`mt-1.5 text-[12.5px] font-bold leading-tight whitespace-nowrap ${
                        isActive ? '!text-emerald-50' : 'text-stone-800'
                      }`}
                    >
                      {track.title}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span
                        className={`text-[10px] font-medium ${
                          isActive ? 'text-emerald-100/90' : 'text-stone-500'
                        }`}
                      >
                        {stat.mastered}/{stat.total}
                      </span>
                      {track.cumulativePercent > 0 && (
                        <span
                          className={`text-[10px] font-extrabold ${
                            isActive ? 'text-amber-200' : 'text-emerald-700'
                          }`}
                        >
                          {track.cumulativePercent}%
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* ===================== SEARCH / CATEGORY FILTER BAR ===================== */}
        {(activeView === 'study' || activeView === 'flashcards') && (
          <section className="mt-4" aria-label="Search and Filter">
            <div className="rounded-2xl bg-white border border-stone-200 shadow-sm p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Arabic, English or বাংলা..."
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 py-2.5 pl-9 pr-9 text-[13px] text-stone-800 placeholder:text-stone-400 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1">
                {categories.map((cat) => {
                  const isActive = cat === selectedCategory;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                        isActive
                          ? 'border-emerald-700 bg-emerald-800 text-emerald-50'
                          : 'border-stone-200 bg-stone-50 text-stone-600 hover:border-amber-400/60 hover:bg-amber-50'
                      }`}
                    >
                      {cat === 'ALL' ? 'All' : cat}
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] text-stone-500">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                  <span>
                    {filteredItems.length} result
                    {filteredItems.length === 1 ? '' : 's'}
                    {activeView === 'study' && totalPages > 1
                      ? ` • page ${safePage}/${totalPages}`
                      : ''}
                  </span>
                </div>
                {coverage.totalMastered > 0 && (
                  <button
                    type="button"
                    onClick={resetProgress}
                    className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-semibold text-stone-600 hover:border-amber-400/60 hover:text-amber-700"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ===================== AYAH LOOKUP CONTROLS ===================== */}
        {activeView === 'ayah' && (
          <section className="mt-4" aria-label="Ayah Lookup">
            <div className="rounded-2xl bg-white border border-stone-200 shadow-sm p-3">
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                    Surah
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={114}
                    value={surahInput}
                    onChange={(e) => setSurahInput(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 bg-stone-50 py-2 px-3 text-[13px] text-stone-800 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                    Ayah
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={ayahInput}
                    onChange={(e) => setAyahInput(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 bg-stone-50 py-2 px-3 text-[13px] text-stone-800 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>
                <button
                  type="button"
                  onClick={fetchAyah}
                  disabled={ayahLoading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2.5 text-[12px] font-semibold text-emerald-50 hover:bg-emerald-900 disabled:opacity-60"
                >
                  <Link2 className="h-4 w-4" />
                  {ayahLoading ? 'Loading…' : 'Load'}
                </button>
              </div>
              {ayahError && (
                <p className="mt-2 text-[11px] font-medium text-amber-700">
                  {ayahError}
                </p>
              )}
            </div>
          </section>
        )}

        {/* ===================== 1. STUDY LIST VIEW ===================== */}
        {/* ===================== 1. STUDY LIST VIEW ===================== */}
        {activeView === 'study' && (
          <>
            {extendedLoading && selectedTrackId !== 'stage0_starter' ? (
              <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-stone-200 bg-white p-8 text-center">
                <div className="h-10 w-10 animate-spin rounded-full border-4 border-stone-200 border-t-emerald-700" />
                <p className="mt-3 text-sm font-semibold text-stone-700">
                  Loading vocabulary…
                </p>
                <p className="mt-1 text-[12px] text-stone-500">
                  শব্দভাণ্ডার লোড হচ্ছে…
                </p>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-8 text-center">
                <Search className="mx-auto h-8 w-8 text-stone-300" />
                <p className="mt-3 text-sm font-semibold text-stone-700">
                  No words match your search.
                </p>
                <p className="mt-1 text-[12px] text-stone-500">
                  আপনার অনুসন্ধানের সাথে কোনো শব্দ মেলেনি।
                </p>
              </div>
            ) : (
              <>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {pagedItems.map((item) => {
                    const mastered = isMastered(item.id);
                    return (
                      <article
                        key={item.id}
                        className={`relative rounded-2xl border p-4 shadow-sm transition-colors ${
                          mastered
                            ? 'border-emerald-600/50 bg-emerald-50/60'
                            : 'border-stone-200 bg-white'
                        }`}
                      >
                        {/* Top row: Arabic + mastered toggle */}
                        <div className="flex items-start justify-between gap-2">
                          <div
                            className="text-2xl sm:text-3xl leading-tight text-stone-900 font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                            dir="rtl"
                            lang="ar"
                          >
                            {item.arabic}
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleMastery(item.id)}
                            aria-label={
                              mastered ? 'Mark as not mastered' : 'Mark as mastered'
                            }
                            className={`shrink-0 rounded-full p-1 transition-colors ${
                              mastered
                                ? 'text-emerald-700 hover:bg-emerald-100'
                                : 'text-stone-300 hover:text-emerald-700 hover:bg-stone-100'
                            }`}
                          >
                            {mastered ? (
                              <CheckCircle2 className="h-5 w-5" />
                            ) : (
                              <Circle className="h-5 w-5" />
                            )}
                          </button>
                        </div>

                        {/* Meta badges */}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {item.pos && (
                            <span className="rounded-full bg-stone-100 border border-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                              {item.pos}
                            </span>
                          )}
                          {item.grammarTag && (
                            <span className="rounded-full bg-amber-50 border border-amber-400/50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                              {item.grammarTag}
                            </span>
                          )}
                          {typeof item.occurrences === 'number' && (
                            <span className="rounded-full bg-emerald-50 border border-emerald-600/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              {item.occurrences.toLocaleString()}× in Qur&apos;an
                            </span>
                          )}
                        </div>

                        {/* Meanings */}
                        <div className="mt-2.5">
                          <div className="text-[13px] font-semibold text-stone-800 leading-snug">
                            {item.meaningEn}
                          </div>
                          <div className="mt-0.5 text-[12px] text-stone-600 leading-snug">
                            {item.meaningBn}
                          </div>
                        </div>

                        {/* Grammar note (stage0 starter) */}
                        {item.grammarNote && (
                          <div className="mt-2 rounded-xl bg-stone-50 border border-stone-200 px-2.5 py-1.5 text-[11px] text-stone-600 leading-snug">
                            {item.grammarNote}
                          </div>
                        )}

                        {/* Verb 6-Forms button */}
                        {item.forms && (
                          <button
                            type="button"
                            onClick={() => setSelectedVerbModal(item)}
                            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-400/20 px-3 py-1.5 text-[11px] font-bold text-amber-800 hover:bg-amber-400/30"
                          >
                            <Table2 className="h-3.5 w-3.5" />
                            6 Forms • تصريف
                          </button>
                        )}
                      </article>
                    );
                  })}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="mt-5 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => goToPage(safePage - 1)}
                      disabled={safePage <= 1}
                      className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-[12px] font-semibold text-stone-700 hover:border-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Prev
                    </button>
                    <span className="px-2 text-[12px] font-semibold text-stone-600">
                      Page {safePage} of {totalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => goToPage(safePage + 1)}
                      disabled={safePage >= totalPages}
                      className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-[12px] font-semibold text-stone-700 hover:border-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Next
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* ===================== 2. FLASHCARDS VIEW ===================== */}
        {activeView === 'flashcards' && (
          <FlashcardsView
            items={filteredItems}
            masteredIds={masteredIds}
            toggleMastery={toggleMastery}
            onOpenVerbModal={setSelectedVerbModal}
          />
        )}

        {/* ===================== 3. GRAMMAR TABLES VIEW ===================== */}
        {activeView === 'grammar' && (
          <GrammarView
            extended={extended}
            extendedLoading={extendedLoading}
          />
        )}

        {/* ===================== 4. AYAH BREAKDOWN VIEW ===================== */}
        {activeView === 'ayah' && (
          <section className="mt-4" aria-label="Ayah Word-by-Word Breakdown">
            {ayahLoading && (
              <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
                <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-stone-200 border-t-emerald-700" />
                <p className="mt-3 text-sm font-semibold text-stone-700">
                  Fetching Ayah…
                </p>
              </div>
            )}

            {!ayahLoading && ayahData && (
              <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-bold text-stone-800">
                    Surah {ayahData.verse_key?.split(':')[0]} • Ayah{' '}
                    {ayahData.verse_key?.split(':')[1]}
                  </h2>
                  <span className="rounded-full bg-amber-400/20 border border-amber-400/50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700">
                    Quran.com v4
                  </span>
                </div>

                {ayahData.text_uthmani && (
                  <div
                    className="mb-4 rounded-xl bg-stone-50 border border-stone-200 p-4 text-2xl sm:text-3xl leading-loose text-stone-900 text-right font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                    dir="rtl"
                    lang="ar"
                  >
                    {ayahData.text_uthmani}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(ayahData.words || []).map((word) => (
                    <div
                      key={word.id}
                      className="rounded-xl border border-stone-200 bg-stone-50 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className="text-2xl leading-tight text-stone-900 font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                          dir="rtl"
                          lang="ar"
                        >
                          {word.text_uthmani}
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-600/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                          #{word.position}
                        </span>
                      </div>
                      {word.transliteration?.text && (
                        <div className="mt-1.5 text-[12px] font-medium text-amber-700 italic">
                          {word.transliteration.text}
                        </div>
                      )}
                      {word.translation?.text && (
                        <div className="mt-0.5 text-[12px] text-stone-600">
                          {word.translation.text}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!ayahLoading && !ayahData && !ayahError && (
              <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
                <Link2 className="mx-auto h-8 w-8 text-stone-300" />
                <p className="mt-3 text-sm font-semibold text-stone-700">
                  Enter a Surah and Ayah, then tap Load.
                </p>
                <p className="mt-1 text-[12px] text-stone-500">
                  সূরা ও আয়াত নম্বর দিয়ে &quot;Load&quot; চাপুন।
                </p>
              </div>
            )}
          </section>
        )}

        {/* ===================== 5. 6-FORM VERB CONJUGATION MODAL ===================== */}
        {selectedVerbModal && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-900/60 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setSelectedVerbModal(null)}
            role="dialog"
            aria-modal="true"
            aria-label="Verb conjugation forms"
          >
            <div
              className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white shadow-xl border border-stone-200"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal header */}
              <div className="sticky top-0 bg-gradient-to-r from-emerald-800 via-emerald-900 to-teal-800 px-4 py-3 flex items-center justify-between rounded-t-2xl">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    6 Forms • تصريف
                  </div>
                  <div
                    className="text-2xl font-bold !text-emerald-50 font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                    dir="rtl"
                    lang="ar"
                  >
                    {selectedVerbModal.arabic}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedVerbModal(null)}
                  aria-label="Close"
                  className="rounded-full p-1.5 text-emerald-100 hover:bg-emerald-700/50"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Modal body */}
              <div className="p-4">
                <div className="mb-3">
                  <div className="text-[13px] font-semibold text-stone-800">
                    {selectedVerbModal.meaningEn}
                  </div>
                  <div className="text-[12px] text-stone-600 mt-0.5">
                    {selectedVerbModal.meaningBn}
                  </div>
                  {typeof selectedVerbModal.occurrences === 'number' && (
                    <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-600/30 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                      {selectedVerbModal.occurrences.toLocaleString()}× in Qur&apos;an
                    </div>
                  )}
                </div>

                {selectedVerbModal.forms && (
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      { key: 'past', label: 'مَاضِي', labelEn: 'Past' },
                      { key: 'imperfect', label: 'مُضَارِع', labelEn: 'Imperfect' },
                      { key: 'imperative', label: 'أَمْر', labelEn: 'Imperative' },
                      {
                        key: 'activeParticiple',
                        label: 'فَاعِل',
                        labelEn: 'Active Participle'
                      },
                      {
                        key: 'passiveParticiple',
                        label: 'مَفْعُول',
                        labelEn: 'Passive Participle'
                      },
                      { key: 'verbalNoun', label: 'مَصْدَر', labelEn: 'Verbal Noun' }
                    ].map((field) => (
                      <div
                        key={field.key}
                        className="rounded-xl border border-stone-200 bg-stone-50 p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="text-[12px] font-bold text-emerald-800 font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                            dir="rtl"
                            lang="ar"
                          >
                            {field.label}
                          </span>
                          <span className="text-[9px] font-semibold uppercase tracking-wide text-stone-500">
                            {field.labelEn}
                          </span>
                        </div>
                        <div
                          className="mt-1.5 text-xl leading-tight text-stone-900 text-right font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                          dir="rtl"
                          lang="ar"
                        >
                          {selectedVerbModal.forms[field.key] || '—'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedVerbModal(null)}
                  className="mt-4 w-full rounded-xl bg-stone-100 border border-stone-200 py-2.5 text-[12px] font-semibold text-stone-700 hover:bg-stone-200"
                >
                  Close • বন্ধ করুন
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ===================================================================== */
/* FlashcardsView — Interactive Recall Trainer                            */
/* ===================================================================== */
function FlashcardsView({ items, masteredIds, toggleMastery, onOpenVerbModal }) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setIndex(0);
    setRevealed(false);
  }, [items]);

  if (!items || items.length === 0) {
    return (
      <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-8 text-center">
        <RotateCcw className="mx-auto h-8 w-8 text-stone-300" />
        <p className="mt-3 text-sm font-semibold text-stone-700">
          No cards available for this filter.
        </p>
        <p className="mt-1 text-[12px] text-stone-500">
          এই ফিল্টারে কোনো কার্ড নেই।
        </p>
      </div>
    );
  }

  const safeIndex = Math.min(index, items.length - 1);
  const current = items[safeIndex];
  const mastered = masteredIds.has(current.id);

  const goPrev = () => {
    setIndex((i) => Math.max(0, i - 1));
    setRevealed(false);
  };
  const goNext = () => {
    setIndex((i) => Math.min(items.length - 1, i + 1));
    setRevealed(false);
  };

  return (
    <section className="mt-4" aria-label="Flashcard Trainer">
      <div className="rounded-2xl border border-stone-200 bg-white shadow-sm p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-[11px] font-semibold text-stone-500">
            Card {safeIndex + 1} of {items.length}
          </span>
          <button
            type="button"
            onClick={() => toggleMastery(current.id)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
              mastered
                ? 'border-emerald-600/50 bg-emerald-50 text-emerald-800'
                : 'border-stone-200 bg-stone-50 text-stone-600 hover:border-emerald-600/50'
            }`}
          >
            {mastered ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <Circle className="h-3.5 w-3.5" />
            )}
            {mastered ? 'Mastered' : 'Mark Mastered'}
          </button>
        </div>

        {/* Flashcard face */}
        <div className="rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-900 to-teal-800 p-6 text-center min-h-[180px] flex flex-col items-center justify-center">
          <div
            className="text-3xl sm:text-4xl leading-tight !text-emerald-50 font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
            dir="rtl"
            lang="ar"
          >
            {current.arabic}
          </div>
          {current.pos && (
            <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-400/50 px-3 py-0.5 text-[10px] font-bold text-amber-300">
              {current.pos}
              {typeof current.occurrences === 'number'
                ? ` • ${current.occurrences.toLocaleString()}×`
                : ''}
            </div>
          )}
        </div>

        {/* Reveal button / back */}
        {!revealed ? (
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="mt-3 w-full rounded-xl bg-amber-400/20 border border-amber-400/50 py-2.5 text-[12px] font-bold text-amber-800 hover:bg-amber-400/30"
          >
            Reveal Meaning &amp; Forms
          </button>
        ) : (
          <div className="mt-3 space-y-2">
            <div className="rounded-xl bg-stone-50 border border-stone-200 p-3">
              <div className="text-[13px] font-semibold text-stone-800">
                {current.meaningEn}
              </div>
              <div className="mt-0.5 text-[12px] text-stone-600">
                {current.meaningBn}
              </div>
              {current.grammarNote && (
                <div className="mt-2 text-[11px] text-stone-600">
                  {current.grammarNote}
                </div>
              )}
            </div>

            {current.forms && (
              <button
                type="button"
                onClick={() => onOpenVerbModal(current)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-400/20 px-3 py-2 text-[11px] font-bold text-amber-800 hover:bg-amber-400/30"
              >
                <Table2 className="h-3.5 w-3.5" />
                6 Forms • تصريف
              </button>
            )}
          </div>
        )}

        {/* Nav */}
        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={goPrev}
            disabled={safeIndex <= 0}
            className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-[12px] font-semibold text-stone-700 hover:border-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="h-4 w-4" />
            Prev
          </button>
          <button
            type="button"
            onClick={goNext}
            disabled={safeIndex >= items.length - 1}
            className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-[12px] font-semibold text-stone-700 hover:border-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
}

/* ===================================================================== */
/* GrammarView — Booklet pp. 44–48 Reference                             */
/* ===================================================================== */
function GrammarView({ extended, extendedLoading }) {
  const [subTab, setSubTab] = useState('silat');
  const [gender, setGender] = useState('masculine');

  if (extendedLoading && !extended) {
    return (
      <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-stone-200 bg-white p-8 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-stone-200 border-t-emerald-700" />
        <p className="mt-3 text-sm font-semibold text-stone-700">
          Loading grammar tables…
        </p>
      </div>
    );
  }

  const silat = extended?.silat || [];
  const faala = extended?.faala || null;
  const genderTable = faala ? faala[gender] : null;

  return (
    <section className="mt-4" aria-label="Grammar Tables">
      {/* Sub-tabs */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-stone-100 p-1.5 border border-stone-200 mb-4">
        <button
          type="button"
          onClick={() => setSubTab('silat')}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[12px] font-semibold transition-colors ${
            subTab === 'silat'
              ? 'bg-emerald-800 text-emerald-50 shadow-sm'
              : 'text-stone-600 hover:bg-white'
          }`}
        >
          <Link2 className="h-4 w-4" />
          Silat-ul-Fi&apos;l
        </button>
        <button
          type="button"
          onClick={() => setSubTab('faala')}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[12px] font-semibold transition-colors ${
            subTab === 'faala'
              ? 'bg-emerald-800 text-emerald-50 shadow-sm'
              : 'text-stone-600 hover:bg-white'
          }`}
        >
          <Table2 className="h-4 w-4" />
          Fa&apos;ala Tables
        </button>
      </div>

      {/* SUB-TAB: SILAT UL FIL */}
      {subTab === 'silat' && (
        <div className="space-y-2">
          <div className="rounded-2xl bg-white border border-stone-200 p-3">
            <h3 className="text-sm font-bold text-stone-800">
              صِلَةُ الْفِعْل — Verb + Preposition Pairs
            </h3>
            <p className="text-[11px] text-stone-500 mt-0.5">
              ক্রিয়ার সাথে অব্যয় যুক্ত হলে অর্থ কেমন বদলায়
            </p>
          </div>

          {silat.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-[12px] text-stone-500">
              Silat-ul-Fi&apos;l ডেটা পাওয়া যায়নি।
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {silat.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-2xl border border-stone-200 bg-white p-3 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-xl text-stone-900 font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                      dir="rtl"
                      lang="ar"
                    >
                      {entry.phrase}
                    </span>
                    <span className="shrink-0 rounded-full bg-stone-100 border border-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-600 font-['Amiri_Quran','Scheherazade_New','Amiri',serif]">
                      {entry.rootVerb}
                    </span>
                  </div>
                  <div className="mt-2 text-[12.5px] font-semibold text-stone-800">
                    {entry.meaningEn}
                  </div>
                  <div className="mt-0.5 text-[12px] text-stone-600">
                    {entry.meaningBn}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB: FA'ALA CONJUGATION TABLES */}
      {subTab === 'faala' && (
        <div className="space-y-4">
          {/* Gender toggle */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-stone-100 p-1.5 border border-stone-200">
            <button
              type="button"
              onClick={() => setGender('masculine')}
              className={`rounded-xl px-2 py-2 text-[12px] font-semibold transition-colors ${
                gender === 'masculine'
                  ? 'bg-emerald-800 text-emerald-50 shadow-sm'
                  : 'text-stone-600 hover:bg-white'
              }`}
            >
              Masculine • مُذَكَّر
            </button>
            <button
              type="button"
              onClick={() => setGender('feminine')}
              className={`rounded-xl px-2 py-2 text-[12px] font-semibold transition-colors ${
                gender === 'feminine'
                  ? 'bg-emerald-800 text-emerald-50 shadow-sm'
                  : 'text-stone-600 hover:bg-white'
              }`}
            >
              Feminine • مُؤَنَّث
            </button>
          </div>

          {!genderTable ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-[12px] text-stone-500">
              Fa&apos;ala Conjugation ডেটা পাওয়া যায়নি।
            </div>
          ) : (
            <>
              {/* Past & Imperfect table */}
              <div className="rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden">
                <div className="bg-gradient-to-r from-emerald-800 via-emerald-900 to-teal-800 px-4 py-2.5">
                  <h3 className="text-[13px] font-bold !text-emerald-50">
                    Past &amp; Imperfect • مَاضِي و مُضَارِع
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-[12px]">
                    <thead className="bg-stone-50 text-stone-600">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">
                          Person
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">
                          Past (مَاضِي)
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">
                          Imperfect (مُضَارِع)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {genderTable.pastAndImperfect.map((row, idx) => (
                        <tr
                          key={idx}
                          className={`border-t border-stone-200 ${
                            row.isPassive ? 'bg-amber-50' : ''
                          }`}
                        >
                          <td className="px-3 py-2 align-top">
                            <div className="font-semibold text-stone-800">
                              {row.personEn}
                              {row.isPassive && (
                                <span className="ml-1.5 rounded-full bg-amber-400/30 border border-amber-400/50 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                                  PASSIVE
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-stone-500 mt-0.5">
                              {row.personBn}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right align-top">
                            <div
                              className="text-base text-stone-900 font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                              dir="rtl"
                              lang="ar"
                            >
                              {row.pastArabic}
                            </div>
                            <div className="text-[10px] text-stone-500 mt-0.5">
                              {row.pastMeaningEn}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right align-top">
                            <div
                              className="text-base text-stone-900 font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                              dir="rtl"
                              lang="ar"
                            >
                              {row.imperfectArabic}
                            </div>
                            <div className="text-[10px] text-stone-500 mt-0.5">
                              {row.imperfectMeaningEn}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Imperative & Negative table */}
              <div className="rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden">
                <div className="bg-gradient-to-r from-emerald-800 via-emerald-900 to-teal-800 px-4 py-2.5">
                  <h3 className="text-[13px] font-bold !text-emerald-50">
                    Imperative &amp; Negative • أَمْر و نَهْي
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-[12px]">
                    <thead className="bg-stone-50 text-stone-600">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">
                          Person
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">
                          Imperative (أَمْر)
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">
                          Negative (نَهْي)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {genderTable.imperativeAndNegative.map((row, idx) => (
                        <tr key={idx} className="border-t border-stone-200">
                          <td className="px-3 py-2 align-top">
                            <div className="font-semibold text-stone-800">
                              {row.personEn}
                            </div>
                            <div className="text-[11px] text-stone-500 mt-0.5">
                              {row.personBn}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right align-top">
                            <div
                              className="text-base text-stone-900 font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                              dir="rtl"
                              lang="ar"
                            >
                              {row.imperativeArabic}
                            </div>
                            <div className="text-[10px] text-stone-500 mt-0.5">
                              {row.imperativeEn}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right align-top">
                            <div
                              className="text-base text-stone-900 font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                              dir="rtl"
                              lang="ar"
                            >
                              {row.negativeArabic}
                            </div>
                            <div className="text-[10px] text-stone-500 mt-0.5">
                              {row.negativeEn}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Participles + Masdar */}
              <div className="rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden">
                <div className="bg-gradient-to-r from-emerald-800 via-emerald-900 to-teal-800 px-4 py-2.5">
                  <h3 className="text-[13px] font-bold !text-emerald-50">
                    Participles &amp; Verbal Noun • اسم الفاعل، اسم المفعول، مصدر
                  </h3>
                </div>
                <div className="p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                      Active Participle • فَاعِل
                    </div>
                    <div
                      className="mt-2 text-base text-stone-900 text-right font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                      dir="rtl"
                      lang="ar"
                    >
                      {genderTable.participlesAndMasdar.active.singular}
                    </div>
                    <div
                      className="mt-1 text-base text-stone-900 text-right font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                      dir="rtl"
                      lang="ar"
                    >
                      {genderTable.participlesAndMasdar.active.dual}
                    </div>
                    <div
                      className="mt-1 text-base text-stone-900 text-right font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                      dir="rtl"
                      lang="ar"
                    >
                      {genderTable.participlesAndMasdar.active.plural}
                    </div>
                  </div>

                  <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-amber-700">
                      Passive Participle • مَفْعُول
                    </div>
                    <div
                      className="mt-2 text-base text-stone-900 text-right font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                      dir="rtl"
                      lang="ar"
                    >
                      {genderTable.participlesAndMasdar.passive.singular}
                    </div>
                    <div
                      className="mt-1 text-base text-stone-900 text-right font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                      dir="rtl"
                      lang="ar"
                    >
                      {genderTable.participlesAndMasdar.passive.dual}
                    </div>
                    <div
                      className="mt-1 text-base text-stone-900 text-right font-['Amiri_Quran','Scheherazade_New','Amiri',serif]"
                      dir="rtl"
                      lang="ar"
                    >
                      {genderTable.participlesAndMasdar.passive.plural}
                    </div>
                  </div>

                  <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                      Verbal Noun • مَصْدَر
                    </div>
                    <div className="mt-2 text-[13px] text-stone-800 leading-snug">
                      {genderTable.participlesAndMasdar.verbalNoun}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}