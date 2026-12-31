/**
 * Official open-source Bangladesh educational book portals & structured curriculum knowledge index.
 * Strictly links only legitimate free/public portals (NCTB, BOU, NU, MuktoPaath, DSHE, SHED)
 * and provides chapter/author study metadata for AI Tutor grounding without hosting pirated PDFs.
 */

export interface BdBookPortal {
  id: string;
  level: 'primary' | 'secondary' | 'hsc' | 'honours' | 'madrasah' | 'admission';
  titleBn: string;
  titleEn: string;
  publisherBn: string;
  publisherEn: string;
  url: string;
  descriptionBn: string;
  descriptionEn: string;
  isOfficialFreePdf: boolean;
}

export interface BdReferenceBookKnowledge {
  id: string;
  level: 'class_1_5' | 'class_6_8' | 'class_9_10' | 'hsc_11_12' | 'honours';
  subject: string;
  subjectBn: string;
  authorsBn: string;
  authorsEn: string;
  editionNote: string;
  keyChapters: string[];
  examTipsBn: string;
  examTipsEn: string;
  officialPortalUrl?: string;
}

export const BD_OPEN_SOURCE_BOOK_PORTALS: BdBookPortal[] = [
  {
    id: 'nctb-main',
    level: 'secondary',
    titleBn: 'NCTB অফিসিয়াল ফ্রি পাঠ্যবই PDF (১ম–১২শ শ্রেণি)',
    titleEn: 'NCTB Official Free Textbook PDFs (Class 1–12)',
    publisherBn: 'জাতীয় শিক্ষাক্রম ও পাঠ্যপুস্তক বোর্ড',
    publisherEn: 'National Curriculum & Textbook Board',
    url: 'https://nctb.gov.bd',
    descriptionBn: 'বাংলা ও ইংরেজি ভার্সনের ১ম থেকে ১০ম শ্রেণির সকল সরকারি বোর্ড বই ও HSC/আলিম বইয়ের বিনামূল্যে PDF ডাউনলোড পোর্টাল।',
    descriptionEn: 'Official free PDF download portal for Bangla & English version Class 1–10 textbooks and HSC/Alim curriculum resources.',
    isOfficialFreePdf: true,
  },
  {
    id: 'nctb-primary-pdf',
    level: 'primary',
    titleBn: 'NCTB প্রাথমিক পাঠ্যপুস্তক (১ম–৫ম শ্রেণি PDF)',
    titleEn: 'NCTB Primary Textbooks (Class 1–5 PDF)',
    publisherBn: 'NCTB বাংলাদেশ',
    publisherEn: 'NCTB Bangladesh',
    url: 'https://nctb.gov.bd/site/page/4c96071c-1c7c-4f25-835f-41614c42ef92',
    descriptionBn: 'প্রাথমিক বিদ্যালয়ের বাংলা, ইংরেজি, গণিত, বিজ্ঞান ও বাওবি সরকারি PDF বই।',
    descriptionEn: 'Free official primary school Bangla, English, Math, Science, and BGS PDF textbooks.',
    isOfficialFreePdf: true,
  },
  {
    id: 'nctb-secondary-pdf',
    level: 'secondary',
    titleBn: 'NCTB মাধ্যমিক ও SSC পাঠ্যবই (৬ষ্ঠ–১০ম শ্রেণি PDF)',
    titleEn: 'NCTB Secondary & SSC Textbooks (Class 6–10 PDF)',
    publisherBn: 'NCTB বাংলাদেশ',
    publisherEn: 'NCTB Bangladesh',
    url: 'https://nctb.gov.bd/site/page/2f7c1483-5396-4f5c-a6d1-a6e0470b1443',
    descriptionBn: '৬ষ্ঠ–১০ম শ্রেণির পদার্থবিজ্ঞান, রসায়ন, জীববিজ্ঞান, গণিত, উচ্চতর গণিত, হিসাববিজ্ঞান, অর্থনীতি ও মানবিক বিষয়ের PDF।',
    descriptionEn: 'Official Class 6–10 Physics, Chemistry, Biology, General Math, Higher Math, Accounting, Economics & Humanities PDFs.',
    isOfficialFreePdf: true,
  },
  {
    id: 'bou-ebook',
    level: 'honours',
    titleBn: 'বাংলাদেশ উন্মুক্ত বিশ্ববিদ্যালয় ই-বুক লাইব্রেরি (SSC, HSC, ডিগ্রি ও অনার্স)',
    titleEn: 'BOU Open e-Book Library (SSC, HSC, Degree & Honours)',
    publisherBn: 'বাংলাদেশ উন্মুক্ত বিশ্ববিদ্যালয় (BOU)',
    publisherEn: 'Bangladesh Open University (BOU)',
    url: 'https://www.ebookbou.edu.bd',
    descriptionBn: 'উন্মুক্ত বিশ্ববিদ্যালয়ের সকল স্তরের (SSC, HSC, BA/BSS/BSc, MBA ও অনার্স পর্যায়) সম্পূর্ণ বিনামূল্যে অফিসিয়াল PDF বই।',
    descriptionEn: 'Completely free official open-access PDF textbooks across SSC, HSC, Bachelor, Honours, and postgraduate levels.',
    isOfficialFreePdf: true,
  },
  {
    id: 'nu-portal',
    level: 'honours',
    titleBn: 'জাতীয় বিশ্ববিদ্যালয় সিলেবাস ও রিসোর্স (অনার্স ও মাস্টার্স)',
    titleEn: 'National University Syllabus & Academic Resources',
    publisherBn: 'জাতীয় বিশ্ববিদ্যালয় (NU)',
    publisherEn: 'National University Bangladesh',
    url: 'https://www.nu.ac.bd',
    descriptionBn: 'অনার্স ১ম–৪র্থ বর্ষ, ডিগ্রি ও মাস্টার্সের সকল বিভাগের অফিসিয়াল সিলেবাস ও নোটিশ।',
    descriptionEn: 'Official Honours (1st–4th year), Degree, and Masters syllabi and academic notices across all departments.',
    isOfficialFreePdf: true,
  },
  {
    id: 'muktopaath',
    level: 'hsc',
    titleBn: 'মুক্তপাঠ (সরকারি ওপেন ই-লার্নিং প্ল্যাটফর্ম)',
    titleEn: 'MuktoPaath (Govt. Open e-Learning Platform)',
    publisherBn: 'a2i / শিক্ষা মন্ত্রণালয়',
    publisherEn: 'a2i / Ministry of Education',
    url: 'https://muktopaath.gov.bd',
    descriptionBn: 'বিনামূল্যে ভিডিও লেসন, ডিজিটাল নোট, স্কিল ও একাডেমিক কোর্স।',
    descriptionEn: 'Free video lessons, digital notes, skills, and academic enrichment courses.',
    isOfficialFreePdf: true,
  },
  {
    id: 'openstax',
    level: 'honours',
    titleBn: 'OpenStax ওপেন সোর্স ইউনিভার্সিটি টেক্সটবুক PDF',
    titleEn: 'OpenStax Free Open-Source University Textbooks PDF',
    publisherBn: 'Rice University (Open Access)',
    publisherEn: 'Rice University (Open Access)',
    url: 'https://openstax.org/subjects',
    descriptionBn: 'অনার্স ও HSC অ্যাডভান্সড শিক্ষার্থীদের জন্য বিনামূল্যে Physics, Chemistry, Calculus, Biology ও Economics পিডিএফ।',
    descriptionEn: 'Free peer-reviewed open-license PDFs for Physics, Chemistry, Calculus, Biology, Computer Science & Economics.',
    isOfficialFreePdf: true,
  },
  {
    id: 'bd-madrasah',
    level: 'madrasah',
    titleBn: 'বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ড (দাখিল ও আলিম)',
    titleEn: 'Bangladesh Madrasah Education Board (Dakhil & Alim)',
    publisherBn: 'BMEB',
    publisherEn: 'BMEB',
    url: 'https://bmeb.gov.bd',
    descriptionBn: 'দাখিল ও আলিম সিলেবাস, বইয়ের তালিকা ও অফিসিয়াল বিজ্ঞপ্তি।',
    descriptionEn: 'Official Dakhil and Alim curriculum, booklists, and board notices.',
    isOfficialFreePdf: true,
  },
  {
    id: 'bteb-technical',
    level: 'hsc',
    titleBn: 'বাংলাদেশ কারিগরি শিক্ষা বোর্ড (SSC/HSC ভোকেশনাল ও ডিপ্লোমা)',
    titleEn: 'Bangladesh Technical Education Board (BTEB)',
    publisherBn: 'BTEB',
    publisherEn: 'Bangladesh Technical Education Board',
    url: 'https://bteb.gov.bd',
    descriptionBn: 'কারিগরি, ভোকেশনাল ও ডিপ্লোমা-ইন-ইঞ্জিনিয়ারিংয়ের সরকারি সিলেবাস, বইয়ের তালিকা ও নোটিশ।',
    descriptionEn: 'Official syllabus, curricula, and notices for Vocational SSC/HSC and Diploma in Engineering.',
    isOfficialFreePdf: true,
  },
  {
    id: 'dpe-primary',
    level: 'primary',
    titleBn: 'প্রাথমিক শিক্ষা অধিদপ্তর (ই-বুক ও রিসোর্স)',
    titleEn: 'Directorate of Primary Education (DPE)',
    publisherBn: 'DPE বাংলাদেশ',
    publisherEn: 'Directorate of Primary Education',
    url: 'https://dpe.gov.bd',
    descriptionBn: 'প্রাথমিক স্তরের ডিজিটাল কনটেন্ট, শিক্ষাক্রম নির্দেশিকা ও সরকারি তথ্য।',
    descriptionEn: 'Official primary digital content, curriculum guides, and announcements.',
    isOfficialFreePdf: true,
  },
  {
    id: 'bangla-wikisource',
    level: 'honours',
    titleBn: 'বাংলা উইকিসংকলন (ক্লাসিক বাংলা সাহিত্য ও মুক্ত বই)',
    titleEn: 'Bangla Wikisource (Free Public-Domain Bangla Literature)',
    publisherBn: 'Wikimedia Commons / Wikisource',
    publisherEn: 'Wikimedia Foundation',
    url: 'https://bn.wikisource.org',
    descriptionBn: 'রবীন্দ্রনাথ, নজরুল, বঙ্কিমচন্দ্র, শরৎচন্দ্রসহ বাংলা সাহিত্যের মুক্ত-লাইসেন্স ক্লাসিক গ্রন্থ ও কবিতা।',
    descriptionEn: 'Public-domain classic Bengali literature, essays, poems, and historical texts.',
    isOfficialFreePdf: true,
  },
  {
    id: 'mit-ocw',
    level: 'honours',
    titleBn: 'MIT OpenCourseWare (অনার্স ও ইঞ্জিনিয়ারিং লেকচার নোট ও PDF)',
    titleEn: 'MIT OpenCourseWare (Free Honours & Engineering Courses)',
    publisherBn: 'Massachusetts Institute of Technology',
    publisherEn: 'MIT',
    url: 'https://ocw.mit.edu',
    descriptionBn: 'বিনামূল্যে ক্যালকুলাস, পদার্থবিজ্ঞান, কম্পিউটার সায়েন্স ও ইঞ্জিনিয়ারিং লেকচার PDF ও অ্যাসাইনমেন্ট।',
    descriptionEn: 'Free university-level lecture notes, PDFs, problem sets, and exams across STEM and Humanities.',
    isOfficialFreePdf: true,
  },
  {
    id: 'libretexts-open',
    level: 'honours',
    titleBn: 'LibreTexts ওপেন একাডেমিক লাইব্রেরি (Science & Engineering)',
    titleEn: 'LibreTexts Open-Access Academic Library',
    publisherBn: 'LibreTexts Consortium',
    publisherEn: 'LibreTexts',
    url: 'https://libretexts.org',
    descriptionBn: 'রসায়ন, পদার্থবিজ্ঞান, জীববিজ্ঞান ও গণিতের সম্পূর্ণ ফ্রি অনলাইন/PDF ইউনিভার্সিটি টেক্সটবুক।',
    descriptionEn: 'Free open-license Chemistry, Physics, Biology, Math, and Engineering textbooks with PDF export.',
    isOfficialFreePdf: true,
  },
];

