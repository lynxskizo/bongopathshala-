export interface EducationBoardInfo {
  id: string;
  nameBn: string;
  nameEn: string;
  shortName: string;
  officialUrl: string;
  category: 'general' | 'madrasah' | 'technical';
  established: number;
  districtHintBn: string;
  districtHintEn: string;
}

export interface CentralResourceLink {
  id: string;
  titleBn: string;
  titleEn: string;
  descriptionBn: string;
  descriptionEn: string;
  url: string;
  tag: string;
}

export interface QuestionBankPublisher {
  id: string;
  nameBn: string;
  nameEn: string;
  category: 'nctb' | 'admission' | 'job' | 'guide' | 'board';
  yearRange: string;
  descriptionBn: string;
  descriptionEn: string;
  levels: string[];
  portalUrl: string;
  pdfSearchQuery: string;
  accent: string;
}

export type BoardExamType =
  | 'SSC'
  | 'HSC'
  | 'Dakhil'
  | 'Alim'
  | 'SSC Vocational'
  | 'HSC BM';

export type BoardGroupType =
  | 'Science'
  | 'Business Studies'
  | 'Humanities'
  | 'General'
  | 'Technical';

export interface TestPaperItem {
  id: string;
  year: number;
  boardId: string;
  exam: BoardExamType;
  group: BoardGroupType;
  subjectBn: string;
  subjectEn: string;
  subjectCode: string;
  paperType: 'CQ + MCQ' | 'Creative (CQ)' | 'MCQ' | 'Practical + Theory';
  status: 'published-archive' | 'upcoming-blueprint';
  marks: number;
  durationMinutes: number;
  officialPortalUrl: string;
  searchQuery: string;
  syllabusNoteBn: string;
  syllabusNoteEn: string;
  tags: string[];
}

