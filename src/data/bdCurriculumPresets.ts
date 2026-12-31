export const BD_BOARDS = [
  { id: 'Dhaka', bn: 'ঢাকা বোর্ড', en: 'Dhaka Board' },
  { id: 'Rajshahi', bn: 'রাজশাহী বোর্ড', en: 'Rajshahi Board' },
  { id: 'Chattogram', bn: 'চট্টগ্রাম বোর্ড', en: 'Chattogram Board' },
  { id: 'Cumilla', bn: 'কুমিল্লা বোর্ড', en: 'Cumilla Board' },
  { id: 'Jashore', bn: 'যশোর বোর্ড', en: 'Jashore Board' },
  { id: 'Sylhet', bn: 'সিলেট বোর্ড', en: 'Sylhet Board' },
  { id: 'Barishal', bn: 'বরিশাল বোর্ড', en: 'Barishal Board' },
  { id: 'Dinajpur', bn: 'দিনাজপুর বোর্ড', en: 'Dinajpur Board' },
  { id: 'Mymensingh', bn: 'ময়মনসিংহ বোর্ড', en: 'Mymensingh Board' },
  { id: 'Madrasah', bn: 'মাদ্রাসা বোর্ড', en: 'Madrasah Board' },
  { id: 'Technical', bn: 'কারিগরি বোর্ড', en: 'Technical Board' },
] as const;

export const BD_UNIVERSITIES = [
  { id: 'DU', bn: 'ঢাকা বিশ্ববিদ্যালয় (DU)', en: 'Dhaka University (DU)' },
  { id: 'BUET', bn: 'বুয়েট (BUET)', en: 'BUET' },
  { id: 'Medical', bn: 'মেডিকেল (MBBS/BDS)', en: 'Medical (MBBS/BDS)' },
  { id: 'GST', bn: 'জিএসটি গুচ্ছ (GST)', en: 'GST Cluster' },
  { id: 'CU', bn: 'চট্টগ্রাম বিশ্ববিদ্যালয় (CU)', en: 'Chattogram University (CU)' },
  { id: 'RU', bn: 'রাজশাহী বিশ্ববিদ্যালয় (RU)', en: 'Rajshahi University (RU)' },
  { id: 'JU', bn: 'জাহাঙ্গীরনগর বিশ্ববিদ্যালয় (JU)', en: 'Jahangirnagar University (JU)' },
  { id: 'CKRUET', bn: 'প্রকৌশল গুচ্ছ (CUET/KUET/RUET)', en: 'Engineering Cluster' },
  { id: 'Nursing', bn: 'নার্সিং ভর্তি', en: 'Nursing Admission' },
] as const;

export const EXAM_YEARS = [2026, 2025, 2024, 2023, 2022, 2021, 2020] as const;

export interface SyllabusTemplateSubject {
  nameBn: string;
  nameEn: string;
  chapters: Array<{ bn: string; en: string }>;
}

export interface SyllabusTemplatePack {
  id: string;
  labelBn: string;
  labelEn: string;
  subjects: SyllabusTemplateSubject[];
}

