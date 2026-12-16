import { useState } from 'react';
import {
  BookOpen,
  ScrollText,
  Calendar,
  Calculator,
  Fingerprint,
  Compass,
  Library,
  Languages,
  BookMarked,
} from 'lucide-react';
import PrayerHeader from './components/PrayerHeader';
import QuranReader from './components/QuranReader';
import HadithExplorer from './components/HadithExplorer';
import RamadanCalendar from './components/RamadanCalendar';
import ZakatCalculator from './components/ZakatCalculator';
import TasbihCounter from './components/TasbihCounter';
import QiblaCompass from './components/QiblaCompass';
import LibraryExplorer from './components/LibraryExplorer';
import QuranVocabulary from './components/QuranVocabulary';
import HifzCompanion from './components/HifzCompanion';

const NAV_TABS = [
  { id: 'quran', label: 'Al-Quran', icon: BookOpen },
  { id: 'hifz', label: 'Hifz', icon: BookMarked },
  { id: 'hadith', label: 'Hadith', icon: ScrollText },
  { id: 'calendar', label: 'Ramadan / Hijri', icon: Calendar },
  { id: 'zakat', label: 'Zakat (BDT)', icon: Calculator },
  { id: 'tasbih', label: 'Tasbih', icon: Fingerprint },
  { id: 'qibla', label: 'Qibla', icon: Compass },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'arabic', label: "Qur'anic Arabic", icon: Languages },
];

export default function App() {
  const [selectedDistrict, setSelectedDistrict] = useState('Dhaka');
  const [activeTab, setActiveTab] = useState('quran');

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900 pb-12">
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
        <PrayerHeader
          selectedDistrict={selectedDistrict}
          onDistrictChange={setSelectedDistrict}
        />

        <nav
          aria-label="Primary sections"
          className="grid grid-cols-2 sm:grid-cols-9 gap-2 rounded-2xl bg-white p-2 border border-emerald-100 shadow-xs"
        >
          {NAV_TABS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-pressed={isActive}
                className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition cursor-pointer ${
                  isActive
                    ? 'bg-emerald-900 text-amber-300 shadow-xs'
                    : 'text-emerald-950 hover:bg-emerald-50'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <main>
          {activeTab === 'quran' && <QuranReader />}
          {activeTab === 'hifz' && <HifzCompanion />}
          {activeTab === 'hadith' && <HadithExplorer />}
          {activeTab === 'calendar' && (
            <RamadanCalendar selectedDistrict={selectedDistrict} />
          )}
          {activeTab === 'zakat' && <ZakatCalculator />}
          {activeTab === 'tasbih' && <TasbihCounter />}
          {activeTab === 'qibla' && (
            <QiblaCompass selectedDistrict={selectedDistrict} />
          )}
          {activeTab === 'library' && <LibraryExplorer />}
          {activeTab === 'arabic' && <QuranVocabulary />}
        </main>
      </div>
    </div>
  );
}
