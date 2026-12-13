// Characters: the visitor and every resident, as 16 x 24 pixel sprites drawn in text.
import { P } from './palette.ts';
import type { CharacterArt, PixelSprite } from './types.ts';

/** Splits a drawn block into rows: one row per line, blank lines ignored. */
function grid(block: string): string[] {
  return block
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.length > 0);
}

/** A copy of `base` with whole rows replaced, starting at row `at`. */
function rows(base: readonly string[], at: number, block: string): string[] {
  const out = base.slice();
  grid(block).forEach((r, i) => {
    out[at + i] = r;
  });
  return out;
}

/**
 * Closes the eyes: every eye is two 'e' pixels stacked; the upper one becomes `skin` and the
 * lower one grows outward into a short lash line.
 */
function blink(base: readonly string[], skin = 's'): string[] {
  const px = base.map((r) => [...r]);
  for (let y = 0; y < px.length - 1; y++) {
    const row = px[y]!;
    const below = px[y + 1]!;
    for (let x = 0; x < row.length; x++) {
      if (row[x] === 'e' && below[x] === 'e') {
        row[x] = skin;
        below[x < 8 ? x - 1 : x + 1] = 'e';
      }
    }
  }
  return px.map((r) => r.join(''));
}

/** An idle loop from one-letter frame names in order, e.g. loop('aaab', 280). */
function loop(frames: string, frameMs: number): CharacterArt['idle'] {
  return { frames: [...frames], frameMs };
}

/** The whole frame lifted by 1 px (a hop); the bottom row becomes empty. */
function hop(base: readonly string[]): string[] {
  return [...base.slice(1), '.'.repeat(base[0]!.length)];
}

const OUTLINE = '#17121a';
const EYE = '#1d1620';

// ---------------------------------------------------------------- the visitor
// A generic traveller (not Mohammad): hooded slate cloak, teal scarf, small backpack.

const V_DOWN0 = grid(`
.....oooooo.....
...ooCCCcccoo...
..oCCCccccccdo..
.oCCcccccccccdo.
.oCcDDDDDDDDddo.
.oCcDhhhhhhDddo.
.oCchhsshsshddo.
.oCcssessessddo.
.oCcssessessddo.
.oCcsrssssrsddo.
.oCcDssmmssDddo.
..odTttttttudo..
...outtttttuo...
...oCwtuccwdo...
...oCwtuccwdo...
...oCwucccwdo...
..osCccccccdSo..
..osCcccdccdSo..
..oCcccdcccddo..
..oCcccdcccddo..
..oddddddddddo..
..oooppooppooo..
...obbboobbbo...
....ooo..ooo....
`);

const V_DOWN1 = rows(V_DOWN0, 15, `
..osCwucccwdo...
..osCccccccdo...
..oCcccdcccdSo..
..oCcccdcccdSo..
..oCcccdcccddo..
..oddddddddddo..
..oooppoobbboo..
...obbbo.ooo....
....ooo.........
`);

const V_DOWN2 = rows(V_DOWN0, 15, `
...oCwucccwdSo..
...oCccccccdSo..
..osCccdcccddo..
..osCccdcccddo..
..oCcccdcccddo..
..oddddddddddo..
..oobbbooppooo..
....ooo.obbbo...
.........ooo....
`);

const V_UP0 = grid(`
.....oooooo.....
...ooCCCcccoo...
..oCCCccdcccdo..
.oCCccccdccccdo.
.oCcccccdcccddo.
.oCcccccdcccddo.
.oCcccccdcccddo.
.oCcccccdccdddo.
.oCcccccdccdddo.
.oCcccccdcddddo.
.oddcccccddddDo.
..oDDDDDDDDDDo..
...oTttttttuo...
...oCcoooocdo...
...oCowwwWodo...
...oCoWTTWodo...
..osCowWWWodSo..
..osCoWWWWodSo..
..oCccoooodddo..
..oCcccdcccddo..
..oddddddddddo..
..oooppooppooo..
...obbboobbbo...
....ooo..ooo....
`);

