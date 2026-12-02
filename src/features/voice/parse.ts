/**
 * Turns a spoken Hindi / Hinglish ledger sentence into a draft entry.
 *   "Ramesh se 38 kilo gatta 9 rupaye"      → buy from Ramesh, gatta, 38 kg @ ₹9
 *   "रमेश से साढ़े अड़तीस किलो गत्ता नौ रुपये" → same
 *   "Verma ko do quintal akhbaar 16 rupaye kilo udhaar" → sell to Verma, 200 kg @ ₹16, credit
 * The result is ALWAYS a draft shown on a confirmation card; nothing is saved from here.
 * i18n-review: vocabulary lists below need review by native speakers from several regions.
 */
import type { Deduction, Direction, PaymentMode } from '@/features/ledger/types';

export interface VoiceDraft {
  transcript: string;
  direction: Direction | null;
  counterpartyName: string | null;
  gradeCode: string | null;
  weightTenths: number | null;
  ratePaise: number | null;
  paymentMode: PaymentMode | null;
  deductions: Deduction[];
  /** Fields the user must still fill in before saving. */
  missing: ('direction' | 'counterparty' | 'grade' | 'weight' | 'rate')[];
}

// ── Numbers ─────────────────────────────────────────────────────────────────
const DEVANAGARI_DIGITS = '०१२३४५६७८९';

/** Hindi number words 0–100 (romanised and Devanagari, common spellings). */
const ONES: Record<number, string[]> = {
  0: ['shunya', 'zero', 'शून्य'],
  1: ['ek', 'एक'], 2: ['do', 'दो'], 3: ['teen', 'tin', 'तीन'], 4: ['char', 'chaar', 'चार'], 5: ['paanch', 'panch', 'पांच', 'पाँच'],
  6: ['chhe', 'che', 'chah', 'छह', 'छः', 'छे'], 7: ['saat', 'सात'], 8: ['aath', 'आठ'], 9: ['nau', 'नौ'], 10: ['das', 'दस'],
  11: ['gyarah', 'gyara', 'ग्यारह'], 12: ['barah', 'bara', 'बारह'], 13: ['terah', 'tera', 'तेरह'], 14: ['chaudah', 'chauda', 'चौदह'],
  15: ['pandrah', 'pandra', 'पंद्रह', 'पन्द्रह'], 16: ['solah', 'sola', 'सोलह'], 17: ['satrah', 'satra', 'सत्रह'], 18: ['atharah', 'athara', 'अठारह'],
  19: ['unnis', 'उन्नीस'], 20: ['bees', 'bis', 'बीस'], 21: ['ikkis', 'इक्कीस'], 22: ['bais', 'बाईस'], 23: ['teis', 'तेईस'], 24: ['chaubis', 'चौबीस'],
  25: ['pachchis', 'pachis', 'पच्चीस'], 26: ['chhabbis', 'छब्बीस'], 27: ['sattais', 'सत्ताईस'], 28: ['athais', 'अट्ठाईस'], 29: ['untis', 'उनतीस'],
  30: ['tees', 'tis', 'तीस'], 31: ['ikattis', 'इकतीस'], 32: ['battis', 'बत्तीस'], 33: ['taintis', 'तैंतीस'], 34: ['chauntis', 'चौंतीस'],
  35: ['paintis', 'पैंतीस'], 36: ['chhattis', 'छत्तीस'], 37: ['saintis', 'सैंतीस'], 38: ['adtis', 'artis', 'adatis', 'अड़तीस', 'अडतीस'],
  39: ['untalis', 'उनतालीस'], 40: ['chalis', 'chaalis', 'चालीस'], 45: ['paintalis', 'पैंतालीस'], 50: ['pachas', 'pachaas', 'पचास'],
  60: ['saath', 'sath', 'साठ'], 70: ['sattar', 'सत्तर'], 75: ['pachattar', 'पचहत्तर'], 80: ['assi', 'अस्सी'], 90: ['nabbe', 'नब्बे'],
  100: ['sau', 'सौ'],
};
const WORD_VALUE = new Map<string, number>();
for (const [n, words] of Object.entries(ONES)) for (const w of words) WORD_VALUE.set(w, Number(n));

/** "saadhe 38" = 38.5, "sava 2" = 2.25, "paune 3" = 2.75; "dedh" = 1.5, "dhai" = 2.5. */
const FRACTION_PREFIX: Record<string, (n: number) => number> = {
  saadhe: (n) => n + 0.5, sadhe: (n) => n + 0.5, साढ़े: (n) => n + 0.5, साढे: (n) => n + 0.5,
  sava: (n) => n + 0.25, sawa: (n) => n + 0.25, सवा: (n) => n + 0.25,
  paune: (n) => n - 0.25, पौने: (n) => n - 0.25,
};
const FRACTION_WORD: Record<string, number> = { dedh: 1.5, डेढ़: 1.5, डेढ: 1.5, dhai: 2.5, dhaai: 2.5, ढाई: 2.5, aadha: 0.5, आधा: 0.5 };

