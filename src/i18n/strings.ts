// Every word the code itself shows, in English and Arabic. (What residents and places say is
// content: src/content/*.json, with the Arabic in src/content/ar/.) Plain TypeScript, so
// `npm run check` and the directory plugin import it in Node.
//
// Markup inside a string:
//   {name}  a placeholder, filled by s() with text, or by rich() (src/ui/dom.ts) with an element;
//   [Key]   a key name, shown as <kbd>Key</kbd> by rich().
// Each Arabic entry records stamp(english) as h (src/content/validate.ts): when the English
// changes, `npm run check` reports the Arabic as stale until it is re-translated and re-stamped.
import type { Lang } from './lang.ts';

export const en = {
  // The page itself: document.title, the meta description and the skip link.
  'page.title': 'Dalil Village · a living guide to Mohammad Saeed Dalil',
  'page.description':
    "A small pixel village in the browser, and a living guide to Mohammad Saeed Dalil: walk in, talk to the residents, and find your way to Mohammad's work.",
  'page.skip': 'Skip the game: read the village directory',

  // The language switch. Its label names the other language in that language's own script:
  // the one English string allowed to hold Arabic (SWITCH_LABEL_KEY).
  'lang.switch': 'العربية',
  'lang.switchTitle': 'Switch to Arabic (L)',
  'lang.now': 'Now in English.',

  // The title card.
  'title.start': 'Press [Enter] to start',
  'title.loading': 'Loading the village…',
  'title.failed': 'The village didn’t load. Try reloading, or read the directory.',
  'title.walkKeys': '[W][A][S][D] or arrows',
  'title.walk': 'walk (hold Shift to hurry)',
  'title.talkKeys': '[E] [Space] [Enter]',
  'title.talk': 'talk, read, go on',
  'title.closeKeys': '[Esc]',
  'title.close': 'close',
  'title.moreKeys': '[Q] [M] [N]',
  'title.more': 'where is…? · sound · time of day',
  'title.touch':
    'The village is walked with a keyboard for now (touch controls are coming). Everything in it is in {directory}.',
  'title.openDirectory': 'Open the directory',
  'title.haveKeyboard': 'Have a keyboard? {start}',
  'title.preferReading': 'Prefer reading? Everyone and everything is in {directory}.',
  'title.directory': 'the village directory',

  // The HUD and the first-steps hint.
  'hud.nav': 'Village',
  'hud.where': 'Where is…',
  'hud.whereTitle': 'Where is…? (Q)',
  'hud.soundTitle': 'Sound (M)',
  'hud.time': 'Time',
  'hud.timeTitle': 'Time of day (N)',
  'hud.directory': 'Directory',
  'sound.on': 'Sound on',
  'sound.off': 'Sound off',
  'hint.keys': 'Walk with [W][A][S][D] · talk with [E] · [Q] where is…?',

  // "Where is…?"
  'where.title': 'Where is…?',
  'where.help':
    'Pick someone or somewhere and an arrow will point the way. [↑][↓] choose · [E] go · [Esc] close. Or read {directory}.',
  'where.directory': 'the directory',
  'where.list': 'Residents and places',

  // The dialog. Links open English pages: in Arabic, link.label says so next to the label.
  'dialog.skip': 'E: skip · Esc: close',
  'dialog.next': 'E: next · Esc: close',
  'dialog.close': 'E or Esc: close',
  'dialog.choose': '←/→ choose · E: pick · Esc: close',
  'dialog.choices': 'Choices',
  'dialog.notNow': 'Not now',
  'dialog.spoken': '{speaker}: {text}',
  'dialog.spokenChoices': 'Choices: {choices}. Left and right arrows choose; E picks.',
  'list.sep': ', ',
  'link.label': '{label}',
  // After every external link: it points outward at the end of the line, so Arabic mirrors it.
  'link.arrow': '↗',

  // The "E" prompt and the Work Street buildings.
  'prompt.talk': 'Talk to {name}',
  'prompt.work': 'No. {n} · {title}',
  'work.role': 'No. {n} · {status} · {period}',
  'work.open': 'Open case study',
  'status.shipped': 'Shipped',
  'status.ab-test': 'In A/B test',
  'status.scheduled': 'Scheduled in production',

  // Notices.
  'toast.time': 'Time of day: {time}',
  'toast.follow': 'Follow the arrow to {name}',
  'toast.here': '{name} is here',
  'time.clock': 'your local time',
  'time.dusk': 'dusk',
  'time.night': 'night',
  'time.day': 'day',

  // The Blueprint Table's pages, written from log.json (src/content/load.ts).
  'table.heading': 'CONSTRUCTION LOG.',
  'table.line': 'Build {n}, {date}: {title}.',
  'table.build': 'Build {n}:',
  'table.more': 'The rest is in the village directory.',

  // The directory pages (plugins/directory.ts). dir.title and dir.description must match the
  // <title> and description in directory/index.html and ar/directory/index.html (npm run check).
  'dir.title': 'Dalil Village directory · every resident and place',
  'dir.description':
    "The plain-text directory of Dalil Village: every resident and place, with links to Mohammad Saeed Dalil's case studies.",
  'dir.walk': '← Walk the village',
  'dir.otherTitle': 'The village directory in Arabic',
  // Between the links of the top line and the footer.
  'dir.sep': ' · ',
  'dir.intro': 'This page lists every resident and place in plain text, with the same links.',
  'dir.districts': 'Districts',
  'dir.workMeta': '{status} · {period} · {place}',
  'dir.openCase': 'Open the case study',
  'dir.log': 'Construction log',
  'dir.logLine': '{build} ({date}): {title}',
  'dir.build': 'Build {n}',
  'dir.walkFooter': 'Walk the village',
  'dir.portfolio': "Mohammad's portfolio",
  'dir.github': 'GitHub',
  'dir.credits': 'Built in code by Claude, with Mohammad. All art and words are original.',
} as const;

