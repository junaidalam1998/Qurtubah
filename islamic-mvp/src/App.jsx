import QuranReader from './components/QuranReader'
import { useState } from 'react';
import { BookOpen, ScrollText, Calendar, Calculator } from 'lucide-react';
import PrayerHeader from './components/PrayerHeader';

const NAV_TABS = [
  { id: 'quran', label: 'Al-Quran', icon: BookOpen },
  { id: 'hadith', label: 'Hadith', icon: ScrollText },
  { id: 'calendar', label: 'Ramadan / Hijri', icon: Calendar },
  { id: 'zakat', label: 'Zakat (BDT)', icon: Calculator },
];

export default function App() {
  const [selectedDistrict, setSelectedDistrict] = useState('Dhaka');
  const [activeTab, setActiveTab] = useState('quran');

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900">
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
        <PrayerHeader
          selectedDistrict={selectedDistrict}
          onDistrictChange={setSelectedDistrict}
        />

        <nav
          aria-label="Primary sections"
          className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl bg-white p-2 border border-stone-200 shadow-xs"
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
                    ? 'bg-emerald-900 text-white shadow-xs'
                    : 'text-stone-700 hover:bg-stone-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <main className="rounded-2xl bg-white border border-stone-200 p-5 sm:p-6 shadow-xs min-h-56">
          {activeTab === 'quran' && <QuranReader />}

          {activeTab === 'hadith' && (
            <div className="space-y-2">
              <h2 className="text-lg font-bold text-stone-900">Hadith Explorer</h2>
              <p className="text-sm text-stone-600">
                Sahih al-Bukhari &amp; Sahih Muslim reader placeholder.
              </p>
            </div>
          )}

          {activeTab === 'calendar' && (
            <div className="space-y-2">
              <h2 className="text-lg font-bold text-stone-900">Ramadan / Hijri Calendar</h2>
              <p className="text-sm text-stone-600">
                30-day Hijri timetable and Sehri/Iftar schedule placeholder for {selectedDistrict}.
              </p>
            </div>
          )}

          {activeTab === 'zakat' && (
            <div className="space-y-2">
              <h2 className="text-lg font-bold text-stone-900">Zakat Calculator (BDT)</h2>
              <p className="text-sm text-stone-600">
                2.5% BDT zakatable assets and Nisab calculator placeholder.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}