export const BANGLADESH_BOARDS: EducationBoardInfo[] = [
  {
    id: 'dhaka',
    nameBn: 'ঢাকা শিক্ষা বোর্ড',
    nameEn: 'Dhaka Education Board',
    shortName: 'Dhaka',
    officialUrl: 'https://dhakaeducationboard.gov.bd',
    category: 'general',
    established: 1921,
    districtHintBn: 'ঢাকা, গাজীপুর, নারায়ণগঞ্জ, মানিকগঞ্জ, টাঙ্গাইল ও পার্শ্ববর্তী জেলা',
    districtHintEn: 'Dhaka division districts',
  },
  {
    id: 'rajshahi',
    nameBn: 'রাজশাহী শিক্ষা বোর্ড',
    nameEn: 'Rajshahi Education Board',
    shortName: 'Rajshahi',
    officialUrl: 'https://rajshahiboard.gov.bd',
    category: 'general',
    established: 1961,
    districtHintBn: 'রাজশাহী, বগুড়া, পাবনা, নাটোর, সিরাজগঞ্জ ও পার্শ্ববর্তী জেলা',
    districtHintEn: 'Rajshahi division districts',
  },
  {
    id: 'chattogram',
    nameBn: 'চট্টগ্রাম শিক্ষা বোর্ড',
    nameEn: 'Chattogram Education Board',
    shortName: 'Chattogram',
    officialUrl: 'https://www.bise-ctg.gov.bd',
    category: 'general',
    established: 1995,
    districtHintBn: 'চট্টগ্রাম, কক্সবাজার, রাঙামাটি, বান্দরবান, খাগড়াছড়ি',
    districtHintEn: 'Chattogram & hill districts',
  },
  {
    id: 'cumilla',
    nameBn: 'কুমিল্লা শিক্ষা বোর্ড',
    nameEn: 'Cumilla Education Board',
    shortName: 'Cumilla',
    officialUrl: 'https://comillaboard.gov.bd',
    category: 'general',
    established: 1962,
    districtHintBn: 'কুমিল্লা, চাঁদপুর, ব্রাহ্মণবাড়িয়া, নোয়াখালী, ফেনী, লক্ষ্মীপুর',
    districtHintEn: 'Cumilla, Noakhali, Feni & adjacent',
  },
  {
    id: 'jashore',
    nameBn: 'যশোর শিক্ষা বোর্ড',
    nameEn: 'Jashore Education Board',
    shortName: 'Jashore',
    officialUrl: 'https://www.jessoreboard.gov.bd',
    category: 'general',
    established: 1963,
    districtHintBn: 'খুলনা বিভাগীয় ১০টি জেলা',
    districtHintEn: 'Khulna division districts',
  },
  {
    id: 'barishal',
    nameBn: 'বরিশাল শিক্ষা বোর্ড',
    nameEn: 'Barishal Education Board',
    shortName: 'Barishal',
    officialUrl: 'https://barisalboard.gov.bd',
    category: 'general',
    established: 1999,
    districtHintBn: 'বরিশাল বিভাগীয় ৬টি জেলা',
    districtHintEn: 'Barishal division districts',
  },
  {
    id: 'sylhet',
    nameBn: 'সিলেট শিক্ষা বোর্ড',
    nameEn: 'Sylhet Education Board',
    shortName: 'Sylhet',
    officialUrl: 'https://sylhetboard.gov.bd',
    category: 'general',
    established: 1999,
    districtHintBn: 'সিলেট, মৌলভীবাজার, হবিগঞ্জ, সুনামগঞ্জ',
    districtHintEn: 'Sylhet division districts',
  },
  {
    id: 'dinajpur',
    nameBn: 'দিনাজপুর শিক্ষা বোর্ড',
    nameEn: 'Dinajpur Education Board',
    shortName: 'Dinajpur',
    officialUrl: 'https://dinajpureducationboard.gov.bd',
    category: 'general',
    established: 2006,
    districtHintBn: 'রংপুর বিভাগীয় ৮টি জেলা',
    districtHintEn: 'Rangpur division districts',
  },
  {
    id: 'mymensingh',
    nameBn: 'ময়মনসিংহ শিক্ষা বোর্ড',
    nameEn: 'Mymensingh Education Board',
    shortName: 'Mymensingh',
    officialUrl: 'https://www.mymensingheducationboard.gov.bd',
    category: 'general',
    established: 2017,
    districtHintBn: 'ময়মনসিংহ, জামালপুর, শেরপুর, নেত্রকোণা',
    districtHintEn: 'Mymensingh division districts',
  },
  {
    id: 'madrasah',
    nameBn: 'বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ড (BMEB)',
    nameEn: 'Bangladesh Madrasah Education Board (BMEB)',
    shortName: 'Madrasah',
    officialUrl: 'https://bmeb.gov.bd',
    category: 'madrasah',
    established: 1979,
    districtHintBn: 'সমগ্র বাংলাদেশের দাখিল ও আলিম মাদ্রাসা',
    districtHintEn: 'Dakhil & Alim nationwide',
  },
  {
    id: 'technical',
    nameBn: 'বাংলাদেশ কারিগরি শিক্ষা বোর্ড (BTEB)',
    nameEn: 'Bangladesh Technical Education Board (BTEB)',
    shortName: 'Technical',
    officialUrl: 'https://www.bteb.gov.bd',
    category: 'technical',
    established: 1967,
    districtHintBn: 'এসএসসি ভোকেশনাল ও এইচএসসি বিএমটি প্রতিষ্ঠান',
    districtHintEn: 'SSC Vocational & HSC BMT nationwide',
  },
];

