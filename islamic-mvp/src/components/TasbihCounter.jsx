import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  RotateCcw,
  Plus,
  Vibrate,
  VolumeX,
  Repeat,
  Infinity as InfinityIcon,
  Award,
  Sparkles,
  Undo2,
  Trash2,
  CheckCircle2,
  Hand,
} from 'lucide-react';

// ============================================================================
// Constants & Default Dhikr Library
// ============================================================================
const STORAGE_KEY = 'deenhub_tasbih_state';

const DEFAULT_DHIKRS = [
  {
    id: 'subhanallah',
    title: 'SubhanAllah',
    arabic: 'سُبْحَانَ اللَّهِ',
    bangla: 'সুবহানাল্লাহ • আল্লাহর পবিত্রতা ও মহিমা ঘোষণা করছি',
    english: 'Glory be to Allah',
    defaultTarget: 33,
    isCustom: false,
  },
  {
    id: 'alhamdulillah',
    title: 'Alhamdulillah',
    arabic: 'الْحَمْدُ لِلَّهِ',
    bangla: 'আলহামদুলিল্লাহ • সমস্ত প্রশংসা একমাত্র আল্লাহর জন্য',
    english: 'All praise is due to Allah',
    defaultTarget: 33,
    isCustom: false,
  },
  {
    id: 'allahu-akbar',
    title: 'Allahu Akbar',
    arabic: 'اللَّهُ أَكْبَرُ',
    bangla: 'আল্লাহু আকবার • আল্লাহ সর্বশ্রেষ্ঠ ও মহান',
    english: 'Allah is the Greatest',
    defaultTarget: 34,
    isCustom: false,
  },
  {
    id: 'astaghfirullah',
    title: 'Astaghfirullah',
    arabic: 'أَسْتَغْفِرُ اللَّهَ',
    bangla: 'আস্তাগফিরুল্লাহ • আমি আল্লাহর কাছে ক্ষমা প্রার্থনা করছি',
    english: 'I seek forgiveness from Allah',
    defaultTarget: 100,
    isCustom: false,
  },
  {
    id: 'la-ilaha-illallah',
    title: 'La ilaha illallah',
    arabic: 'لَا إِلَٰهَ إِلَّا اللَّهُ',
    bangla: 'লা ইলাহা ইল্লাল্লাহ • আল্লাহ ছাড়া কোনো সত্য ইলাহ নেই',
    english: 'There is no god but Allah',
    defaultTarget: 100,
    isCustom: false,
  },
  {
    id: 'durood-sharif',
    title: 'Durood Sharif',
    arabic: 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ',
    bangla: 'আল্লাহুম্মা সাল্লি আলা মুহাম্মাদ • হে আল্লাহ, মুহাম্মাদ (ﷺ)-এর ওপর রহমত বর্ষণ করুন',
    english: 'O Allah, send blessings upon Muhammad',
    defaultTarget: 100,
    isCustom: false,
  },
];

const TARGET_OPTIONS = [
  { value: 33, label: '33' },
  { value: 99, label: '99' },
  { value: 100, label: '100' },
  { value: 1000, label: '1000' },
  { value: Infinity, label: 'Infinite (∞)' },
];

function createInitialProgressMap(dhikrList) {
  const map = {};
  for (const d of dhikrList) {
    map[d.id] = {
      count: 0,
      target: d.defaultTarget,
      cycles: 0,
    };
  }
  return map;
}