export const BD_REFERENCE_BOOKS_KNOWLEDGE: BdReferenceBookKnowledge[] = [
  // Primary & Junior (1–8)
  {
    id: 'nctb-1-5',
    level: 'class_1_5',
    subject: 'Primary Core (Bangla, English, Math, Science, BGS)',
    subjectBn: 'প্রাথমিক মূল বিষয়সমূহ (বাংলা, ইংরেজি, গণিত, বিজ্ঞান, বাওবি)',
    authorsBn: 'NCTB বোর্ড লেখক প্যানেল',
    authorsEn: 'NCTB Curriculum Panel',
    editionNote: 'Official free PDF at nctb.gov.bd',
    keyChapters: [
      'সংখ্যা, যোগ-বিয়োগ-গুণ-ভাগ, ভগ্নাংশ ও জ্যামিতিক আকার',
      'বাংলা ব্যাকরণ, কবিতা, অনুচ্ছেদ ও English for Today',
      'প্রাথমিক বিজ্ঞান: পরিবেশ, উদ্ভিদ, প্রাণী, স্বাস্থ্য ও মহাবিশ্ব',
    ],
    examTipsBn: 'সহজ উদাহরণ, ছবি ও দৈনন্দিন জীবনের সাথে মিলিয়ে ধাপে ধাপে শেখাতে হবে।',
    examTipsEn: 'Teach step-by-step using simple visual analogies and everyday Bangladeshi examples.',
    officialPortalUrl: 'https://nctb.gov.bd',
  },
  {
    id: 'nctb-6-8',
    level: 'class_6_8',
    subject: 'Class 6–8 (Math, Science, ICT, Bangla, English, BGS)',
    subjectBn: '৬ষ্ঠ–৮ম শ্রেণি (গণিত, বিজ্ঞান, ICT, বাংলা, ইংরেজি)',
    authorsBn: 'NCTB বোর্ড লেখক প্যানেল',
    authorsEn: 'NCTB Curriculum Panel',
    editionNote: 'Official free PDF at nctb.gov.bd',
    keyChapters: [
      'পাটিগণিত, বীজগণিত, প্যাটার্ন, সেট ও জ্যামিতি উপপাদ্য',
      'পরমাণুর গঠন, বল, আলো, বিদ্যুৎ ও পরিবেশ বিজ্ঞান',
      'ICT ও কম্পিউটার নেটওয়ার্কের প্রাথমিক ধারণা',
    ],
    examTipsBn: 'ভিত্তি শক্ত করতে মূল সূত্রের প্রমাণ ও অনুশীলনীর সকল অঙ্ক করানো জরুরি।',
    examTipsEn: 'Build strong fundamentals through formula proofs and every textbook exercise problem.',
    officialPortalUrl: 'https://nctb.gov.bd',
  },
  // Secondary / SSC (9–10)
  {
    id: 'ssc-science-nctb',
    level: 'class_9_10',
    subject: 'SSC Physics, Chemistry, Biology, General Math, Higher Math',
    subjectBn: 'SSC পদার্থ, রসায়ন, জীববিজ্ঞান, গণিত ও উচ্চতর গণিত',
    authorsBn: 'NCTB (মুহম্মদ জাফর ইকবাল, মোহাম্মদ কায়কোবাদ প্রমুখ বোর্ড প্যানেল)',
    authorsEn: 'NCTB Official Board Textbook Panel',
    editionNote: 'Official free PDF at nctb.gov.bd',
    keyChapters: [
      'পদার্থবিজ্ঞান: গতি, বল, কাজ-ক্ষমতা-শক্তি, পদার্থের অবস্থা ও চাপ, তরঙ্গ ও শব্দ, আলোর প্রতিফলন-প্রতিসরণ, স্থির ও চল বিদ্যুৎ',
      'রসায়ন: পদার্থের গঠন, পর্যায় সারণি, রাসায়নিক বন্ধন, মোলের ধারণা, রাসায়নিক বিক্রিয়া, এসিড-ক্ষার ও জৈব রসায়ন (হাইড্রোকার্বন)',
      'জীববিজ্ঞান: জীবন পাঠ, কোষ ও টিস্যু, কোষ বিভাজন, জীবনীশক্তি, খাদ্য-পুষ্টি, জীবের পরিবহন ও বংশগতি',
      'গণিত ও উচ্চতর গণিত: সেট-ফাংশন, বীজগাণিতিক রাশি, ত্রিকোণমিতি, পরিমিতি, ভেক্টর, স্থানাঙ্ক জ্যামিতি, দ্বিপদী বিস্তৃতি ও সম্ভাবনা',
    ],
    examTipsBn: 'সৃজনশীল (CQ) ক/খ/গ/ঘ ধাপে লিখুন — জ্ঞানমূলক ১ লাইনে, অনুধাবন ২ প্যারায়, প্রয়োগ ও উচ্চতর দক্ষতায় সূত্র + একক + বিশ্লেষণ।',
    examTipsEn: 'Structure CQ answers into (a) recall, (b) comprehension, (c) formula + units calculation, and (d) comparative justification.',
    officialPortalUrl: 'https://nctb.gov.bd',
  },
  // HSC (11–12) Famous Bangladeshi Writers
  {
    id: 'hsc-chemistry-hazari-nag',
    level: 'hsc_11_12',
    subject: 'HSC Chemistry (1st & 2nd Paper)',
    subjectBn: 'HSC রসায়ন (১ম ও ২য় পত্র)',
    authorsBn: 'প্রফেসর সরোজ কান্তি সিংহ হাজারী ও প্রফেসর হারাধন নাগ (হাজারী-নাগ স্যার)',
    authorsEn: 'Prof. Saroj Kanti Singha Hazari & Prof. Haradhan Nag',
    editionNote: 'Standard HSC textbook knowledge index (reference copyright respected)',
    keyChapters: [
      '১ম পত্র: ল্যাবরেটরির নিরাপদ ব্যবহার, গুণগত রসায়ন (বোর মডেল, কোয়ান্টাম সংখ্যা, দ্রাব্যতা গুণফল Ksp, আয়ন শনাক্তকরণ), মৌলের পর্যায়বৃত্ত ধর্ম ও রাসায়নিক বন্ধন (সংকরণ, VSEPR, ফাজানের নীতি), রাসায়নিক পরিবর্তন (Kp, Kc, লা-শাতেলিয়ার নীতি, pH, বাফার), কর্মমুখী রসায়ন',
      '২য় পত্র: পরিবেশ রসায়ন (বয়েল-চার্লস, ডাল্টন, ভ্যান ডার ওয়ালস, এসিড-ক্ষার মতবাদ), জৈব রসায়ন (IUPAC, সমানুতা, SN1/SN2, E1/E2, অ্যারোমেটিকতা, মার্কনিকভ, অ্যালডল, ক্যানিজারো), পরিমাণগত রসায়ন (টাইট্রেশন, জারণ-বিজারণ সমতা), তড়িৎ রসায়ন (নার্নস্ট সমীকরণ, ফ্যারাডের সূত্র), অর্থনৈতিক রসায়ন',
    ],
    examTipsBn: 'জৈব রসায়নের বিক্রিয়াগুলো কৌশলসহ (Mechanism) এবং গুণগত/পরিবেশ/পরিমাণগত রসায়নের ম্যাথ ও ব্যতিক্রমগুলো মেডিকেল ও ইঞ্জিনিয়ারিং ভর্তিতে সবচেয়ে বেশি আসে।',
    examTipsEn: 'Focus heavily on organic reaction mechanisms, periodic exceptions, Ksp/pH/buffer math, Nernst equation, and Faraday laws for Medical & Engineering admission.',
  },
  {
    id: 'hsc-chemistry-kabir-guha',
    level: 'hsc_11_12',
    subject: 'HSC Chemistry (Alternate Reference)',
    subjectBn: 'HSC রসায়ন (সঞ্জিত কুমার গুহ ও আহসানুল কবির স্যার)',
    authorsBn: 'সঞ্জিত কুমার গুহ ও ড. আহসানুল কবির',
    authorsEn: 'Sanjit Kumar Guha & Dr. Ahsanul Kabir',
    editionNote: 'Reference curriculum index',
    keyChapters: [
      'দ্রাব্যতা ও আয়নিক গুণফল, অরবিটাল সংকরণ ও বন্ধন কোণ ক্রম',
      'অম্ল-ক্ষারের শক্তি, জারণ-বিজারণ অর্ধ-বিক্রিয়া ও স্টয়কিওমেট্রি',
      'বেনজিনের প্রতিস্থাপন বিক্রিয়া ও কার্যকরী মূলক শনাক্তকরণ',
    ],
    examTipsBn: 'হাজারী-নাগ স্যারের মূল ধারণার পাশাপাশি গুহ/কবির স্যারের গাণিতিক উদাহরণগুলো তুলনা করলে MCQ ও ভর্তি প্রস্তুতি নিখুঁত হয়।',
    examTipsEn: 'Cross-practice numerical exceptions and functional group tests alongside Hazari-Nag.',
  },
  {
    id: 'hsc-physics-ishaq',
    level: 'hsc_11_12',
    subject: 'HSC Physics (1st & 2nd Paper)',
    subjectBn: 'HSC পদার্থবিজ্ঞান (১ম ও ২য় পত্র)',
    authorsBn: 'ড. আমির হোসেন খান, মো. ইসহাক (ইসহাক স্যার) ও প্রফেসর শাহজাহান তপন',
    authorsEn: 'Dr. Amir Hossain Khan, Md. Ishaq (Ishaq Sir) & Prof. Shahjahan Tapan',
    editionNote: 'Standard HSC textbook knowledge index',
    keyChapters: [
      '১ম পত্র: ভৌত জগৎ ও পরিমাপ, ভেক্টর (ডট/ক্রস গুণন, নদী-নৌকা, আপেক্ষিক বেগ), গতিবিদ্যা (প্রাস, বৃত্তীয় গতি), নিউটনিয়ান বলবিদ্যা (জড়তার ভ্রামক, কৌণিক ভরবেগ, ঘর্ষণ, ব্যাংকিং), কাজ-শক্তি-ক্ষমতা, মহাকর্ষ ও অভিকর্ষ (মুক্তিবেগ, কেপলারের সূত্র), পদার্থের গাঠনিক ধর্ম, পর্যাবৃত্ত গতি (সরল দোলক), তরঙ্গ, আদর্শ গ্যাস ও গতিতত্ত্ব',
      '২য় পত্র: তাপগতিবিদ্যা (সমোষ্ণ, রুদ্ধতাপীয়, কার্নো ইঞ্জিন, এন্ট্রপি), স্থির তড়িৎ (কুলম্ব, গাউস, ধারক), চল তড়িৎ (কির্শফ, হুইটস্টোন ব্রিজ, শান্ট), তড়িৎ প্রবাহের চৌম্বক ক্রিয়া ও ক্রিয়া, তাড়িতচৌম্বক আবেশ ও দিক পরিবর্তী প্রবাহ, জ্যামিতিক ও ভৌত আলোকবিজ্ঞান (ইয়ং-এর দ্বি-চির, অপবর্তন), আধুনিক পদার্থবিজ্ঞানের সূচনা, পরমাণু ও নিউক্লিয়াস, সেমিকন্ডাক্টর ও ইলেকট্রনিক্স',
    ],
    examTipsBn: 'প্রতিটি অধ্যায়ের ভেক্টর দিক, একক, গ্রাফ বিশ্লেষণ ও ডিরাইভেশন পরিষ্কার রাখুন। BUET/CKRUET-এ ইসহাক ও তপন স্যারের কঠিন ম্যাথগুলো রিপিট হয়।',
    examTipsEn: 'Master sign conventions, graph interpretation, calculus-based derivations, and multi-concept problems from both Ishaq Sir and Tapan Sir.',
  },
  {
    id: 'hsc-math-ketab-su',
    level: 'hsc_11_12',
    subject: 'HSC Higher Mathematics (1st & 2nd Paper)',
    subjectBn: 'HSC উচ্চতর গণিত (১ম ও ২য় পত্র)',
    authorsBn: 'কেতাব উদ্দিন স্যার ও এস. ইউ. আহাম্মদ (অক্ষরপত্র) / অসীম কুমার সাহা',
    authorsEn: 'Ketab Uddin Sir, S. U. Ahmed & Asim Kumar Saha',
    editionNote: 'Standard HSC textbook knowledge index',
    keyChapters: [
      '১ম পত্র: ম্যাট্রিক্স ও নির্ণায়ক, ভেক্টর, সরলরেখা, বৃত্ত, বিন্যাস ও সমাবেশ, ত্রিকোণমিতিক অনুপাত ও সংযুক্ত কোণ, ফাংশন ও ফাংশনের লেখচিত্র, অন্তরীকরণ (Differentiation), যোগজীকরণ (Integration)',
      '২য় পত্র: বাস্তব সংখ্যা ও অসমতা, যোগাশ্রয়ী প্রোগ্রামিং, জটিল সংখ্যা, বহুপদী ও বহুপদী সমীকরণ, দ্বিপদী বিস্তৃতি, কণিক (পরাবৃত্ত, উপবৃত্ত, অধিবৃত্ত), বিপরীত ত্রিকোণমিতিক ফাংশন, স্থিতিবিদ্যা, সমতলে বস্তুকণার গতি (প্রাস, আপেক্ষিক বেগ), বিস্তার পরিমাপ ও সম্ভাবনা',
    ],
    examTipsBn: 'ক্যালকুলাস, সরলরেখা-বৃত্ত-কণিক এবং বহুপদীর শর্টকাট ও মূল নিয়ম দুটোই অনুশীলন করুন।',
    examTipsEn: 'Practice both full formal proofs for CQ and fast algebraic/calculus shortcuts for MCQ and admission tests.',
  },
  {
    id: 'hsc-biology-hasan-ajmal',
    level: 'hsc_11_12',
    subject: 'HSC Biology (Botany & Zoology)',
    subjectBn: 'HSC জীববিজ্ঞান (উদ্ভিদবিজ্ঞান ও প্রাণিবিজ্ঞান)',
    authorsBn: 'ড. আবুল হাসান স্যার (উদ্ভিদবিজ্ঞান) ও গাজী আজমল স্যার (প্রাণিবিজ্ঞান)',
    authorsEn: 'Dr. Abul Hasan (Botany) & Gazi Ajmal Sir (Zoology)',
    editionNote: 'Standard HSC textbook knowledge index',
    keyChapters: [
      'উদ্ভিদবিজ্ঞান: কোষ ও এর গঠন, কোষ বিভাজন, কোষ রসায়ন, অণুজীব (ভাইরাস, ব্যাকটেরিয়া, ম্যালেরিয়া), শৈবাল-ছত্রাক, ব্রায়োফাইটা-টেরিডোফাইটা, নগ্নবীজী ও আবৃতবীজী, টিস্যু ও টিস্যুতন্ত্র, উদ্ভিদ শারীরতত্ত্ব (সালোকসংশ্লেষণ, শ্বসন), প্রজনন, জীবপ্রযুক্তি',
      'প্রাণিবিজ্ঞান: প্রাণীর বিভিন্নতা ও শ্রেণিবিন্যাস, প্রাণীর পরিচিতি (হাইড্রা, ঘাসফড়িং, রুই মাছ), পরিপাক ও শোষণ, রক্ত ও সংবহন, শ্বাসক্রিয়া ও শ্বসন, বর্জ্য ও নিষ্কাশন, চলন ও অঙ্গচালনা, সমন্বয় ও নিয়ন্ত্রণ, মানব জীবনের ধারাবাহিকতা, প্রতিরক্ষা, জিনতত্ত্ব ও বিবর্তন',
    ],
    examTipsBn: 'মেডিকেল ভর্তি পরীক্ষার জন্য আবুল হাসান ও আজমল স্যারের ছক, বৈজ্ঞানিক নাম, সংখ্যাগত তথ্য ও চিহ্নিত চিত্রগুলো হুবহু আয়ত্ত করুন।',
    examTipsEn: 'Memorize comparative tables, scientific names, numeric facts, and labeled diagrams thoroughly for Medical admission.',
  },
  {
    id: 'hsc-ict-mahbubur',
    level: 'hsc_11_12',
    subject: 'HSC ICT',
    subjectBn: 'HSC তথ্য ও যোগাযোগ প্রযুক্তি (ICT)',
    authorsBn: 'মাহবুবুর রহমান স্যার / প্রকৌশলী মুজিবুর রহমান',
    authorsEn: 'Mahbubur Rahman / Eng. Mujibur Rahman',
    editionNote: 'Standard HSC textbook knowledge index',
    keyChapters: [
      'বিশ্ব ও বাংলাদেশ প্রেক্ষিত, কমিউনিকেশন সিস্টেম ও নেটওয়ার্কিং',
      'সংখ্যা পদ্ধতি (বাইনারি, অক্টাল, হেক্সাডেসিমাল, ২-এর পরিপূরক) ও ডিজিটাল ডিভাইস (লজিক গেট, ডি-মরগান, অ্যাডার)',
      'ওয়েব ডিজাইন পরিচিতি ও HTML (ট্যাগ, টেবিল, হাইপারলিংক, ইমেজ)',
      'প্রোগ্রামিং ভাষা C (ফ্লোচার্ট, অ্যালগরিদম, লুপ, অ্যারে, ফাংশন) ও ডাটাবেস ম্যানেজমেন্ট (SQL, রিলেশনশিপ)',
    ],
    examTipsBn: 'অধ্যায় ৩ (সংখ্যা পদ্ধতি ও লজিক গেট), HTML কোড এবং C প্রোগ্রামের ফ্লোচার্ট লিখে অনুশীলন করুন।',
    examTipsEn: 'Practice base conversions, Karnaugh/Boolean simplifications, exact HTML markup, and C loop flowcharts.',
  },
  // Honours & University Level
  {
    id: 'honours-core',
    level: 'honours',
    subject: 'Honours (NU / Public University Core Departments)',
    subjectBn: 'অনার্স পর্যায় (জাতীয় ও পাবলিক বিশ্ববিদ্যালয়)',
    authorsBn: 'NU সিলেবাস, BOU ই-বুক ও OpenStax ওপেন সোর্স রেফারেন্স',
    authorsEn: 'NU Syllabus, BOU e-Books & OpenStax Open-Access References',
    editionNote: 'Free open-access resources at ebookbou.edu.bd, nu.ac.bd & openstax.org',
    keyChapters: [
      'বিজ্ঞান: Calculus, Linear Algebra, Classical/Quantum Mechanics, Organic/Physical Chemistry, Genetics, Data Structures & Algorithms, DBMS, OS',
      'ব্যবসায় শিক্ষা: Principles of Accounting, Financial Management, Microeconomics, Macroeconomics, Business Statistics, Marketing',
      'মানবিক: বাংলা সাহিত্য, English Literature, রাষ্ট্রবিজ্ঞান, সমাজবিজ্ঞান, ইতিহাস ও অর্থনীতি',
    ],
    examTipsBn: 'অনার্স পরীক্ষায় সংজ্ঞা, থিওরেম প্রমাণ, ডায়াগ্রাম/ফ্লোচার্ট ও রিসেন্ট প্রশ্ন বিশ্লেষণসহ দীর্ঘ কাঠামোবদ্ধ উত্তর লিখুন।',
    examTipsEn: 'Write structured long-form answers with formal definitions, theorem proofs, diagrams/flowcharts, and academic citations.',
    officialPortalUrl: 'https://www.ebookbou.edu.bd',
  },
];

