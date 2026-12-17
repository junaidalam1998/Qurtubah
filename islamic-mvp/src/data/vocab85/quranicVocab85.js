import { STAGE1_PARTICLES } from './stage1Particles';
import { STAGE2_NOUNS } from './stage2Nouns';
import { STAGE3_MUJARRAD } from './stage3Mujarrad';
import { STAGE4_MAZEED } from './stage4Mazeed';
import { SILAT_UL_FIL, FAALA_CONJUGATION_TABLES } from './grammarReference';

export const VOCAB_85_TRACKS = [
  {
    id: 'stage1_particles',
    step: 1,
    title: 'Particles & Pronouns',
    titleBn: 'অব্যয় ও সর্বনাম',
    arabicTitle: 'الْحُرُوفُ وَالضَّمَائِرُ',
    cumulativePercent: 41.1,
    stagePercent: 41.1,
    description: 'Demonstratives, negations, pronouns, prepositions & verb prefixes (Pages 7–12)',
    items: STAGE1_PARTICLES,
  },
  {
    id: 'stage2_nouns',
    step: 2,
    title: 'Core Qur’anic Nouns',
    titleBn: 'কুরআনের মৌলিক বিশেষ্য',
    arabicTitle: 'الْأَسْمَاءُ الْقُرْآنِيَّةُ',
    cumulativePercent: 60.1,
    stagePercent: 19.0,
    description: 'Attributes of Allah, Prophets, Signs, Hereafter, Deen, Deeds & Family (Pages 13–21)',
    items: STAGE2_NOUNS,
  },
  {
    id: 'stage3_mujarrad',
    step: 3,
    title: '3-Letter Root Verbs',
    titleBn: 'ত্রিবর্ণমূল ক্রিয়া (মুজাররাদ)',
    arabicTitle: 'فِعْلٌ ثُلَاثِيٌّ مُجَرَّدٌ',
    cumulativePercent: 76.8,
    stagePercent: 16.7,
    description: 'Sound, doubled, weak & hamzated 3-letter verbs with 6-form conjugations (Pages 22–31)',
    items: STAGE3_MUJARRAD,
  },
  {
    id: 'stage4_mazeed',
    step: 4,
    title: 'Derived Verb Forms (II–X)',
    titleBn: 'বর্ধিত ক্রিয়া রূপ (মাযীদ ফীহ)',
    arabicTitle: 'فِعْلٌ ثُلَاثِيٌّ مَزِيدٌ فِيهِ',
    cumulativePercent: 85.2,
    stagePercent: 8.4,
    description: 'Forms II–X derived verbs completing 85.2% (65,949 words) of the Qur’an (Pages 32–43)',
    items: STAGE4_MAZEED,
  },
];

export const ALL_VOCAB_85 = [
  ...STAGE1_PARTICLES,
  ...STAGE2_NOUNS,
  ...STAGE3_MUJARRAD,
  ...STAGE4_MAZEED,
];

export { SILAT_UL_FIL, FAALA_CONJUGATION_TABLES };