import { Language } from '../types';

export interface SubjectCategory {
  id: string;
  en: string;
  bn: string;
  keywords: RegExp;
}

export const AUTO_SUBJECT_VALUE = '__auto__';

export const SUBJECT_CATEGORIES: SubjectCategory[] = [
  {
    id: 'physics',
    en: 'Physics',
    bn: 'পদার্থবিজ্ঞান',
    keywords: /\b(physics|velocity|acceleration|kinematics|force|newton|momentum|energy|work|power|wave|sound|light|optics|refraction|reflection|mirror|lens|electric|current|voltage|ohm|resistance|magnetic|thermodynamics|entropy|quantum|relativity|vector|gravity|joule|watt|ampere|volt|hertz)\b|পদার্থ|বেগ|ত্বরণ|বল|নিউটন|ভরবেগ|শক্তি|কাজ|ক্ষমতা|তরঙ্গ|শব্দ|আলো|প্রতিসরণ|প্রতিফলন|দর্পণ|লেন্স|তড়িৎ|বিদ্যুৎ|রোধ|চুম্বক|তাপগতি|ভেক্টর|মহাকর্ষ|অভিকর্ষ|ওহম/i,
  },
  {
    id: 'chemistry',
    en: 'Chemistry',
    bn: 'রসায়ন',
    keywords: /\b(chemistry|atom|molecule|mole|molar|proton|electron|neutron|orbital|periodic|acid|base|salt|ph|alkali|bond|covalent|ionic|redox|oxidation|reduction|alkane|alkene|alkyne|benzene|ester|polymer|enthalpy|catalyst|titration|stoichiometry|organic|inorganic|avogadro|h2o|co2|nacl|hcl|naoh|h2so4)\b|রসায়ন|পরমাণু|অণু|মোল|পর্যায়\s*সারণি|অম্ল|ক্ষার|লবণ|বন্ধন|সমযোজী|আয়নিক|জারণ|বিজারণ|হাইড্রোকার্বন|জৈব|অজৈব|অ্যালকেন|বেনজিন|অ্যাভোগাড্রো/i,
  },
  {
    id: 'biology',
    en: 'Biology',
    bn: 'জীববিজ্ঞান',
    keywords: /\b(biology|cell|mitosis|meiosis|dna|rna|gene|genetics|chromosome|protein|enzyme|photosynthesis|respiration|blood|heart|kidney|brain|neuron|hormone|bacteria|virus|fungus|plant|animal|ecosystem|biodiversity|tissue|organ|xylem|phloem|atp|chlorophyll|ribosome|mitochondria)\b|জীববিজ্ঞান|কোষ|মাইটোসিস|মিয়োসিস|ক্রোমোজোম|জিন|সালোকসংশ্লেষণ|শ্বসন|রক্ত|হৃৎপিণ্ড|বৃক্ক|মস্তিষ্ক|নিউরন|হরমোন|ব্যাকটেরিয়া|ভাইরাস|উদ্ভিদ|প্রাণী|বাস্তুসংস্থান|টিস্যু|জাইলেম|ফ্লোয়েম/i,
  },
  {
    id: 'mathematics',
    en: 'Mathematics',
    bn: 'গণিত',
    keywords: /\b(math|mathematics|algebra|geometry|trigonometry|calculus|derivative|integral|matrix|determinant|quadratic|polynomial|equation|logarithm|log|sin|cos|tan|triangle|circle|radius|diameter|area|volume|probability|permutation|combination|statistics|mean|median|mode|series|set|function|limit|vector)\b|গণিত|বীজগণিত|জ্যামিতি|ত্রিকোণমিতি|ক্যালকুলাস|অন্তরীকরণ|যোগজীকরণ|ম্যাট্রিক্স|নির্ণায়ক|দ্বিঘাত|সমীকরণ|লগারিদম|ত্রিভুজ|বৃত্ত|ব্যাসার্ধ|ক্ষেত্রফল|আয়তন|সম্ভাবনা|পরিসংখ্যান|গড়|মধ্যক|প্রচুরক|ধারা|সেট|ফাংশন/i,
  },
  {
    id: 'ict',
    en: 'ICT',
    bn: 'আইসিটি',
    keywords: /\b(ict|binary|decimal|octal|hexadecimal|logic\s*gate|nand|nor|xor|boolean|html|css|sql|database|algorithm|flowchart|programming|python|javascript|compiler|network|lan|wan|topology|router|protocol|http|ip\s*address|cyber|encryption|bandwidth|fiber\s*optic|cloud|ai|bit|byte)\b|আইসিটি|তথ্য\s*ও\s*যোগাযোগ|বাইনারি|দশমিক|অক্টাল|হেক্সাডেসিমাল|লজিক\s*গেট|বুলিয়ান|অ্যালগরিদম|ফ্লোচার্ট|প্রোগ্রামিং|ডাটাবেজ|নেটওয়ার্ক|টপোলজি|রাউটার|ব্যান্ডউইথ|সাইবার|এনক্রিপশন/i,
  },
  {
    id: 'bangla',
    en: 'Bangla',
    bn: 'বাংলা',
    keywords: /\b(bangla|bengali|sandhi|samas|karok|bibhakti|upsarga|pratyaya|kabita|golpo|uponnas|natok|rabindranath|nazrul|jibanananda|michael\s*madhusudan|bankim|sarat)\b|বাংলা|সন্ধি|সমাস|কারক|বিভক্তি|উপসর্গ|প্রত্যয়|বাগধারা|সমার্থক|বিপরীত\s*শব্দ|বিরাম\s*চিহ্ন|রবীন্দ্রনাথ|নজরুল|জীবনানন্দ|গল্প|কবিতা|উপন্যাস|নাটক|ব্যাকরণ|সাহিত্য/i,
  },
  {
    id: 'english',
    en: 'English',
    bn: 'ইংরেজি',
    keywords: /\b(english|grammar|tense|voice\s*change|narration|active|passive|clause|phrase|preposition|article|modifier|synonym|antonym|idiom|vocabulary|punctuation|verb|noun|adjective|adverb|pronoun|conjunction|essay|paragraph|comprehension|literature|shakespeare|poem)\b|ইংরেজি|গ্রামার|টেন্স|ভয়েস|ন্যারেশন|প্রিপজিশন|আর্টিকেল|ক্লজ|সিনোনিম|অ্যান্টোনিম/i,
  },
  {
    id: 'accounting',
    en: 'Accounting',
    bn: 'হিসাববিজ্ঞান',
    keywords: /\b(accounting|journal|ledger|trial\s*balance|balance\s*sheet|debit|credit|asset|liability|equity|revenue|expense|depreciation|cash\s*flow|dividend|inventory|fifo|lifo|audit|invoice|voucher|bank\s*reconciliation)\b|হিসাববিজ্ঞান|জাবেদা|খতিয়ান|রেওয়ামিল|আর্থিক\s*বিবরণী|ডেবিট|ক্রেডিট|সম্পদ|দায়|মালিকানা\s*স্বত্ব|আয়|ব্যয়|অবচয়|নগদান/i,
  },
  {
    id: 'economics',
    en: 'Economics',
    bn: 'অর্থনীতি',
    keywords: /\b(economics|gdp|gnp|inflation|deflation|supply|demand|elasticity|utility|marginal|monopoly|oligopoly|fiscal\s*policy|monetary\s*policy|central\s*bank|tariff|budget|poverty|unemployment|market|macroeconomics|microeconomics)\b|অর্থনীতি|জিডিপি|মুদ্রাস্ফীতি|চাহিদা|যোগান|স্থিতিস্থাপকতা|উপযোগ|প্রান্তিক|একচেটিয়া|বাজেট|রাজস্ব|মুদ্রানীতি|কেন্দ্রীয়\s*ব্যাংক|বাজার|ব্যষ্টিক|সামষ্টিক/i,
  },
  {
    id: 'history',
    en: 'History',
    bn: 'ইতিহাস',
    keywords: /\b(history|liberation\s*war|1971|1952|language\s*movement|mugdal|mughal|british|bengal\s*partition|civilization|mesopotamia|egypt|roman|greek|world\s*war|revolution|treaty|empire|dynasty|independence)\b|ইতিহাস|মুক্তিযুদ্ধ|১৯৭১|১৯৫২|ভাষা\s*আন্দোলন|বঙ্গভঙ্গ|মুঘল|সুলতানি|পলাশী|সভ্যতা|মহাবিশ্বযুদ্ধ|বিপ্লব|স্বাধীনতা/i,
  },
  {
    id: 'geography',
    en: 'Geography',
    bn: 'ভূগোল',
    keywords: /\b(geography|atmosphere|climate|weather|monsoon|cyclone|river|delta|earthquake|volcano|plate\s*tectonic|latitude|longitude|ocean|continent|soil|forest|sundarbans|himalaya|erosion|greenhouse)\b|ভূগোল|বায়ুমণ্ডল|জলবায়ু|আবহাওয়া|বর্ষা|ঘূর্ণিঝড়|নদী|বদ্বীপ|ভূমিকম্প|আগ্নেয়গিরি|অক্ষাংশ|দ্রাঘিমাংশ|মহাসাগর|মহাদেশ|মাটি|সুন্দরবন/i,
  },
  {
    id: 'civics',
    en: 'Civics',
    bn: 'পৌরনীতি',
    keywords: /\b(civics|constitution|democracy|parliament|judiciary|executive|legislature|citizen|rights|sovereignty|state|government|election|united\s*nations|good\s*governance)\b|পৌরনীতি|সংবিধান|গণতন্ত্র|সংসদ|আইনসভা|বিচার\s*বিভাগ|নির্বাহী\s*বিভাগ|নাগরিক|অধিকার|সার্বভৌমত্ব|রাষ্ট্র|সরকার|নির্বাচন|জাতিসংঘ|সুশাসন/i,
  },
  {
    id: 'islamic_studies',
    en: 'Islamic Studies',
    bn: 'ইসলাম ও নৈতিক শিক্ষা',
    keywords: /\b(islam|quran|hadith|fiqh|aqaid|tawhid|risalat|akhirat|salah|zakat|sawm|hajj|sunnah|tajweed|prophet|surah|iman|shariah|akhlaq)\b|ইসলাম|কুরআন|কোরআন|হাদিস|ফিকহ|আকাইদ|তাওহীদ|রিসালাত|আখিরাত|সালাত|নামাজ|যাকাত|সাওম|রোজা|হজ|সুন্নাহ|তাজবিদ|সূরা|ঈমান|আখলাক/i,
  },
  {
    id: 'gk',
    en: 'General Knowledge',
    bn: 'সাধারণ জ্ঞান',
    keywords: /\b(bcs|capital|currency|nobel|olympic|unicef|who|unesco|saarc|asean|brics|prime\s*minister|president|current\s*affairs|bangladesh\s*affairs|international\s*affairs|headquarters|award|inventor)\b|বিসিএস|সাধারণ\s*জ্ঞান|রাজধানী|মুদ্রা|নোবেল|অলিম্পিক|জাতিসংঘ|সার্ক|ইউনেস্কো|বাংলাদেশ\s*বিষয়াবলি|আন্তর্জাতিক\s*বিষয়াবলি|সদর\s*দপ্তর|আবিষ্কারক/i,
  },
  {
    id: 'general',
    en: 'General',
    bn: 'সাধারণ',
    keywords: /$^/,
  },
];