export type StringKey = keyof typeof en;

/** A translated string: the Arabic text, and the stamp of the English it was translated from. */
export type Tr = { t: string; h: string };

/** The only key whose English value is in Arabic script (and whose Arabic value is in Latin). */
export const SWITCH_LABEL_KEY: StringKey = 'lang.switch';

export const ar: { [K in StringKey]: Tr } = {
  'page.title': { t: 'قرية دليل: دليلٌ حيّ إلى محمد سعيد دليل', h: 'jgqm33vt' },
  'page.description': {
    t: 'قرية صغيرة مرسومة بالبكسل في المتصفّح، ودليلٌ حيّ إلى محمد سعيد دليل: ادخلها، وتحدّث مع سكّانها، واهتدِ إلى أعمال محمد.',
    h: '13tu5j55',
  },
  'page.skip': { t: 'تخطَّ اللعبة: اقرأ فهرس القرية', h: 'w7shaoza' },

  'lang.switch': { t: 'English', h: 'mc8h2fyu' },
  'lang.switchTitle': { t: 'التبديل إلى الإنجليزية (L)', h: '1mvw3r4y' },
  'lang.now': { t: 'الآن بالعربية.', h: '2e2t0rf8' },

  'title.start': { t: 'اضغط [Enter] للبدء', h: '11j851x8' },
  'title.loading': { t: 'جارٍ تحميل القرية…', h: '1t3al2n9' },
  'title.failed': { t: 'تعذّر تحميل القرية. جرّب إعادة تحميل الصفحة، أو اقرأ فهرس القرية.', h: 'pnlmv982' },
  'title.walkKeys': { t: '[W][A][S][D] أو الأسهم', h: '1ie7hygq' },
  'title.walk': { t: 'المشي (أبقِ Shift مضغوطاً للإسراع)', h: '2d6jhgze' },
  'title.talkKeys': { t: '[E] [Space] [Enter]', h: '11dsum25' },
  'title.talk': { t: 'التحدّث والقراءة والمتابعة', h: '1nnmd7w8' },
  'title.closeKeys': { t: '[Esc]', h: '1yx0kgkz' },
  'title.close': { t: 'الإغلاق', h: '1n4vgi35' },
  'title.moreKeys': { t: '[Q] [M] [N]', h: 'mblkvtee' },
  'title.more': { t: 'أين…؟ | الصوت | وقت اليوم', h: '11g5q7z9' },
  'title.touch': {
    t: 'التجوّل في القرية يحتاج حالياً إلى لوحة مفاتيح (والتحكّم باللمس قادم). وكلّ ما فيها تجده في {directory}.',
    h: '235n9o3b',
  },
  'title.openDirectory': { t: 'افتح فهرس القرية', h: 'wvzvt487' },
  'title.haveKeyboard': { t: 'هل لديك لوحة مفاتيح؟ {start}', h: '24mqds9c' },
  'title.preferReading': { t: 'هل تفضّل القراءة؟ كلّ مَن في القرية وكلّ ما فيها تجده في {directory}.', h: 'qazhzcf1' },
  'title.directory': { t: 'فهرس القرية', h: 'wiujiqv0' },

  'hud.nav': { t: 'القرية', h: '3c0ukkyd' },
  'hud.where': { t: 'أين…؟', h: '1hiisv1j' },
  'hud.whereTitle': { t: 'أين…؟ (Q)', h: 'gmaml8se' },
  'hud.soundTitle': { t: 'الصوت (M)', h: '2gmlrolt' },
  'hud.time': { t: 'الوقت', h: '1ellrod4' },
  'hud.timeTitle': { t: 'وقت اليوم (N)', h: '12swm9sg' },
  'hud.directory': { t: 'فهرس القرية', h: '2ccb4bp5' },
  'sound.on': { t: 'الصوت يعمل', h: 'frjj2mot' },
  'sound.off': { t: 'الصوت مكتوم', h: '1n653je5' },
  'hint.keys': { t: 'للمشي [W][A][S][D] | للتحدّث [E] | أين…؟ [Q]', h: 'pxxjteuh' },

  'where.title': { t: 'أين…؟', h: '274tb4ms' },
  'where.help': {
    t: 'اختر شخصاً أو مكاناً، وسيدلّك سهمٌ على الطريق. [↑][↓] للتنقّل، [E] للذهاب، [Esc] للإغلاق. أو اقرأ {directory}.',
    h: 'qskcq7ef',
  },
  'where.directory': { t: 'فهرس القرية', h: 'ataxxqjc' },
  'where.list': { t: 'السكّان والأماكن', h: 'uk8jbld3' },

  'dialog.skip': { t: 'E: التخطّي | Esc: الإغلاق', h: '1eumqkq6' },
  'dialog.next': { t: 'E: التالي | Esc: الإغلاق', h: '19hi4wi2' },
  'dialog.close': { t: 'E أو Esc: الإغلاق', h: '262ideb8' },
  'dialog.choose': { t: '←/→ التنقّل | E: الاختيار | Esc: الإغلاق', h: 'qs5ha2o3' },
  'dialog.choices': { t: 'الخيارات', h: '1nqjxmdq' },
  'dialog.notNow': { t: 'ليس الآن', h: '19qxbxed' },
  'dialog.spoken': { t: '{speaker}: {text}', h: 'vndm280k' },
  'dialog.spokenChoices': { t: 'الخيارات: {choices}. تنقّل بينها بالسهمين الأيمن والأيسر، واختر بالمفتاح E.', h: 'kgb6vxqc' },
  'list.sep': { t: '، ', h: '1hsnnku1' },
  'link.label': { t: '{label} (بالإنجليزية)', h: '1k27btxq' },
  'link.arrow': { t: '↖', h: '1a3we28n' },

  'prompt.talk': { t: 'تحدّث مع {name}', h: '1a5o6ahz' },
  'prompt.work': { t: 'رقم {n}: {title}', h: '11qddnta' },
  'work.role': { t: 'رقم {n} | {status} | {period}', h: 'jgfit28p' },
  'work.open': { t: 'افتح دراسة الحالة', h: '175cx5vc' },
  'status.shipped': { t: 'تمّ الإطلاق', h: 'bnw2154x' },
  'status.ab-test': { t: 'قيد اختبار A/B', h: '1ggdc4x1' },
  'status.scheduled': { t: 'مُجدوَل في بيئة الإنتاج', h: '4ykn4nq7' },

  'toast.time': { t: 'وقت اليوم: {time}', h: '2bzy48k0' },
  'toast.follow': { t: 'اتّبع السهم. وجهتك: {name}', h: '2adw5vco' },
  'toast.here': { t: 'هنا: {name}', h: '1nhrif7h' },
  'time.clock': { t: 'توقيتك المحلّي', h: '1uswoeet' },
  'time.dusk': { t: 'الغسق', h: '1sza5t1a' },
  'time.night': { t: 'الليل', h: '1qwilfdf' },
  'time.day': { t: 'النهار', h: 'rcw7kap3' },

  'table.heading': { t: 'سجلّ البناء.', h: '28yvtkya' },
  'table.line': { t: 'البناء {n} ({date}): {title}.', h: '166wwnod' },
  'table.build': { t: 'البناء {n}:', h: '1ukhm6yl' },
  'table.more': { t: 'والباقي في فهرس القرية.', h: '11125mnq' },

  'dir.title': { t: 'فهرس القرية: كلّ السكّان والأماكن في قرية دليل', h: 'jz1z2l1v' },
  'dir.description': {
    t: 'فهرس القرية: كلّ سكّان قرية دليل وأماكنها في صفحة نصّية بسيطة، مع روابط إلى دراسات الحالة في معرض أعمال محمد سعيد دليل.',
    h: 'hnihprbg',
  },
  'dir.walk': { t: '→ تجوّل في القرية', h: '286rvmuu' },
  'dir.otherTitle': { t: 'فهرس القرية بالإنجليزية', h: 'i3yl7t73' },
  'dir.sep': { t: ' | ', h: '28istdag' },
  'dir.intro': {
    t: 'تجد في هذه الصفحة النصّية البسيطة كلّ ساكن وكلّ مكان في القرية، مع الروابط نفسها التي في اللعبة.',
    h: '1agxpb3b',
  },
  'dir.districts': { t: 'الأحياء', h: '1fn2bnaw' },
  'dir.workMeta': { t: '{status} | {period} | {place}', h: 'i47tudc5' },
  'dir.openCase': { t: 'افتح دراسة الحالة', h: '2aoq6yle' },
  'dir.log': { t: 'سجلّ البناء', h: '212w4c1t' },
  'dir.logLine': { t: '{build} ({date}): {title}', h: '30w03505' },
  'dir.build': { t: 'البناء {n}', h: '9atyg392' },
  'dir.walkFooter': { t: 'تجوّل في القرية', h: '1hbp8xqe' },
  'dir.portfolio': { t: 'معرض أعمال محمد', h: '1jsqn7lf' },
  'dir.github': { t: 'GitHub', h: 'dggd19vw' },
  'dir.credits': { t: 'بنى كلود هذه القرية بالشيفرة البرمجية، مع محمد. الرسوم والكلمات كلّها أصلية.', h: '1emizm6f' },
};

/** The text for key in lang, with each {name} replaced by vars.name. Numbers go through num() first. */
export function s(lang: Lang, key: StringKey, vars?: Readonly<Record<string, string>>): string {
  const text: string = lang === 'ar' ? ar[key].t : en[key];
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => vars[name] ?? m);
}
