// The Arabic glossary: every name and term, its one Arabic form, and the grammatical gender
// (m or f) of each resident and of the village. Use it everywhere. `npm run check` fails when
// an English string uses a term (any case, or capitalised for a `proper` name; whole words, a
// hyphen counting as a space) and its Arabic lacks the Arabic form or one of its other forms
// (Arabic diacritics ignored). Where two terms overlap, the longer one counts: "Portfolio Keeper"
// asks for أمين, not also for the Arabic of "portfolio". `{n}` stands for a number, the same in
// both languages.

export interface Term {
  en: string;
  ar: string;
  gender?: 'm' | 'f';
  note?: string;
  /** Other English forms of the term (plurals, short forms), matched the same way. */
  enAlso?: readonly string[];
  /** Other Arabic forms that also count (definite, indefinite, plural or construct forms, other cases). */
  arAlso?: readonly string[];
  /**
   * A name that is also an everyday word (the Library, Shipped): it counts only when capitalised,
   * so "a small Go library" or "shipped the fix" needs no المكتبة or تمّ الإطلاق.
   */
  proper?: true;
}

export const GLOSSARY: readonly Term[] = [
  // People.
  { en: 'Dalil Village', ar: 'قرية دليل', gender: 'f' },
  {
    en: 'Mohammad Saeed Dalil',
    ar: 'محمد سعيد دليل',
    note: 'No pronouns, separate or attached: repeat the name.',
  },
  { en: 'Mohammad', ar: 'محمد', note: 'No pronouns, separate or attached: repeat the name.' },
  { en: 'Saeed', ar: 'سعيد', gender: 'm' },
  { en: 'Dalil', ar: 'دليل', note: 'The family name, and the word for guide.' },
  { en: 'Mike', ar: 'مايك', gender: 'm' },
  { en: 'Claude', ar: 'كلود', gender: 'm' },
  {
    en: 'Old Timer',
    ar: 'أبو زهر',
    gender: 'm',
    note: 'Levantine zahr: tawla dice (and blossoms). He says: يسمّونني «أبو زهر». After a preposition: مع أبي زهر.',
    arAlso: ['أبي زهر', 'أبا زهر'],
  },
  {
    en: 'Portfolio Keeper',
    ar: 'أمين',
    gender: 'm',
    note: 'Keeper, and trustworthy. His role: البستاني الحريص في شارع الأعمال.',
    enAlso: ['the Keeper'],
  },
  { en: 'Sentry Watch', ar: 'يقظان', gender: 'm', note: 'Wakeful.' },
  { en: 'Idea Brief', ar: 'نُبذة', gender: 'f', note: 'Literally "a brief".' },
  { en: 'Exposure Check', ar: 'كتوم', gender: 'm', note: 'Keeps secrets: tight-lipped.' },
  { en: 'Memory Tidy', ar: 'ذكرى', gender: 'f', note: 'Memory.' },
  { en: 'Scribe', ar: 'الكاتب', gender: 'm', proper: true },
  { en: 'Courier', ar: 'الساعي', gender: 'm', proper: true },

  // Places and districts.
  { en: 'The Gate', ar: 'البوابة' },
  { en: 'Memory Lane', ar: 'درب الذكريات' },
  { en: 'Town Square', ar: 'ساحة البلدة' },
  { en: 'Work Street', ar: 'شارع الأعمال' },
  { en: 'Crew Corner', ar: 'ركن الطاقم' },
  { en: 'Workshop', ar: 'الورشة', arAlso: ['ورشة'], proper: true },
  { en: 'Retired Bench', ar: 'مقعد المتقاعد' },
  { en: 'Mirror Pool', ar: 'بركة المرآة' },
  {
    en: 'pond',
    ar: 'الغدير',
    note: 'The pond by the Retired Bench, never بركة: that is the Mirror Pool.',
  },
  { en: "Mohammad's House", ar: 'بيت محمد' },
  { en: 'Noticeboard', ar: 'لوحة الإعلانات', proper: true },
  { en: 'ICPC Monument', ar: 'نُصب ICPC' },
  { en: 'Reading Room', ar: 'غرفة القراءة' },
  { en: 'Locksmith', ar: 'محلّ الأقفال', note: 'The shop; its keeper is صاحب محلّ الأقفال.', proper: true },
  { en: 'Archive', ar: 'الأرشيف', arAlso: ['أرشيف'], proper: true },
  { en: 'Quiet Corner', ar: 'الركن الهادئ' },
  { en: 'Blueprint Table', ar: 'طاولة المخطّطات' },
  { en: 'Empty Lot', ar: 'الأرض الخالية', arAlso: ['أرض خالية'] },
  { en: 'Lot {n}', ar: 'القطعة {n}' },
  { en: 'Watchtower', ar: 'برج المراقبة', proper: true },
  { en: 'The Monthly Dalil', ar: '«دليل الشهر»', note: 'Always with the quote marks.' },

  // Work Street's buildings.
  { en: 'Library', ar: 'المكتبة', arAlso: ['مكتبة'], proper: true },
  { en: 'Studio', ar: 'المرسم', proper: true },
  { en: 'Bridge House', ar: 'بيت الجسر' },
  { en: 'Power Plant', ar: 'محطّة الكهرباء' },
  { en: 'Water Tower', ar: 'برج الماء' },
  { en: 'Mirror Shop', ar: 'محلّ المرايا' },
  { en: 'Market Stall', ar: 'بسطة السوق' },

  // Terms.
  { en: 'tawla', ar: 'طاولة الزهر', enAlso: ['backgammon'] },
  {
    en: 'case study',
    ar: 'دراسة حالة',
    enAlso: ['case studies'],
    arAlso: ['دراسة الحالة', 'دراسات حالة', 'دراسات الحالة'],
  },
  { en: 'portfolio', ar: 'معرض الأعمال', arAlso: ['معرض أعمال'] },
  {
    en: 'village directory',
    ar: 'فهرس القرية',
    note: 'Never دليل القرية, which reads almost like قرية دليل.',
    enAlso: ['the directory'],
  },
  { en: 'crew of Claude agents', ar: 'طاقم وكلاء كلود' },
  {
    en: 'crew',
    ar: 'طاقم',
    note: 'The Claude agents (ركن الطاقم). Never فريق, which is the team.',
  },
  { en: 'team', ar: 'فريق العمل', arAlso: ['فريق عمل'], note: "Mohammad's team at work, never the crew." },
  { en: 'catalog', ar: 'الكتالوج' },
  { en: 'listing pages', ar: 'صفحات قوائم المنتجات', enAlso: ['listing page'] },
  {
    en: 'filter',
    ar: 'التصفية',
    note: 'Filter panels: لوحات التصفية; facets: خيارات التصفية.',
    enAlso: ['filters', 'facet', 'facets'],
  },
  { en: 'pixel', ar: 'بكسل', enAlso: ['pixels'] },
  {
    en: 'API',
    ar: 'API',
    note: 'In Latin, with no article and no tatweel: صيغة استجابة API.',
    enAlso: ['APIs'],
  },
  { en: 'No. {n}', ar: 'رقم {n}' },
  { en: 'Build {n}', ar: 'البناء {n}' },

  // Statuses.
  { en: 'Shipped', ar: 'تمّ الإطلاق', note: 'Never مُطلَق, which reads as "absolute".', proper: true },
  { en: 'A/B test', ar: 'اختبار A/B', note: 'The status: قيد اختبار A/B.' },
  { en: 'Scheduled in production', ar: 'مُجدوَل في بيئة الإنتاج' },
];
