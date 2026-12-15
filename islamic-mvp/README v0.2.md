\# DeenHub BD (\`v0.2\`)

An offline-first, zero-login Islamic companion web application built specifically for Bangladesh—combining localized Hanafi prayer schedules, a multi-edition Al-Qur'an reader with on-demand bilingual Tafsir, authentic Hadith collections, a 30-day Ramadan/Hijri calendar, a BDT Zakat calculator, a digital Tasbih counter, and a live Qibla direction finder.

\*\*Live Production App:\*\* \[DeenHub BD on Vercel\](https\://vercel.app)

\---

\#\# Key Features (\`v0.2\`)

\#\#\# 1\. Localized Prayer & Hijri Overview  
\- \*\*Bangladesh District Selector:\*\* Pre-configured with district coordinates across Bangladesh (Dhaka, Chattogram, Sylhet, Rajshahi, Khulna, Barishal, Rangpur, Mymensingh, Cumilla, Gazipur, Narayanganj, Bogura, and Cox's Bazar).  
\- \*\*Hanafi & Regional Calculation Standards:\*\* Uses \*\*Islamic Foundation / University of Islamic Sciences, Karachi (\`method=1\`)\*\* and \*\*Hanafi Asr (\`school=1\`)\*\* via the AlAdhan API.  
\- \*\*Daily Essentials:\*\* Displays current Hijri & Gregorian dates, Sehri end time (Fajr), Iftar time (Maghrib), and all five daily obligatory prayer times.

\#\#\# 2\. Multi-Edition Al-Qur'an Reader & On-Demand Tafsir (\`v0.2\`)  
\- \*\*Complete 114 Surahs:\*\* Searchable Surah directory by name, meaning, or number, plus quick Ayah jump navigation.  
\- \*\*Typography & Script Controls:\*\* Switch between \*\*Amiri Quran\*\*, \*\*Noto Naskh Arabic\*\*, and \*\*Scheherazade New\*\* fonts with four adjustable text sizes (\`S\`, \`M\`, \`L\`, \`XL\`), accompanied by a dedicated Isti'adha & Basmalah banner.  
\- \*\*Parallel Translations:\*\* Toggle \*\*Bengali (Muhiuddin Khan)\*\*, \*\*English (Sahih International)\*\*, and \*\*English (Yusuf Ali)\*\* independently.  
\- \*\*On-Demand Bilingual Tafsir Drawer (\`v0.2\`):\*\* Expandable per-Ayah commentary supporting \*\*Bengali Tafsir\*\* and \*\*Tafsir Ibn Kathir (English)\*\*—fetched only when requested and cached in IndexedDB (\`DeenHubQuranDB\`) for instant offline reading.  
\- \*\*Recitation Audio:\*\* Verse-by-verse audio recitation by \*\*Mishary Rashid Alafasy\*\* with automatic next-Ayah playback and one-click formatted Ayah copying.

\#\#\# 3\. Authentic Hadith Explorer  
\- \*\*Major Collections:\*\* Browse \*\*Sahih al-Bukhari\*\*, \*\*Sahih Muslim\*\*, \*\*Sunan Abu Dawud\*\*, and \*\*Jami\` at-Tirmidhi\*\*.  
\- \*\*Chapter & Subject Browsing:\*\* Filter by book chapters or curated Islamic topics with a \*\*Bengali / English\*\* bilingual toggle and IndexedDB offline caching.

\#\#\# 4\. Ramadan & Hijri Calendar  
\- \*\*30-Day Timetable:\*\* Full monthly Sehri (Fajr) and Iftar (Maghrib) schedule synchronized with the selected Bangladesh district.

\#\#\# 5\. Client-Side Zakat Calculator (BDT)  
\- \*\*Privacy-First Calculation:\*\* 100% client-side computation in Bangladeshi Taka (\`৳ BDT\`) covering cash, bank balances, gold/silver, investments, business inventory, and deductible liabilities against the Nisab threshold.

\#\#\# 6\. Digital Tasbih Counter (\`v0.2\`)  
\- \*\*Preset & Custom Dhikr:\*\* Includes classic Masnun tasbihat presets alongside custom dhikr targets.  
\- \*\*Tactile & Accessible UX:\*\* Circular SVG progress ring, tap or \`Spacebar\` counting, and subtle mobile haptic feedback.

\#\#\# 7\. Qibla Direction Finder (\`v0.2\`)  
\- \*\*District \+ Live GPS Modes:\*\* Calculates the exact Great-Circle Qibla bearing (\`\~277.6° W\` from Dhaka) and Haversine distance to Makkah using either your selected Bangladesh district or live browser GPS coordinates, cross-verified with the AlAdhan Qibla API.  
\- \*\*Live Sensor & Desktop Fallback:\*\* Uses mobile magnetometer sensors (\`DeviceOrientationEvent\`, including iOS 13+ permission support) with \`±5°\` alignment feedback, and falls back cleanly to a North-up SVG reference compass on desktop browsers.

\---

\#\# Tech Stack

\- \*\*Frontend:\*\* React 18+, Vite (Plain JavaScript / \`.jsx\`)  
\- \*\*Styling:\*\* Tailwind CSS v4 (\`@tailwindcss/vite\`) with a custom Islamic Emerald Green & Gold palette  
\- \*\*Icons:\*\* \`lucide-react\`  
\- \*\*Offline Storage:\*\* Native \*\*IndexedDB\*\* (\`DeenHubQuranDB\`) for Surahs, Tafsir, and Hadith collections \+ \*\*\`localStorage\` TTL Cache\*\* (\`apiCache.js\`) for prayer times, Hijri calendars, and Qibla bearings  
\- \*\*Deployment:\*\* Vercel (Git-integrated continuous deployment)

\---

\#\# Project Structure

\`\`\`text  
E:\\DeenHub BD\\  
├── README.md                         \# Project documentation  
└── islamic-mvp/                      \# Vite application & Vercel Root Directory  
    ├── index.html                    \# Entry HTML & Google Arabic Fonts  
    ├── vite.config.js                \# Vite \+ @tailwindcss/vite configuration  
    └── src/  
        ├── index.css                 \# Tailwind CSS v4 entry (@import "tailwindcss";)  
        ├── App.jsx                   \# Main shell, district state & 6-tab navigation  
        ├── data/  
        │   └── districts.js          \# Bangladesh district coordinates & Bangla names  
        ├── utils/  
        │   └── apiCache.js           \# localStorage fetchWithCache(key, url, ttlMinutes)  
        └── components/  
            ├── PrayerHeader.jsx      \# District selector, Hijri date, Sehri/Iftar & 5 prayers  
            ├── QuranReader.jsx       \# 114 Surahs, audio, translations & on-demand Tafsir  
            ├── HadithExplorer.jsx    \# Bilingual Hadith browser with IndexedDB cache  
            ├── RamadanCalendar.jsx   \# Monthly Sehri & Iftar timetable  
            ├── ZakatCalculator.jsx   \# Client-side BDT Zakat calculator  
            ├── TasbihCounter.jsx     \# Interactive SVG progress ring Dhikr counter  
            └── QiblaCompass.jsx      \# District/GPS Qibla bearing & live SVG compass  
\`\`\`

\---

\#\# Local Development

1\. \*\*Clone the repository:\*\*  
   \`\`\`bash  
   git clone \<your-github-repo-url\>  
   cd "DeenHub BD/islamic-mvp"  
   \`\`\`

2\. \*\*Install dependencies:\*\*  
   \`\`\`bash  
   npm install  
   \`\`\`

3\. \*\*Start the Vite development server:\*\*  
   \`\`\`bash  
   npm run dev  
   \`\`\`

4\. \*\*Build for production:\*\*  
   \`\`\`bash  
   npm run build  
   \`\`\`

\---

\#\# External APIs & Data Sources

\- \*\*AlAdhan API:\*\* Prayer times, Hijri calendar conversions, and Qibla direction verification  
\- \*\*AlQuran Cloud API:\*\* Uthmani Arabic script, Bengali & English translations, and Mishary Alafasy audio  
\- \*\*SPA5K Tafsir CDN:\*\* On-demand Bengali and English (Ibn Kathir) Tafsir editions  
\- \*\*Fawaz Ahmed Hadith CDN:\*\* Multi-language Hadith collections

\---

\#\# Author

\*\*Junaid Alam Simab\*\*