const V_UP1 = rows(V_UP0, 15, `
..osCoWTTWodo...
..osCowWWWoddo..
..oCCoWWWWodSo..
..oCccooooddSo..
..oCcccdcccddo..
..oddddddddddo..
..oooppoobbboo..
...obbbo.ooo....
....ooo.........
`);

const V_UP2 = rows(V_UP0, 15, `
...oCoWTTWodSo..
..oCCowWWWodSo..
..osCoWWWWoddo..
..osccoooodddo..
..oCcccdcccddo..
..oddddddddddo..
..oobbbooppooo..
....ooo.obbbo...
.........ooo....
`);

const V_SIDE0 = grid(`
.....oooooo.....
...ooCCCcccoo...
..oCCCccccccdo..
.oCCcccccccccdo.
.oCcccccccDDDDo.
.oCccccccDhhhho.
.oCccccccDhssso.
.oCccccccDsseso.
.oCccccccDssesso
.oCccccccDrssso.
.odccccccDSsso..
..odTttttttuo...
.oTWWouttttuo...
oTuWwWoCccdo....
ouoWwWoCccdo....
.ooWwWoCssdo....
..oWWWoCsSdo....
..ooooCcccddo...
....oCcccdddo...
....oCcccddo....
....oddddddo....
.....oppppo.....
....obbbbbbo....
....oooooooo....
`);

const V_SIDE1 = rows(V_SIDE0, 15, `
.ooWwWoCcssdo...
..oWWWoCcsSdo...
..ooooCcccddo...
....oCcccdddo...
...oCcccccddo...
..oddddddddddo..
..oPPo...oppo...
.oBBBo...obbbo..
.oooo....ooooo..
`);

const V_SIDE2 = rows(V_SIDE0, 15, `
.ooWwWsCccdo....
..oWWWSCccdo....
..ooooCcccddo...
....oCcccdddo...
...oCcccccddo...
..oddddddddddo..
..oppo...oPPo...
.obbbo...oBBBo..
.oooo....ooooo..
`);

const VISITOR_PALETTE = {
  o: OUTLINE,
  e: EYE,
  C: '#6e83a8',
  c: '#52658a',
  d: '#3b4a6a',
  D: '#262f45',
  h: '#5b3c2a',
  s: P.skin1,
  S: '#c08466',
  r: '#ea8f84',
  T: P.lampTealHot,
  t: P.lampTeal,
  u: '#1a9c8c',
  w: '#8f6c4b',
  W: '#5e4532',
  p: '#3a3f52',
  b: '#5c4130',
  B: '#45301f',
  P: '#2c3040',
  m: '#a0584a',
};

export const VISITOR: PixelSprite = {
  w: 16,
  h: 24,
  palette: VISITOR_PALETTE,
  frames: {
    down0: V_DOWN0,
    down1: V_DOWN1,
    down2: V_DOWN2,
    up0: V_UP0,
    up1: V_UP1,
    up2: V_UP2,
    side0: V_SIDE0,
    side1: V_SIDE1,
    side2: V_SIDE2,
  },
};

// ---------------------------------------------------------------- residents
// Every resident faces the camera. Frame 'a' is the plain standing pose and starts every idle
// loop; the other frames are a blink and each resident's own small gesture.
// Skin tones come from the village palette (P.skin0..4); teal is shared by scarf and can.
const TEAL = { T: P.lampTealHot, t: P.lampTeal, u: '#1a9c8c' };