export const SYLLABUS_TEMPLATES: SyllabusTemplatePack[] = [
  {
    id: 'ssc-science',
    labelBn: 'SSC বিজ্ঞান (নমুনা সিলেবাস)',
    labelEn: 'SSC Science Syllabus',
    subjects: [
      {
        nameBn: 'পদার্থবিজ্ঞান',
        nameEn: 'Physics',
        chapters: [
          { bn: 'অধ্যায় ১: ভৌত রাশি ও পরিমাপ', en: 'Ch 1: Physical Quantities & Measurement' },
          { bn: 'অধ্যায় ২: গতি', en: 'Ch 2: Motion' },
          { bn: 'অধ্যায় ৩: বল', en: 'Ch 3: Force' },
          { bn: 'অধ্যায় ৪: কাজ, ক্ষমতা ও শক্তি', en: 'Ch 4: Work, Power & Energy' },
          { bn: 'অধ্যায় ৫: পদার্থের অবস্থা ও চাপ', en: 'Ch 5: State of Matter & Pressure' },
          { bn: 'অধ্যায় ৭: তরঙ্গ ও শব্দ', en: 'Ch 7: Waves & Sound' },
          { bn: 'অধ্যায় ৮: আলোর প্রতিফলন', en: 'Ch 8: Reflection of Light' },
          { bn: 'অধ্যায় ১১: চল বিদ্যুৎ', en: 'Ch 11: Current Electricity' },
        ],
      },
      {
        nameBn: 'রসায়ন',
        nameEn: 'Chemistry',
        chapters: [
          { bn: 'অধ্যায় ৩: পদার্থের গঠন', en: 'Ch 3: Structure of Matter' },
          { bn: 'অধ্যায় ৪: পর্যায় সারণি', en: 'Ch 4: Periodic Table' },
          { bn: 'অধ্যায় ৫: রাসায়নিক বন্ধন', en: 'Ch 5: Chemical Bond' },
          { bn: 'অধ্যায় ৬: মোলের ধারণা ও রাসায়নিক গণনা', en: 'Ch 6: Concept of Mole' },
          { bn: 'অধ্যায় ৭: রাসায়নিক বিক্রিয়া', en: 'Ch 7: Chemical Reactions' },
          { bn: 'অধ্যায় ১১: খনিজ সম্পদ: জীবাশ্ম', en: 'Ch 11: Mineral Resources: Fossil' },
        ],
      },
      {
        nameBn: 'সাধারণ গণিত',
        nameEn: 'General Math',
        chapters: [
          { bn: 'অধ্যায় ১: বাস্তব সংখ্যা', en: 'Ch 1: Real Numbers' },
          { bn: 'অধ্যায় ২: সেট ও ফাংশন', en: 'Ch 2: Sets & Functions' },
          { bn: 'অধ্যায় ৩: বীজগাণিতিক রাশি', en: 'Ch 3: Algebraic Expressions' },
          { bn: 'অধ্যায় ৪: সূচক ও লগারিদম', en: 'Ch 4: Exponents & Logarithms' },
          { bn: 'অধ্যায় ৯: ত্রিকোণমিতিক অনুপাত', en: 'Ch 9: Trigonometric Ratios' },
          { bn: 'অধ্যায় ১৩: সসীম ধারা', en: 'Ch 13: Finite Series' },
          { bn: 'অধ্যায় ১৭: পরিসংখ্যান', en: 'Ch 17: Statistics' },
        ],
      },
      {
        nameBn: 'জীববিজ্ঞান',
        nameEn: 'Biology',
        chapters: [
          { bn: 'অধ্যায় ২: জীবকোষ ও টিস্যু', en: 'Ch 2: Cell & Tissue' },
          { bn: 'অধ্যায় ৪: জীবনীশক্তি', en: 'Ch 4: Bioenergetics' },
          { bn: 'অধ্যায় ৬: জীবে পরিবহন', en: 'Ch 6: Transport in Organisms' },
          { bn: 'অধ্যায় ১১: জীবের প্রজনন', en: 'Ch 11: Reproduction' },
          { bn: 'অধ্যায় ১২: জীবের বংশগতি ও বিবর্তন', en: 'Ch 12: Heredity & Evolution' },
        ],
      },
    ],
  },
  {
    id: 'hsc-science',
    labelBn: 'HSC বিজ্ঞান (নমুনা সিলেবাস)',
    labelEn: 'HSC Science Syllabus',
    subjects: [
      {
        nameBn: 'পদার্থবিজ্ঞান ১ম পত্র',
        nameEn: 'Physics 1st Paper',
        chapters: [
          { bn: 'ভেক্টর', en: 'Vector' },
          { bn: 'গতিবিদ্যা', en: 'Dynamics' },
          { bn: 'নিউটনীয় বলবিদ্যা', en: 'Newtonian Mechanics' },
          { bn: 'কাজ, শক্তি ও ক্ষমতা', en: 'Work, Energy & Power' },
          { bn: 'মহাকর্ষ ও অভিকর্ষ', en: 'Gravitation & Gravity' },
          { bn: 'পর্যায়বৃত্ত গতি', en: 'Periodic Motion' },
        ],
      },
      {
        nameBn: 'রসায়ন ১ম পত্র',
        nameEn: 'Chemistry 1st Paper',
        chapters: [
          { bn: 'গুণগত রসায়ন', en: 'Qualitative Chemistry' },
          { bn: 'মৌলের পর্যায়বৃত্ত ধর্ম', en: 'Periodic Properties' },
          { bn: 'রাসায়নিক পরিবর্তন', en: 'Chemical Changes' },
          { bn: 'কর্মমুখী রসায়ন', en: 'Vocational Chemistry' },
        ],
      },
      {
        nameBn: 'উচ্চতর গণিত ১ম পত্র',
        nameEn: 'Higher Math 1st Paper',
        chapters: [
          { bn: 'ম্যাট্রিক্স ও নির্ণায়ক', en: 'Matrices & Determinants' },
          { bn: 'সরলরেখা', en: 'Straight Lines' },
          { bn: 'বৃত্ত', en: 'Circles' },
          { bn: 'ত্রিকোণমিতিক অনুপাত', en: 'Trigonometric Ratios' },
          { bn: 'অন্তরীকরণ (Differentiation)', en: 'Differentiation' },
          { bn: 'যোগজীকরণ (Integration)', en: 'Integration' },
        ],
      },
      {
        nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি (ICT)',
        nameEn: 'ICT',
        chapters: [
          { bn: 'অধ্যায় ১: বিশ্ব ও বাংলাদেশ প্রেক্ষিত', en: 'Ch 1: World & Bangladesh' },
          { bn: 'অধ্যায় ৩: সংখ্যা পদ্ধতি ও ডিজিটাল ডিভাইস', en: 'Ch 3: Number Systems & Logic' },
          { bn: 'অধ্যায় ৪: ওয়েব ডিজাইন ও HTML', en: 'Ch 4: Web Design & HTML' },
          { bn: 'অধ্যায় ৫: প্রোগ্রামিং ভাষা (C)', en: 'Ch 5: C Programming' },
          { bn: 'অধ্যায় ৬: ডেটাবেজ ম্যানেজমেন্ট সিস্টেম', en: 'Ch 6: Database (DBMS)' },
        ],
      },
    ],
  },
  {
    id: 'admission',
    labelBn: 'ভর্তি পরীক্ষা (DU / BUET / Medical)',
    labelEn: 'Admission Prep Pack',
    subjects: [
      {
        nameBn: 'ফিজিক্স রিভিশন',
        nameEn: 'Physics Sprint',
        chapters: [
          { bn: 'মেকানিক্স ও ভেক্টর শর্টকাট', en: 'Mechanics & Vector Shortcuts' },
          { bn: 'তাপগতিবিদ্যা ও স্থির তড়িৎ', en: 'Thermodynamics & Electrostatics' },
          { bn: 'আধুনিক পদার্থবিজ্ঞান ও আলোকবিজ্ঞান', en: 'Modern Physics & Optics' },
        ],
      },
      {
        nameBn: 'ইংরেজি ও সাধারণ জ্ঞান',
        nameEn: 'English & GK',
        chapters: [
          { bn: 'Vocabulary, Idioms & Prepositions', en: 'Vocabulary, Idioms & Prepositions' },
          { bn: 'Grammar Correction & Right Form of Verbs', en: 'Grammar & Verb Forms' },
          { bn: 'বাংলাদেশ বিষয়াবলি ও সাম্প্রতিক', en: 'Bangladesh Affairs & Recent GK' },
        ],
      },
    ],
  },
];

