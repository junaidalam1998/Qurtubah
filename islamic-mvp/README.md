\# Qurtubah • قُرْطُبَة (v0.3)

\*\*An offline-first Islamic knowledge, worship, and Qur'anic study companion tailored for Bangladesh.\*\*

🌐 \*\*Live Production:\*\* \[https\://vercel.app\](https\://vercel.app)    
📦 \*\*Repository:\*\* \[https\://github.com\](https\://github.com)

\---

\#\# ✨ Key Features (v0.1 – v0.3)

\#\#\# 🕌 Daily Worship & Bangladesh Localization  
\- \*\*Localized Prayer Times (\`PrayerHeader.jsx\`):\*\* District-accurate prayer schedules across all \*\*64 districts of Bangladesh\*\* (default: Dhaka), configured for \*\*Hanafi Asr (\`school=1\`)\*\* and \*\*University of Islamic Sciences, Karachi (\`method=1\`)\*\*.  
\- \*\*30-Day Ramadan & Hijri Calendar (\`RamadanCalendar.jsx\`):\*\* Daily Sehri/Iftar countdowns, Hijri date synchronization, and monthly Ramadan timetable.  
\- \*\*BDT Zakat Calculator (\`ZakatCalculator.jsx\`):\*\* Nisab-aware Zakat calculation tailored for \*\*Bangladeshi Taka (৳)\*\* across cash, gold/silver, investments, and liabilities.  
\- \*\*Qibla Compass (\`QiblaCompass.jsx\`):\*\* Real-time bearing and directional guidance toward the Ka'bah.  
\- \*\*Tasbih & Dhikr Counter (\`TasbihCounter.jsx\`):\*\* Interactive digital counter with preset Adhkar and haptic/visual feedback.

\#\#\# 📖 Qur'an, Hadith & Classical Knowledge  
\- \*\*Offline-First Al-Quran Al-Kareem Reader (\`QuranReader.jsx\`):\*\* Full Uthmani script, Bengali (\`bn.bengali\`) and English (\`en.sahih\`, \`en.yusufali\`) translations, Mishary Rashid Alafasy audio recitation, IndexedDB caching (\`DeenHubQuranDB\`), and a bilingual Tafsir drawer.  
\- \*\*Bilingual Hadith Explorer (\`HadithExplorer.jsx\`):\*\* Browse major Hadith collections with English and Bengali translations.  
\- \*\*Classical Islamic Library (\`LibraryExplorer.jsx\` — \*New in v0.3\*):\*\* Curated catalog of foundational Islamic texts across Tafsir, Hadith, Fiqh, Aqeedah, and Seerah with live Open Library search integration.  
\- \*\*Qur'anic Arabic Words & Grammar (\`QuranVocabulary.jsx\` — \*New in v0.3\*):\*\* High-frequency \*Ism\*, \*Fi'l\*, and \*Harf\* vocabulary with English/Bengali meanings, \*Nahw/Sarf\* grammar notes, \`localStorage\` mastery tracking, Flashcard Quiz mode, and live word-by-word Ayah breakdown.  
\- \*\*Qur'an Memorization (Hifz) Companion (\`HifzCompanion.jsx\` — \*New in v0.3\*):\*\*  
  \- \*\*Interactive Ayah Recall Trainer:\*\* Full View, First-Word Hint, and Full Blind Recall blur modes with verse-by-verse audio playback.  
  \- \*\*114-Surah & Juz Amma Tracker:\*\* Persistent \`localStorage\` progress tracking across all 114 Surahs and 6,236 Ayahs.  
  \- \*\*Sabaq, Sabqi & Manzil Calculator:\*\* Daily memorization and revision pace planner calibrated to the 15-line Madani Mushaf (604 pages / 30 Juz).

\---

\#\# 🎨 Design System: Cordoban Caliphate  
\- \*\*Palette:\*\* Royal Emerald (\`from-emerald-800 via-emerald-900 to-teal-800\`), Burnished Antique Gold (\`amber-300\` / \`amber-400\`), and Warm Parchment Stone (\`stone-50\` / \`stone-100\`).  
\- \*\*Typography:\*\* Classical Arabic display fonts (\`Amiri Quran\`, \`Scheherazade New\`, \`Amiri\`) paired with clean UI sans-serif.

\---

\#\# 🛠️ Tech Stack  
\- \*\*Frontend:\*\* React 18+ (Plain JavaScript \`.jsx\` / \`.js\`), Vite  
\- \*\*Styling:\*\* Tailwind CSS v4 (\`@tailwindcss/vite\`)  
\- \*\*Icons:\*\* \`lucide-react\`  
\- \*\*Storage:\*\* IndexedDB (\`DeenHubQuranDB\`) \+ \`localStorage\`  
\- \*\*APIs & CDNs:\*\* Al-Quran Cloud, Quran.com v4 API, AlAdhan API, jsDelivr Tafsir & Hadith CDNs, Open Library API

\---

\#\# 🚀 Local Development

\`\`\`bash  
\# Navigate to the Vite app directory  
cd islamic-mvp

\# Install dependencies  
npm install

\# Start development server  
npm run dev

\# Build for production  
npm run build  
\`\`\`

\---

\#\# 📂 Project Structure

\`\`\`text  
E:\\DeenHub BD\\  
├── .git/                         \# Git repository root  
└── islamic-mvp/                  \# Vercel Root Directory  
    ├── index.html  
    ├── package.json  
    ├── vite.config.js  
    └── src/  
        ├── App.jsx               \# Main layout & 9-module navigation  
        ├── index.css             \# Tailwind v4 import & global typography  
        ├── data/  
        │   ├── classicalBooks.js \# Classical Islamic Library dataset  
        │   └── quranicVocab.js   \# Qur'anic Arabic vocabulary & grammar data  
        └── components/  
            ├── PrayerHeader.jsx  
            ├── QuranReader.jsx  
            ├── HadithExplorer.jsx  
            ├── RamadanCalendar.jsx  
            ├── ZakatCalculator.jsx  
            ├── TasbihCounter.jsx  
            ├── QiblaCompass.jsx  
            ├── LibraryExplorer.jsx  
            ├── QuranVocabulary.jsx  
            └── HifzCompanion.jsx  
\`\`\`

\---

\#\# 🗺️ Roadmap   
\- Mobile navigation ergonomics & final header contrast audit  
\- Optional user accounts & cloud sync (Supabase)  
\- Installable Progressive Web App (PWA) service worker & offline manifest