// Saeed: Mohammad's personality in person ("Saeed" means happy). Dark hair, short beard,
// a warm smile, teal scarf and a cozy camel jacket. Idle: blink, a happy hop, a small wave.
const SAEED_A = grid(`
................
.....oooooo.....
...ooiiihhhoo...
..oiihhhhhhhHo..
..oihhhhhhhhHo..
..ohhhhhhhhhHo..
..ohhhsshsshHo..
..ohssessessHo..
..ohssessessHo..
..ohsrmwwmrsHo..
..oHhhsmmshhHo..
...oHhhhhhhHo...
...oTTttttuuo...
..oJJjjqqtukko..
..oJJjjqqtukko..
..oJjjjqqujkko..
..osjjjqqjjkSo..
..osjjjqqjjkSo..
...okkkkkkkko...
...oppppppPPo...
....oppooPPo....
....oppooPPo....
...offfoofffo...
....ooo..ooo....
`);
const SAEED_HAPPY = rows(SAEED_A, 7, `
..ohseesseesHo..
..ohssssssssHo..
`);
const SAEED_WAVE1 = rows(SAEED_A, 10, `
..oHhhsmmshhHoo.
...oHhhhhhhHosso
...oTTttttuuoSSo
..oJJjjqqtukkjo.
..oJJjjqqtukkjo.
..oJjjjqqujkkko.
..osjjjqqjjkko..
..osjjjqqjjkko..
`);
const SAEED_WAVE2 = rows(SAEED_A, 9, `
..ohsrmwwmrsHoo.
..oHhhsmmshhHoso
...oHhhhhhhHoSSo
...oTTttttuuojo.
..oJJjjqqtukkjo.
..oJJjjqqtukkjo.
..oJjjjqqujkkko.
..osjjjqqjjkko..
..osjjjqqjjkko..
`);

const SAEED: CharacterArt = {
  w: 16,
  h: 24,
  palette: {
    o: OUTLINE, e: EYE, ...TEAL,
    s: P.skin2, S: '#a66d4b', r: '#d97a6c', m: '#8a3a34', w: '#f6efe4',
    h: '#3b2c25', i: '#5e473a', H: '#241a16',
    J: '#d9a066', j: '#b97c4a', k: '#8c5a35', q: '#efe4cf',
    p: '#3a4766', P: '#2b3550', f: '#4f3626',
  },
  frames: {
    a: SAEED_A,
    b: blink(SAEED_A),
    c: hop(SAEED_HAPPY),
    d: SAEED_WAVE1,
    e: SAEED_WAVE2,
  },
  idle: loop('aaaaaabaaaacacaaaabaadededaa', 220),
};

// Mike reads "The Monthly Dalil" and knows what Mohammad did last month: grey hair, glasses,
// a berry cardigan. Idle: lowers the paper to peek over it, blinks, goes back to reading.
const MIKE_A = grid(`
................
.....oooooo.....
...ooiiigggoo...
..oiigggggggGo..
..oiggggggggGo..
..ogggggggggGo..
.oooooooooooooo.
.oqqqqqqQqqqqqo.
.oqMMMqMQMMqMqo.
.oqqqqqqQqqqqqo.
.oqllqllQlllqlo.
osqlllqlQlqllqso
oSqllqllQllqlqSo
.oqqqqqqQqqqqqo.
.oqlllqlQllqlqo.
.oqqqqqqQqqqqqo.
.oooooooooooooo.
...oCccccccdo...
...oddddddddo...
...oppppppPPo...
....oppooPPo....
....oppooPPo....
...offfoofffo...
....ooo..ooo....
`);
const MIKE_PEEK = rows(MIKE_A, 6, `
..ogssssssssGo..
..ogkLekkeLkGo..
..ogkLesseLkGo..
.oooooooooooooo.
.oqqqqqqQqqqqqo.
.oqMMMqMQMMqMqo.
osqqqqqqQqqqqqso
oSqllqllQlllqlSo
.oqlllqlQlqllqo.
.oqqqqqqQqqqqqo.
.oqllqllQllqlqo.
.oqqqqqqQqqqqqo.
.oooooooooooooo.
`);

const MIKE: CharacterArt = {
  w: 16,
  h: 24,
  palette: {
    o: OUTLINE, e: EYE,
    s: P.skin0, S: '#d9a885',
    g: '#a7a7a9', i: '#d2d2d4', G: '#77777b',
    k: '#3a2a2a', L: '#cfe9f5',
    q: '#efe6cf', Q: '#cdbf9c', l: '#9a958a', M: '#4a4540',
    C: '#bb5a74', c: '#9b4058', d: '#73304a',
    p: '#55504a', P: '#423e39', f: '#3b2a20',
  },
  frames: {
    a: MIKE_A,
    b: MIKE_PEEK,
    c: blink(MIKE_PEEK, 'L'),
  },
  idle: loop('aaaaaaaabbbcbbbaaa', 260),
};