export interface SpecialDayPreset {
  id: string;
  titleBn: string;
  titleEn: string;
  category: 'half_yearly' | 'annual' | 'pre_test' | 'test' | 'board' | 'admission' | 'model' | 'deadline' | 'holiday';
  suggestedDaysAhead: number;
  noteBn: string;
  noteEn: string;
}

export const SPECIAL_DAY_PRESETS: SpecialDayPreset[] = [
  {
    id: 'half-yearly',
    titleBn: 'অর্ধবার্ষিক পরীক্ষা (Half-Yearly Exam)',
    titleEn: 'Half-Yearly Academic Exam',
    category: 'half_yearly',
    suggestedDaysAhead: 45,
    noteBn: 'সকল বিষয়ের প্রথমার্ধের সিলেবাস রিভিশন শেষ করুন।',
    noteEn: 'Complete revision of first-half syllabus for all subjects.',
  },
  {
    id: 'annual',
    titleBn: 'বার্ষিক পরীক্ষা (Annual Exam)',
    titleEn: 'Annual Final Exam',
    category: 'annual',
    suggestedDaysAhead: 120,
    noteBn: 'মডেল টেস্ট ও বিগত বছরের প্রশ্ন সমাধান করুন।',
    noteEn: 'Practice full model tests and past year papers.',
  },
  {
    id: 'pre-test',
    titleBn: 'প্রাক-নির্বাচনী পরীক্ষা (Pre-Test)',
    titleEn: 'Pre-Test Exam',
    category: 'pre_test',
    suggestedDaysAhead: 60,
    noteBn: 'স্কুল/কলেজের প্রাক-নির্বাচনী প্রস্তুতি যাচাই।',
    noteEn: 'School/College pre-test readiness evaluation.',
  },
  {
    id: 'test-exam',
    titleBn: 'নির্বাচনী পরীক্ষা (Test Exam)',
    titleEn: 'Test Exam',
    category: 'test',
    suggestedDaysAhead: 90,
    noteBn: 'বোর্ড পরীক্ষার চূড়ান্ত সিলেকশন পরীক্ষা।',
    noteEn: 'Final selection exam before board finals.',
  },
  {
    id: 'board-exam',
    titleBn: 'SSC / HSC বোর্ড পরীক্ষা',
    titleEn: 'SSC / HSC Board Final',
    category: 'board',
    suggestedDaysAhead: 150,
    noteBn: 'বোর্ড প্রশ্নব্যাংক, সৃজনশীল ও MCQ অনুশীলন।',
    noteEn: 'Focus on board CQ, MCQ, and time management.',
  },
  {
    id: 'admission-test',
    titleBn: 'বিশ্ববিদ্যালয় / মেডিকেল ভর্তি পরীক্ষা',
    titleEn: 'University / Medical Admission Test',
    category: 'admission',
    suggestedDaysAhead: 180,
    noteBn: 'নেগেটিভ মার্কিং এড়াতে দ্রুত নির্ভুল অনুশীলন।',
    noteEn: 'Timed accuracy drills to avoid negative marking.',
  },
];