export const CENTRAL_ARCHIVE_LINKS: CentralResourceLink[] = [
  {
    id: 'educationboard',
    titleBn: 'সমন্বিত শিক্ষা বোর্ড পোর্টাল',
    titleEn: 'Unified Education Board Portal',
    descriptionBn: 'সকল বোর্ডের অফিসিয়াল নোটিশ, রুটিন ও ফলাফল।',
    descriptionEn: 'Official notices, routines, and links across all boards.',
    url: 'https://www.educationboard.gov.bd',
    tag: 'Official',
  },
  {
    id: 'eboardresults',
    titleBn: 'ই-বোর্ড রেজাল্ট ও বিশ্লেষণ',
    titleEn: 'eBoard Results & Analytics',
    descriptionBn: 'বোর্ডভিত্তিক ফলাফল ও প্রতিষ্ঠানভিত্তিক পারফরম্যান্স।',
    descriptionEn: 'Board-wide results and institution statistics archive.',
    url: 'https://www.eboardresults.com',
    tag: 'Results',
  },
  {
    id: 'nctb',
    titleBn: 'এনসিটিবি পাঠ্যপুস্তক ও সিলেবাস',
    titleEn: 'NCTB Textbooks & Syllabus',
    descriptionBn: 'জাতীয় শিক্ষাক্রম অনুযায়ী ২০২৬–২০২৭ পাঠ্যক্রম ও বই।',
    descriptionEn: 'Official national curriculum textbooks and syllabus PDFs.',
    url: 'https://nctb.gov.bd',
    tag: 'Curriculum',
  },
  {
    id: 'dshe',
    titleBn: 'মাধ্যমিক ও উচ্চ শিক্ষা অধিদপ্তর (DSHE)',
    titleEn: 'DSHE Official Portal',
    descriptionBn: 'পরীক্ষার নির্দেশিকা, অ্যাসাইনমেন্ট ও পরিপত্র।',
    descriptionEn: 'Circulars, exam guidelines, and academic notices.',
    url: 'https://dshe.gov.bd',
    tag: 'Official',
  },
  {
    id: 'sattacademy',
    titleBn: 'স্যাট একাডেমি প্রশ্ন ব্যাংক',
    titleEn: 'Satt Academy Question Bank',
    descriptionBn: 'বিগত SSC, HSC, ভর্তি ও BCS পরীক্ষার বোর্ড প্রশ্ন সমাধান।',
    descriptionEn: 'Past SSC, HSC, Admission & BCS board question archive.',
    url: 'https://sattacademy.com',
    tag: 'Verified Archive',
  },
  {
    id: 'questionarchive',
    titleBn: 'কোশ্চেন আর্কাইভ বাংলাদেশ',
    titleEn: 'Question Archive BD',
    descriptionBn: 'বোর্ড ও সাল অনুযায়ী টেস্ট পেপার ও PDF প্রশ্ন খুঁজুন।',
    descriptionEn: 'Search Bangladesh board & year-wise PDF test papers.',
    url: 'https://questionarchive.com',
    tag: 'Verified Archive',
  },
  {
    id: 'bdquestionbank',
    titleBn: 'বিডি কোশ্চেন ব্যাংক',
    titleEn: 'BD Question Bank',
    descriptionBn: 'সকল বোর্ড, মাদ্রাসা ও ভর্তি পরীক্ষার প্রশ্নপত্র সংগ্রহ।',
    descriptionEn: 'All board, madrasah, and admission test paper archive.',
    url: 'https://bdquestionbank.com',
    tag: 'Verified Archive',
  },
];