// Claude, the builder: a light hard hat, terracotta overalls over a cream shirt and a rolled
// blue blueprint under the arm. Idle: blinks, taps the blueprint.
const CLAUDE_A = grid(`
.....oooooo.....
...ooAAaaaaoo...
..oAAaaAaaaaZo..
..oAaaaAaaaaZo..
..oaaaaAaaaaZo..
.oAAaaaaaaaaZZo.
.oohSSSSSSSShoo.
..ohssessessho..
..ohssessessho..
..ohsrssssrsho..
...osssmmssso...
ooo.oooooooo....
Bbboqcqqqqcqo...
LbbqqOccccdQQo..
onnqbbOcddcQQo..
.ooqnbbbccdQQo..
..osonnbbbBdSo..
..osOconnnBLSo..
...oOccoooooo...
...oOccccccdo...
....occooddo....
....occooddo....
...offfoofffo...
....ooo..ooo....
`);
const CLAUDE_TAP = rows(CLAUDE_A, 16, `
..osonnbbbBsdo..
..osOconnnBSdo..
`);

// Sentry Watch, the calm night watchman: long coat, peaked cap, a warm lantern.
// Idle: the lantern sways; a slow blink.
const SENTRY_A = grid(`
................
....oooooooo....
...oNNNnnnnmo...
..oNNnnnnnnnmo..
..oNnnnYYnnnmo..
..ommmmmmmmmmo..
.oovvvvvvvvvvoo.
..ohssessessho..
..ohssessessho..
..ohssggggssho..
...ossGssGsso...
....oooooooo....
...oNNnnnnmmo...
..oNNnnnnnnmmo..
..oNNnYnnYnmmo..
..oNnnnnnnnmmSo.
..osnnYnnYnmmLo.
..osnnnnnnnoLLLo
..oNnnnnnnnowWwo
..oNnnnnnnnoWWwo
..ommmmmmmmowwwo
....offooffoLLLo
...offfoofffooo.
....ooo..ooo....
`);
const SENTRY_SWAY = rows(SENTRY_A, 17, `
..osnnnnnnoLLLo.
..oNnnnnnnowWwo.
..oNnnnnnnoWWwo.
..ommmmmmmowwwo.
....offoofoLLLo.
...offfooffooo..
`);

// Idea Brief, the curious librarian: long hair, gold-rimmed glasses, a lilac cardigan and an
// open book with a teal bookmark. Idle: blinks, turns a page.
const IDEA_A = grid(`
................
.....oooooo.....
...ooiiihhhoo...
..oiihhhhhhhHo..
.oihhhhhhhhhhHo.
.ohhhhhhhhhhhHo.
.ohhhssssshhhHo.
.ohhkLekkeLkhHo.
.ohhkLesseLkhHo.
.ohhsrssssrshHo.
.ohhSssmmssShHo.
.ohhoooooooohHo.
.ohhCcqqqqcdhHo.
.ohhCccqqccdhHo.
.ohCBwwwWwwBdHo.
..osBwllWllBSo..
..osBwwwWwwBSo..
..oCBBBBBBBBdo..
..oCccccctccdo..
...oxxxxxuxXo...
..oxxxxxxxxXXo..
..oooppooppooo..
...offfoofffo...
....ooo..ooo....
`);
const IDEA_PAGE1 = rows(IDEA_A, 12, `
.ohhCcqqwqcdhHo.
.ohhCccqwWcdhHo.
.ohCBwwwWlwBdHo.
..osBwllWlwBSo..
`);
const IDEA_PAGE2 = rows(IDEA_A, 12, `
.ohhCcqwqqcdhHo.
.ohhCcwWqccdhHo.
.ohCBwlwWwwBdHo.
..osBwlwWllBSo..
`);