// ── Vocabulary ──────────────────────────────────────────────────────────────
const KG = ['kilo', 'kg', 'kgs', 'kilogram', 'किलो', 'किग्रा', 'केजी'];
const QUINTAL = ['quintal', 'kuintal', 'क्विंटल', 'कुंटल'];
const TONNE = ['ton', 'tonne', 'tan', 'टन'];
const RUPEE = ['rupaye', 'rupay', 'rupees', 'rupee', 'rs', 'rupiya', 'रुपये', 'रुपए', 'रुपया', 'रूपये', '₹'];
const PER_KG_HINT = ['kilo', 'किलो', 'bhav', 'भाव', 'rate', 'ret', 'रेट'];
const FROM = ['se', 'से', 'from'];
const TO = ['ko', 'को', 'to'];
const BUY_VERBS = ['kharida', 'kharidi', 'liya', 'li', 'khareed', 'खरीदा', 'खरीदी', 'लिया', 'ली', 'खरीद'];
const SELL_VERBS = ['becha', 'bechi', 'diya', 'di', 'bikri', 'बेचा', 'बेची', 'दिया', 'दी', 'बिक्री'];
const DEDUCT = ['kaat', 'kaato', 'katauti', 'kam', 'काट', 'कटौती', 'कम'];
const PAYMENT: Record<string, PaymentMode> = {
  udhaar: 'credit', udhar: 'credit', उधार: 'credit', baaki: 'credit', बाकी: 'credit', credit: 'credit',
  upi: 'upi', online: 'upi', phonepe: 'upi', gpay: 'upi', paytm: 'upi', यूपीआई: 'upi', ऑनलाइन: 'upi',
  nakad: 'cash', naqad: 'cash', cash: 'cash', नकद: 'cash', नक़द: 'cash', कैश: 'cash',
};

/** Spoken material names → catalogue grade codes. Generic "plastic" is left for the user to choose. */
const MATERIALS: [string[], string][] = [
  [['gatta', 'gatte', 'carton', 'cardboard', 'गत्ता', 'गत्ते', 'कार्टन'], 'gatta'],
  [['akhbaar', 'akhbar', 'newspaper', 'paper', 'अख़बार', 'अखबार', 'पेपर'], 'akhbaar'],
  [['raddi', 'kagaz', 'kaagaz', 'kagad', 'रद्दी', 'कागज़', 'कागज', 'कॉपी', 'copy', 'kitab', 'किताब'], 'mixed_paper'],
  [['pet', 'bottle', 'botal', 'बोतल', 'पेट'], 'pet_clear'],
  [['hdpe', 'drum', 'dabba', 'डिब्बा', 'ड्रम'], 'hdpe_mixed'],
  [['pp', 'bori', 'बोरी', 'katta', 'कट्टा'], 'pp_mixed'],
  [['loha', 'iron', 'lohe', 'लोहा', 'लोहे'], 'iron'],
  [['aluminium', 'aluminum', 'alu', 'एल्युमिनियम', 'एल्यूमीनियम', 'अल्मुनियम'], 'aluminium'],
  [['tamba', 'taamba', 'copper', 'तांबा', 'ताँबा'], 'copper'],
  [['peetal', 'pital', 'brass', 'पीतल'], 'brass'],
  [['kaanch', 'kanch', 'sheesha', 'glass', 'कांच', 'काँच', 'शीशा'], 'glass_mixed'],
];
const MATERIAL_WORD = new Map<string, string>();
for (const [words, code] of MATERIALS) for (const w of words) MATERIAL_WORD.set(w, code);

// Words that are never a name.
const STOP = new Set([
  ...KG, ...QUINTAL, ...TONNE, ...RUPEE, ...FROM, ...TO, ...BUY_VERBS, ...SELL_VERBS, ...DEDUCT, ...PER_KG_HINT,
  ...Object.keys(PAYMENT), ...MATERIAL_WORD.keys(), ...WORD_VALUE.keys(), ...Object.keys(FRACTION_PREFIX), ...Object.keys(FRACTION_WORD),
  'ji', 'जी', 'aur', 'और', 'ka', 'ki', 'ke', 'का', 'की', 'के', 'per', 'प्रति', 'mein', 'में', 'wala', 'वाला', 'bhai', 'भाई', 'plastic', 'प्लास्टिक',
]);

// ── Tokeniser ───────────────────────────────────────────────────────────────
type Tok = { raw: string; norm: string; num: number | null };

