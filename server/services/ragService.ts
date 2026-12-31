export interface VerifiedPassage {
  id: string;
  subject: string;
  classLabel: string;
  chapter: string;
  sourceName: string;
  status: 'sample';
  language: 'bn' | 'en';
  keywords: string[];
  content: string;
}

// Clearly labeled sample reference passages used for RAG grounding demonstrations.
// Official NCTB textbook content is NOT fabricated or claimed to be populated.
const SAMPLE_CORPUS: VerifiedPassage[] = [
  {
    id: 'ref-phy-motion',
    subject: 'physics',
    classLabel: 'Class 9-10 (SSC)',
    chapter: 'Motion (গতি)',
    sourceName: 'Bongo Pathshala Sample Study Guide (Not an official NCTB textbook excerpt)',
    status: 'sample',
    language: 'bn',
    keywords: ['গতি', 'ত্বরণ', 'বেগ', 'সরণ', 'motion', 'acceleration', 'velocity', 'kinematics', 'formula', 'সূত্র'],
    content: 'সমত্বরণে চলমান বস্তুর গতির প্রধান সমীকরণসমূহ: v = u + at, s = ut + ½at², v² = u² + 2as, এবং s = ((u+v)/2)t। এখানে u = আদিবেগ, v = শেষবেগ, a = ত্বরণ, t = সময়, s = সরণ।',
  },
  {
    id: 'ref-phy-optics',
    subject: 'physics',
    classLabel: 'Class 11-12 (HSC)',
    chapter: 'Geometric Optics (জ্যামিতিক আলোকবিজ্ঞান)',
    sourceName: 'Bongo Pathshala Sample Study Guide (Not an official NCTB textbook excerpt)',
    status: 'sample',
    language: 'en',
    keywords: ['optics', 'snell', 'refraction', 'prism', 'lens', 'আলো', 'প্রতিসরণ', 'লেন্স', 'প্রিজম'],
    content: 'Snell’s law describes refraction across a boundary: n₁ sin(θ₁) = n₂ sin(θ₂). The thin lens equation relates focal length f, object distance u, and image distance v as 1/f = 1/u + 1/v.',
  },
  {
    id: 'ref-math-quad',
    subject: 'mathematics',
    classLabel: 'Class 9-10 (SSC)',
    chapter: 'Algebra & Quadratic Equations',
    sourceName: 'Bongo Pathshala Sample Study Guide (Not an official NCTB textbook excerpt)',
    status: 'sample',
    language: 'bn',
    keywords: ['দ্বিঘাত', 'সমীকরণ', 'নিশ্চায়ক', 'quadratic', 'discriminant', 'root', 'বীজ', 'algebra'],
    content: 'ax² + bx + c = 0 (a ≠ 0) দ্বিঘাত সমীকরণের সমাধান x = (-b ± √(b² - 4ac)) / 2a। নিশ্চায়ক D = b² - 4ac। D > 0 হলে মূলদ্বয় বাস্তব ও অসমান, D = 0 হলে বাস্তব ও সমান, D < 0 হলে কাল্পনিক।',
  },
  {
    id: 'ref-chem-mole',
    subject: 'chemistry',
    classLabel: 'Class 9-10 (SSC)',
    chapter: 'Concept of Mole (মোলের ধারণা)',
    sourceName: 'Bongo Pathshala Sample Study Guide (Not an official NCTB textbook excerpt)',
    status: 'sample',
    language: 'bn',
    keywords: ['মোল', 'অ্যাভোগাড্রো', 'mole', 'avogadro', 'molarity', 'মোহলারিটি', 'mass', 'ভর'],
    content: '১ মোল পদার্থে 6.022 × 10²³ টি কণা থাকে (অ্যাভোগাড্রো সংখ্যা N_A)। মোল সংখ্যা n = W / M = V / 22.4 (STP-তে গ্যাসের ক্ষেত্রে লিটার এককে) = N / N_A।',
  },
  {
    id: 'ref-ict-binary',
    subject: 'ict',
    classLabel: 'Class 11-12 (HSC)',
    chapter: 'Number Systems (সংখ্যা পদ্ধতি)',
    sourceName: 'Bongo Pathshala Sample Study Guide (Not an official NCTB textbook excerpt)',
    status: 'sample',
    language: 'bn',
    keywords: ['বাইনারি', 'হেক্সাডেসিমাল', 'অক্টাল', 'binary', 'hex', 'decimal', '2s complement', 'পরিপূরক', 'gate', 'লজিক গেট'],
    content: 'ডিজিটাল সিস্টেমে ৪ ধরনের সংখ্যা পদ্ধতি ব্যবহৃত হয়: দশমিক (ভিত্তি ১০), বাইনারি (ভিত্তি ২), অক্টাল (ভিত্তি ৮), হেক্সাডেসিমাল (ভিত্তি ১৬)। ডি-মরগ্যানের সূত্র: (A + B)′ = A′ · B′ এবং (A · B)′ = A′ + B′।',
  },
  {
    id: 'ref-bio-cell',
    subject: 'biology',
    classLabel: 'Class 9-10 (SSC)',
    chapter: 'Cell Division (কোষ বিভাজন)',
    sourceName: 'Bongo Pathshala Sample Study Guide (Not an official NCTB textbook excerpt)',
    status: 'sample',
    language: 'bn',
    keywords: ['মাইটোসিস', 'মিয়োসিস', 'কোষ', 'mitosis', 'meiosis', 'dna', 'cell', 'chromosome'],
    content: 'মাইটোসিস বিভাজনে একটি মাতৃকোষ থেকে সমসংখ্যক ক্রোমোজোমবিশিষ্ট দুটি অপত্য কোষ সৃষ্টি হয় (বৃদ্ধি ও ক্ষয়পূরণ)। মিয়োসিসে ক্রোমোজোম সংখ্যা অর্ধেক হয়ে চারটি গ্যামেট কোষ গঠিত হয়।',
  },
  {
    id: 'ref-bn-shondhi',
    subject: 'bangla',
    classLabel: 'Secondary & HSC',
    chapter: 'বাংলা ব্যাকরণ — সন্ধি',
    sourceName: 'Bongo Pathshala Sample Study Guide (Not an official NCTB textbook excerpt)',
    status: 'sample',
    language: 'bn',
    keywords: ['সন্ধি', 'সমাস', 'ব্যাকরণ', 'বাংলা', 'কারক', 'প্রত্যয়', 'grammar'],
    content: 'পাশাপাশি অবস্থিত দুটি ধ্বনির মিলনকে সন্ধি বলে। স্বরসন্ধি, ব্যঞ্জনসন্ধি ও বিসর্গসন্ধি—এই তিন শ্রেণিতে সন্ধি বিভক্ত। যেমন: বিদ্যা + আলয় = বিদ্যালয়, সূর্য + উদয় = সূর্যোদয়।',
  },
  {
    id: 'ref-en-tense',
    subject: 'english',
    classLabel: 'Secondary & HSC',
    chapter: 'English Grammar — Tense & Voice',
    sourceName: 'Bongo Pathshala Sample Study Guide (Not an official NCTB textbook excerpt)',
    status: 'sample',
    language: 'en',
    keywords: ['tense', 'voice', 'passive', 'active', 'narration', 'grammar', 'clause'],
    content: 'In active-to-passive transformation, the object becomes the grammatical subject and the verb adopts the form [be + past participle]. Example: "She solved the theorem" -> "The theorem was solved by her."',
  },
];

export function retrieveContext(query: string, subject?: string): VerifiedPassage[] {
  const q = query.toLowerCase();
  const normalizedSubject = (subject || '').toLowerCase();
  const scored = SAMPLE_CORPUS.map((doc) => {
    let score = 0;
    if (normalizedSubject && normalizedSubject !== 'general' && doc.subject === normalizedSubject) {
      score += 3;
    }
    for (const kw of doc.keywords) {
      if (q.includes(kw.toLowerCase())) score += 2;
    }
    return { doc, score };
  })
    .filter((item) => item.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);

  return scored.map((s) => s.doc);
}
