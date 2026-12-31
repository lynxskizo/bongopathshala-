export interface PublicQuestion {
  id: string;
  educationLevel: string;
  classLabel: string;
  subject: string;
  chapter: string;
  questionType: 'mcq' | 'short' | 'creative' | 'written' | 'true_false';
  difficulty: 'easy' | 'medium' | 'hard';
  promptBn: string;
  promptEn: string;
  options?: { id: string; textBn: string; textEn: string }[];
  source: string;
  year?: number;
  boardOrUniversity?: string;
  paperType?: 'board' | 'admission' | 'model';
  examTag?: string;
  verificationStatus: 'sample';
}

interface ProtectedAnswerKey {
  correctOptionId?: string;
  sampleAnswerBn: string;
  sampleAnswerEn: string;
  explanationBn: string;
  explanationEn: string;
  topicTag: string;
}

export interface PublicExam {
  id: string;
  titleBn: string;
  titleEn: string;
  subject: string;
  classLabel: string;
  durationMinutes: number;
  examType: 'practice' | 'chapter' | 'model';
  paperType?: 'board' | 'admission' | 'model';
  year?: number;
  boardOrUniversity?: string;
  examTag?: string;
  totalMarks: number;
  verificationStatus: 'sample';
  questionIds: string[];
}

// SERVER-ONLY: Never serialize ANSWER_KEYS directly to client responses.
const QUESTION_RECORDS: Array<PublicQuestion & { key: ProtectedAnswerKey }> = [
  {
    id: 'q-phy-01',
    educationLevel: 'secondary',
    classLabel: 'Class 9-10 (SSC)',
    subject: 'Physics',
    chapter: 'Motion',
    questionType: 'mcq',
    difficulty: 'easy',
    promptBn: 'সমবেগে চলমান একটি বস্তুর ত্বরণ কত?',
    promptEn: 'What is the acceleration of an object moving at constant velocity?',
    options: [
      { id: 'a', textBn: 'শূন্য (0 m/s²)', textEn: 'Zero (0 m/s²)' },
      { id: 'b', textBn: '9.8 m/s²', textEn: '9.8 m/s²' },
      { id: 'c', textBn: 'ধ্রুব ধনাত্মক মান', textEn: 'Constant positive value' },
      { id: 'd', textBn: 'অসীম', textEn: 'Infinite' },
    ],
    source: 'Sample — SSC Board Style (Dhaka 2025)',
    year: 2025,
    boardOrUniversity: 'Dhaka Board',
    paperType: 'board',
    examTag: 'SSC Dhaka Board 2025 (Sample)',
    verificationStatus: 'sample',
    key: {
      correctOptionId: 'a',
      sampleAnswerBn: 'শূন্য (0 m/s²)',
      sampleAnswerEn: 'Zero (0 m/s²)',
      explanationBn: 'ত্বরণ হলো সময়ের সাথে বেগের পরিবর্তনের হার: a = (v - u)/t। বেগ স্থির থাকলে v = u, তাই a = 0।',
      explanationEn: 'Acceleration is the rate of change of velocity: a = (v - u)/t. When velocity is constant, v = u, so a = 0.',
      topicTag: 'Kinematics',
    },
  },
  {
    id: 'q-phy-02',
    educationLevel: 'secondary',
    classLabel: 'Class 9-10 (SSC)',
    subject: 'Physics',
    chapter: 'Motion',
    questionType: 'mcq',
    difficulty: 'medium',
    promptBn: 'স্থির অবস্থা থেকে শুরু করে 4 m/s² সমত্বরণে চললে 5 সেকেন্ড পর বস্তুটির বেগ কত হবে?',
    promptEn: 'Starting from rest with uniform acceleration of 4 m/s², what is the velocity after 5 seconds?',
    options: [
      { id: 'a', textBn: '15 m/s', textEn: '15 m/s' },
      { id: 'b', textBn: '20 m/s', textEn: '20 m/s' },
      { id: 'c', textBn: '25 m/s', textEn: '25 m/s' },
      { id: 'd', textBn: '9 m/s', textEn: '9 m/s' },
    ],
    source: 'Sample — SSC Board Style (Rajshahi 2024)',
    year: 2024,
    boardOrUniversity: 'Rajshahi Board',
    paperType: 'board',
    examTag: 'SSC Rajshahi Board 2024 (Sample)',
    verificationStatus: 'sample',
    key: {
      correctOptionId: 'b',
      sampleAnswerBn: '20 m/s',
      sampleAnswerEn: '20 m/s',
      explanationBn: 'v = u + at = 0 + (4 × 5) = 20 m/s।',
      explanationEn: 'Using v = u + at: v = 0 + (4 × 5) = 20 m/s.',
      topicTag: 'Equations of Motion',
    },
  },
  {
    id: 'q-phy-03',
    educationLevel: 'higher_secondary',
    classLabel: 'Class 11-12 (HSC)',
    subject: 'Physics',
    chapter: 'Optics',
    questionType: 'mcq',
    difficulty: 'medium',
    promptBn: 'আলো যখন ঘন মাধ্যম থেকে হালকা মাধ্যমে প্রতিসৃত হয় তখন কী ঘটে?',
    promptEn: 'What happens when light refracts from a denser medium into a rarer medium?',
    options: [
      { id: 'a', textBn: 'অভিলম্বের দিকে সরে আসে', textEn: 'Bends toward the normal' },
      { id: 'b', textBn: 'অভিলম্ব থেকে দূরে সরে যায়', textEn: 'Bends away from the normal' },
      { id: 'c', textBn: 'দিক পরিবর্তন করে না', textEn: 'Does not bend' },
      { id: 'd', textBn: 'কম্পাঙ্ক পরিবর্তিত হয়', textEn: 'Frequency changes' },
    ],
    source: 'Sample — HSC Board Style (Chattogram 2025)',
    year: 2025,
    boardOrUniversity: 'Chattogram Board',
    paperType: 'board',
    examTag: 'HSC Chattogram Board 2025 (Sample)',
    verificationStatus: 'sample',
    key: {
      correctOptionId: 'b',
      sampleAnswerBn: 'অভিলম্ব থেকে দূরে সরে যায়',
      sampleAnswerEn: 'Bends away from the normal',
      explanationBn: 'ঘন থেকে হালকা মাধ্যমে আলোর বেগ বৃদ্ধি পায়, তাই স্নেলের সূত্র অনুযায়ী প্রতিসরণ কোণ আপতন কোণের চেয়ে বড় হয়।',
      explanationEn: 'Light speeds up entering a rarer medium, so by Snell’s law the angle of refraction exceeds the angle of incidence.',
      topicTag: 'Refraction',
    },
  },
  {
    id: 'q-math-01',
    educationLevel: 'secondary',
    classLabel: 'Class 9-10 (SSC)',
    subject: 'Mathematics',
    chapter: 'Quadratic Equations',
    questionType: 'mcq',
    difficulty: 'easy',
    promptBn: 'x² - 5x + 6 = 0 সমীকরণের মূলদ্বয় কী কী?',
    promptEn: 'What are the roots of the equation x² - 5x + 6 = 0?',
    options: [
      { id: 'a', textBn: '2 এবং 3', textEn: '2 and 3' },
      { id: 'b', textBn: '-2 এবং -3', textEn: '-2 and -3' },
      { id: 'c', textBn: '1 এবং 6', textEn: '1 and 6' },
      { id: 'd', textBn: '2 এবং -3', textEn: '2 and -3' },
    ],
    source: 'Sample — SSC Board Style (Cumilla 2024)',
    year: 2024,
    boardOrUniversity: 'Cumilla Board',
    paperType: 'board',
    examTag: 'SSC Cumilla Board 2024 (Sample)',
    verificationStatus: 'sample',
    key: {
      correctOptionId: 'a',
      sampleAnswerBn: '2 এবং 3',
      sampleAnswerEn: '2 and 3',
      explanationBn: '(x - 2)(x - 3) = 0, সুতরাং x = 2 অথবা x = 3।',
      explanationEn: 'Factoring yields (x - 2)(x - 3) = 0, so x = 2 or x = 3.',
      topicTag: 'Quadratic Equations',
    },
  },
  {
    id: 'q-math-02',
    educationLevel: 'secondary',
    classLabel: 'Class 9-10 (SSC)',
    subject: 'Mathematics',
    chapter: 'Quadratic Equations',
    questionType: 'mcq',
    difficulty: 'medium',
    promptBn: 'দ্বিঘাত সমীকরণ ax² + bx + c = 0 এর মূলদ্বয় বাস্তব ও সমান হওয়ার শর্ত কী?',
    promptEn: 'What is the condition for ax² + bx + c = 0 to have real and equal roots?',
    options: [
      { id: 'a', textBn: 'b² - 4ac > 0', textEn: 'b² - 4ac > 0' },
      { id: 'b', textBn: 'b² - 4ac = 0', textEn: 'b² - 4ac = 0' },
      { id: 'c', textBn: 'b² - 4ac < 0', textEn: 'b² - 4ac < 0' },
      { id: 'd', textBn: 'a = 0', textEn: 'a = 0' },
    ],
    source: 'Sample — Admission Style (DU 2024)',
    year: 2024,
    boardOrUniversity: 'DU',
    paperType: 'admission',
    examTag: 'DU A-Unit 2024 (Sample)',
    verificationStatus: 'sample',
    key: {
      correctOptionId: 'b',
      sampleAnswerBn: 'b² - 4ac = 0',
      sampleAnswerEn: 'b² - 4ac = 0',
      explanationBn: 'নিশ্চায়ক D = b² - 4ac = 0 হলে ±√D = 0 হয়, ফলে উভয় মূলই -b/(2a) সমান হয়।',
      explanationEn: 'When the discriminant D = b² - 4ac = 0, both roots equal -b/(2a).',
      topicTag: 'Discriminant',
    },
  },
  {
    id: 'q-chem-01',
    educationLevel: 'secondary',
    classLabel: 'Class 9-10 (SSC)',
    subject: 'Chemistry',
    chapter: 'Mole Concept',
    questionType: 'mcq',
    difficulty: 'easy',
    promptBn: '১ মোল অক্সিজেন অণু (O₂)-এর ভর কত?',
    promptEn: 'What is the molar mass of 1 mole of oxygen molecules (O₂)?',
    options: [
      { id: 'a', textBn: '16 g', textEn: '16 g' },
      { id: 'b', textBn: '32 g', textEn: '32 g' },
      { id: 'c', textBn: '8 g', textEn: '8 g' },
      { id: 'd', textBn: '22.4 g', textEn: '22.4 g' },
    ],
    source: 'Sample — SSC Board Style (Jashore 2023)',
    year: 2023,
    boardOrUniversity: 'Jashore Board',
    paperType: 'board',
    examTag: 'SSC Jashore Board 2023 (Sample)',
    verificationStatus: 'sample',
    key: {
      correctOptionId: 'b',
      sampleAnswerBn: '32 g',
      sampleAnswerEn: '32 g',
      explanationBn: 'অক্সিজেনের একটি পরমাণুর পারমাণবিক ভর 16। তাই O₂ অণুর আণবিক ভর = 16 × 2 = 32 g/mol।',
      explanationEn: 'One oxygen atom has atomic mass 16, so one O₂ molecule has molar mass 16 × 2 = 32 g/mol.',
      topicTag: 'Mole Concept',
    },
  },
  {
    id: 'q-ict-01',
    educationLevel: 'higher_secondary',
    classLabel: 'Class 11-12 (HSC)',
    subject: 'ICT',
    chapter: 'Number Systems',
    questionType: 'mcq',
    difficulty: 'easy',
    promptBn: 'দশমিক সংখ্যা (13)₁₀ এর বাইনারি মান কত?',
    promptEn: 'What is the binary equivalent of decimal (13)₁₀?',
    options: [
      { id: 'a', textBn: '1100', textEn: '1100' },
      { id: 'b', textBn: '1101', textEn: '1101' },
      { id: 'c', textBn: '1011', textEn: '1011' },
      { id: 'd', textBn: '1110', textEn: '1110' },
    ],
    source: 'Sample — HSC Board Style (Sylhet 2025)',
    year: 2025,
    boardOrUniversity: 'Sylhet Board',
    paperType: 'board',
    examTag: 'HSC Sylhet Board 2025 (Sample)',
    verificationStatus: 'sample',
    key: {
      correctOptionId: 'b',
      sampleAnswerBn: '1101',
      sampleAnswerEn: '1101',
      explanationBn: '8 + 4 + 0 + 1 = 13, তাই বাইনারি মান (1101)₂।',
      explanationEn: '8 + 4 + 0 + 1 = 13, which corresponds to (1101)₂.',
      topicTag: 'Number Systems',
    },
  },
  {
    id: 'q-bio-01',
    educationLevel: 'secondary',
    classLabel: 'Class 9-10 (SSC)',
    subject: 'Biology',
    chapter: 'Cell Division',
    questionType: 'mcq',
    difficulty: 'easy',
    promptBn: 'কোন কোষ বিভাজনে ক্রোমোজোম সংখ্যা অর্ধেক হয়ে যায়?',
    promptEn: 'In which type of cell division does the chromosome number halve?',
    options: [
      { id: 'a', textBn: 'মাইটোসিস', textEn: 'Mitosis' },
      { id: 'b', textBn: 'মিয়োসিস', textEn: 'Meiosis' },
      { id: 'c', textBn: 'অ্যামাইটোসিস', textEn: 'Amitosis' },
      { id: 'd', textBn: 'বাইনারি ফিশন', textEn: 'Binary fission' },
    ],
    source: 'Sample — Medical Admission Style (2025)',
    year: 2025,
    boardOrUniversity: 'Medical',
    paperType: 'admission',
    examTag: 'Medical MBBS 2025 (Sample)',
    verificationStatus: 'sample',
    key: {
      correctOptionId: 'b',
      sampleAnswerBn: 'মিয়োসিস',
      sampleAnswerEn: 'Meiosis',
      explanationBn: 'মিয়োসিস হ্রাসমূলক বিভাজন; এতে মাতৃকোষের ক্রোমোজোম সংখ্যা অর্ধেক হয়ে চারটি অপত্য কোষ গঠিত হয়।',
      explanationEn: 'Meiosis is reductional division, producing four daughter cells with half the chromosome count.',
      topicTag: 'Cell Division',
    },
  },
  {
    id: 'q-bn-01',
    educationLevel: 'secondary',
    classLabel: 'Class 9-10 (SSC)',
    subject: 'Bangla',
    chapter: 'ব্যাকরণ — সন্ধি',
    questionType: 'mcq',
    difficulty: 'easy',
    promptBn: '"বিদ্যালয়" শব্দের সঠিক সন্ধি-বিচ্ছেদ কোনটি?',
    promptEn: 'Which is the correct Sandhi separation of "বিদ্যালয়"?',
    options: [
      { id: 'a', textBn: 'বিদ্‌ + আলয়', textEn: 'বিদ্‌ + আলয়' },
      { id: 'b', textBn: 'বিদ্যা + লয়', textEn: 'বিদ্যা + লয়' },
      { id: 'c', textBn: 'বিদ্যা + আলয়', textEn: 'বিদ্যা + আলয়' },
      { id: 'd', textBn: 'বিদ্য + আলয়', textEn: 'বিদ্য + আলয়' },
    ],
    source: 'Sample — SSC Board Style (Barishal 2024)',
    year: 2024,
    boardOrUniversity: 'Barishal Board',
    paperType: 'board',
    examTag: 'SSC Barishal Board 2024 (Sample)',
    verificationStatus: 'sample',
    key: {
      correctOptionId: 'c',
      sampleAnswerBn: 'বিদ্যা + আলয়',
      sampleAnswerEn: 'বিদ্যা + আলয়',
      explanationBn: 'আ + আ = আ স্বরসন্ধির নিয়মে বিদ্যা + আলয় = বিদ্যালয়।',
      explanationEn: 'By vowel Sandhi rule (aa + aa = aa), বিদ্যা + আলয় = বিদ্যালয়.',
      topicTag: 'Bangla Grammar',
    },
  },
  {
    id: 'q-en-01',
    educationLevel: 'secondary',
    classLabel: 'Class 9-10 (SSC)',
    subject: 'English',
    chapter: 'Voice Change',
    questionType: 'written',
    difficulty: 'medium',
    promptBn: 'Active থেকে Passive-এ রূপান্তর করো: "The student solved the problem."',
    promptEn: 'Change from Active to Passive voice: "The student solved the problem."',
    source: 'Sample — SSC Board Style (Dinajpur 2023)',
    year: 2023,
    boardOrUniversity: 'Dinajpur Board',
    paperType: 'board',
    examTag: 'SSC Dinajpur Board 2023 (Sample)',
    verificationStatus: 'sample',
    key: {
      sampleAnswerBn: 'The problem was solved by the student.',
      sampleAnswerEn: 'The problem was solved by the student.',
      explanationBn: 'Past Indefinite টেন্সের প্যাসিভ গঠন: Object + was/were + V3 + by + Subject।',
      explanationEn: 'Passive structure for Past Simple: Object + was/were + past participle + by + subject.',
      topicTag: 'Voice Change',
    },
  },
  {
    id: 'q-phy-04',
    educationLevel: 'secondary',
    classLabel: 'Class 9-10 (SSC)',
    subject: 'Physics',
    chapter: 'Motion',
    questionType: 'creative',
    difficulty: 'hard',
    promptBn: 'একটি গাড়ি স্থির অবস্থা থেকে 2 m/s² ত্বরণে 10 সেকেন্ড চলে। গাড়িটির অতিক্রান্ত দূরত্ব ও শেষবেগ নির্ণয়ের প্রক্রিয়া ব্যাখ্যা করো।',
    promptEn: 'A car starts from rest with 2 m/s² acceleration for 10 seconds. Explain how to compute its final velocity and total distance.',
    source: 'Sample — SSC Board Style (Mymensingh 2025)',
    year: 2025,
    boardOrUniversity: 'Mymensingh Board',
    paperType: 'board',
    examTag: 'SSC Mymensingh Board 2025 (Sample)',
    verificationStatus: 'sample',
    key: {
      sampleAnswerBn: 'শেষবেগ v = u + at = 0 + 2×10 = 20 m/s এবং দূরত্ব s = ut + ½at² = 0 + ½×2×100 = 100 m।',
      sampleAnswerEn: 'Final velocity v = 0 + 2×10 = 20 m/s; total distance s = 0 + ½×2×100 = 100 m.',
      explanationBn: 'প্রদত্ত মান (u=0, a=2, t=10) চিহ্নিত করে উপযুক্ত গতির সূত্র দুটি প্রয়োগ করা হয়েছে।',
      explanationEn: 'Identify known values (u=0, a=2, t=10) and apply v=u+at and s=ut+½at².',
      topicTag: 'Kinematics Derivation',
    },
  },
  {
    id: 'q-adm-buet-01',
    educationLevel: 'admission',
    classLabel: 'Admission (BUET)',
    subject: 'Physics',
    chapter: 'Work & Energy',
    questionType: 'mcq',
    difficulty: 'hard',
    promptBn: 'একটি 2 kg ভরের বস্তুর বেগ 3 m/s থেকে বেড়ে 5 m/s হলে এর গতিশক্তির পরিবর্তন কত?',
    promptEn: 'If a 2 kg object speeds up from 3 m/s to 5 m/s, what is the change in its kinetic energy?',
    options: [
      { id: 'a', textBn: '16 J', textEn: '16 J' },
      { id: 'b', textBn: '25 J', textEn: '25 J' },
      { id: 'c', textBn: '9 J', textEn: '9 J' },
      { id: 'd', textBn: '34 J', textEn: '34 J' },
    ],
    source: 'Sample — BUET Admission Style (2025)',
    year: 2025,
    boardOrUniversity: 'BUET',
    paperType: 'admission',
    examTag: 'BUET 2025 (Sample)',
    verificationStatus: 'sample',
    key: {
      correctOptionId: 'a',
      sampleAnswerBn: '16 J',
      sampleAnswerEn: '16 J',
      explanationBn: 'ΔKE = ½ m (v² - u²) = ½ × 2 × (25 - 9) = 16 J।',
      explanationEn: 'ΔKE = ½ m (v² - u²) = ½ × 2 × (25 - 9) = 16 J.',
      topicTag: 'Work-Energy Theorem',
    },
  },
  {
    id: 'q-adm-med-01',
    educationLevel: 'admission',
    classLabel: 'Admission (Medical)',
    subject: 'Chemistry',
    chapter: 'Acid & Base',
    questionType: 'mcq',
    difficulty: 'medium',
    promptBn: 'মানব রক্তের স্বাভাবিক pH মান কোন সীমার মধ্যে থাকে?',
    promptEn: 'What is the normal pH range of human blood?',
    options: [
      { id: 'a', textBn: '6.80 – 7.00', textEn: '6.80 – 7.00' },
      { id: 'b', textBn: '7.35 – 7.45', textEn: '7.35 – 7.45' },
      { id: 'c', textBn: '7.80 – 8.10', textEn: '7.80 – 8.10' },
      { id: 'd', textBn: '5.50 – 6.20', textEn: '5.50 – 6.20' },
    ],
    source: 'Sample — Medical Admission Style (2024)',
    year: 2024,
    boardOrUniversity: 'Medical',
    paperType: 'admission',
    examTag: 'Medical MBBS 2024 (Sample)',
    verificationStatus: 'sample',
    key: {
      correctOptionId: 'b',
      sampleAnswerBn: '7.35 – 7.45',
      sampleAnswerEn: '7.35 – 7.45',
      explanationBn: 'মানব রক্ত সামান্য ক্ষারীয় এবং বাইকার্বনেট বাফার সিস্টেম এটিকে 7.35 – 7.45 এর মধ্যে রাখে।',
      explanationEn: 'Human blood is slightly alkaline; the bicarbonate buffer system maintains pH at 7.35–7.45.',
      topicTag: 'Buffer & pH',
    },
  },
  {
    id: 'q-adm-du-01',
    educationLevel: 'admission',
    classLabel: 'Admission (DU)',
    subject: 'Mathematics',
    chapter: 'Calculus',
    questionType: 'mcq',
    difficulty: 'medium',
    promptBn: 'd/dx (sin 3x) এর মান কত?',
    promptEn: 'What is the derivative d/dx (sin 3x)?',
    options: [
      { id: 'a', textBn: 'cos 3x', textEn: 'cos 3x' },
      { id: 'b', textBn: '3 cos 3x', textEn: '3 cos 3x' },
      { id: 'c', textBn: '-3 cos 3x', textEn: '-3 cos 3x' },
      { id: 'd', textBn: '⅓ cos 3x', textEn: '⅓ cos 3x' },
    ],
    source: 'Sample — DU A-Unit Style (2025)',
    year: 2025,
    boardOrUniversity: 'DU',
    paperType: 'admission',
    examTag: 'DU A-Unit 2025 (Sample)',
    verificationStatus: 'sample',
    key: {
      correctOptionId: 'b',
      sampleAnswerBn: '3 cos 3x',
      sampleAnswerEn: '3 cos 3x',
      explanationBn: 'চেইন রুল অনুযায়ী: d/dx(sin 3x) = cos 3x · d/dx(3x) = 3 cos 3x।',
      explanationEn: 'By the chain rule: d/dx(sin 3x) = cos 3x · 3 = 3 cos 3x.',
      topicTag: 'Differentiation',
    },
  },
  {
    id: 'q-adm-gst-01',
    educationLevel: 'admission',
    classLabel: 'Admission (GST)',
    subject: 'ICT',
    chapter: 'Logic Gates',
    questionType: 'mcq',
    difficulty: 'easy',
    promptBn: 'কোন গেটগুলোকে সার্বজনীন (Universal) লজিক গেট বলা হয়?',
    promptEn: 'Which logic gates are called Universal Gates?',
    options: [
      { id: 'a', textBn: 'AND ও OR', textEn: 'AND & OR' },
      { id: 'b', textBn: 'NAND ও NOR', textEn: 'NAND & NOR' },
      { id: 'c', textBn: 'XOR ও XNOR', textEn: 'XOR & XNOR' },
      { id: 'd', textBn: 'NOT ও AND', textEn: 'NOT & AND' },
    ],
    source: 'Sample — GST Cluster Style (2024)',
    year: 2024,
    boardOrUniversity: 'GST',
    paperType: 'admission',
    examTag: 'GST Cluster 2024 (Sample)',
    verificationStatus: 'sample',
    key: {
      correctOptionId: 'b',
      sampleAnswerBn: 'NAND ও NOR',
      sampleAnswerEn: 'NAND & NOR',
      explanationBn: 'শুধু NAND অথবা শুধু NOR গেট ব্যবহার করে যেকোনো মৌলিক ও যৌগিক গেট তৈরি করা যায়।',
      explanationEn: 'Any Boolean function can be implemented using only NAND or only NOR gates.',
      topicTag: 'Logic Gates',
    },
  },
  {
    id: 'q-brd-mad-01',
    educationLevel: 'higher_secondary',
    classLabel: 'Alim (Madrasah)',
    subject: 'ICT',
    chapter: 'Number Systems',
    questionType: 'mcq',
    difficulty: 'medium',
    promptBn: 'হেক্সাডেসিমাল (A)₁₆ এর দশমিক মান কত?',
    promptEn: 'What is the decimal value of hexadecimal (A)₁₆?',
    options: [
      { id: 'a', textBn: '9', textEn: '9' },
      { id: 'b', textBn: '10', textEn: '10' },
      { id: 'c', textBn: '11', textEn: '11' },
      { id: 'd', textBn: '12', textEn: '12' },
    ],
    source: 'Sample — Madrasah Board Style (2024)',
    year: 2024,
    boardOrUniversity: 'Madrasah Board',
    paperType: 'board',
    examTag: 'Alim Madrasah 2024 (Sample)',
    verificationStatus: 'sample',
    key: {
      correctOptionId: 'b',
      sampleAnswerBn: '10',
      sampleAnswerEn: '10',
      explanationBn: 'হেক্সাডেসিমাল পদ্ধতিতে A=10, B=11, C=12, D=13, E=14, F=15।',
      explanationEn: 'In hexadecimal, A=10, B=11, C=12, D=13, E=14, F=15.',
      topicTag: 'Hexadecimal',
    },
  },
  {
    id: 'q-brd-tech-01',
    educationLevel: 'secondary',
    classLabel: 'SSC Vocational (Technical)',
    subject: 'Physics',
    chapter: 'Current Electricity',
    questionType: 'mcq',
    difficulty: 'easy',
    promptBn: 'রোধের (Resistance) এসআই (SI) একক কী?',
    promptEn: 'What is the SI unit of electrical resistance?',
    options: [
      { id: 'a', textBn: 'অ্যাম্পিয়ার (A)', textEn: 'Ampere (A)' },
      { id: 'b', textBn: 'ভোল্ট (V)', textEn: 'Volt (V)' },
      { id: 'c', textBn: 'ওহম (Ω)', textEn: 'Ohm (Ω)' },
      { id: 'd', textBn: 'ওয়াট (W)', textEn: 'Watt (W)' },
    ],
    source: 'Sample — Technical Board Style (2025)',
    year: 2025,
    boardOrUniversity: 'Technical Board',
    paperType: 'board',
    examTag: 'SSC Technical 2025 (Sample)',
    verificationStatus: 'sample',
    key: {
      correctOptionId: 'c',
      sampleAnswerBn: 'ওহম (Ω)',
      sampleAnswerEn: 'Ohm (Ω)',
      explanationBn: 'ওহমের সূত্র R = V/I অনুযায়ী রোধের SI একক ওহম (Ω)।',
      explanationEn: 'From Ohm’s law R = V/I, the SI unit of resistance is the Ohm (Ω).',
      topicTag: 'Ohm’s Law',
    },
  },
];