export const BD_QUESTION_BANK_PUBLISHERS: QuestionBankPublisher[] = [
  {
    id: 'nctb-all',
    nameBn: 'NCTB সকল শ্রেণির পাঠ্যবই (১ম–১২শ)',
    nameEn: 'NCTB All Class Textbooks (1–12)',
    category: 'nctb',
    yearRange: '2011–2026+',
    descriptionBn: 'প্রাথমিক, মাধ্যমিক, উচ্চ মাধ্যমিক, মাদ্রাসা ও কারিগরি সকল সরকারি বোর্ড বইয়ের PDF আর্কাইভ।',
    descriptionEn: 'Official NCTB textbook PDFs across Primary, Secondary, HSC, Madrasah & Technical.',
    levels: ['primary', 'secondary', 'higher_secondary', 'madrasah', 'technical'],
    portalUrl: 'https://nctb.gov.bd',
    pdfSearchQuery: 'site:nctb.gov.bd OR "NCTB" textbook pdf bangla english version',
    accent: '#006a4e',
  },
  {
    id: 'joykoly',
    nameBn: 'জয়কলি (Joykoly) প্রশ্ন ব্যাংক ও বিচিত্রা',
    nameEn: 'Joykoly Question Banks & Bichitra',
    category: 'admission',
    yearRange: '2011–2026',
    descriptionBn: 'ঢাবি, রাবি, চবি, জাবি, গুচ্ছ (GST), মেডিকেল ও ইঞ্জিনিয়ারিং ভর্তি পরীক্ষার প্রশ্ন ব্যাংক।',
    descriptionEn: 'DU, RU, CU, JU, GST, Medical & Engineering admission preparation question banks.',
    levels: ['higher_secondary', 'admission'],
    portalUrl: 'https://joykoly.com',
    pdfSearchQuery: 'Joykoly Bichitra question bank pdf admission DU GST Medical',
    accent: '#dc2626',
  },
  {
    id: 'panjeree',
    nameBn: 'পাঞ্জেরী (Panjeree) টেস্ট পেপার ও গাইড',
    nameEn: 'Panjeree Test Papers & Guides',
    category: 'guide',
    yearRange: '2011–2026',
    descriptionBn: 'স্কুল, কলেজ, SSC, HSC ও দাখিল/আলিমের বোর্ড প্রশ্ন বিশ্লেষণ ও সৃজনশীল টেস্ট পেপার।',
    descriptionEn: 'School, College, SSC, HSC & Dakhil/Alim board question analysis and test papers.',
    levels: ['secondary', 'higher_secondary', 'madrasah'],
    portalUrl: 'https://panjeree.com',
    pdfSearchQuery: 'Panjeree test paper SSC HSC pdf bangladesh board question',
    accent: '#2563eb',
  },
  {
    id: 'udvash',
    nameBn: 'উদ্ভাস (Udvash) ইঞ্জিনিয়ারিং ও ভার্সিটি প্রশ্ন ব্যাংক',
    nameEn: 'Udvash Engineering & Varsity Question Bank',
    category: 'admission',
    yearRange: '2011–2026',
    descriptionBn: 'BUET, CKRUET, BUTEX, IUT ও পাবলিক বিশ্ববিদ্যালয়ের বিগত বছরের সমাধানকৃত প্রশ্ন ব্যাংক।',
    descriptionEn: 'Solved archives for BUET, CKRUET, BUTEX, IUT & Public University admissions.',
    levels: ['higher_secondary', 'admission'],
    portalUrl: 'https://udvash.com',
    pdfSearchQuery: 'Udvash engineering varsity question bank pdf BUET DU',
    accent: '#ea580c',
  },
  {
    id: 'acs',
    nameBn: 'ACS (অ্যাডমিশন ও একাডেমিক) রিসোর্স ও প্রশ্ন ব্যাংক',
    nameEn: 'ACS Academic & Admission Archive',
    category: 'admission',
    yearRange: '2015–2026',
    descriptionBn: 'HSC একাডেমিক, ইঞ্জিনিয়ারিং, ভার্সিটি ক/খ/গ ও মেডিকেল প্রস্তুতির কম্প্যাক্ট নোট ও প্রশ্ন।',
    descriptionEn: 'Compact notes, practice sheets, and admission question sets for HSC & Varsity.',
    levels: ['higher_secondary', 'admission'],
    portalUrl: 'https://aparsclassroom.com',
    pdfSearchQuery: 'ACS HSC admission engineering varsity question bank note pdf',
    accent: '#7c3aed',
  },
  {
    id: 'royal',
    nameBn: 'রয়েল (Royal) সায়েন্টিফিক গাইড ও প্রশ্ন ব্যাংক',
    nameEn: 'Royal Scientific Guide & Test Paper',
    category: 'guide',
    yearRange: '2011–2026',
    descriptionBn: 'SSC ও HSC বিজ্ঞান বিভাগের অধ্যায়ভিত্তিক সৃজনশীল (CQ) ও MCQ সমাধান।',
    descriptionEn: 'Chapter-wise CQ & MCQ solutions for SSC & HSC Science students.',
    levels: ['secondary', 'higher_secondary'],
    portalUrl: 'https://www.google.com/search?q=Royal+guide+HSC+SSC+test+paper+pdf',
    pdfSearchQuery: 'Royal guide HSC SSC physics chemistry math biology pdf',
    accent: '#0f766e',
  },
  {
    id: 'lecture',
    nameBn: 'লেকচার (Lecture) পাবলিকেশন্স টেস্ট পেপার ও গাইড',
    nameEn: 'Lecture Publications Guides & Papers',
    category: 'guide',
    yearRange: '2011–2026',
    descriptionBn: 'ষষ্ঠ থেকে দ্বাদশ শ্রেণি এবং দাখিল/আলিমের জনপ্রিয় টেস্ট পেপার ও অনুশীলনী সমাধান।',
    descriptionEn: 'Widely used Class 6–12, SSC, HSC, Dakhil & Alim guides and test papers.',
    levels: ['secondary', 'higher_secondary', 'madrasah'],
    portalUrl: 'https://www.lecture.com.bd',
    pdfSearchQuery: 'Lecture guide test paper SSC HSC class 9 10 11 12 pdf',
    accent: '#0284c7',
  },
  {
    id: 'medical-unmesh',
    nameBn: 'মেডিকেল ও ডেন্টাল (MBBS/BDS) প্রশ্ন ব্যাংক',
    nameEn: 'Medical & Dental Admission Bank',
    category: 'admission',
    yearRange: '2011–2026',
    descriptionBn: '২০১১ থেকে চলমান সকল মেডিকেল ও ডেন্টাল ভর্তি পরীক্ষার নির্ভুল প্রশ্ন ও ব্যাখ্যা।',
    descriptionEn: '2011–ongoing MBBS/BDS admission exam question archive with explanations.',
    levels: ['higher_secondary', 'admission'],
    portalUrl: 'https://unmesh.com',
    pdfSearchQuery: 'MBBS BDS medical dental admission question bank 2011 2025 pdf bangladesh',
    accent: '#be123c',
  },
  {
    id: 'du-gst-varsity',
    nameBn: 'ঢাবি, রাবি, চবি, জাবি ও গুচ্ছ (GST) প্রশ্ন ব্যাংক',
    nameEn: 'DU, RU, CU, JU & GST Question Bank',
    category: 'admission',
    yearRange: '2011–2026',
    descriptionBn: 'সকল পাবলিক বিশ্ববিদ্যালয়ের ক, খ, গ, ঘ ইউনিটের বিগত ১৫+ বছরের প্রশ্নপত্র ও সমাধান।',
    descriptionEn: '15+ years of solved papers across DU, RU, CU, JU & GST university units.',
    levels: ['higher_secondary', 'admission', 'university'],
    portalUrl: 'https://admission.eis.du.ac.bd',
    pdfSearchQuery: 'DU RU CU JU GST admission question bank 2011 2025 pdf',
    accent: '#4f46e5',
  },
  {
    id: 'bcs-job-solution',
    nameBn: 'বিসিএস (BCS), ব্যাংক, NTRCA ও চাকরি প্রশ্ন ব্যাংক',
    nameEn: 'BCS, Bank, NTRCA & Job Solution Bank',
    category: 'job',
    yearRange: '2011–2026',
    descriptionBn: '৩১তম–চলমান BCS, বাংলাদেশ ব্যাংক, প্রাইমারি শিক্ষক নিয়োগ ও সরকারি চাকরির জব সলিউশন।',
    descriptionEn: 'BCS Preliminary/Written, Bank, NTRCA, Primary Teacher & Govt. job solutions.',
    levels: ['university', 'job_prep'],
    portalUrl: 'https://bpsc.gov.bd',
    pdfSearchQuery: 'Professor Oracle MP3 Job Solution BCS question bank 2011 2025 pdf',
    accent: '#047857',
  },
  {
    id: 'nu-college',
    nameBn: 'জাতীয় বিশ্ববিদ্যালয় (NU) অনার্স ও ডিগ্রি প্রশ্ন ব্যাংক',
    nameEn: 'National University Honours & Degree Bank',
    category: 'board',
    yearRange: '2011–2026',
    descriptionBn: 'জাতীয় বিশ্ববিদ্যালয়ের অনার্স, পাস ও মাস্টার্সের বিগত পরীক্ষার প্রশ্ন ও সিলেবাস।',
    descriptionEn: 'National University Honours, Degree & Masters past question papers.',
    levels: ['university'],
    portalUrl: 'https://www.nu.ac.bd',
    pdfSearchQuery: 'National University Bangladesh Honours Degree past question paper pdf 2011 2025',
    accent: '#6d28d9',
  },
  {
    id: 'school-college-archive',
    nameBn: 'স্কুল ও কলেজ টেস্ট পেপার আর্কাইভ (শীর্ষ প্রতিষ্ঠান)',
    nameEn: 'Top School & College Test Paper Archive',
    category: 'board',
    yearRange: '2011–2026',
    descriptionBn: 'নটর ডেম, ভিকারুননিসা, রাজউক, হলি ক্রস, ক্যাডেট কলেজ ও জেলা স্কুলের নির্বাচনী প্রশ্ন।',
    descriptionEn: 'Pre-test & test exams from Notre Dame, Viqarunnisa, Rajuk, Holy Cross & Cadet Colleges.',
    levels: ['secondary', 'higher_secondary'],
    portalUrl: 'https://sattacademy.com',
    pdfSearchQuery: 'NDC Viqarunnisa Rajuk Cadet College test exam question paper SSC HSC pdf',
    accent: '#b45309',
  },
];