function normalise(text: string): string {
  return text
    .replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)))
    .replace(/₹\s*/g, ' ₹ ')
    .replace(/(\d)\s*(kg|kgs|kilo)\b/gi, '$1 $2')
    .replace(/(\d)(किलो|रुपये|रुपए)/g, '$1 $2')
    .replace(/[,।!?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenise(text: string): Tok[] {
  return normalise(text)
    .split(' ')
    .filter(Boolean)
    .map((raw) => {
      const norm = raw.toLowerCase().replace(/[.:;]+$/, '');
      const numeric = /^\d+(\.\d+)?$/.test(norm) ? Number(norm) : null;
      return { raw, norm, num: numeric ?? WORD_VALUE.get(norm) ?? FRACTION_WORD[norm] ?? null };
    });
}

/** Merges "saadhe 38", "do sau", "3 sau" into single numeric tokens. */
function foldNumbers(toks: Tok[]): Tok[] {
  const out: Tok[] = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!;
    const next = toks[i + 1];
    const prefix = FRACTION_PREFIX[t.norm];
    if (prefix && next?.num != null) {
      out.push({ raw: `${t.raw} ${next.raw}`, norm: next.norm, num: prefix(next.num) });
      i++;
      continue;
    }
    if (t.num != null && next && (next.norm === 'sau' || next.norm === 'सौ') && t.num < 100) {
      out.push({ raw: `${t.raw} ${next.raw}`, norm: 'n', num: t.num * 100 });
      i++;
      continue;
    }
    out.push(t);
  }
  return out;
}

const isIn = (list: readonly string[], w: string | undefined) => !!w && list.includes(w);

export function parseVoiceEntry(transcript: string): VoiceDraft {
  const toks = foldNumbers(tokenise(transcript));
  let direction: Direction | null = null;
  let name: string | null = null;
  let grade: string | null = null;
  let weight: number | null = null;
  let rate: number | null = null;
  let payment: PaymentMode | null = null;
  const deductions: Deduction[] = [];
  const used = new Set<number>();

  // Pass 1: units attached to numbers.
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!;
    if (t.num == null || used.has(i)) continue;
    const next = toks[i + 1]?.norm;
    const after = toks[i + 2]?.norm;
    const isDeduction = isIn(DEDUCT, after) || isIn(DEDUCT, toks[i - 1]?.norm);
    if (isIn(KG, next) || isIn(QUINTAL, next) || isIn(TONNE, next)) {
      const kg = t.num * (isIn(QUINTAL, next) ? 100 : isIn(TONNE, next) ? 1000 : 1);
      // "9 rupaye kilo" means rate, handled below; a number right before kilo is weight.
      if (isDeduction) deductions.push({ kind: 'weight', reason: 'moisture', value: Math.round(kg * 10) });
      else if (weight == null) weight = kg;
      used.add(i).add(i + 1);
      if (isDeduction && isIn(DEDUCT, after)) used.add(i + 2);
    } else if (isIn(RUPEE, next) || t.raw.startsWith('₹') || isIn(RUPEE, toks[i - 1]?.norm)) {
      if (isDeduction) deductions.push({ kind: 'amount', reason: 'other', value: Math.round(t.num * 100) });
      else if (rate == null) rate = t.num;
      used.add(i);
      if (isIn(RUPEE, next)) used.add(i + 1);
      if (isIn(RUPEE, toks[i - 1]?.norm)) used.add(i - 1);
    }
  }
  // Pass 2: bare numbers. With "bhav/rate" nearby → rate; otherwise first is weight, second is rate.
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!;
    if (t.num == null || used.has(i)) continue;
    const nearRate = isIn(PER_KG_HINT, toks[i - 1]?.norm) && ['bhav', 'भाव', 'rate', 'ret', 'रेट'].includes(toks[i - 1]!.norm);
    if (nearRate && rate == null) rate = t.num;
    else if (weight == null) weight = t.num;
    else if (rate == null) rate = t.num;
    used.add(i);
  }

  // Direction and counterparty: "<Name> se" = bought from; "<Name> ko" = sold to.
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!;
    const isFrom = isIn(FROM, t.norm);
    const isTo = isIn(TO, t.norm);
    if (!isFrom && !isTo) continue;
    const nameToks: string[] = [];
    for (let j = i - 1; j >= 0 && nameToks.length < 3; j--) {
      const w = toks[j]!;
      if (w.num != null || STOP.has(w.norm) || used.has(j)) break;
      nameToks.unshift(w.raw);
    }
    if (nameToks.length) {
      name = nameToks.map(titleCase).join(' ');
      direction = isFrom ? 'buy' : 'sell';
      break;
    }
  }
  if (!direction) {
    if (toks.some((t) => isIn(BUY_VERBS, t.norm))) direction = 'buy';
    else if (toks.some((t) => isIn(SELL_VERBS, t.norm))) direction = 'sell';
  }

  for (const t of toks) {
    grade ??= MATERIAL_WORD.get(t.norm) ?? null;
    payment ??= PAYMENT[t.norm] ?? null;
  }

  const draft: VoiceDraft = {
    transcript,
    direction,
    counterpartyName: name,
    gradeCode: grade,
    weightTenths: weight != null && weight > 0 ? Math.round(weight * 10) : null,
    ratePaise: rate != null && rate >= 0 ? Math.round(rate * 100) : null,
    paymentMode: payment,
    deductions,
    missing: [],
  };
  if (!draft.direction) draft.missing.push('direction');
  if (!draft.counterpartyName) draft.missing.push('counterparty');
  if (!draft.gradeCode) draft.missing.push('grade');
  if (draft.weightTenths == null) draft.missing.push('weight');
  if (draft.ratePaise == null) draft.missing.push('rate');
  return draft;
}

function titleCase(w: string): string {
  return /^[a-z]/i.test(w) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w;
}