export function searchBdBooks(query: string): {
  portals: BdBookPortal[];
  books: BdReferenceBookKnowledge[];
} {
  const q = query.trim().toLowerCase();
  if (!q) {
    return {
      portals: BD_OPEN_SOURCE_BOOK_PORTALS,
      books: BD_REFERENCE_BOOKS_KNOWLEDGE,
    };
  }
  const portals = BD_OPEN_SOURCE_BOOK_PORTALS.filter((p) =>
    `${p.titleBn} ${p.titleEn} ${p.publisherBn} ${p.publisherEn} ${p.descriptionBn} ${p.descriptionEn} ${p.level}`
      .toLowerCase()
      .includes(q)
  );
  const books = BD_REFERENCE_BOOKS_KNOWLEDGE.filter((b) =>
    `${b.subject} ${b.subjectBn} ${b.authorsBn} ${b.authorsEn} ${b.level} ${b.keyChapters.join(' ')}`
      .toLowerCase()
      .includes(q)
  );
  return { portals, books };
}

export function buildBdBooksContext(query: string, classLabel?: string): string {
  const needle = `${query || ''} ${classLabel || ''}`.toLowerCase();
  const matchedBooks = BD_REFERENCE_BOOKS_KNOWLEDGE.filter((b) => {
    if (/হাজারী|hazari|নাগ|রসায়ন|chemistry|জৈব|organic|ksp|ph/.test(needle) && b.id.includes('chemistry')) return true;
    if (/ইসহাক|ishaq|তপন|tapan|পদার্থ|physics|ভেক্টর|তাপগতি|তড়িৎ|প্রাস/.test(needle) && b.id.includes('physics')) return true;
    if (/কেতাব|ketab|অক্ষরপত্র|গণিত|math|ক্যালকুলাস|অন্তরীকরণ|যোগজীকরণ|কণিক/.test(needle) && b.id.includes('math')) return true;
    if (/আবুল হাসান|abul hasan|আজমল|ajmal|জীববিজ্ঞান|biology|কোষ|বোটানি|জুওলজি/.test(needle) && b.id.includes('biology')) return true;
    if (/ict|আইসিটি|মাহবুবুর|html|বাইনারি|লজিক গেট|sql|c program/.test(needle) && b.id.includes('ict')) return true;
    if (/honours|অনার্স|nu |ডিগ্রি|মাস্টার্স|উন্মুক্ত|bou/.test(needle) && b.level === 'honours') return true;
    if (/class [1-5]|[১-৫]ম|প্রাথমিক|primary/.test(needle) && b.level === 'class_1_5') return true;
    if (/class [6-8]|[৬-৮]ষ্ঠ|সপ্তম|অষ্টম/.test(needle) && b.level === 'class_6_8') return true;
    if (/ssc|class 9|class 10|৯ম|১০ম/.test(needle) && b.level === 'class_9_10') return true;
    return false;
  }).slice(0, 4);

  if (matchedBooks.length === 0) return '';
  return [
    'BANGLADESH TEXTBOOK & REFERENCE KNOWLEDGE (use accurately; only link official free portals like nctb.gov.bd, ebookbou.edu.bd, nu.ac.bd, openstax.org — NEVER invent or link pirated copyrighted PDFs):',
    ...matchedBooks.map(
      (b) => `- ${b.subjectBn} (${b.authorsBn}): ${b.keyChapters.slice(0, 3).join(' | ')}. Tip: ${b.examTipsBn}`
    ),
  ].join('\n');
}