// Exposure Check, the quiet locksmith: short curls, a leather apron and a ring of keys with
// one big brass key. Idle: the keys jingle.
const LOCK_A = grid(`
................
.....oooooo.....
...oohihihhoo...
..ohihihihihHo..
..oihihihihhHo..
..ohhhhhhhhhHo..
..ohssssssssHo..
..ohssessessHo..
..ohssessessHo..
..ossrssssrsSo..
...osssmmssSo...
....oooooooo....
...oqqAaaaQQo...
..oqqAaaaaazQo..
..oKKKoaaaazQo..
..oKoKkkkkkkSo..
..oKKKyAayAySo..
...oAaaaaaazo...
...oAaagggazo...
...oAaagogazo...
....oppgkPPo....
....oppoyPPo....
...offfoofffo...
....ooo..ooo....
`);
const LOCK_JINGLE1 = rows(LOCK_A, 14, `
..oWKKoaaaazQo..
..oKoKkkkkkkSo..
..oKKKyAayAySo..
...oAaaaaaazo...
...oAaagggazo...
...oAaagogazo...
....oppgokPo....
....oppooyPo....
`);
const LOCK_JINGLE2 = rows(LOCK_A, 14, `
..oKKKoaaaazQo..
..oKoKkkWkkkSo..
..oKKKyAayAySo..
...oAaaaaaazo...
...oAaagggazo...
...oAaagogazo...
....opkgoPPo....
....opyooPPo....
`);

// Memory Tidy, the tidy archivist: a neat bun, a rose blouse and a clipboard.
// Idle: blinks, ticks an item on the clipboard.
const TIDY_A = grid(`
......oooo......
.....oiihHo.....
...oooihhHooo...
..oiihhhhhhhHo..
..oihhhhhhhhHo..
..ohhhhhhhhhHo..
..ohhhsssshhHo..
..ohssessessHo..
..ohssessessHo..
..ohsrssssrsHo..
...osssmmssso...
....oooooooo....
...ocwwccwwco...
..ooogGoocccdo..
..oBWWWWBcccdo..
..oBWllWBcccdo..
..oBWWWWBcccSo..
..oBWllWBcccSo..
..osbbbbbxxXno..
...oxxxxxxxXNo..
...oxxxxxxxXo...
....oppooppo....
...offfoofffo...
....ooo..ooo....
`);
const TIDY_REACH = rows(TIDY_A, 15, `
..oBWllWBcccdo..
..oBWWWWnSccdo..
..oBWllNsccddo..
..osbbbbbxxXo...
...oxxxxxxxXo...
`);
const TIDY_TICK = rows(TIDY_A, 14, `
..oBWWWTBcccdo..
..oBTWTWBcccdo..
..oBWTWWnSccdo..
..oBWllNsccddo..
..osbbbbbxxXo...
...oxxxxxxxXo...
`);

// Portfolio Keeper, the careful gardener: straw hat, green apron and a teal watering can.
// Idle: tilts the can and a droplet falls.
const KEEPER_A = grid(`
................
.....oooooo.....
....oYYyyyyo....
...oYyyyyyyZo...
...oGGGGGGGgo...
oYYyyyyyyyyyyZZo
.oooSSSSSSSSooo.
..ohssessessho..
..ohssessessho..
..ohsrssssrsho..
...osssmmssso...
....oooooooo....
...oqAaaaazqo...
..oqqAaaaazQQo..
..oqqAazzazQQo..
..oqAaouuoazQo..
..osooooooooSoTo
..oSoTTtttuuoTo.
...oTtttttuuuo..
...otttttuuuo...
....ooooooooo...
....oppooPPo....
...offfoofffo...
....ooo..ooo....
`);
const KEEPER_TILT = rows(KEEPER_A, 16, `
..osooooooooSo..
..oSoTTtttuuoo..
...oTtttttuuuTo.
...otttttuuuooTo
....ooooooooo.o.
`);
const KEEPER_DROP = rows(KEEPER_TILT, 21, `
....oppooPPo..d.
`);
const KEEPER_DROP2 = rows(KEEPER_TILT, 23, `
....ooo..ooo..d.
`);