function loadPersistedState() {
  const fallback = {
    activeId: DEFAULT_DHIKRS[0].id,
    customDhikrs: [],
    progressById: createInitialProgressMap(DEFAULT_DHIKRS),
    lifetimeTotal: 0,
    autoLoop: true,
    vibrateEnabled: true,
  };

  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);

    const customDhikrs = Array.isArray(parsed.customDhikrs) ? parsed.customDhikrs : [];
    const combined = [...DEFAULT_DHIKRS, ...customDhikrs];
    const baseProgress = createInitialProgressMap(combined);

    if (parsed.progressById && typeof parsed.progressById === 'object') {
      for (const [id, entry] of Object.entries(parsed.progressById)) {
        if (baseProgress[id] && entry && typeof entry === 'object') {
          const restoredTarget =
            entry.target === 'INFINITY' || entry.target === null
              ? Infinity
              : typeof entry.target === 'number' && entry.target > 0
              ? entry.target
              : baseProgress[id].target;
          baseProgress[id] = {
            count: typeof entry.count === 'number' && entry.count >= 0 ? entry.count : 0,
            target: restoredTarget,
            cycles: typeof entry.cycles === 'number' && entry.cycles >= 0 ? entry.cycles : 0,
          };
        }
      }
    }

    const activeExists = combined.some((d) => d.id === parsed.activeId);

    return {
      activeId: activeExists ? parsed.activeId : combined[0].id,
      customDhikrs,
      progressById: baseProgress,
      lifetimeTotal:
        typeof parsed.lifetimeTotal === 'number' && parsed.lifetimeTotal >= 0
          ? parsed.lifetimeTotal
          : 0,
      autoLoop: typeof parsed.autoLoop === 'boolean' ? parsed.autoLoop : true,
      vibrateEnabled:
        typeof parsed.vibrateEnabled === 'boolean' ? parsed.vibrateEnabled : true,
    };
  } catch {
    return fallback;
  }
}