export const AVAILABLE_YEARS = [
  2027, 2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015, 2014, 2013, 2012, 2011,
];

interface SubjectTemplate {
  code: string;
  nameBn: string;
  nameEn: string;
  exam: BoardExamType;
  group: BoardGroupType;
  paperType: TestPaperItem['paperType'];
  marks: number;
  durationMinutes: number;
  categories: Array<EducationBoardInfo['category']>;
}

const SUBJECT_TEMPLATES: SubjectTemplate[] = [
  // SSC General
  { code: '101', nameBn: 'বাংলা ১ম পত্র', nameEn: 'Bangla 1st Paper', exam: 'SSC', group: 'General', paperType: 'CQ + MCQ', marks: 100, durationMinutes: 180, categories: ['general'] },
  { code: '107', nameBn: 'ইংরেজি ১ম পত্র', nameEn: 'English 1st Paper', exam: 'SSC', group: 'General', paperType: 'Creative (CQ)', marks: 100, durationMinutes: 180, categories: ['general'] },
  { code: '109', nameBn: 'গণিত', nameEn: 'General Mathematics', exam: 'SSC', group: 'General', paperType: 'CQ + MCQ', marks: 100, durationMinutes: 180, categories: ['general'] },
  { code: '136', nameBn: 'পদার্থবিজ্ঞান', nameEn: 'Physics', exam: 'SSC', group: 'Science', paperType: 'Practical + Theory', marks: 100, durationMinutes: 180, categories: ['general'] },
  { code: '137', nameBn: 'রসায়ন', nameEn: 'Chemistry', exam: 'SSC', group: 'Science', paperType: 'Practical + Theory', marks: 100, durationMinutes: 180, categories: ['general'] },
  { code: '138', nameBn: 'জীববিজ্ঞান', nameEn: 'Biology', exam: 'SSC', group: 'Science', paperType: 'Practical + Theory', marks: 100, durationMinutes: 180, categories: ['general'] },
  { code: '126', nameBn: 'উচ্চতর গণিত', nameEn: 'Higher Mathematics', exam: 'SSC', group: 'Science', paperType: 'Practical + Theory', marks: 100, durationMinutes: 180, categories: ['general'] },
  { code: '146', nameBn: 'হিসাববিজ্ঞান', nameEn: 'Accounting', exam: 'SSC', group: 'Business Studies', paperType: 'CQ + MCQ', marks: 100, durationMinutes: 180, categories: ['general'] },
  { code: '153', nameBn: 'বাংলাদেশের ইতিহাস ও বিশ্বসভ্যতা', nameEn: 'History & World Civilization', exam: 'SSC', group: 'Humanities', paperType: 'CQ + MCQ', marks: 100, durationMinutes: 180, categories: ['general'] },
  { code: '154', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি', nameEn: 'ICT', exam: 'SSC', group: 'General', paperType: 'MCQ', marks: 50, durationMinutes: 90, categories: ['general'] },
  // HSC General
  { code: '174', nameBn: 'পদার্থবিজ্ঞান ১ম পত্র', nameEn: 'Physics 1st Paper', exam: 'HSC', group: 'Science', paperType: 'Practical + Theory', marks: 100, durationMinutes: 180, categories: ['general'] },
  { code: '176', nameBn: 'রসায়ন ১ম পত্র', nameEn: 'Chemistry 1st Paper', exam: 'HSC', group: 'Science', paperType: 'Practical + Theory', marks: 100, durationMinutes: 180, categories: ['general'] },
  { code: '265', nameBn: 'উচ্চতর গণিত ১ম পত্র', nameEn: 'Higher Math 1st Paper', exam: 'HSC', group: 'Science', paperType: 'Practical + Theory', marks: 100, durationMinutes: 180, categories: ['general'] },
  { code: '275', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি (ICT)', nameEn: 'ICT (HSC)', exam: 'HSC', group: 'General', paperType: 'Practical + Theory', marks: 100, durationMinutes: 180, categories: ['general'] },
  { code: '253', nameBn: 'হিসাববিজ্ঞান ১ম পত্র', nameEn: 'Accounting 1st Paper', exam: 'HSC', group: 'Business Studies', paperType: 'CQ + MCQ', marks: 100, durationMinutes: 180, categories: ['general'] },
  { code: '109E', nameBn: 'অর্থনীতি ১ম পত্র', nameEn: 'Economics 1st Paper', exam: 'HSC', group: 'Humanities', paperType: 'CQ + MCQ', marks: 100, durationMinutes: 180, categories: ['general'] },
  // Madrasah
  { code: '101M', nameBn: 'কুরআন মাজিদ ও তাজভিদ', nameEn: 'Quran Majid & Tajweed', exam: 'Dakhil', group: 'General', paperType: 'CQ + MCQ', marks: 100, durationMinutes: 180, categories: ['madrasah'] },
  { code: '102M', nameBn: 'হাদিস শরিফ', nameEn: 'Hadith Sharif', exam: 'Dakhil', group: 'General', paperType: 'CQ + MCQ', marks: 100, durationMinutes: 180, categories: ['madrasah'] },
  { code: '136M', nameBn: 'দাখিল পদার্থবিজ্ঞান', nameEn: 'Dakhil Physics', exam: 'Dakhil', group: 'Science', paperType: 'Practical + Theory', marks: 100, durationMinutes: 180, categories: ['madrasah'] },
  { code: '201A', nameBn: 'আলিম আরবি ১ম পত্র', nameEn: 'Alim Arabic 1st Paper', exam: 'Alim', group: 'General', paperType: 'Creative (CQ)', marks: 100, durationMinutes: 180, categories: ['madrasah'] },
  { code: '275A', nameBn: 'আলিম আইসিটি', nameEn: 'Alim ICT', exam: 'Alim', group: 'General', paperType: 'Practical + Theory', marks: 100, durationMinutes: 180, categories: ['madrasah'] },
  // Technical
  { code: '1921', nameBn: 'গণিত-২ (ভোকেশনাল)', nameEn: 'Mathematics-2 (Vocational)', exam: 'SSC Vocational', group: 'Technical', paperType: 'CQ + MCQ', marks: 60, durationMinutes: 120, categories: ['technical'] },
  { code: '1925', nameBn: 'পদার্থবিজ্ঞান-২ (ভোকেশনাল)', nameEn: 'Physics-2 (Vocational)', exam: 'SSC Vocational', group: 'Technical', paperType: 'Practical + Theory', marks: 60, durationMinutes: 120, categories: ['technical'] },
  { code: '21811', nameBn: 'বিজনেস ইংলিশ অ্যান্ড কমিউনিকেশন', nameEn: 'Business English & Comm.', exam: 'HSC BM', group: 'Technical', paperType: 'Creative (CQ)', marks: 60, durationMinutes: 150, categories: ['technical'] },
  { code: '21813', nameBn: 'কম্পিউটার অফিস অ্যাপ্লিকেশন', nameEn: 'Computer Office Application', exam: 'HSC BM', group: 'Technical', paperType: 'Practical + Theory', marks: 100, durationMinutes: 180, categories: ['technical'] },
];

export const TEST_PAPERS_CATALOG: TestPaperItem[] = AVAILABLE_YEARS.flatMap((year) =>
  BANGLADESH_BOARDS.flatMap((board) => {
    const templates = SUBJECT_TEMPLATES.filter((t) =>
      t.categories.includes(board.category)
    );
    return templates.map((tpl) => {
      const isUpcoming = year >= 2026;
      return {
        id: `${board.id}-${year}-${tpl.exam.replace(/\s+/g, '')}-${tpl.code}`,
        year,
        boardId: board.id,
        exam: tpl.exam,
        group: tpl.group,
        subjectBn: tpl.nameBn,
        subjectEn: tpl.nameEn,
        subjectCode: tpl.code,
        paperType: tpl.paperType,
        status: isUpcoming ? 'upcoming-blueprint' : 'published-archive',
        marks: tpl.marks,
        durationMinutes: tpl.durationMinutes,
        officialPortalUrl: board.officialUrl,
        searchQuery: `${board.nameEn} ${tpl.exam} ${year} ${tpl.nameEn} question paper pdf`,
        syllabusNoteBn: isUpcoming
          ? `${year} সালের নতুন পাঠ্যক্রম ও বিগত বোর্ড প্রশ্নের প্রবণতা অনুযায়ী প্রস্তুত মডেল টেস্ট ব্লুপ্রিন্ট।`
          : `${year} সালের ${board.nameBn}-এর ${tpl.exam} পরীক্ষার আর্কাইভ রেফারেন্স ও অফিসিয়াল পোর্টাল লিংক।`,
        syllabusNoteEn: isUpcoming
          ? `Syllabus-aligned ${year} model test blueprint built from NCTB guidelines and historical board trends.`
          : `Archive reference and official board portal link for ${year} ${board.nameEn} ${tpl.exam}.`,
        tags: isUpcoming
          ? ['Blueprint', `${year}`, tpl.exam, 'AI Practice']
          : ['Archive', `${year}`, tpl.exam, tpl.paperType],
      };
    });
  })
);