export const EXAMS: PublicExam[] = [
  {
    id: 'exam-ssc-science-sample',
    titleBn: 'নমুনা SSC বিজ্ঞান বোর্ড মডেল (২০২৫)',
    titleEn: 'Sample SSC Science Board Paper (2025)',
    subject: 'Physics & Science',
    classLabel: 'Class 9-10 (SSC)',
    durationMinutes: 15,
    examType: 'model',
    paperType: 'board',
    year: 2025,
    boardOrUniversity: 'Dhaka Board',
    examTag: 'SSC · Dhaka Board · 2025',
    totalMarks: 5,
    verificationStatus: 'sample',
    questionIds: ['q-phy-01', 'q-phy-02', 'q-math-01', 'q-chem-01', 'q-bio-01'],
  },
  {
    id: 'exam-hsc-ict-phy-sample',
    titleBn: 'নমুনা HSC পদার্থ ও আইসিটি (সিলেট/চট্টগ্রাম বোর্ড ২০২৫)',
    titleEn: 'Sample HSC Physics & ICT (2025)',
    subject: 'Physics & ICT',
    classLabel: 'Class 11-12 (HSC)',
    durationMinutes: 10,
    examType: 'chapter',
    paperType: 'board',
    year: 2025,
    boardOrUniversity: 'Chattogram Board',
    examTag: 'HSC · Chattogram & Sylhet · 2025',
    totalMarks: 4,
    verificationStatus: 'sample',
    questionIds: ['q-phy-03', 'q-ict-01', 'q-brd-mad-01', 'q-brd-tech-01'],
  },
  {
    id: 'exam-adm-combo-2025',
    titleBn: 'ভর্তি পরীক্ষা প্র্যাকটিস সেট (DU / BUET / Medical / GST)',
    titleEn: 'Admission Practice Set (DU / BUET / Medical / GST)',
    subject: 'Physics, Chem, Math, ICT',
    classLabel: 'Admission',
    durationMinutes: 12,
    examType: 'model',
    paperType: 'admission',
    year: 2025,
    boardOrUniversity: 'DU / BUET / Medical',
    examTag: 'Admission · 2024–2025',
    totalMarks: 5,
    verificationStatus: 'sample',
    questionIds: ['q-adm-buet-01', 'q-adm-med-01', 'q-adm-du-01', 'q-adm-gst-01', 'q-math-02'],
  },
  {
    id: 'exam-lang-sample',
    titleBn: 'বাংলা ব্যাকরণ ও গণিত বোর্ড অনুশীলন (২০২৪)',
    titleEn: 'Bangla Grammar & Math Practice (2024)',
    subject: 'Bangla & Math',
    classLabel: 'Secondary',
    durationMinutes: 10,
    examType: 'practice',
    paperType: 'board',
    year: 2024,
    boardOrUniversity: 'Barishal Board',
    examTag: 'SSC · Barishal & Cumilla · 2024',
    totalMarks: 3,
    verificationStatus: 'sample',
    questionIds: ['q-bn-01', 'q-math-01', 'q-math-02'],
  },
];