export const CANONICAL_SUBJECT_NAMES = SUBJECT_CATEGORIES.map((s) => s.en);

const SUBJECT_ALIAS_MAP: Record<string, string> = {
  math: 'Mathematics',
  maths: 'Mathematics',
  'higher math': 'Mathematics',
  'general math': 'Mathematics',
  'উচ্চতর গণিত': 'Mathematics',
  'সাধারণ গণিত': 'Mathematics',
  bengali: 'Bangla',
  'bangla 1st': 'Bangla',
  'bangla 2nd': 'Bangla',
  'english 1st': 'English',
  'english 2nd': 'English',
  science: 'General',
  'general science': 'General',
  'বিজ্ঞান': 'General',
  'general knowledge': 'General Knowledge',
  gk: 'General Knowledge',
  'bangladesh affairs': 'General Knowledge',
  islam: 'Islamic Studies',
  'islamic studies': 'Islamic Studies',
  'islam & moral education': 'Islamic Studies',
  'bgs': 'History',
  'bangladesh & global studies': 'History',
  'exam review': 'General',
  kinematics: 'Physics',
  optics: 'Physics',
  'mole concept': 'Chemistry',
  'cell division': 'Biology',
  'quadratic equations': 'Mathematics',
  discriminant: 'Mathematics',
  'number systems': 'ICT',
  'bangla grammar': 'Bangla',
  'voice change': 'English',
  'equations of motion': 'Physics',
  refraction: 'Physics',
  'kinematics derivation': 'Physics',
};