// The Scribe: a red beret, a quill and a scroll. Idle: writes.
const SCRIBE_A = grid(`
........o.......
....ooooVoooo...
..ooVVvvvvvvvoo.
.oVVvvvvvvvvvwwo
.owwwwwwwwwwwwo.
..ohhhhhhhhhhHo.
..ohhssssssshHo.
..ohssessessHo..
..ohssessessHo..
..ohsrssssrsHo..
...osssmmssso...
....oooooooo..oW
...oCcqqqqcdooWW
..oCCcqqqqcddoWg
..oCCccccccddWgo
..osQqqqqqqQSgo.
..osQqllqlkSSo..
..oCQqqqqqqQddo.
..oCcooooooocdo.
...oCccccccdo...
....oppooppo....
....oppooppo....
...offfoofffo...
....ooo..ooo....
`);
const SCRIBE_WRITE1 = rows(SCRIBE_A, 11, `
....oooooooo.oW.
...oCcqqqqcdoWWo
..oCCcqqqqcddWgo
..oCCcccccddWgo.
..osQqqqqqqSgo..
..osQqllqkSSdo..
`);
const SCRIBE_WRITE2 = rows(SCRIBE_A, 11, `
....oooooooooW..
...oCcqqqqcdWWo.
..oCCcqqqqcdWgo.
..oCCccccccWgo..
..osQqqqqqSgdo..
..osQqllkSSddo..
`);

// The Courier: a cap, a mustard jacket and a satchel full of envelopes.
// Idle: hitches the satchel up, checks a note.
const COURIER_A = grid(`
................
.....oooooo.....
...ooCCccccoo...
..oCCccccccKKo..
..oCcccWccccKo..
.oKKKKKKKKKKKKo.
..ohhsssssshho..
..ohssessessho..
..ohssessessho..
..ohsrssssrsho..
...osssmmssso...
....oooooooo....
...oJnjjjjjjo...
..oJJjnjjjjkko..
..oJJjjnjjjkko..
..oJjjjjnjjkko..
..osjjjjjnwWwo..
..osjjjjjoBbbno.
...okkkkkoBbbno.
...oppppooonnno.
....oppooppo....
....oppooppo....
...offfoofffo...
....ooo..ooo....
`);
const COURIER_HITCH = rows(COURIER_A, 15, `
..oJjjjjnjwWwo..
..osjjjjjoBbbno.
..osjjjjjoBbbno.
...okkkkkooooo..
...oppppppppo...
`);
const COURIER_NOTE = rows(COURIER_A, 11, `
..WWoooooooo....
..WlWjjjjjjo....
..WlWjnjjjjkko..
..oSojjnjjjkko..
..oJjjjjnjjkko..
..oJjjjjjnwWwo..
`);

// Old Timer, a retired helper: flat cap, bushy white brows and moustache, a camel cardigan.
// He sits on a low stool beside the tawla board on the Retired Bench.
// Idle: blinks, shakes the dice, reaches over to the board.
const OLD_A = grid(`
................
................
................
....oooooooo....
...oxccccccCo...
..oCCCCCCCCCCo..
...owsssssswo...
...owWWssWWwo...
...ossessesso...
...orsessesro...
...osssSSssso...
...oswwwwwwso...
....owsSSswo....
..oovvqqqqvvoo..
..ovvvqqqqvvvo..
..ovVvvqqvvVvo..
..ovVvvvvvvVvo..
..osvppppppvso..
.bbSppppppppSbb.
.bboPPPPPPPPobb.
.B..oppooppo..B.
.B..oppooppo..B.
.B.offfoofffo.B.
.B..oooooooo..B.
`);
const OLD_SHAKE1 = rows(OLD_A, 14, `
..ovddqqqqvvvo..
..osssvqqvvVvo..
..ovSvvvvvvVvo..
..oovppppppvso..
.bboppppppppSbb.
`);
const OLD_SHAKE2 = rows(OLD_A, 13, `
..ooddqqqqvvoo..
..osssqqqqvvvo..
..ovSvvqqvvVvo..
..ovvvvvvvvVvo..
..oovppppppvso..
.bboppppppppSbb.
`);
const OLD_REACH = rows(OLD_A, 12, `
ooo.owsSSswo....
sssovvqqqqvvoo..
Sssvvvqqqqvvvo..
oooovVvqqvvVvo..
..ovvvvvvvvVvo..
..oovppppppvso..
.bboppppppppSbb.
`);