// ============================================================================
// Main Component
// ============================================================================
export default function TasbihCounter() {
  const initialState = useMemo(() => loadPersistedState(), []);

  const [activeId, setActiveId] = useState(initialState.activeId);
  const [customDhikrs, setCustomDhikrs] = useState(initialState.customDhikrs);
  const [progressById, setProgressById] = useState(initialState.progressById);
  const [lifetimeTotal, setLifetimeTotal] = useState(initialState.lifetimeTotal);
  const [autoLoop, setAutoLoop] = useState(initialState.autoLoop);
  const [vibrateEnabled, setVibrateEnabled] = useState(initialState.vibrateEnabled);

  // Custom Dhikr Form State
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customArabic, setCustomArabic] = useState('');
  const [customBangla, setCustomBangla] = useState('');
  const [customEnglish, setCustomEnglish] = useState('');
  const [customTarget, setCustomTarget] = useState('33');
  const [formError, setFormError] = useState('');

  // Reset Undo Toast & Tap Pulse State
  const [undoSnapshot, setUndoSnapshot] = useState(null);
  const [tapPulse, setTapPulse] = useState(false);
  const [targetReachedBanner, setTargetReachedBanner] = useState(false);
  const undoTimerRef = useRef(null);
  const pulseTimerRef = useRef(null);
  const bannerTimerRef = useRef(null);

  // Combined Dhikr Catalog
  const allDhikrs = useMemo(
    () => [...DEFAULT_DHIKRS, ...customDhikrs],
    [customDhikrs]
  );

  const activeDhikr = useMemo(
    () => allDhikrs.find((d) => d.id === activeId) || allDhikrs[0],
    [allDhikrs, activeId]
  );

  const activeProgress = useMemo(() => {
    const entry = progressById[activeDhikr.id];
    return entry || { count: 0, target: activeDhikr.defaultTarget, cycles: 0 };
  }, [progressById, activeDhikr]);

  // Persist to localStorage whenever state changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const serializableProgress = {};
      for (const [id, p] of Object.entries(progressById)) {
        serializableProgress[id] = {
          count: p.count,
          target: Number.isFinite(p.target) ? p.target : 'INFINITY',
          cycles: p.cycles,
        };
      }
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          activeId,
          customDhikrs,
          progressById: serializableProgress,
          lifetimeTotal,
          autoLoop,
          vibrateEnabled,
        })
      );
    } catch {
      // Ignore storage quota or private mode issues
    }
  }, [
    activeId,
    customDhikrs,
    progressById,
    lifetimeTotal,
    autoLoop,
    vibrateEnabled,
  ]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    };
  }, []);

  const triggerHaptic = useCallback(
    (pattern) => {
      if (!vibrateEnabled) return;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(pattern);
        } catch {
          // Ignore devices without vibration support
        }
      }
    },
    [vibrateEnabled]
  );

  const showCompletionNotice = useCallback(() => {
    setTargetReachedBanner(true);
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = setTimeout(() => {
      setTargetReachedBanner(false);
    }, 2200);
  }, []);

  // Increment Counter Logic
  const handleIncrement = useCallback(() => {
    const dhikrId = activeDhikr.id;
    const current = progressById[dhikrId] || {
      count: 0,
      target: activeDhikr.defaultTarget,
      cycles: 0,
    };

    const isInfinite = !Number.isFinite(current.target);

    // Visual tap feedback
    setTapPulse(true);
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = setTimeout(() => setTapPulse(false), 140);

    if (isInfinite) {
      triggerHaptic(25);
      setLifetimeTotal((prev) => prev + 1);
      setProgressById((prev) => ({
        ...prev,
        [dhikrId]: {
          ...current,
          count: current.count + 1,
        },
      }));
      return;
    }

    const nextRawCount = current.count + 1;

    // Reached exact target
    if (nextRawCount === current.target) {
      triggerHaptic([80, 50, 80]);
      setLifetimeTotal((prev) => prev + 1);
      showCompletionNotice();

      if (autoLoop) {
        setProgressById((prev) => ({
          ...prev,
          [dhikrId]: {
            ...current,
            count: 0,
            cycles: current.cycles + 1,
          },
        }));
      } else {
        setProgressById((prev) => ({
          ...prev,
          [dhikrId]: {
            ...current,
            count: current.target,
            cycles: current.cycles + 1,
          },
        }));
      }
      return;
    }

    // Already holding at target and autoLoop is OFF
    if (!autoLoop && current.count >= current.target) {
      return;
    }

    triggerHaptic(25);
    setLifetimeTotal((prev) => prev + 1);
    setProgressById((prev) => ({
      ...prev,
      [dhikrId]: {
        ...current,
        count: nextRawCount,
      },
    }));
  }, [activeDhikr, progressById, autoLoop, triggerHaptic, showCompletionNotice]);

  // Desktop Spacebar Increment Support (ignored when typing in inputs/textareas)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      const tag = e.target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        e.target?.isContentEditable
      ) {
        return;
      }
      if (e.repeat) return;
      e.preventDefault();
      handleIncrement();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleIncrement]);

  // Select Target Preset
  const handleSelectTarget = (newTarget) => {
    const dhikrId = activeDhikr.id;
    setTargetReachedBanner(false);
    setProgressById((prev) => {
      const existing = prev[dhikrId] || { count: 0, target: newTarget, cycles: 0 };
      const shouldClamp =
        Number.isFinite(newTarget) && existing.count > newTarget ? 0 : existing.count;
      return {
        ...prev,
        [dhikrId]: {
          ...existing,
          count: shouldClamp,
          target: newTarget,
        },
      };
    });
  };

  // Reset Current Dhikr Count (with Undo Toast)
  const handleResetCurrent = () => {
    const dhikrId = activeDhikr.id;
    const current = progressById[dhikrId] || {
      count: 0,
      target: activeDhikr.defaultTarget,
      cycles: 0,
    };

    if (current.count === 0 && current.cycles === 0) return;

    setUndoSnapshot({
      dhikrId,
      prevCount: current.count,
      prevCycles: current.cycles,
    });
    setTargetReachedBanner(false);

    setProgressById((prev) => ({
      ...prev,
      [dhikrId]: {
        ...current,
        count: 0,
        cycles: 0,
      },
    }));

    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(() => {
      setUndoSnapshot(null);
    }, 5000);
  };

  const handleUndoReset = () => {
    if (!undoSnapshot) return;
    const { dhikrId, prevCount, prevCycles } = undoSnapshot;
    setProgressById((prev) => {
      const current = prev[dhikrId] || {
        count: 0,
        target: activeDhikr.defaultTarget,
        cycles: 0,
      };
      return {
        ...prev,
        [dhikrId]: {
          ...current,
          count: prevCount,
          cycles: prevCycles,
        },
      };
    });
    setUndoSnapshot(null);
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
  };

  // Add Custom Dhikr
  const handleAddCustomDhikr = (e) => {
    e.preventDefault();
    setFormError('');

    const trimmedTitle = customTitle.trim();
    const trimmedArabic = customArabic.trim();
    const trimmedBangla = customBangla.trim();
    const trimmedEnglish = customEnglish.trim();
    const parsedTarget = parseInt(customTarget, 10);

    if (!trimmedTitle && !trimmedArabic) {
      setFormError('Please enter a Dhikr name or Arabic phrase.');
      return;
    }

    if (Number.isNaN(parsedTarget) || parsedTarget < 1 || parsedTarget > 100000) {
      setFormError('Target must be a number between 1 and 100,000.');
      return;
    }

    const id = `custom-${Date.now()}`;
    const newItem = {
      id,
      title: trimmedTitle || 'Custom Dhikr',
      arabic: trimmedArabic || 'ذِكْرُ اللَّهِ',
      bangla: trimmedBangla || 'ব্যক্তিগত যিকির / দোয়া',
      english: trimmedEnglish || 'Personal remembrance & supplication',
      defaultTarget: parsedTarget,
      isCustom: true,
    };

    setCustomDhikrs((prev) => [...prev, newItem]);
    setProgressById((prev) => ({
      ...prev,
      [id]: {
        count: 0,
        target: parsedTarget,
        cycles: 0,
      },
    }));
    setActiveId(id);
    setTargetReachedBanner(false);

    // Reset form
    setCustomTitle('');
    setCustomArabic('');
    setCustomBangla('');
    setCustomEnglish('');
    setCustomTarget('33');
    setShowCustomForm(false);
  };

  const handleDeleteCustomDhikr = (e, idToRemove) => {
    e.stopPropagation();
    const updatedCustoms = customDhikrs.filter((item) => item.id !== idToRemove);
    setCustomDhikrs(updatedCustoms);

    setProgressById((prev) => {
      const copy = { ...prev };
      delete copy[idToRemove];
      return copy;
    });

    if (activeId === idToRemove) {
      setActiveId(DEFAULT_DHIKRS[0].id);
    }
  };

  // SVG Circular Progress Math
  const radius = 108;
  const strokeWidth = 11;
  const circumference = 2 * Math.PI * radius;
  const isInfiniteTarget = !Number.isFinite(activeProgress.target);

  const progressRatio = useMemo(() => {
    if (isInfiniteTarget) {
      return ((activeProgress.count % 33) / 33) || (activeProgress.count > 0 ? 0.08 : 0);
    }
    if (!activeProgress.target || activeProgress.target <= 0) return 0;
    return Math.min(1, Math.max(0, activeProgress.count / activeProgress.target));
  }, [isInfiniteTarget, activeProgress.count, activeProgress.target]);

  const strokeDashoffset = circumference * (1 - progressRatio);
  const percentageDisplay = isInfiniteTarget
    ? '∞'
    : `${Math.round(progressRatio * 100)}%`;

  return (
    <div className="min-h-screen bg-stone-100 text-stone-800 pb-16 selection:bg-emerald-800 selection:text-amber-200">
      {/* =====================================================================
          Top Emerald & Gold Header Bar
      ===================================================================== */}
      <header className="sticky top-0 z-30 bg-emerald-950 text-white shadow-lg border-b border-emerald-800/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          {/* Brand & Title */}
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-800 to-teal-900 border border-amber-400/40 flex items-center justify-center shadow-inner shrink-0">
              <Sparkles className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                  Digital Tasbih &amp; Dhikr
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-400/15 text-amber-300 border border-amber-400/30">
                  DeenHub BD
                </span>
              </div>
              <p className="text-xs text-emerald-200/80">
                Tap Circle or Press <kbd className="px-1.5 py-0.5 rounded bg-emerald-900 text-amber-300 border border-emerald-700 text-[10px] font-mono">Space</kbd> to Count
              </p>
            </div>
          </div>

          {/* Lifetime Counter & Haptic Mute/Vibrate Toggle */}
          <div className="flex items-center gap-2.5">
            <div className="px-3.5 py-1.5 rounded-xl bg-emerald-900/90 border border-emerald-700/80 flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-300 shrink-0" />
              <div className="leading-tight">
                <span className="block text-[10px] uppercase tracking-wider text-emerald-300/80 font-semibold">
                  Lifetime Dhikr
                </span>
                <span className="text-sm font-bold text-white tabular-nums">
                  {lifetimeTotal.toLocaleString()}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setVibrateEnabled((prev) => !prev)}
              title={
                vibrateEnabled
                  ? 'Vibration enabled (tap to mute)'
                  : 'Vibration muted (tap to enable)'
              }
              aria-pressed={vibrateEnabled}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                vibrateEnabled
                  ? 'bg-emerald-800 text-amber-300 border-amber-400/40 shadow-xs'
                  : 'bg-emerald-900/60 text-emerald-300/70 border-emerald-800 hover:text-white'
              }`}
            >
              {vibrateEnabled ? (
                <>
                  <Vibrate className="w-4 h-4" />
                  <span className="hidden sm:inline">Vibrate</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4" />
                  <span className="hidden sm:inline">Muted</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* =====================================================================
          Main Two-Column / Responsive Tasbih Workspace
      ===================================================================== */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-6">
        {/* Undo Reset Toast Banner */}
        {undoSnapshot && (
          <div className="mb-5 rounded-2xl bg-emerald-950 text-white px-4 py-3 shadow-md border border-amber-400/40 flex items-center justify-between gap-3">
            <span className="text-xs sm:text-sm font-medium text-emerald-100">
              Reset count ({undoSnapshot.prevCount}) and cycles ({undoSnapshot.prevCycles}).
            </span>
            <button
              type="button"
              onClick={handleUndoReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-emerald-950 text-xs font-bold transition cursor-pointer shrink-0"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo Reset</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* =================================================================
              Left Column: Circular Tap Pad + Target & Session Controls
          ================================================================= */}
          <section className="lg:col-span-7 rounded-3xl bg-white p-5 sm:p-7 shadow-sm border border-stone-200/90">
            {/* Active Dhikr Header & Cycles Badge */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-5 border-b border-stone-100">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                  Active Dhikr
                </span>
                <h2 className="text-lg sm:text-xl font-bold text-stone-950">
                  {activeDhikr.title}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-950 text-amber-300 border border-amber-400/30">
                  <Repeat className="w-3.5 h-3.5" />
                  <span>Completed Cycles: {activeProgress.cycles}</span>
                </span>
              </div>
            </div>

            {/* Active Dhikr Arabic, Bangla & English Card */}
            <div className="rounded-2xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 text-white p-5 mb-6 text-center shadow-inner border border-emerald-800">
              <p
                dir="rtl"
                lang="ar"
                className="text-2xl sm:text-3xl text-amber-300 leading-[2.1] font-normal"
              >
                {activeDhikr.arabic}
              </p>
              <p
                lang="bn"
                className="mt-2 text-sm sm:text-base text-emerald-100 font-medium leading-relaxed"
              >
                {activeDhikr.bangla}
              </p>
              <p className="mt-1 text-xs sm:text-sm text-emerald-200/80 italic">
                {activeDhikr.english}
              </p>
            </div>

            {/* Target Reached Celebration Pill */}
            {targetReachedBanner && (
              <div className="mb-4 px-4 py-2 rounded-xl bg-amber-50 border border-amber-300 text-emerald-950 text-xs font-bold flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  Target {activeProgress.target} reached! Cycle #{activeProgress.cycles}{' '}
                  completed.
                </span>
              </div>
            )}

            {/* Interactive Circular Progress Tap Pad */}
            <div className="flex flex-col items-center justify-center my-3">
              <button
                type="button"
                onClick={handleIncrement}
                aria-label={`Increment ${activeDhikr.title}. Current count ${activeProgress.count} of ${
                  isInfiniteTarget ? 'infinite' : activeProgress.target
                }`}
                className={`group relative w-60 h-60 sm:w-64 sm:h-64 rounded-full flex items-center justify-center focus:outline-none focus:ring-4 focus:ring-amber-400/60 transition-transform duration-150 cursor-pointer select-none ${
                  tapPulse ? 'scale-95' : 'hover:scale-[1.02]'
                }`}
              >
                {/* SVG Progress Ring */}
                <svg
                  className="w-full h-full -rotate-90 drop-shadow-md"
                  viewBox="0 0 248 248"
                >
                  <circle
                    cx="124"
                    cy="124"
                    r={radius}
                    fill="#ffffff"
                    stroke="#e7e5e4"
                    strokeWidth={strokeWidth}
                  />
                  <circle
                    cx="124"
                    cy="124"
                    r={radius}
                    fill="none"
                    stroke="#065f46"
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    className="transition-all duration-200 ease-out"
                  />
                </svg>

                {/* Inner Counter Readout */}
                <div className="absolute inset-4 rounded-full bg-gradient-to-b from-stone-50 to-emerald-50/50 border border-emerald-900/10 flex flex-col items-center justify-center px-4 text-center shadow-inner">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-800 mb-1">
                    {percentageDisplay}
                  </span>
                  <span className="text-5xl sm:text-6xl font-extrabold text-emerald-950 tabular-nums tracking-tight">
                    {activeProgress.count}
                  </span>
                  <span className="mt-1 text-xs font-semibold text-stone-500 flex items-center gap-1">
                    <span>Target:</span>
                    {isInfiniteTarget ? (
                      <InfinityIcon className="w-4 h-4 text-emerald-800 inline" />
                    ) : (
                      <span className="text-stone-700 font-bold">
                        {activeProgress.target}
                      </span>
                    )}
                  </span>
                  <span className="mt-2.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-900/10 text-emerald-900 group-hover:bg-emerald-900 group-hover:text-amber-300 transition">
                    <Hand className="w-3 h-3" />
                    <span>Tap to Count</span>
                  </span>
                </div>
              </button>
            </div>

            {/* Target Selector Pills */}
            <div className="mt-6 pt-5 border-t border-stone-100">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-600">
                  Target Count
                </span>
                <span className="text-[11px] text-stone-400">
                  Select goal for {activeDhikr.title}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {TARGET_OPTIONS.map((opt) => {
                  const isSelected =
                    (Number.isFinite(opt.value) &&
                      activeProgress.target === opt.value) ||
                    (!Number.isFinite(opt.value) && isInfiniteTarget);

                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => handleSelectTarget(opt.value)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-950 text-amber-300 border-emerald-950 shadow-xs'
                          : 'bg-stone-50 hover:bg-emerald-50 text-stone-700 border-stone-200 hover:border-emerald-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Session Controls: Auto-Loop Toggle & Reset Current */}
            <div className="mt-5 pt-4 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setAutoLoop((prev) => !prev)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  autoLoop
                    ? 'bg-emerald-50 text-emerald-950 border-emerald-300'
                    : 'bg-stone-100 text-stone-600 border-stone-200'
                }`}
              >
                <Repeat
                  className={`w-4 h-4 ${
                    autoLoop ? 'text-emerald-700' : 'text-stone-400'
                  }`}
                />
                <span>
                  On Target Reached:{' '}
                  <strong className="font-bold">
                    {autoLoop ? 'Auto-Loop (Reset to 0)' : 'Hold at Target'}
                  </strong>
                </span>
              </button>

              <button
                type="button"
                onClick={handleResetCurrent}
                disabled={activeProgress.count === 0 && activeProgress.cycles === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-stone-100 hover:bg-red-50 text-stone-700 hover:text-red-700 border border-stone-200 hover:border-red-200 transition disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Current</span>
              </button>
            </div>
          </section>

          {/* =================================================================
              Right Column: Preset Dhikr Library & Custom Dhikr Builder
          ================================================================= */}
          <section className="lg:col-span-5 rounded-3xl bg-white p-5 sm:p-6 shadow-sm border border-stone-200/90">
            <div className="flex items-center justify-between gap-2 pb-4 mb-4 border-b border-stone-100">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-emerald-950">
                  Dhikr Library
                </h2>
                <p className="text-xs text-stone-500">
                  Choose a preset or add your own custom phrase
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowCustomForm((prev) => !prev);
                  setFormError('');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-950 hover:bg-emerald-900 text-amber-300 shadow-xs transition cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Custom Dhikr</span>
              </button>
            </div>

            {/* Collapsible Custom Dhikr Form */}
            {showCustomForm && (
              <form
                onSubmit={handleAddCustomDhikr}
                className="mb-5 p-4 rounded-2xl bg-stone-50 border border-emerald-200 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                    Add Custom Dhikr
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowCustomForm(false)}
                    className="text-xs font-semibold text-stone-500 hover:text-stone-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    Title / Transliteration
                  </label>
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g. Sayyid al-Istighfar"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-stone-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    Arabic Text
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={customArabic}
                    onChange={(e) => setCustomArabic(e.target.value)}
                    placeholder="اللَّهُمَّ أَنْتَ رَبِّي"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                      Bangla Meaning / Note
                    </label>
                    <input
                      type="text"
                      value={customBangla}
                      onChange={(e) => setCustomBangla(e.target.value)}
                      placeholder="বাংলা অর্থ"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-stone-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                      Default Target Count
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100000"
                      value={customTarget}
                      onChange={(e) => setCustomTarget(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-stone-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    English Meaning (Optional)
                  </label>
                  <input
                    type="text"
                    value={customEnglish}
                    onChange={(e) => setCustomEnglish(e.target.value)}
                    placeholder="English translation or note"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-stone-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                {formError && (
                  <p className="text-xs font-semibold text-red-600">{formError}</p>
                )}

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-amber-300 text-xs font-bold shadow-xs transition cursor-pointer"
                >
                  Save &amp; Select Dhikr
                </button>
              </form>
            )}

            {/* Dhikr Cards List */}
            <div className="space-y-2.5">
              {allDhikrs.map((item) => {
                const isSelected = item.id === activeDhikr.id;
                const itemProg = progressById[item.id] || {
                  count: 0,
                  target: item.defaultTarget,
                  cycles: 0,
                };
                const itemInfinite = !Number.isFinite(itemProg.target);

                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setActiveId(item.id);
                      setTargetReachedBanner(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        setActiveId(item.id);
                        setTargetReachedBanner(false);
                      }
                    }}
                    className={`p-3.5 rounded-2xl border transition cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-950 text-white border-emerald-950 shadow-md'
                        : 'bg-stone-50/80 hover:bg-emerald-50/70 text-stone-800 border-stone-200 hover:border-emerald-400'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold">{item.title}</span>
                          {item.isCustom && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                isSelected
                                  ? 'bg-amber-400/20 text-amber-300'
                                  : 'bg-emerald-100 text-emerald-900'
                              }`}
                            >
                              Custom
                            </span>
                          )}
                        </div>
                        <p
                          className={`text-xs mt-0.5 line-clamp-1 ${
                            isSelected ? 'text-emerald-200' : 'text-stone-500'
                          }`}
                        >
                          {item.english}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-2.5 py-1 rounded-xl text-xs font-bold tabular-nums ${
                            isSelected
                              ? 'bg-amber-400 text-emerald-950'
                              : 'bg-white text-emerald-950 border border-stone-200'
                          }`}
                        >
                          {itemProg.count} / {itemInfinite ? '∞' : itemProg.target}
                        </span>

                        {item.isCustom && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteCustomDhikr(e, item.id)}
                            aria-label={`Delete ${item.title}`}
                            className={`p-1.5 rounded-lg transition cursor-pointer ${
                              isSelected
                                ? 'text-emerald-200 hover:text-red-300 hover:bg-emerald-900'
                                : 'text-stone-400 hover:text-red-600 hover:bg-red-50'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-2 pt-2 border-t border-current/10 flex items-center justify-between gap-2">
                      <span
                        lang="bn"
                        className={`text-xs truncate ${
                          isSelected ? 'text-emerald-100/90' : 'text-stone-600'
                        }`}
                      >
                        {item.bangla}
                      </span>
                      <span
                        dir="rtl"
                        lang="ar"
                        className={`text-base shrink-0 ${
                          isSelected ? 'text-amber-300' : 'text-emerald-950'
                        }`}
                      >
                        {item.arabic}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}