function stripKey(record: PublicQuestion & { key: ProtectedAnswerKey }): PublicQuestion {
  const { key: _omit, ...pub } = record;
  return pub;
}

export function getPublicQuestions(filters?: {
  subject?: string;
  difficulty?: string;
  questionType?: string;
  year?: string;
  board?: string;
  paperType?: string;
  q?: string;
}): PublicQuestion[] {
  let list = QUESTION_RECORDS.map(stripKey);
  if (filters?.subject && filters.subject !== 'all') {
    const s = filters.subject.toLowerCase();
    list = list.filter((item) => item.subject.toLowerCase() === s);
  }
  if (filters?.difficulty && filters.difficulty !== 'all') {
    list = list.filter((item) => item.difficulty === filters.difficulty);
  }
  if (filters?.questionType && filters.questionType !== 'all') {
    list = list.filter((item) => item.questionType === filters.questionType);
  }
  if (filters?.year && filters.year !== 'all') {
    const yr = Number(filters.year);
    if (Number.isFinite(yr)) list = list.filter((item) => item.year === yr);
  }
  if (filters?.board && filters.board !== 'all') {
    const b = filters.board.toLowerCase();
    list = list.filter(
      (item) =>
        (item.boardOrUniversity || '').toLowerCase().includes(b) ||
        (item.examTag || '').toLowerCase().includes(b)
    );
  }
  if (filters?.paperType && filters.paperType !== 'all') {
    list = list.filter((item) => item.paperType === filters.paperType);
  }
  if (filters?.q) {
    const needle = filters.q.toLowerCase();
    list = list.filter(
      (item) =>
        item.promptBn.toLowerCase().includes(needle) ||
        item.promptEn.toLowerCase().includes(needle) ||
        item.chapter.toLowerCase().includes(needle) ||
        item.subject.toLowerCase().includes(needle) ||
        (item.boardOrUniversity || '').toLowerCase().includes(needle) ||
        (item.examTag || '').toLowerCase().includes(needle) ||
        String(item.year || '').includes(needle)
    );
  }
  return list;
}

