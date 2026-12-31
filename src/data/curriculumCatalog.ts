import { AcademicLevel, LessonItem, LibraryResourceItem } from '../types';

export const ACADEMIC_LEVELS: AcademicLevel[] = [
  {
    id: 'primary',
    nameBn: 'প্রাথমিক শিক্ষা (১ম–৫ম)',
    nameEn: 'Primary (Class 1–5)',
    classes: [
      { id: 'class-1', nameBn: '১ম শ্রেণি', nameEn: 'Class 1' },
      { id: 'class-2', nameBn: '২য় শ্রেণি', nameEn: 'Class 2' },
      { id: 'class-3', nameBn: '৩য় শ্রেণি', nameEn: 'Class 3' },
      { id: 'class-4', nameBn: '৪র্থ শ্রেণি', nameEn: 'Class 4' },
      { id: 'class-5', nameBn: '৫ম শ্রেণি', nameEn: 'Class 5' },
    ],
  },
  {
    id: 'secondary',
    nameBn: 'মাধ্যমিক ও SSC (৬ষ্ঠ–১০ম)',
    nameEn: 'Secondary & SSC (Class 6–10)',
    classes: [
      { id: 'class-6', nameBn: '৬ষ্ঠ শ্রেণি', nameEn: 'Class 6' },
      { id: 'class-7', nameBn: '৭ম শ্রেণি', nameEn: 'Class 7' },
      { id: 'class-8', nameBn: '৮ম শ্রেণি', nameEn: 'Class 8' },
      { id: 'class-9', nameBn: '৯ম শ্রেণি', nameEn: 'Class 9', hasGroups: true },
      { id: 'class-10', nameBn: '১০ম শ্রেণি / SSC', nameEn: 'Class 10 / SSC', hasGroups: true },
    ],
  },
  {
    id: 'higher_secondary',
    nameBn: 'উচ্চ মাধ্যমিক ও HSC (১১শ–১২শ)',
    nameEn: 'Higher Secondary & HSC (11–12)',
    classes: [
      { id: 'class-11', nameBn: '১১শ শ্রেণি', nameEn: 'Class 11', hasGroups: true },
      { id: 'class-12', nameBn: '১২শ শ্রেণি / HSC', nameEn: 'Class 12 / HSC', hasGroups: true },
    ],
  },
  {
    id: 'madrasah',
    nameBn: 'মাদ্রাসা শিক্ষা (দাখিল / আলিম)',
    nameEn: 'Madrasah (Dakhil / Alim)',
    classes: [
      { id: 'ebtedayee', nameBn: 'ইবতেদায়ি (১ম–৫ম)', nameEn: 'Ebtedayee (Class 1–5)' },
      { id: 'dakhil-6-8', nameBn: 'দাখিল ৬ষ্ঠ–৮ম', nameEn: 'Dakhil 6–8' },
      { id: 'dakhil-9-10', nameBn: 'দাখিল ৯ম–১০ম', nameEn: 'Dakhil 9–10', hasGroups: true },
      { id: 'alim-11-12', nameBn: 'আলিম ১১শ–১২শ', nameEn: 'Alim 11–12', hasGroups: true },
    ],
  },
  {
    id: 'technical',
    nameBn: 'কারিগরি ও ভোকেশনাল (BTEB)',
    nameEn: 'Technical & Vocational (BTEB)',
    classes: [
      { id: 'ssc-voc', nameBn: 'SSC ভোকেশনাল', nameEn: 'SSC Vocational' },
      { id: 'hsc-bm', nameBn: 'HSC (BM / BMT)', nameEn: 'HSC (BM / BMT)' },
      { id: 'diploma', nameBn: 'ডিপ্লোমা ইন ইঞ্জিনিয়ারিং', nameEn: 'Diploma in Engineering' },
    ],
  },
  {
    id: 'admission',
    nameBn: 'বিশ্ববিদ্যালয় ভর্তি প্রস্তুতি',
    nameEn: 'University Admission Prep',
    classes: [
      { id: 'adm-engineering', nameBn: 'ইঞ্জিনিয়ারিং (BUET/CKRUET)', nameEn: 'Engineering Admission' },
      { id: 'adm-medical', nameBn: 'মেডিকেল ও ডেন্টাল', nameEn: 'Medical & Dental Admission' },
      { id: 'adm-varsity', nameBn: 'বিশ্ববিদ্যালয় ক/খ/গ ইউনিট', nameEn: 'Public University Units' },
    ],
  },
  {
    id: 'university',
    nameBn: 'বিশ্ববিদ্যালয় পর্যায়',
    nameEn: 'University Level',
    classes: [
      { id: 'uni-undergrad', nameBn: 'স্নাতক (Undergraduate)', nameEn: 'Undergraduate' },
      { id: 'uni-grad', nameBn: 'স্নাতকোত্তর (Postgraduate)', nameEn: 'Postgraduate' },
    ],
  },
  {
    id: 'job_prep',
    nameBn: 'চাকরি ও প্রতিযোগিতামূলক পরীক্ষা',
    nameEn: 'Job & Competitive Exams',
    classes: [
      { id: 'job-bcs', nameBn: 'বিসিএস (BCS)', nameEn: 'BCS Preparation' },
      { id: 'job-bank', nameBn: 'ব্যাংক ও সরকারি চাকরি', nameEn: 'Bank & Govt. Jobs' },
      { id: 'job-ntrca', nameBn: 'NTRCA ও প্রাথমিক শিক্ষক নিয়োগ', nameEn: 'NTRCA & Primary Teacher' },
      { id: 'job-gk', nameBn: 'সাধারণ জ্ঞান ও দক্ষতা উন্নয়ন', nameEn: 'General Knowledge & Skills' },
    ],
  },
];