export function findSubjectMeta(raw?: string): SubjectCategory | undefined {
  const clean = (raw || '').trim().toLowerCase();
  if (!clean) return undefined;
  return SUBJECT_CATEGORIES.find(
    (s) => s.id === clean || s.en.toLowerCase() === clean || s.bn === raw?.trim()
  );
}

export function normalizeSubjectLabel(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'General';
  const lower = trimmed.toLowerCase();
  const direct = findSubjectMeta(trimmed);
  if (direct) return direct.en;
  if (SUBJECT_ALIAS_MAP[lower]) return SUBJECT_ALIAS_MAP[lower];
  return trimmed.slice(0, 60);
}

export function getDisplaySubject(raw: string, lang: Language): string {
  const normalized = normalizeSubjectLabel(raw);
  const meta = findSubjectMeta(normalized);
  if (meta) return lang === 'bn' ? meta.bn : meta.en;
  return normalized;
}

export function detectSubjectLocally(text: string): string {
  const clean = text.trim();
  if (!clean) return 'General';
  let best = 'General';
  let bestHits = 0;

  for (const cat of SUBJECT_CATEGORIES) {
    if (cat.id === 'general') continue;
    const globalPattern = new RegExp(cat.keywords.source, 'gi');
    const matches = clean.match(globalPattern);
    const hits = matches ? matches.length : 0;
    if (hits > bestHits) {
      bestHits = hits;
      best = cat.en;
    }
  }
  return best;
}

export function isUncategorizedSubject(raw?: string): boolean {
  const clean = (raw || '').trim().toLowerCase();
  return !clean || clean === 'general' || clean === 'সাধারণ' || clean === 'exam review' || clean === 'all';
}