export function getPublicExams(filters?: { year?: string; board?: string; paperType?: string }): PublicExam[] {
  let list = [...EXAMS];
  if (filters?.year && filters.year !== 'all') {
    const yr = Number(filters.year);
    if (Number.isFinite(yr)) list = list.filter((e) => e.year === yr);
  }
  if (filters?.board && filters.board !== 'all') {
    const b = filters.board.toLowerCase();
    list = list.filter(
      (e) =>
        (e.boardOrUniversity || '').toLowerCase().includes(b) ||
        (e.examTag || '').toLowerCase().includes(b)
    );
  }
  if (filters?.paperType && filters.paperType !== 'all') {
    list = list.filter((e) => e.paperType === filters.paperType);
  }
  return list;
}

export function getPublicExamWithQuestions(examId: string): { exam: PublicExam; questions: PublicQuestion[] } | null {
  const exam = EXAMS.find((e) => e.id === examId);
  if (!exam) return null;
  const questions = exam.questionIds
    .map((qid) => QUESTION_RECORDS.find((r) => r.id === qid))
    .filter((r): r is PublicQuestion & { key: ProtectedAnswerKey } => !!r)
    .map(stripKey);
  return { exam, questions };
}

export function checkSinglePracticeAnswer(questionId: string, selectedOptionId?: string) {
  const record = QUESTION_RECORDS.find((r) => r.id === questionId);
  if (!record) return null;
  const isCorrect =
    record.questionType === 'mcq' && Boolean(selectedOptionId) && selectedOptionId === record.key.correctOptionId;
  return {
    questionId,
    isCorrect,
    correctOptionId: record.key.correctOptionId,
    sampleAnswerBn: record.key.sampleAnswerBn,
    sampleAnswerEn: record.key.sampleAnswerEn,
    explanationBn: record.key.explanationBn,
    explanationEn: record.key.explanationEn,
  };
}

