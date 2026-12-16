import { useMemo, useState } from 'react';
import {
  Library,
  Search,
  ExternalLink,
  BookMarked,
  Sparkles,
  AlertCircle,
  Globe,
  RotateCcw,
} from 'lucide-react';
import { CLASSICAL_BOOKS, LIBRARY_DISCIPLINES } from '../data/classicalBooks';
import { fetchWithCache } from '../utils/apiCache';

function buildOpenLibrarySearchUrl(query) {
  return 'https://' + 'openlibrary.org/search?q=' + encodeURIComponent(query);
}

function buildInternetArchiveSearchUrl(query) {
  return 'https://' + 'archive.org/search?query=' + encodeURIComponent(query);
}

function buildOpenLibraryBookUrl(key) {
  if (!key) return buildOpenLibrarySearchUrl('');
  const cleanPath = String(key).startsWith('/') ? String(key) : '/' + String(key);
  return 'https://' + 'openlibrary.org' + cleanPath;
}

function buildOpenLibraryApiUrl(query) {
  return (
    'https://' +
    'openlibrary.org/search.json?q=' +
    encodeURIComponent(query) +
    '&limit=8'
  );
}

export default function LibraryExplorer() {
  const [selectedDiscipline, setSelectedDiscipline] = useState('All');
  const [localFilter, setLocalFilter] = useState('');

  const [archiveQuery, setArchiveQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [archiveDocs, setArchiveDocs] = useState([]);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveError, setArchiveError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  const filteredBooks = useMemo(() => {
    const q = localFilter.trim().toLowerCase();

    return CLASSICAL_BOOKS.filter((book) => {
      const matchesDiscipline =
        selectedDiscipline === 'All' || book.discipline === selectedDiscipline;
      if (!matchesDiscipline) return false;
      if (!q) return true;

      return (
        book.titleEn.toLowerCase().includes(q) ||
        book.titleAr.toLowerCase().includes(q) ||
        book.authorEn.toLowerCase().includes(q) ||
        book.authorAr.toLowerCase().includes(q) ||
        book.discipline.toLowerCase().includes(q)
      );
    });
  }, [selectedDiscipline, localFilter]);

  async function handleArchiveSearch(e) {
    e.preventDefault();
    const trimmed = archiveQuery.trim();
    if (!trimmed) return;

    setHasSearched(true);
    setSubmittedQuery(trimmed);
    setArchiveLoading(true);
    setArchiveError('');

    const cacheKey = 'qurtubah_ol_' + trimmed.toLowerCase().replace(/\s+/g, '_');
    const url = buildOpenLibraryApiUrl(trimmed);

    try {
      const data = await fetchWithCache(cacheKey, url, 720);
      const docs = Array.isArray(data?.docs) ? data.docs.slice(0, 8) : [];
      setArchiveDocs(docs);
    } catch (err) {
      setArchiveDocs([]);
      setArchiveError(
        err?.message || 'Unable to reach Open Library right now. Please try again.'
      );
    } finally {
      setArchiveLoading(false);
    }
  }

  function handleClearArchiveSearch() {
    setArchiveQuery('');
    setSubmittedQuery('');
    setArchiveDocs([]);
    setArchiveError('');
    setHasSearched(false);
  }

  return (
    <div className="space-y-6">
      {/* Regal Emerald Header Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-950 text-emerald-50 p-5 sm:p-7 border border-amber-500/40 shadow-md">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full border border-amber-400/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-6 -top-6 h-40 w-40 rounded-full border border-amber-400/15"
        />

        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-950/75 border border-amber-500/40 px-3 py-1 text-xs font-medium text-amber-300">
              <Library className="w-3.5 h-3.5 shrink-0" />
              <span>Qurtubah (قُرْطُبَة) · Zero-Bloat Archive Gateway</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold text-emerald-50 mt-3 tracking-tight">
              Classical Islamic Library
            </h2>

            <p
              lang="ar"
              dir="rtl"
              className="text-lg sm:text-xl text-amber-300 mt-1.5"
              style={{ fontFamily: "'Amiri Quran', 'Scheherazade New', serif" }}
            >
              خِزَانَةُ التُّرَاثِ الإِسْلَامِي
            </p>
          </div>

          <div className="rounded-xl bg-emerald-950/65 border border-amber-500/30 px-4 py-2.5 text-xs text-emerald-100/90 max-w-xs">
            Curated classical works &amp; live Open Library search linked directly to Open Library and Internet Archive.
          </div>
        </div>
      </section>

      {/* Live Digital Archive Search (Open Library) */}
      <section className="rounded-2xl bg-stone-50 border border-amber-500/30 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2 text-emerald-950">
            <Globe className="w-4 h-4 text-amber-600 shrink-0" />
            <h3 className="text-base sm:text-lg font-bold">
              Live Digital Archive Search (Open Library)
            </h3>
          </div>

          {hasSearched && (
            <button
              type="button"
              onClick={handleClearArchiveSearch}
              className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-amber-500/40 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-950 hover:bg-amber-50 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
              <span>Clear Search</span>
            </button>
          )}
        </div>

        <form onSubmit={handleArchiveSearch} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={archiveQuery}
              onChange={(e) => setArchiveQuery(e.target.value)}
              placeholder="Search Open Library (e.g., Muwatta Malik, Ibn Khaldun, Tafsir)..."
              aria-label="Search Open Library digital archive"
              className="w-full rounded-xl bg-white text-stone-900 placeholder:text-stone-400 border border-amber-500/40 pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-900/30 focus:border-emerald-900"
            />
          </div>

          <button
            type="submit"
            disabled={archiveLoading || !archiveQuery.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-950 text-emerald-50 border border-amber-500/40 px-5 py-2.5 text-sm font-semibold hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4 text-amber-300" />
            <span>{archiveLoading ? 'Searching...' : 'Search Archive'}</span>
          </button>
        </form>

        {archiveLoading && (
          <div className="rounded-xl bg-white border border-amber-500/25 p-4 text-sm text-stone-700 flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-amber-600 animate-pulse shrink-0" />
            <span>Querying Open Library records for &ldquo;{submittedQuery}&rdquo;...</span>
          </div>
        )}

        {archiveError && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-300 p-4 text-sm text-red-900 flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{archiveError}</span>
          </div>
        )}

        {!archiveLoading && !archiveError && hasSearched && archiveDocs.length === 0 && (
          <div className="rounded-xl bg-white border border-amber-500/25 p-5 text-center text-sm text-stone-700 space-y-3">
            <p>No Open Library editions matched &ldquo;{submittedQuery}&rdquo;.</p>
            <a
              href={buildInternetArchiveSearchUrl(submittedQuery)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-950 text-amber-300 px-3.5 py-2 text-xs font-semibold hover:bg-emerald-900 transition"
            >
              <span>Try Internet Archive Instead</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {!archiveLoading && !archiveError && archiveDocs.length > 0 && (
          <div className="space-y-3 pt-1">
            <p className="text-xs font-medium text-stone-600">
              Showing up to {archiveDocs.length} Open Library results for{' '}
              <span className="font-semibold text-emerald-950">&ldquo;{submittedQuery}&rdquo;</span>
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {archiveDocs.map((doc, idx) => {
                const title = doc.title || 'Untitled Work';
                const authors = Array.isArray(doc.author_name) && doc.author_name.length > 0
                  ? doc.author_name.slice(0, 2).join(', ')
                  : 'Author unlisted';
                const year = doc.first_publish_year ? String(doc.first_publish_year) : 'Year unknown';
                const olHref = doc.key
                  ? buildOpenLibraryBookUrl(doc.key)
                  : buildOpenLibrarySearchUrl(title);
                const iaHref = buildInternetArchiveSearchUrl(title);

                return (
                  <article
                    key={doc.key || `${title}-${idx}`}
                    className="rounded-xl bg-white border border-amber-500/30 p-4 flex flex-col justify-between gap-3 shadow-2xs"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm sm:text-base font-bold text-stone-900 leading-snug">
                          {title}
                        </h4>
                        <span className="rounded-md bg-emerald-950/5 border border-amber-500/30 px-2 py-0.5 text-xs font-semibold text-emerald-950 tabular-nums shrink-0">
                          {year}
                        </span>
                      </div>
                      <p className="text-xs text-stone-600 mt-1">{authors}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-200/80">
                      <a
                        href={olHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-950 text-emerald-50 px-3 py-1.5 text-xs font-semibold hover:bg-emerald-900 transition"
                      >
                        <span>Open Library</span>
                        <ExternalLink className="w-3.5 h-3.5 text-amber-300" />
                      </a>

                      <a
                        href={iaHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-stone-50 text-emerald-950 border border-amber-500/40 px-3 py-1.5 text-xs font-semibold hover:bg-amber-50 transition"
                      >
                        <span>Internet Archive</span>
                        <ExternalLink className="w-3.5 h-3.5 text-amber-700" />
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Curated Canonical Works Directory */}
      <section className="space-y-4">
        <div className="rounded-2xl bg-stone-50 border border-amber-500/30 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex items-center gap-2">
              <BookMarked className="w-4 h-4 text-amber-600 shrink-0" />
              <h3 className="text-base sm:text-lg font-bold text-emerald-950">
                Canonical Works Directory
              </h3>
              <span className="rounded-full bg-emerald-950 text-amber-300 px-2.5 py-0.5 text-xs font-bold tabular-nums">
                {filteredBooks.length}
              </span>
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={localFilter}
                onChange={(e) => setLocalFilter(e.target.value)}
                placeholder="Filter by title or scholar (EN / AR)..."
                aria-label="Filter curated classical books"
                className="w-full rounded-xl bg-white text-stone-900 placeholder:text-stone-400 border border-amber-500/35 pl-9 pr-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-900/25 focus:border-emerald-900"
              />
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Filter classical books by discipline"
            className="flex flex-wrap gap-2"
          >
            {LIBRARY_DISCIPLINES.map((discipline) => {
              const active = selectedDiscipline === discipline;
              return (
                <button
                  key={discipline}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedDiscipline(discipline)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-emerald-950 to-emerald-900 text-amber-300 border-amber-400/70 shadow-2xs'
                      : 'bg-white text-emerald-950 border-amber-500/30 hover:bg-amber-50/70'
                  }`}
                >
                  {discipline}
                </button>
              );
            })}
          </div>
        </div>

        {filteredBooks.length === 0 ? (
          <div className="rounded-2xl bg-stone-50 border border-amber-500/30 p-8 text-center space-y-3">
            <p className="text-sm font-medium text-stone-700">
              No curated classical works match your current discipline or search filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedDiscipline('All');
                setLocalFilter('');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-950 text-amber-300 px-4 py-2 text-xs font-semibold hover:bg-emerald-900 transition cursor-pointer"
            >
              <span>Reset Filters</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredBooks.map((book) => (
              <article
                key={book.id}
                className="rounded-2xl bg-stone-50 border border-amber-500/30 p-5 flex flex-col justify-between gap-4 shadow-xs hover:border-amber-500/60 transition"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-block rounded-full bg-emerald-950/90 text-amber-300 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-semibold">
                      {book.discipline}
                    </span>
                    <span className="text-xs font-medium text-stone-600 tabular-nums shrink-0">
                      {book.hijriYear}
                    </span>
                  </div>

                  <p
                    lang="ar"
                    dir="rtl"
                    className="text-xl sm:text-2xl font-bold text-emerald-950 leading-relaxed"
                    style={{ fontFamily: "'Amiri Quran', 'Scheherazade New', serif" }}
                  >
                    {book.titleAr}
                  </p>

                  <div>
                    <h4 className="text-base sm:text-lg font-bold text-stone-900 leading-snug">
                      {book.titleEn}
                    </h4>
                    <p className="text-xs sm:text-sm font-semibold text-emerald-900 mt-0.5">
                      {book.authorEn}
                      <span
                        lang="ar"
                        dir="rtl"
                        className="text-stone-600 font-normal mx-1.5"
                        style={{ fontFamily: "'Scheherazade New', 'Amiri Quran', serif" }}
                      >
                        · {book.authorAr}
                      </span>
                    </p>
                  </div>

                  <p className="text-xs sm:text-sm text-stone-700 leading-relaxed">
                    {book.summary}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-amber-500/25">
                  <a
                    href={buildOpenLibrarySearchUrl(book.openLibraryQuery)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-950 to-emerald-900 text-emerald-50 border border-amber-500/40 px-3.5 py-2 text-xs font-semibold hover:brightness-110 transition"
                  >
                    <span>Open Library</span>
                    <ExternalLink className="w-3.5 h-3.5 text-amber-300" />
                  </a>

                  <a
                    href={buildInternetArchiveSearchUrl(book.internetArchiveQuery)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white text-emerald-950 border border-amber-500/45 px-3.5 py-2 text-xs font-semibold hover:bg-amber-50 transition"
                  >
                    <span>Internet Archive</span>
                    <ExternalLink className="w-3.5 h-3.5 text-amber-700" />
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}