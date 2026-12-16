import { useEffect, useMemo, useState } from 'react';
import {
  Languages,
  Search,
  CheckCircle2,
  Circle,
  BookOpenCheck,
  Layers,
  Sparkles,
  ChevronDown,
  ChevronUp,
  RotateCw,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  Grid,
} from 'lucide-react';
import { GRAMMAR_CATEGORIES, QURANIC_VOCAB } from '../data/quranicVocab';
import { fetchWithCache } from '../utils/apiCache';

const MASTERED_STORAGE_KEY = 'qurtubah_vocab_mastered';

const SUB_MODES = [
  { id: 'explorer', label: 'Vocabulary Explorer', icon: Layers },
  { id: 'flashcards', label: 'Flashcard Quiz', icon: RotateCw },
  { id: 'analyzer', label: 'Ayah Word Analyzer', icon: Grid },
];

const CATEGORY_BADGE_LABELS = {
  ism: 'Ism (Noun)',
  fil: 'Fi‘l (Verb)',
  harf: 'Harf (Particle)',
};

function loadMasteredIds() {
  try {
    const raw = window.localStorage.getItem(MASTERED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function buildVerseWordsUrl(surah, ayah) {
  return (
    'https://' +
    'api.quran.com/api/v4/verses/by_key/' +
    encodeURIComponent(String(surah).trim()) +
    ':' +
    encodeURIComponent(String(ayah).trim()) +
    '?words=true&word_fields=text_uthmani,transliteration,translation'
  );
}

export default function QuranVocabulary() {
  const [subMode, setSubMode] = useState('explorer');

  // Mastered state persisted in localStorage
  const [masteredIds, setMasteredIds] = useState(() => loadMasteredIds());

  // Explorer filter states
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [masteryFilter, setMasteryFilter] = useState('all'); // 'all' | 'unmastered' | 'mastered'
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCards, setExpandedCards] = useState({});

  // Flashcard quiz states
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  // Live Ayah Word-by-Word Analyzer states
  const [surahInput, setSurahInput] = useState('1');
  const [ayahInput, setAyahInput] = useState('1');
  const [activeKey, setActiveKey] = useState('1:1');
  const [verseWords, setVerseWords] = useState([]);
  const [verseLoading, setVerseLoading] = useState(false);
  const [verseError, setVerseError] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(MASTERED_STORAGE_KEY, JSON.stringify(masteredIds));
    } catch {
      // Ignore storage quota or privacy-mode restrictions
    }
  }, [masteredIds]);

  const masteredSet = useMemo(() => new Set(masteredIds), [masteredIds]);

  function toggleMastered(id) {
    setMasteredIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function setMasteryStatus(id, shouldMaster) {
    setMasteredIds((prev) => {
      const exists = prev.includes(id);
      if (shouldMaster && !exists) return [...prev, id];
      if (!shouldMaster && exists) return prev.filter((item) => item !== id);
      return prev;
    });
  }

  function toggleCardExpanded(id) {
    setExpandedCards((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const filteredVocab = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return QURANIC_VOCAB.filter((entry) => {
      if (selectedCategory !== 'all' && entry.category !== selectedCategory) {
        return false;
      }

      const isMastered = masteredSet.has(entry.id);
      if (masteryFilter === 'mastered' && !isMastered) return false;
      if (masteryFilter === 'unmastered' && isMastered) return false;

      if (!q) return true;

      return (
        entry.arabic.toLowerCase().includes(q) ||
        entry.root.toLowerCase().includes(q) ||
        entry.transliteration.toLowerCase().includes(q) ||
        entry.enMeaning.toLowerCase().includes(q) ||
        entry.bnMeaning.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, masteryFilter, searchQuery, masteredSet]);

  useEffect(() => {
    setCardIndex(0);
    setIsFlipped(false);
  }, [selectedCategory, masteryFilter, searchQuery]);

  const safeCardIndex =
    filteredVocab.length > 0 ? Math.min(cardIndex, filteredVocab.length - 1) : 0;
  const currentFlashcard = filteredVocab[safeCardIndex] || null;

  const masteredCount = masteredIds.length;
  const totalCount = QURANIC_VOCAB.length;
  const masteryPercent = totalCount > 0 ? Math.round((masteredCount / totalCount) * 100) : 0;

  async function loadAyahWords(surahNum, ayahNum) {
    const cleanSurah = Number(surahNum);
    const cleanAyah = Number(ayahNum);

    if (
      !Number.isInteger(cleanSurah) ||
      cleanSurah < 1 ||
      cleanSurah > 114 ||
      !Number.isInteger(cleanAyah) ||
      cleanAyah < 1
    ) {
      setVerseError('Please enter a valid Surah (1–114) and Ayah number (1 or higher).');
      return;
    }

    const verseKey = `${cleanSurah}:${cleanAyah}`;
    setActiveKey(verseKey);
    setVerseLoading(true);
    setVerseError('');

    const url = buildVerseWordsUrl(cleanSurah, cleanAyah);
    const cacheKey = `qurtubah_words_${cleanSurah}_${cleanAyah}`;

    try {
      const data = await fetchWithCache(cacheKey, url, 1440);
      const words = Array.isArray(data?.verse?.words) ? data.verse.words : [];
      const lexicalWords = words.filter((w) => w?.char_type_name === 'word' || w?.text_uthmani);

      if (lexicalWords.length === 0) {
        throw new Error(`No word-by-word tokens returned for Ayah ${verseKey}.`);
      }

      setVerseWords(lexicalWords);
    } catch (err) {
      setVerseWords([]);
      setVerseError(
        err?.message || `Unable to load word breakdown for Ayah ${verseKey}.`
      );
    } finally {
      setVerseLoading(false);
    }
  }

  useEffect(() => {
    if (subMode === 'analyzer' && verseWords.length === 0 && !verseLoading && !verseError) {
      loadAyahWords(1, 1);
    }
  }, [subMode]);

  function handleAnalyzerSubmit(e) {
    e.preventDefault();
    loadAyahWords(surahInput, ayahInput);
  }

  function handleNextCard() {
    if (filteredVocab.length === 0) return;
    setIsFlipped(false);
    setCardIndex((prev) => (prev + 1) % filteredVocab.length);
  }

  function handlePrevCard() {
    if (filteredVocab.length === 0) return;
    setIsFlipped(false);
    setCardIndex((prev) => (prev - 1 + filteredVocab.length) % filteredVocab.length);
  }

  return (
    <div className="space-y-5">
      {/* Cordoban Royal Emerald Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-800 via-emerald-900 to-teal-800 p-5 sm:p-7 border border-amber-400/50 shadow-md">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-52 w-52 rounded-full border border-amber-400/15"
        />

        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-950/60 border border-amber-400/50 px-3 py-1 text-xs font-semibold text-amber-300">
              <Languages className="w-3.5 h-3.5 shrink-0" />
              <span>Qurtubah • قُرْطُبَة · Nahw, Sarf &amp; Lexicon</span>
            </div>

            <h2 className="!text-emerald-50 text-2xl sm:text-3xl font-bold tracking-tight">
              Qur’anic Arabic Words &amp; Grammar
            </h2>

            <p
              lang="ar"
              dir="rtl"
              style={{ fontFamily: "'Amiri Quran', 'Scheherazade New', serif" }}
              className="text-2xl sm:text-3xl text-amber-300 leading-loose"
            >
              مُفْرَدَاتُ الْقُرْآنِ وَالنَّحْوُ وَالصَّرْفُ
            </p>
          </div>

          {/* Mastery Progress Card */}
          <div className="rounded-xl bg-emerald-950/65 border border-amber-400/45 p-4 min-w-[240px] sm:min-w-[270px]">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-amber-300 flex items-center gap-1.5">
                <BookOpenCheck className="w-4 h-4 shrink-0" />
                <span>Lexicon Mastery</span>
              </span>
              <span className="!text-emerald-50 font-bold tabular-nums">
                Mastered: {masteredCount} / {totalCount}
              </span>
            </div>

            <div className="mt-2.5 h-2.5 w-full rounded-full bg-emerald-950 border border-amber-400/30 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-300 transition-all duration-300"
                style={{ width: `${masteryPercent}%` }}
              />
            </div>

            <p className="mt-1.5 text-[11px] text-emerald-100/85 tabular-nums">
              {masteryPercent}% of core high-frequency vocabulary mastered
            </p>
          </div>
        </div>

        {/* Sub-Mode Switcher */}
        <div
          role="tablist"
          aria-label="Qur'anic Arabic learning modes"
          className="relative grid grid-cols-1 sm:grid-cols-3 gap-2 mt-6 pt-5 border-t border-amber-400/30"
        >
          {SUB_MODES.map(({ id, label, icon: Icon }) => {
            const active = subMode === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubMode(id)}
                className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold border transition cursor-pointer ${
                  active
                    ? 'bg-stone-50 text-emerald-950 border-amber-300 shadow-xs'
                    : 'bg-emerald-950/45 !text-emerald-50 border-amber-400/35 hover:bg-emerald-950/75'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-amber-600' : 'text-amber-300'
                  }`}
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* MODE 1: VOCABULARY EXPLORER */}
      {subMode === 'explorer' && (
        <div className="space-y-4">
          <section className="rounded-2xl bg-stone-50 border border-stone-200 p-4 sm:p-5 shadow-2xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              {/* Search Box */}
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Arabic, root, transliteration, English, or Bengali (বাংলা)..."
                  aria-label="Search Qur'anic vocabulary"
                  className="w-full rounded-xl bg-white text-stone-800 placeholder:text-stone-400 border border-stone-300 pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-emerald-800 focus:ring-2 focus:ring-emerald-800/15"
                />
              </div>

              {/* Mastery Filter Pills */}
              <div
                role="group"
                aria-label="Filter by mastery status"
                className="inline-flex rounded-xl bg-white border border-stone-200 p-1 self-start md:self-auto"
              >
                {[
                  { id: 'all', label: 'All' },
                  { id: 'unmastered', label: 'Unmastered' },
                  { id: 'mastered', label: 'Mastered' },
                ].map((opt) => {
                  const active = masteryFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMasteryFilter(opt.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-emerald-900 text-amber-300'
                          : 'text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Grammar Category Pills */}
            <div
              role="tablist"
              aria-label="Filter by Arabic part of speech"
              className="flex flex-wrap gap-2"
            >
              {GRAMMAR_CATEGORIES.map((cat) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-emerald-800 via-emerald-900 to-teal-800 !text-emerald-50 border-amber-400/60 shadow-2xs'
                        : 'bg-white text-stone-800 border-stone-200 hover:border-amber-400/60'
                    }`}
                  >
                    <span>{cat.title}</span>
                    <span
                      lang="ar"
                      dir="rtl"
                      style={{ fontFamily: "'Scheherazade New', 'Amiri Quran', serif" }}
                      className={`text-sm ${active ? 'text-amber-300' : 'text-emerald-800'}`}
                    >
                      {cat.arabicTitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Vocabulary Grid */}
          {filteredVocab.length === 0 ? (
            <div className="rounded-2xl bg-stone-50 border border-stone-200 p-8 text-center space-y-3">
              <p className="text-sm font-medium text-stone-700">
                No Qur’anic vocabulary entries match your current filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setMasteryFilter('all');
                  setSearchQuery('');
                }}
                className="rounded-xl bg-emerald-900 text-amber-300 px-4 py-2 text-xs font-semibold hover:bg-emerald-800 transition cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredVocab.map((item) => {
                const isMastered = masteredSet.has(item.id);
                const isExpanded = Boolean(expandedCards[item.id]);

                return (
                  <article
                    key={item.id}
                    className={`rounded-2xl bg-stone-50 border p-5 flex flex-col justify-between gap-4 shadow-2xs transition ${
                      isMastered
                        ? 'border-amber-400/70 ring-1 ring-amber-400/25'
                        : 'border-stone-200 hover:border-amber-400/50'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Top Meta Row */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center rounded-full bg-emerald-900 !text-emerald-50 border border-amber-400/40 px-2.5 py-0.5 text-[11px] font-semibold">
                          {CATEGORY_BADGE_LABELS[item.category] || item.category}
                        </span>

                        <span className="rounded-full bg-white border border-stone-200 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700 tabular-nums">
                          ~{item.frequency.toLocaleString()}× in Qur’an
                        </span>
                      </div>

                      {/* Vocalized Arabic Word & Root */}
                      <div className="rounded-xl bg-white border border-stone-200/90 p-3.5 flex items-center justify-between gap-3">
                        <div className="text-left">
                          <p className="text-sm font-bold text-stone-800">
                            {item.transliteration}
                          </p>
                          <p className="text-xs text-stone-500 mt-0.5">
                            Root:{' '}
                            <span
                              lang="ar"
                              dir="rtl"
                              style={{ fontFamily: "'Scheherazade New', 'Amiri Quran', serif" }}
                              className="text-base font-semibold text-emerald-900"
                            >
                              {item.root}
                            </span>
                          </p>
                        </div>

                        <p
                          lang="ar"
                          dir="rtl"
                          style={{ fontFamily: "'Amiri Quran', 'Scheherazade New', serif" }}
                          className="text-3xl sm:text-4xl font-bold text-emerald-950 leading-loose"
                        >
                          {item.arabic}
                        </p>
                      </div>

                      {/* English & Bengali Meanings */}
                      <div className="space-y-1">
                        <p className="text-sm sm:text-base font-bold text-stone-900">
                          {item.enMeaning}
                        </p>
                        <p className="text-sm font-semibold text-emerald-900">
                          {item.bnMeaning}
                        </p>
                      </div>

                      {/* Expandable Grammar Note & Example Ayah */}
                      {isExpanded && (
                        <div className="rounded-xl bg-white border border-amber-400/40 p-3.5 space-y-2.5 text-xs sm:text-sm text-stone-700">
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                              Nahw &amp; Sarf Note
                            </p>
                            <p className="mt-1 leading-relaxed text-stone-800">
                              {item.grammarNote}
                            </p>
                          </div>

                          <div className="pt-2 border-t border-stone-200/80 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500">
                              <span>Example Ayah</span>
                              <span className="tabular-nums font-bold text-emerald-900">
                                Qur’an {item.exampleAyah.ref}
                              </span>
                            </div>
                            <p
                              lang="ar"
                              dir="rtl"
                              style={{ fontFamily: "'Amiri Quran', 'Scheherazade New', serif" }}
                              className="text-2xl text-emerald-950 leading-loose"
                            >
                              {item.exampleAyah.arabic}
                            </p>
                            <p className="text-xs text-stone-600 italic">
                              {item.exampleAyah.en}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Card Action Footer */}
                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-stone-200/80">
                      <button
                        type="button"
                        onClick={() => toggleCardExpanded(item.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-800 hover:border-amber-400/60 transition cursor-pointer"
                      >
                        <span>{isExpanded ? 'Hide Grammar & Ayah' : 'Grammar & Ayah'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-amber-600" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-amber-600" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleMastered(item.id)}
                        aria-pressed={isMastered}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                          isMastered
                            ? 'bg-emerald-900 !text-emerald-50 border-amber-400/60'
                            : 'bg-white text-emerald-950 border-amber-400/50 hover:bg-amber-50/70'
                        }`}
                      >
                        {isMastered ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-amber-300" />
                            <span>Mastered</span>
                          </>
                        ) : (
                          <>
                            <Circle className="w-3.5 h-3.5 text-amber-600" />
                            <span>Mark Mastered</span>
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODE 2: FLASHCARD QUIZ */}
      {subMode === 'flashcards' && (
        <section className="rounded-2xl bg-stone-50 border border-stone-200 p-5 sm:p-7 shadow-2xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-emerald-950">
                Interactive Flashcard Practice
              </h3>
              <p className="text-xs text-stone-600 mt-0.5">
                Tap the card to flip between vocalized Arabic + root and meaning + Nahw/Sarf insight.
              </p>
            </div>

            {filteredVocab.length > 0 && (
              <span className="rounded-full bg-emerald-900 text-amber-300 px-3 py-1 text-xs font-bold tabular-nums">
                Card {safeCardIndex + 1} of {filteredVocab.length}
              </span>
            )}
          </div>

          {!currentFlashcard ? (
            <div className="rounded-xl bg-white border border-stone-200 p-8 text-center space-y-3">
              <p className="text-sm text-stone-700">
                No cards available under the active filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setMasteryFilter('all');
                  setSearchQuery('');
                }}
                className="rounded-xl bg-emerald-900 text-amber-300 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Show All 36 Words
              </button>
            </div>
          ) : (
            <div className="max-w-2xl mx-auto space-y-4">
              {/* Flip Card Surface */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => setIsFlipped((prev) => !prev)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setIsFlipped((prev) => !prev);
                  }
                }}
                aria-label="Flip flashcard"
                className="rounded-2xl bg-white border-2 border-amber-400/50 p-6 sm:p-8 min-h-[270px] flex flex-col justify-between cursor-pointer shadow-xs hover:border-amber-500 transition select-none"
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="rounded-full bg-emerald-900 !text-emerald-50 px-2.5 py-0.5">
                    {CATEGORY_BADGE_LABELS[currentFlashcard.category]}
                  </span>
                  <span className="text-amber-700 font-bold">
                    {isFlipped ? 'Back · Meaning & Grammar' : 'Front · Tap to Flip'}
                  </span>
                </div>

                {!isFlipped ? (
                  <div className="text-center py-6 space-y-3">
                    <p
                      lang="ar"
                      dir="rtl"
                      style={{ fontFamily: "'Amiri Quran', 'Scheherazade New', serif" }}
                      className="text-4xl sm:text-5xl font-bold text-emerald-950 leading-loose"
                    >
                      {currentFlashcard.arabic}
                    </p>
                    <p className="text-sm font-semibold text-stone-600">
                      Root:{' '}
                      <span
                        lang="ar"
                        dir="rtl"
                        style={{ fontFamily: "'Scheherazade New', 'Amiri Quran', serif" }}
                        className="text-lg font-bold text-emerald-900"
                      >
                        {currentFlashcard.root}
                      </span>
                    </p>
                  </div>
                ) : (
                  <div className="py-4 space-y-3 text-left">
                    <div className="flex items-baseline justify-between gap-3 border-b border-stone-200 pb-2.5">
                      <div>
                        <p className="text-lg sm:text-xl font-bold text-emerald-950">
                          {currentFlashcard.transliteration}
                        </p>
                        <p className="text-sm sm:text-base font-bold text-stone-900 mt-0.5">
                          {currentFlashcard.enMeaning}
                        </p>
                        <p className="text-sm font-semibold text-emerald-900">
                          {currentFlashcard.bnMeaning}
                        </p>
                      </div>
                      <p
                        lang="ar"
                        dir="rtl"
                        style={{ fontFamily: "'Amiri Quran', 'Scheherazade New', serif" }}
                        className="text-3xl font-bold text-emerald-950 shrink-0"
                      >
                        {currentFlashcard.arabic}
                      </p>
                    </div>

                    <div className="rounded-xl bg-stone-50 border border-stone-200 p-3 text-xs sm:text-sm text-stone-700">
                      <span className="font-bold text-amber-800">Grammar Insight: </span>
                      <span>{currentFlashcard.grammarNote}</span>
                    </div>
                  </div>
                )}

                <div className="text-center text-[11px] font-medium text-stone-500">
                  {masteredSet.has(currentFlashcard.id)
                    ? '✓ Currently marked as Mastered'
                    : 'Not yet marked as Mastered'}
                </div>
              </div>

              {/* Quiz Rating & Navigation Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMasteryStatus(currentFlashcard.id, false);
                    handleNextCard();
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-white text-stone-900 border border-stone-300 px-4 py-2.5 text-sm font-semibold hover:bg-stone-100 transition cursor-pointer"
                >
                  <RotateCw className="w-4 h-4 text-amber-700" />
                  <span>Needs Review</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMasteryStatus(currentFlashcard.id, true);
                    handleNextCard();
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-800 via-emerald-900 to-teal-800 !text-emerald-50 border border-amber-400/50 px-4 py-2.5 text-sm font-semibold hover:brightness-110 transition cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-amber-300" />
                  <span>Mastered</span>
                </button>
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={handlePrevCard}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-stone-200 px-3.5 py-2 text-xs font-semibold text-stone-800 hover:border-amber-400/60 transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsFlipped((prev) => !prev)}
                  className="rounded-xl bg-white border border-amber-400/50 px-3.5 py-2 text-xs font-semibold text-emerald-950 hover:bg-amber-50 transition cursor-pointer"
                >
                  {isFlipped ? 'Show Front' : 'Flip Card'}
                </button>

                <button
                  type="button"
                  onClick={handleNextCard}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-stone-200 px-3.5 py-2 text-xs font-semibold text-stone-800 hover:border-amber-400/60 transition cursor-pointer"
                >
                  <span>Next</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* MODE 3: LIVE AYAH WORD-BY-WORD ANALYZER */}
      {subMode === 'analyzer' && (
        <section className="rounded-2xl bg-stone-50 border border-stone-200 p-5 sm:p-6 shadow-2xs space-y-5">
          <div className="space-y-1">
            <h3 className="text-base sm:text-lg font-bold text-emerald-950">
              Live Ayah Word-by-Word Analyzer
            </h3>
            <p className="text-xs sm:text-sm text-stone-600">
              Break down any Qur’anic verse word by word with Uthmani script, transliteration, and English translation.
            </p>
          </div>

          <form
            onSubmit={handleAnalyzerSubmit}
            className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
          >
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-stone-700">Surah (1–114)</span>
              <input
                type="number"
                min={1}
                max={114}
                value={surahInput}
                onChange={(e) => setSurahInput(e.target.value)}
                required
                className="rounded-xl bg-white text-stone-900 border border-stone-300 px-3.5 py-2 text-sm font-semibold tabular-nums focus:outline-none focus:border-emerald-800 focus:ring-2 focus:ring-emerald-800/15"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-stone-700">Ayah Number</span>
              <input
                type="number"
                min={1}
                value={ayahInput}
                onChange={(e) => setAyahInput(e.target.value)}
                required
                className="rounded-xl bg-white text-stone-900 border border-stone-300 px-3.5 py-2 text-sm font-semibold tabular-nums focus:outline-none focus:border-emerald-800 focus:ring-2 focus:ring-emerald-800/15"
              />
            </label>

            <button
              type="submit"
              disabled={verseLoading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-800 via-emerald-900 to-teal-800 !text-emerald-50 border border-amber-400/50 px-5 py-2.5 text-sm font-semibold hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>{verseLoading ? 'Analyzing...' : 'Break Down Ayah'}</span>
            </button>
          </form>

          {verseLoading && (
            <div className="rounded-xl bg-white border border-stone-200 p-5 text-sm text-stone-700 flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-amber-600 animate-pulse shrink-0" />
              <span>Fetching word-by-word breakdown for Ayah {activeKey}...</span>
            </div>
          )}

          {verseError && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-300 p-4 text-sm text-red-900 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{verseError}</span>
            </div>
          )}

          {!verseLoading && !verseError && verseWords.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-stone-600">
                <span>
                  Ayah Breakdown:{' '}
                  <strong className="text-emerald-950 tabular-nums">{activeKey}</strong>
                </span>
                <span className="tabular-nums">{verseWords.length} words</span>
              </div>

              <div
                dir="rtl"
                className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3"
              >
                {verseWords.map((word, index) => {
                  const arabicText = word?.text_uthmani || '';
                  const translitText = word?.transliteration?.text || '';
                  const translationText = word?.translation?.text || '';

                  return (
                    <div
                      key={word?.id || `${activeKey}-w-${index}`}
                      dir="ltr"
                      className="rounded-xl bg-white border border-stone-200 hover:border-amber-400/60 p-3.5 text-center flex flex-col justify-between gap-1.5 shadow-2xs transition"
                    >
                      <span className="text-[10px] font-bold text-stone-400 tabular-nums self-start">
                        #{word?.position ?? index + 1}
                      </span>

                      <p
                        lang="ar"
                        dir="rtl"
                        style={{ fontFamily: "'Amiri Quran', 'Scheherazade New', serif" }}
                        className="text-2xl sm:text-3xl font-bold text-emerald-950 leading-loose"
                      >
                        {arabicText}
                      </p>

                      {translitText && (
                        <p className="text-xs font-semibold text-emerald-900">
                          {translitText}
                        </p>
                      )}

                      {translationText && (
                        <p className="text-xs text-stone-700 leading-snug">
                          {translationText}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}