export const ACADEMIC_GROUPS = [
  { id: 'science', nameBn: 'বিজ্ঞান', nameEn: 'Science' },
  { id: 'business', nameBn: 'ব্যবসায় শিক্ষা', nameEn: 'Business Studies' },
  { id: 'humanities', nameBn: 'মানবিক', nameEn: 'Humanities' },
  { id: 'general', nameBn: 'সাধারণ', nameEn: 'General' },
];

export const SUBJECT_CATALOG = [
  { id: 'bangla', nameBn: 'বাংলা', nameEn: 'Bangla' },
  { id: 'english', nameBn: 'ইংরেজি', nameEn: 'English' },
  { id: 'mathematics', nameBn: 'গণিত', nameEn: 'Mathematics' },
  { id: 'higher-math', nameBn: 'উচ্চতর গণিত', nameEn: 'Higher Mathematics' },
  { id: 'physics', nameBn: 'পদার্থবিজ্ঞান', nameEn: 'Physics' },
  { id: 'chemistry', nameBn: 'রসায়ন', nameEn: 'Chemistry' },
  { id: 'biology', nameBn: 'জীববিজ্ঞান', nameEn: 'Biology' },
  { id: 'ict', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি (ICT)', nameEn: 'ICT' },
  { id: 'accounting', nameBn: 'হিসাববিজ্ঞান', nameEn: 'Accounting' },
  { id: 'finance', nameBn: 'ফিন্যান্স ও ব্যাংকিং', nameEn: 'Finance' },
  { id: 'economics', nameBn: 'অর্থনীতি', nameEn: 'Economics' },
  { id: 'science', nameBn: 'সাধারণ বিজ্ঞান', nameEn: 'General Science' },
  { id: 'gk', nameBn: 'সাধারণ জ্ঞান', nameEn: 'General Knowledge' },
];

// Clearly marked sample curriculum lessons to demonstrate the structured lesson reader.
// These are NOT claimed to be complete official national curriculum content.
export const SAMPLE_LESSONS: LessonItem[] = [
  {
    id: 'lesson-phy-motion-sample',
    educationLevel: 'secondary',
    classId: 'class-9',
    groupName: 'science',
    subjectId: 'physics',
    subjectLabelBn: 'পদার্থবিজ্ঞান',
    subjectLabelEn: 'Physics',
    chapterBn: 'অধ্যায় ২: গতি',
    chapterEn: 'Chapter 2: Motion',
    titleBn: 'সমত্বরণ ও গতির সমীকরণসমূহ',
    titleEn: 'Uniform Acceleration & Equations of Motion',
    summaryBn: 'আদিবেগ, শেষবেগ, ত্বরণ, সরণ এবং সময়ের মধ্যে গাণিতিক সম্পর্ক ও সমাধান কৌশল।',
    summaryEn: 'Mathematical relationships connecting initial velocity, final velocity, acceleration, displacement, and time.',
    contentBn: `কোনো বস্তু যখন সমত্বরণে (constant acceleration) সরলরেখায় চলে, তখন তার গতির অবস্থা চারটি মৌলিক সমীকরণের মাধ্যমে নির্ণয় করা যায়।

প্রথমত, ত্বরণের সংজ্ঞা থেকে আমরা জানি সময়ের সাথে বেগের পরিবর্তনের হারই ত্বরণ। তাই t সময় পর শেষবেগ v হবে আদিবেগ u ও ত্বরণজনিত বেগবৃদ্ধি at-এর যোগফল।

দ্বিতীয়ত, সমত্বরণে গড় বেগ হলো আদিবেগ ও শেষবেগের গাণিতিক গড়। এই গড় বেগকে সময় দিয়ে গুণ করলে মোট সরণ s পাওয়া যায়।

ব্যবহারিক উদাহরণ: একটি সাইকেল স্থির অবস্থা (u = 0) থেকে 2 m/s² ত্বরণে 6 সেকেন্ড চললে এর শেষবেগ হবে v = 0 + 2 × 6 = 12 m/s এবং অতিক্রান্ত দূরত্ব s = ½ × 2 × 6² = 36 m।`,
    contentEn: `When an object moves along a straight line under constant acceleration, its kinematics can be described by four fundamental equations.

First, acceleration is the rate of change of velocity with respect to time. Therefore, the final velocity v after time t equals the initial velocity u plus the velocity gained (at).

Second, under uniform acceleration, the average velocity equals the arithmetic mean of u and v. Multiplying average velocity by elapsed time yields total displacement s.

Worked example: A bicycle starting from rest (u = 0) accelerates at 2 m/s² for 6 seconds. Final velocity v = 0 + 2 × 6 = 12 m/s, and displacement s = ½ × 2 × 6² = 36 m.`,
    formulas: [
      'v = u + at',
      's = ut + \\frac{1}{2}at^2',
      'v^2 = u^2 + 2as',
      's = \\left(\\frac{u + v}{2}\\right)t',
    ],
    durationMinutes: 18,
    sourceRef: 'Bongo Pathshala Sample Study Module (Not official NCTB text)',
    verificationStatus: 'sample',
    published: true,
    authorId: 'system-sample',
  },
  {
    id: 'lesson-math-quad-sample',
    educationLevel: 'secondary',
    classId: 'class-10',
    groupName: 'science',
    subjectId: 'mathematics',
    subjectLabelBn: 'গণিত',
    subjectLabelEn: 'Mathematics',
    chapterBn: 'অধ্যায় ৫: এক চলকবিশিষ্ট সমীকরণ',
    chapterEn: 'Chapter 5: Quadratic Equations',
    titleBn: 'দ্বিঘাত সমীকরণ ও নিশ্চায়কের বিশ্লেষণ',
    titleEn: 'Quadratic Formula & Discriminant Analysis',
    summaryBn: 'পূর্ণবর্গ পদ্ধতিতে দ্বিঘাত সমীকরণের সাধারণ সমাধান ও মূলের প্রকৃতি নির্ণয়।',
    summaryEn: 'General solution of quadratic equations and classifying root nature via the discriminant.',
    contentBn: `একটি এক চলকবিশিষ্ট দ্বিঘাত সমীকরণের আদর্শ রূপ হলো ax² + bx + c = 0, যেখানে a ≠ 0 এবং a, b, c বাস্তব সংখ্যা।

নিশ্চায়ক (Discriminant) D = b² - 4ac-এর মানের ওপর সমীকরণের মূলদ্বয়ের প্রকৃতি নির্ভর করে:
• D > 0 হলে মূলদ্বয় বাস্তব ও অসমান।
• D = 0 হলে মূলদ্বয় বাস্তব ও সমান (-b / 2a)।
• D < 0 হলে কোনো বাস্তব মূল নেই (জটিল বা কাল্পনিক)।

উদাহরণ: x² - 5x + 6 = 0 সমীকরণে a = 1, b = -5, c = 6। এখানে D = (-5)² - 4(1)(6) = 1 > 0, তাই মূলদ্বয় বাস্তব ও অসমান (x = 2 এবং x = 3)।`,
    contentEn: `The standard form of a single-variable quadratic equation is ax² + bx + c = 0, where a ≠ 0 and coefficients a, b, c are real numbers.

The discriminant D = b² - 4ac determines the nature of the roots:
• If D > 0, the equation has two distinct real roots.
• If D = 0, the equation has one repeated real root (-b / 2a).
• If D < 0, there are no real roots (two complex conjugates).

Example: For x² - 5x + 6 = 0, a = 1, b = -5, c = 6. Discriminant D = 25 - 24 = 1 > 0, giving distinct roots x = 2 and x = 3.`,
    formulas: [
      'ax^2 + bx + c = 0 \\quad (a \\neq 0)',
      'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
      'D = b^2 - 4ac',
    ],
    durationMinutes: 15,
    sourceRef: 'Bongo Pathshala Sample Study Module (Not official NCTB text)',
    verificationStatus: 'sample',
    published: true,
    authorId: 'system-sample',
  },
  {
    id: 'lesson-ict-number-sample',
    educationLevel: 'higher_secondary',
    classId: 'class-11',
    groupName: 'science',
    subjectId: 'ict',
    subjectLabelBn: 'আইসিটি',
    subjectLabelEn: 'ICT',
    chapterBn: 'অধ্যায় ৩: সংখ্যা পদ্ধতি',
    chapterEn: 'Chapter 3: Number Systems',
    titleBn: 'দশমিক থেকে বাইনারি ও হেক্সাডেসিমাল রূপান্তর',
    titleEn: 'Decimal to Binary & Hexadecimal Conversion',
    summaryBn: 'পজিশনাল সংখ্যা পদ্ধতির ভিত্তি এবং ধারাবাহিক ভাগ পদ্ধতির ব্যবহার।',
    summaryEn: 'Understanding positional bases and successive division conversion steps.',
    contentBn: `কম্পিউটার কেবল বাইনারি সংকেত (0 এবং 1) বুঝতে পারে। মানুষের বোঝার সুবিধার্থে আমরা দশমিক (ভিত্তি ১০), অক্টাল (ভিত্তি ৮) ও হেক্সাডেসিমাল (ভিত্তি ১৬) পদ্ধতি ব্যবহার করি।

দশমিক পূর্ণসংখ্যাকে বাইনারিতে রূপান্তর করতে সংখ্যাটিকে বারবার ২ দিয়ে ভাগ করতে হয় এবং প্রতিটি ধাপের ভাগশেষ (remainder) নিচ থেকে উপরের ক্রমে (MSB থেকে LSB) সাজাতে হয়।

উদাহরণ: (13)₁₀ কে ২ দিয়ে ভাগ করলে ভাগশেষ ক্রমে 1, 0, 1, 1 পাওয়া যায়। নিচ থেকে সাজালে (1101)₂ হয়।`,
    contentEn: `Digital computers process information using binary digits (0 and 1). To make long binary strings readable, engineers also use octal (base 8) and hexadecimal (base 16).

To convert a decimal integer into binary, repeatedly divide by 2 and record each remainder. Read the remainders from bottom (MSB) to top (LSB).

Example: Converting (13)₁₀ gives remainders 1, 0, 1, 1 from bottom-up -> (1101)₂.`,
    formulas: [
      '(13)_{10} = 1\\cdot 2^3 + 1\\cdot 2^2 + 0\\cdot 2^1 + 1\\cdot 2^0 = (1101)_2',
      '\\overline{A + B} = \\overline{A} \\cdot \\overline{B}',
    ],
    durationMinutes: 14,
    sourceRef: 'Bongo Pathshala Sample Study Module (Not official NCTB text)',
    verificationStatus: 'sample',
    published: true,
    authorId: 'system-sample',
  },
  {
    id: 'lesson-chem-mole-sample',
    educationLevel: 'secondary',
    classId: 'class-9',
    groupName: 'science',
    subjectId: 'chemistry',
    subjectLabelBn: 'রসায়ন',
    subjectLabelEn: 'Chemistry',
    chapterBn: 'অধ্যায় ৬: মোলের ধারণা',
    chapterEn: 'Chapter 6: Concept of Mole',
    titleBn: 'মোল, অ্যাভোগাড্রো সংখ্যা ও রাসায়নিক গণনা',
    titleEn: 'Mole, Avogadro Constant & Stoichiometry',
    summaryBn: 'পদার্থের ভর, কণার সংখ্যা এবং গ্যাসের আয়তনের সাথে মোলের সম্পর্ক।',
    summaryEn: 'Relating substance mass, particle count, and STP gas volume through the mole.',
    contentBn: `রসায়নে কোনো পদার্থের এক মোল বলতে বোঝায় সেই পরিমাণ পদার্থ যাতে ঠিক 6.022 × 10²³ টি অণু, পরমাণু বা আয়ন বিদ্যমান। এই ধ্রুবককে অ্যাভোগাড্রো সংখ্যা (N_A) বলে।

প্রমাণ তাপমাত্রা ও চাপে (STP) যেকোনো ১ মোল গ্যাসের আয়তন ২২.৪ লিটার। তাই ভর (W), আণবিক ভর (M), কণার সংখ্যা (N) এবং আয়তন (V)-এর মধ্যে একটি সার্বজনীন সম্পর্ক রয়েছে।`,
    contentEn: `In chemistry, one mole of any substance contains exactly 6.022 × 10²³ elementary entities (atoms, molecules, or ions), known as Avogadro's constant (N_A).

At standard temperature and pressure (STP), 1 mole of an ideal gas occupies 22.4 L, unifying mass (W), molar mass (M), particle count (N), and volume (V).`,
    formulas: [
      'n = \\frac{W}{M} = \\frac{N}{N_A} = \\frac{V}{22.4\\text{ L}}',
      'N_A = 6.022 \\times 10^{23}\\text{ mol}^{-1}',
    ],
    durationMinutes: 16,
    sourceRef: 'Bongo Pathshala Sample Study Module (Not official NCTB text)',
    verificationStatus: 'sample',
    published: true,
    authorId: 'system-sample',
  },
  {
    id: 'lesson-bn-shondhi-sample',
    educationLevel: 'secondary',
    classId: 'class-9',
    groupName: 'general',
    subjectId: 'bangla',
    subjectLabelBn: 'বাংলা',
    subjectLabelEn: 'Bangla',
    chapterBn: 'ব্যাকরণ: সন্ধি',
    chapterEn: 'Bangla Grammar: Sandhi',
    titleBn: 'সন্ধির শ্রেণিবিভাগ ও মূল নিয়মাবলি',
    titleEn: 'Classification & Core Rules of Sandhi',
    summaryBn: 'স্বরসন্ধি, ব্যঞ্জনসন্ধি ও বিসর্গসন্ধির গঠন ও গুরুত্বপূর্ণ উদাহরণ।',
    summaryEn: 'Overview of vowel, consonant, and visarga Sandhi with practical examples.',
    contentBn: `পাশাপাশি অবস্থিত দুটি ধ্বনির মিলনের ফলে নতুন ধ্বনি সৃষ্টি হওয়াকে সন্ধি বলে। সন্ধি বাক্যের উচ্চারণকে সহজ ও শ্রুতিমধুর করে।

বাংলা ভাষায় সন্ধি মূলত তিন প্রকার:
১. স্বরসন্ধি: স্বরধ্বনির সাথে স্বরধ্বনির মিলন (যেমন: বিদ্যা + আলয় = বিদ্যালয়)।
২. ব্যঞ্জনসন্ধি: স্বর ও ব্যঞ্জন অথবা ব্যঞ্জন ও ব্যঞ্জনের মিলন (যেমন: উৎ + চারণ = উচ্চারণ)।
৩. বিসর্গসন্ধি: বিসর্গের (ঃ) সাথে স্বর বা ব্যঞ্জনের মিলন (যেমন: মনঃ + যোগ = মনোযোগ)।`,
    contentEn: `Sandhi refers to the euphonic merging of two adjacent sounds to create smoother pronunciation in Bengali words.

It is broadly categorized into three types:
1. Swar Sandhi (vowel + vowel): বিদ্যা + আলয় = বিদ্যালয়
2. Byanjan Sandhi (consonant combinations): উৎ + চারণ = উচ্চারণ
3. Bisarga Sandhi (visarga combinations): মনঃ + যোগ = মনোযোগ`,
    durationMinutes: 12,
    sourceRef: 'Bongo Pathshala Sample Study Module (Not official NCTB text)',
    verificationStatus: 'sample',
    published: true,
    authorId: 'system-sample',
  },
  {
    id: 'lesson-bio-cell-sample',
    educationLevel: 'secondary',
    classId: 'class-9',
    groupName: 'science',
    subjectId: 'biology',
    subjectLabelBn: 'জীববিজ্ঞান',
    subjectLabelEn: 'Biology',
    chapterBn: 'অধ্যায় ৩: কোষ বিভাজন',
    chapterEn: 'Chapter 3: Cell Division',
    titleBn: 'মাইটোসিস ও মিয়োসিসের তুলনামূলক আলোচনা',
    titleEn: 'Comparing Mitosis and Meiosis',
    summaryBn: 'দেহকোষের বৃদ্ধি এবং জননকোষ উৎপাদনে কোষ বিভাজনের ভূমিকা।',
    summaryEn: 'Roles of mitotic and meiotic division in growth and gamete formation.',
    contentBn: `মাইটোসিস হলো সমীকরণিক বিভাজন যা দেহকোষে ঘটে। এতে একটি মাতৃকোষ থেকে দুটি অভিন্ন অপত্য কোষ সৃষ্টি হয় এবং ক্রোমোজোম সংখ্যা অপরিবর্তিত থাকে।

অন্যদিকে মিয়োসিস হলো হ্রাসমূলক বিভাজন যা জনন মাতৃকোষে ঘটে। এতে একটি কোষ থেকে চারটি অপত্য কোষ তৈরি হয় এবং প্রতিটিতে ক্রোমোজোম সংখ্যা মাতৃকোষের অর্ধেক থাকে, ফলে প্রজাতির ক্রোমোজোম সংখ্যা বংশপরম্পরায় ধ্রুব থাকে।`,
    contentEn: `Mitosis is equational division occurring in somatic cells, generating two genetically identical daughter cells with the same chromosome count as the parent cell.

Meiosis is reductional division occurring in germ cells, yielding four haploid cells with half the chromosome count, preserving chromosomal constancy across generations.`,
    durationMinutes: 15,
    sourceRef: 'Bongo Pathshala Sample Study Module (Not official NCTB text)',
    verificationStatus: 'sample',
    published: true,
    authorId: 'system-sample',
  },
];

export const OFFICIAL_LIBRARY_RESOURCES: LibraryResourceItem[] = [
  {
    id: 'res-nctb-portal',
    titleBn: 'জাতীয় শিক্ষাক্রম ও পাঠ্যপুস্তক বোর্ড (NCTB) — সকল শ্রেণি',
    titleEn: 'NCTB Official Digital Textbooks (Class 1–12)',
    description: 'Official public portal for Bangladesh national curriculum frameworks and free authorized Class 1–12 textbook PDFs.',
    category: 'official_link',
    subject: 'All Subjects',
    classLabel: 'Class 1–12 (Primary, SSC, HSC)',
    sourceUrl: 'https://nctb.gov.bd',
    verificationStatus: 'official_link',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'res-nctb-primary',
    titleBn: 'NCTB প্রাথমিক পাঠ্যবই (১ম–৫ম শ্রেণি)',
    titleEn: 'NCTB Primary Textbooks (Class 1–5)',
    description: 'Bangla, English, Mathematics, Science & BGS official textbooks (Bangla & English versions).',
    category: 'official_link',
    subject: 'Primary Core',
    classLabel: 'Class 1–5 (Primary)',
    sourceUrl: 'https://nctb.gov.bd/site/page/4c96071c-1c7c-4f25-835f-41614c42ef92',
    verificationStatus: 'official_link',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'res-nctb-secondary',
    titleBn: 'NCTB মাধ্যমিক ও SSC পাঠ্যবই (৬ষ্ঠ–১০ম শ্রেণি)',
    titleEn: 'NCTB Secondary & SSC Textbooks (Class 6–10)',
    description: 'Official Physics, Chemistry, Biology, Higher Math, General Math, Accounting, History, Bangla & English PDFs.',
    category: 'official_link',
    subject: 'Science, Business, Humanities',
    classLabel: 'Class 6–10 (SSC)',
    sourceUrl: 'https://nctb.gov.bd',
    verificationStatus: 'official_link',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'res-nctb-hsc',
    titleBn: 'NCTB উচ্চ মাধ্যমিক ও HSC পাঠ্যবই (১১শ–১২শ শ্রেণি)',
    titleEn: 'NCTB HSC & Alim Reference Textbooks (Class 11–12)',
    description: 'Official HSC Bangla, English, ICT, and board-approved curriculum framework resources.',
    category: 'official_link',
    subject: 'All Groups (HSC)',
    classLabel: 'Class 11–12 (HSC)',
    sourceUrl: 'https://nctb.gov.bd',
    verificationStatus: 'official_link',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'res-dshe-portal',
    titleBn: 'মাধ্যমিক ও উচ্চশিক্ষা অধিদপ্তর (DSHE)',
    titleEn: 'Directorate of Secondary and Higher Education (DSHE)',
    description: 'Official notices, academic calendars, scholarships, and public education circulars.',
    category: 'official_link',
    subject: 'Academic Notices',
    classLabel: 'Secondary & HSC',
    sourceUrl: 'https://dshe.gov.bd',
    verificationStatus: 'official_link',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'res-joykoly-bank',
    titleBn: 'জয়কলি (Joykoly) বিশ্ববিদ্যালয় ও মেডিকেল প্রশ্ন ব্যাংক',
    titleEn: 'Joykoly Bichitra & Admission Question Banks (2011–2026)',
    description: 'DU, RU, CU, JU, GST, Medical & Engineering admission guides and solved archive portal.',
    category: 'study_guide',
    subject: 'Admission Prep',
    classLabel: 'HSC & Admission',
    sourceUrl: 'https://joykoly.com',
    verificationStatus: 'official_link',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'res-panjeree-guide',
    titleBn: 'পাঞ্জেরী (Panjeree) টেস্ট পেপার ও সৃজনশীল গাইড',
    titleEn: 'Panjeree Test Papers & Creative Question Guides',
    description: 'SSC, HSC, Dakhil, Alim, and Class 6–12 board question solutions and model tests (2011–ongoing).',
    category: 'study_guide',
    subject: 'All Subjects',
    classLabel: 'Class 6–12, SSC, HSC, Madrasah',
    sourceUrl: 'https://panjeree.com',
    verificationStatus: 'official_link',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'res-udvash-bank',
    titleBn: 'উদ্ভাস (Udvash) BUET ও ইঞ্জিনিয়ারিং প্রশ্ন ব্যাংক',
    titleEn: 'Udvash Engineering & Varsity Question Bank (2011–2026)',
    description: 'Concept books, engineering (BUET/CKRUET/BUTEX), and varsity admission question banks.',
    category: 'study_guide',
    subject: 'Physics, Chemistry, Math',
    classLabel: 'HSC Science & Admission',
    sourceUrl: 'https://udvash.com',
    verificationStatus: 'official_link',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'res-acs-archive',
    titleBn: 'ACS একাডেমিক ও অ্যাডমিশন রিসোর্স',
    titleEn: 'ACS HSC & Admission Resource Hub',
    description: 'Structured HSC Science, Varsity, Medical & Engineering practice sheets and notes.',
    category: 'study_guide',
    subject: 'Physics, Chemistry, Math, Biology, ICT',
    classLabel: 'HSC & Admission',
    sourceUrl: 'https://aparsclassroom.com',
    verificationStatus: 'official_link',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'res-lecture-pub',
    titleBn: 'লেকচার (Lecture) পাবলিকেশন্স গাইড ও টেস্ট পেপার',
    titleEn: 'Lecture Publications Guides & Test Papers',
    description: 'Board-aligned school, college, madrasah guides and test papers across Bangladesh.',
    category: 'study_guide',
    subject: 'All Subjects',
    classLabel: 'SSC, HSC, Dakhil, Alim',
    sourceUrl: 'https://www.lecture.com.bd',
    verificationStatus: 'official_link',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'res-bcs-job-bank',
    titleBn: 'BCS, ব্যাংক ও সরকারি চাকরি প্রশ্ন ব্যাংক (২০১১–চলমান)',
    titleEn: 'BCS, Bank, NTRCA & Govt. Job Question Bank (2011–Ongoing)',
    description: 'Official PSC archive and verified search access for 31st–ongoing BCS & Job solutions.',
    category: 'study_guide',
    subject: 'BCS, GK, Bangla, English, Math',
    classLabel: 'University & Job Prep',
    sourceUrl: 'https://bpsc.gov.bd',
    verificationStatus: 'official_link',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'res-satt-archive',
    titleBn: 'স্যাট একাডেমি প্রশ্ন ব্যাংক (বোর্ড, ভর্তি ও জব)',
    titleEn: 'Satt Academy Question Bank (SSC, HSC, Varsity & BCS)',
    description: 'Searchable archive of real Bangladesh board, university admission, and competitive job questions.',
    category: 'study_guide',
    subject: 'All Subjects',
    classLabel: 'SSC, HSC, Admission, Job',
    sourceUrl: 'https://sattacademy.com',
    verificationStatus: 'official_link',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'res-sample-formula-sheet',
    titleBn: 'নমুনা পদার্থবিজ্ঞান সূত্র সারসংক্ষেপ (গতি)',
    titleEn: 'Sample Physics Formula Sheet (Motion)',
    description: 'Demonstration reference sheet summarizing core kinematics equations prepared for Bongo Pathshala.',
    category: 'study_guide',
    subject: 'Physics',
    classLabel: 'Class 9–10 (SSC)',
    verificationStatus: 'sample',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'res-sample-ict-notes',
    titleBn: 'নমুনা আইসিটি সংখ্যা পদ্ধতি ও লজিক গেট গাইড',
    titleEn: 'Sample ICT Number Systems & Logic Gates Guide',
    description: 'Concise reference covering base conversions and De Morgan laws (clearly labeled sample material).',
    category: 'teacher_note',
    subject: 'ICT',
    classLabel: 'Class 11–12 (HSC)',
    verificationStatus: 'sample',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export const BD_EDUCATION_BOARDS = [
  { id: 'dhaka', nameBn: 'ঢাকা শিক্ষা বোর্ড', nameEn: 'Dhaka Board', url: 'https://dhakaeducationboard.gov.bd', noticesUrl: 'https://dhakaeducationboard.gov.bd/site/view/notices' },
  { id: 'rajshahi', nameBn: 'রাজশাহী শিক্ষা বোর্ড', nameEn: 'Rajshahi Board', url: 'https://rajshahieducationboard.gov.bd', noticesUrl: 'https://rajshahieducationboard.gov.bd/site/view/notices' },
  { id: 'chattogram', nameBn: 'চট্টগ্রাম শিক্ষা বোর্ড', nameEn: 'Chattogram Board', url: 'https://chittagongeducationboard.gov.bd', noticesUrl: 'https://chittagongeducationboard.gov.bd/site/view/notices' },
  { id: 'cumilla', nameBn: 'কুমিল্লা শিক্ষা বোর্ড', nameEn: 'Cumilla Board', url: 'https://comillaboard.portal.gov.bd', noticesUrl: 'https://comillaboard.portal.gov.bd/site/view/notices' },
  { id: 'jashore', nameBn: 'যশোর শিক্ষা বোর্ড', nameEn: 'Jashore Board', url: 'https://jessoreboard.gov.bd', noticesUrl: 'https://jessoreboard.gov.bd/site/view/notices' },
  { id: 'barishal', nameBn: 'বরিশাল শিক্ষা বোর্ড', nameEn: 'Barishal Board', url: 'https://barisalboard.gov.bd', noticesUrl: 'https://barisalboard.gov.bd/site/view/notices' },
  { id: 'sylhet', nameBn: 'সিলেট শিক্ষা বোর্ড', nameEn: 'Sylhet Board', url: 'https://sylhetboard.gov.bd', noticesUrl: 'https://sylhetboard.gov.bd/site/view/notices' },
  { id: 'dinajpur', nameBn: 'দিনাজপুর শিক্ষা বোর্ড', nameEn: 'Dinajpur Board', url: 'https://dinajpureducationboard.gov.bd', noticesUrl: 'https://dinajpureducationboard.gov.bd/site/view/notices' },
  { id: 'mymensingh', nameBn: 'ময়মনসিংহ শিক্ষা বোর্ড', nameEn: 'Mymensingh Board', url: 'https://mymensingheducationboard.gov.bd', noticesUrl: 'https://mymensingheducationboard.gov.bd/site/view/notices' },
  { id: 'madrasah', nameBn: 'বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ড', nameEn: 'Madrasah Board', url: 'https://bmeb.gov.bd', noticesUrl: 'https://bmeb.gov.bd/site/view/notices' },
  { id: 'technical', nameBn: 'বাংলাদেশ কারিগরি শিক্ষা বোর্ড', nameEn: 'Technical Board (BTEB)', url: 'https://bteb.gov.bd', noticesUrl: 'https://bteb.gov.bd/site/view/notices' },
];

export const BD_OFFICIAL_PORTALS = [
  {
    id: 'nctb',
    shortCode: 'NCTB',
    nameBn: 'জাতীয় শিক্ষাক্রম ও পাঠ্যপুস্তক বোর্ড',
    nameEn: 'National Curriculum & Textbook Board',
    domain: 'nctb.gov.bd',
    descBn: 'পাঠ্যবই, শিক্ষাক্রম রূপরেখা ও সরকারি বিজ্ঞপ্তি',
    descEn: 'Official digital textbooks, curriculum framework, and notices',
    url: 'https://nctb.gov.bd',
    noticesUrl: 'https://nctb.gov.bd/site/view/notices',
    accent: '#006a4e',
  },
  {
    id: 'dshe',
    shortCode: 'DSHE',
    nameBn: 'মাধ্যমিক ও উচ্চশিক্ষা অধিদপ্তর',
    nameEn: 'Directorate of Secondary & Higher Education',
    domain: 'dshe.gov.bd',
    descBn: 'একাডেমিক ক্যালেন্ডার, বৃত্তি ও জরুরি প্রজ্ঞাপন',
    descEn: 'Academic calendars, scholarships, and official circulars',
    url: 'https://dshe.gov.bd',
    noticesUrl: 'https://dshe.gov.bd/site/view/notices',
    accent: '#1d4ed8',
  },
  {
    id: 'shed',
    shortCode: 'SHED',
    nameBn: 'শিক্ষা মন্ত্রণালয় (মাধ্যমিক ও উচ্চশিক্ষা বিভাগ)',
    nameEn: 'Ministry of Education (SHED)',
    domain: 'shed.gov.bd',
    descBn: 'জাতীয় শিক্ষানীতি, পরীক্ষা ও সরকারি আদেশ',
    descEn: 'National education policies, exam decisions, and orders',
    url: 'https://shed.gov.bd',
    noticesUrl: 'https://shed.gov.bd/site/view/notices',
    accent: '#0f766e',
  },
  {
    id: 'results',
    shortCode: 'RESULT',
    nameBn: 'শিক্ষা বোর্ড ফলাফল পোর্টাল',
    nameEn: 'Education Board Results Portal',
    domain: 'educationboardresults.gov.bd',
    descBn: 'SSC, HSC, দাখিল, আলিম ও সমমানের পরীক্ষার ফলাফল',
    descEn: 'Official SSC, HSC, Dakhil, and Alim board exam results',
    url: 'https://educationboardresults.gov.bd',
    noticesUrl: 'https://educationboardresults.gov.bd',
    accent: '#b91c1c',
  },
  {
    id: 'dpe',
    shortCode: 'DPE',
    nameBn: 'প্রাথমিক শিক্ষা অধিদপ্তর',
    nameEn: 'Directorate of Primary Education',
    domain: 'dpe.gov.bd',
    descBn: 'প্রাথমিক শিক্ষা, শিক্ষক নিয়োগ ও সরকারি নোটিশ',
    descEn: 'Primary education notices, schedules, and teacher exams',
    url: 'https://dpe.gov.bd',
    noticesUrl: 'https://dpe.gov.bd/site/view/notices',
    accent: '#b45309',
  },
  {
    id: 'nu',
    shortCode: 'NU',
    nameBn: 'জাতীয় বিশ্ববিদ্যালয়',
    nameEn: 'National University Bangladesh',
    domain: 'nu.ac.bd',
    descBn: 'ভর্তি, ফর্ম ফিলাপ, রুটিন ও স্নাতক ফলাফল',
    descEn: 'Honours/Degree admission, routines, and exam notices',
    url: 'https://www.nu.ac.bd',
    noticesUrl: 'https://www.nu.ac.bd/notice-home.php',
    accent: '#6d28d9',
  },
];

export const BD_YOUTUBE_PRESETS = [
  { id: '10ms-ssc', labelBn: '১০ মিনিট স্কুল SSC', labelEn: '10 Minute School SSC', query: '10 Minute School SSC Physics Math One Shot', channel: '10 Minute School' },
  { id: 'onnorokom', labelBn: 'অন্যরকম পাঠশালা', labelEn: 'OnnoRokom Pathshala', query: 'OnnoRokom Pathshala Physics HSC SSC', channel: 'OnnoRokom Pathshala' },
  { id: 'shikho', labelBn: 'শিখো (Shikho)', labelEn: 'Shikho', query: 'Shikho Bangladesh HSC SSC class', channel: 'Shikho' },
  { id: 'fahad', labelBn: 'ফাহাদ’স টিউটোরিয়াল', labelEn: "Fahad's Tutorial", query: "Fahad's Tutorial SSC HSC Science ICT", channel: "Fahad's Tutorial" },
  { id: 'chamok', labelBn: 'চমক হাসান গণিত', labelEn: 'Chamok Hasan Math', query: 'Chamok Hasan Math bangla', channel: 'Chamok Hasan' },
  { id: 'hsc-ict', labelBn: 'HSC আইসিটি', labelEn: 'HSC ICT', query: 'HSC ICT Chapter 3 Number System Logic Gate bangla' },
  { id: 'admission', labelBn: 'ভর্তি প্রস্তুতি', labelEn: 'Admission Prep', query: 'BUET DU Medical admission class bangla' },
  { id: 'bcs', labelBn: 'BCS ও চাকরি প্রস্তুতি', labelEn: 'BCS & Job Prep', query: 'BCS preliminary preparation Bangladesh affairs math bangla' },
];