const CLAUDE: CharacterArt = {
  w: 16,
  h: 24,
  palette: {
    o: OUTLINE, e: EYE,
    A: '#fbf3e2', a: '#eadcc0', Z: '#c4b494', h: '#4a3426',
    s: P.skin1, S: '#c48a6a', r: '#e88a7c', m: '#9a4a3e',
    q: '#efe6d6', Q: '#cfc2a9', O: '#ea8c6a', c: '#d0704f', d: '#a3523a',
    B: '#a9c8f0', b: '#4a7fc8', n: '#2f5a98', L: '#e8f2ff', f: '#4a3426',
  },
  frames: { a: CLAUDE_A, b: blink(CLAUDE_A), c: CLAUDE_TAP },
  idle: loop('aaaaabaaaacacaccaaaba', 220),
};

const SENTRY: CharacterArt = {
  w: 16,
  h: 24,
  palette: {
    o: OUTLINE, e: EYE,
    N: '#5a6ca0', n: '#3e4c7c', m: '#2c375c', Y: '#e8b84a', v: '#1c2238',
    s: P.skin3, S: '#70462d', h: '#8a8680', g: '#cfcac2', G: '#9a958d',
    L: '#6a625a', W: '#fff2c8', w: '#ffc864', f: '#2a2320',
  },
  frames: { a: SENTRY_A, b: SENTRY_SWAY, c: blink(SENTRY_A) },
  idle: loop('aabbaabbacbb', 380),
};

const IDEA: CharacterArt = {
  w: 16,
  h: 24,
  palette: {
    o: OUTLINE, e: EYE,
    h: '#4a2f25', i: '#6e4636', H: '#2f1d17',
    s: P.skin4, S: '#54311f', r: '#8a4a3a', m: '#3d2018', k: '#e0b85e', L: '#bfe3ee',
    C: '#b8a0e0', c: '#9a7fc4', d: '#73609a', q: '#efe6d6',
    B: '#8a3b2e', w: '#f3ead6', W: '#d6c8a8', l: '#9a958a', t: P.lampTeal, u: '#1a9c8c',
    x: '#34505e', X: '#263c48', p: '#2a2a33', f: '#3b2a20',
  },
  frames: { a: IDEA_A, b: blink(IDEA_A, 'L'), c: IDEA_PAGE1, d: IDEA_PAGE2 },
  idle: loop('aaaabaaaacdddaabaa', 260),
};

const LOCK: CharacterArt = {
  w: 16,
  h: 24,
  palette: {
    o: OUTLINE, e: EYE,
    h: '#2e2422', i: '#4e3e38', H: '#1f1816',
    s: P.skin4, S: '#54311f', r: '#7d4434', m: '#3d2018',
    q: '#5f7f86', Q: '#476168', A: '#b07a50', a: '#8a5a36', z: '#6b4328',
    g: '#a4a7af', G: '#6f7685', K: '#f8dc8a', k: '#e0b050', y: '#a87a2a', W: '#ffffff',
    p: '#3b3a40', P: '#2c2b31', f: '#2a2320',
  },
  frames: { a: LOCK_A, b: blink(LOCK_A), c: LOCK_JINGLE1, d: LOCK_JINGLE2 },
  idle: loop('aaaabaacdcaaaaabaa', 240),
};

const TIDY: CharacterArt = {
  w: 16,
  h: 24,
  palette: {
    o: OUTLINE, e: EYE,
    h: '#8a4a2e', i: '#b0643e', H: '#5e3220',
    s: P.skin0, S: '#d9a885', r: '#ef9a90', m: '#b4605a',
    C: '#eba9b8', c: '#d48a9c', d: '#a8687a', w: '#f3eee6',
    g: '#c9ccd3', G: '#8a8f99', B: '#8a6d52', b: '#6b5440', W: '#f3eee6', l: '#a4a7af', T: P.live,
    n: '#f5d67a', N: '#3a2f2a', x: '#3a3552', X: '#2c2840', p: '#2a2833', f: '#3b2a20',
  },
  frames: { a: TIDY_A, b: blink(TIDY_A), c: TIDY_REACH, d: TIDY_TICK },
  idle: loop('aaaabaaaccdddaaaba', 260),
};