export function evaluateExamSubmission(
  examId: string,
  answers: Record<string, string>,
  timeTakenSeconds: number
) {
  const exam = EXAMS.find((e) => e.id === examId);
  if (!exam) return null;

  const submittedIds = new Set<string>();
  let attemptedCount = 0;
  let correctCount = 0;
  const topicStats: Record<string, { total: number; correct: number }> = {};

  const breakdown = exam.questionIds.map((qid) => {
    const record = QUESTION_RECORDS.find((r) => r.id === qid);
    if (!record || submittedIds.has(qid)) return null;
    submittedIds.add(qid);

    const userAnswer = typeof answers[qid] === 'string' ? answers[qid] : '';
    if (userAnswer) attemptedCount += 1;
    const isCorrect = Boolean(userAnswer) && userAnswer === record.key.correctOptionId;
    if (isCorrect) correctCount += 1;

    const topic = record.key.topicTag;
    if (!topicStats[topic]) topicStats[topic] = { total: 0, correct: 0 };
    topicStats[topic].total += 1;
    if (isCorrect) topicStats[topic].correct += 1;

    return {
      questionId: qid,
      promptBn: record.promptBn,
      promptEn: record.promptEn,
      selectedOptionId: userAnswer || null,
      correctOptionId: record.key.correctOptionId,
      isCorrect,
      explanationBn: record.key.explanationBn,
      explanationEn: record.key.explanationEn,
      topicTag: topic,
    };
  }).filter((item): item is NonNullable<typeof item> => item !== null);

  const totalQuestions = breakdown.length;
  const percentage = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  return {
    examId: exam.id,
    examTitleBn: exam.titleBn,
    examTitleEn: exam.titleEn,
    totalQuestions,
    attemptedCount,
    correctCount,
    incorrectCount: Math.max(0, attemptedCount - correctCount),
    unansweredCount: Math.max(0, totalQuestions - attemptedCount),
    obtainedMarks: correctCount,
    totalMarks: totalQuestions,
    percentage,
    timeTakenSeconds: Math.max(0, Math.min(18000, Math.floor(timeTakenSeconds || 0))),
    topicAnalysis: Object.entries(topicStats).map(([topic, s]) => ({
      topic,
      total: s.total,
      correct: s.correct,
      accuracy: s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0,
    })),
    breakdown,
    evaluatedAt: new Date().toISOString(),
  };
}