const KEEPER: CharacterArt = {
  w: 16,
  h: 24,
  palette: {
    o: OUTLINE, e: EYE,
    Y: '#f0d48a', y: '#d4b25e', Z: '#a8873e', G: '#3f9a5c', g: '#2e7746', h: '#2a1f1a',
    s: P.skin3, S: '#70462d', r: '#a85a48', m: '#4a2418',
    q: '#e9dcc0', Q: '#c8b998', A: '#5cc07c', a: '#3f9a5c', z: '#2e7746',
    ...TEAL, d: P.foam, p: '#5a4636', P: '#43342a', f: '#3b2a20',
  },
  frames: { a: KEEPER_A, b: blink(KEEPER_A), c: KEEPER_TILT, d: KEEPER_DROP, e: KEEPER_DROP2 },
  idle: loop('aaaabaacdecaaaabaa', 260),
};

const SCRIBE: CharacterArt = {
  w: 16,
  h: 24,
  palette: {
    o: OUTLINE, e: EYE,
    V: '#e0605a', v: '#b8443e', w: '#8a2f2c', h: '#2e2628', H: '#201a1c',
    s: P.skin1, S: '#c48a6a', r: '#e88a7c', m: '#9a4a3e',
    C: '#6670c0', c: '#4c56a0', d: '#363e7a',
    q: '#f1e6c8', Q: '#d2c39e', l: '#5a5048', W: '#f4f1ea', g: '#c9c4bb', k: '#2a2224',
    p: '#2e2a33', f: '#3b2a20',
  },
  frames: { a: SCRIBE_A, b: blink(SCRIBE_A), c: SCRIBE_WRITE1, d: SCRIBE_WRITE2 },
  idle: loop('aaabaacdcdcdaaabaa', 240),
};

const COURIER: CharacterArt = {
  w: 16,
  h: 24,
  palette: {
    o: OUTLINE, e: EYE,
    C: '#4a8db5', c: '#2f6f96', K: '#1f4a66', h: '#2a1f1a',
    s: P.skin2, S: '#a66d4b', r: '#d97a6c', m: '#8a3a34',
    J: '#f2c65e', j: '#d6a23e', k: '#a87a28',
    n: '#5a3a24', B: '#a8784e', b: '#8a5e3a', W: '#f4f1ea', w: '#d8d2c4', l: '#a4a7af',
    p: '#2f3850', f: '#3b2a20',
  },
  frames: { a: COURIER_A, b: blink(COURIER_A), c: COURIER_HITCH, d: COURIER_NOTE },
  idle: loop('aaaabaacaaadddaaba', 260),
};

const OLD_TIMER: CharacterArt = {
  w: 16,
  h: 24,
  palette: {
    o: OUTLINE, e: EYE,
    s: P.skin2, S: '#a66d4b', r: '#d97a6c',
    w: P.white, W: '#c9c4bb', x: '#8a8f99', c: '#6b707a', C: '#4b4f58',
    v: '#8c6a4a', V: '#6b4f36', q: '#ece3cf', d: '#f4f1ea',
    p: '#4b4d57', P: '#383a42', f: '#3b2a20', b: P.wood4, B: P.wood2,
  },
  frames: { a: OLD_A, b: blink(OLD_A), c: OLD_SHAKE1, d: OLD_SHAKE2, e: OLD_REACH },
  idle: loop('aaaaaabaaaacdcdcdeeeaaaabaaa', 230),
};

export const CHARACTERS: Record<string, CharacterArt> = {
  saeed: SAEED,
  mike: MIKE,
  claude: CLAUDE,
  'sentry-watch': SENTRY,
  'idea-brief': IDEA,
  'exposure-check': LOCK,
  'memory-tidy': TIDY,
  'portfolio-keeper': KEEPER,
  scribe: SCRIBE,
  courier: COURIER,
  'old-timer': OLD_TIMER,
};
