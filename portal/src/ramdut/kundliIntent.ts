/**
 * Ramdut slot filling for Kundli (Hindi and English). A deterministic state machine:
 * birth details typed here must NOT be forwarded to any third-party LLM.
 */
import { isMinor } from '../validation';

export type Intent = 'kundli.create' | 'kundli.dasha' | 'panchang.today' | 'kundli.report_pdf' | 'kundli.delete_my_data';
export type Step = 'consent' | 'guardian' | 'name' | 'dob' | 'time' | 'place' | 'place_confirm' | 'confirm' | 'done' | 'delete_confirm' | 'handoff';
export type Action = 'calculate' | 'dasha' | 'pdf' | 'save' | 'delete' | 'panchang';

export interface State {
  step: Step;
  slots: { name?: string; date?: string; time?: string | null; time_accuracy?: 'exact' | 'approximate' | 'unknown';
    place_query?: string; place?: { place_id: string; label: string; lat: number; lon: number; tz: string } };
  is_minor?: boolean;
  guardian?: boolean;
  misses: number;
}

export interface Reply { state: State; text: string; buttons?: string[]; action?: Action }
export interface PlaceHit { place_id: string; name_hi: string; region: string; lat: number; lon: number; tz: string }

const CRISIS = /(आत्महत्या|मरना चाहत|जीना नहीं|suicide|kill myself|marna chahta|marna chahti|jeena nahi)/i;

export function detectIntent(msg: string): Intent | null {
  const m = msg.toLowerCase();
  if (/(delete|hata|mitao|हटा|मिटा).*(data|detail|jaankari|जानकारी)|(data|detail|jaankari|जानकारी).*(delete|hata|mitao|हटा|मिटा)|mera data/.test(m)) return 'kundli.delete_my_data';
  if (/pdf|report|रिपोर्ट/.test(m)) return 'kundli.report_pdf';
  if (/dasha|दशा/.test(m)) return 'kundli.dasha';
  if (/panchang|पंचांग|tithi|तिथि आज|rahu ?kaal|राहु ?काल/.test(m)) return 'panchang.today';
  if (/kundli|kundali|कुंडली|कुण्डली|birth ?chart|janam ?patri/.test(m)) return 'kundli.create';
  return null;
}

/** DD-MM-YYYY or DD/MM/YYYY (Indian order). Returns ISO or null. */
export function parseDate(s: string): string | null {
  const m = s.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCDate() !== d || dt.getUTCMonth() !== mo - 1 || y < 1800 || dt > new Date()) return null;
  return dt.toISOString().slice(0, 10);
}

/** 24-hour "HH:MM" or "5:00 AM". A bare 1-12 hour without AM/PM is ambiguous and returns null. */
export function parseTime(s: string): string | null {
  const m = s.trim().toLowerCase().match(/^(\d{1,2})[:.](\d{2})\s*(am|pm)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (min > 59 || h > 23 || (m[3] && (h < 1 || h > 12))) return null;
  if (m[3]) h = (h % 12) + (m[3] === 'pm' ? 12 : 0);
  else if (h >= 1 && h <= 12 && m[1].length === 1) return null;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

const fresh = (): State => ({ step: 'consent', slots: {}, misses: 0 });

export const start = (): Reply => ({
  state: fresh(),
  text: 'जय सियाराम 🙏\nमैं कुंडली बनाने के लिए अपनी जन्म तिथि, समय और स्थान SITARAM PATHSHALA TRUST को देने की सहमति देता/देती हूँ। इनका उपयोग केवल कुंडली और उसकी रिपोर्ट के लिए होगा। मैं कभी भी इन्हें हटवा सकता/सकती हूँ।\nI agree to give my birth date, time and place to SITARAM PATHSHALA TRUST to prepare my Kundli and report. They will be used for nothing else. I can have them deleted at any time.\n(/seva/kundli/privacy)',
  buttons: ['सहमत हूँ (I agree)', 'बच्चे की कुंडली (Child’s chart)', 'नहीं (No)'],
});

const DONE_BUTTONS = (minor?: boolean) => ['PDF रिपोर्ट (PDF report)', 'दशा (Dasha)', ...(minor ? [] : ['सहेजें (Save)']), 'आज का पंचांग (Panchang)', 'मेरी जानकारी हटाएँ (Delete my data)'];

function miss(state: State, text: string): Reply {
  const misses = state.misses + 1;
  if (misses >= 3) return { state: { ...state, step: 'handoff', misses }, text: 'आइए सेवा टीम से मदद लें · Please write to seva@sitarampathshala.com' };
  return { state: { ...state, misses }, text };
}

export function advance(state: State, msg: string, search: (q: string) => PlaceHit[]): Reply {
  const t = msg.trim();
  if (CRISIS.test(t)) {
    return { state: { ...fresh(), step: 'handoff' }, text: 'आप अकेले नहीं हैं। कुंडली बाद में देखेंगे। अभी किसी अपने को बुलाएँ, या Tele-MANAS 14416 पर बात करें। तत्काल खतरा हो तो 112 पर कॉल करें।\nYou are not alone. Please call someone close to you or Tele-MANAS on 14416. In immediate danger, call 112.' };
  }
  const next = (step: Step, slots: Partial<State['slots']>, text: string, buttons?: string[], extra: Partial<State> = {}): Reply =>
    ({ state: { ...state, ...extra, step, slots: { ...state.slots, ...slots }, misses: 0 }, text, buttons });
  const askName = (extra: Partial<State>) => next('name', {}, 'नाम बताइए (वैकल्पिक) · Name (optional)', ['छोड़ें (Skip)'], extra);
  const intent = detectIntent(t);

  // Available at any point.
  if (intent === 'kundli.delete_my_data' && state.step !== 'delete_confirm') {
    return next('delete_confirm', {}, 'आपकी सहेजी कुंडली और रिपोर्ट हमेशा के लिए हट जाएँगी। पक्का? · This permanently deletes your saved charts and reports. Sure?', ['हाँ, हटाएँ (Yes, delete)', 'नहीं (No)']);
  }
  if (intent === 'panchang.today') return { state, action: 'panchang', text: 'आज का पंचांग (अयोध्या) · Today’s panchang (Ayodhya)' };

  switch (state.step) {
    case 'consent':
      if (/नहीं|^no\b/i.test(t)) return { state: { ...fresh(), step: 'handoff' }, text: 'ठीक है, कोई जानकारी नहीं ली गई। · No details were taken.' };
      if (/अभिभावक|guardian|child|बच्चे/i.test(t)) {
        return next('guardian', {}, 'क्या आप बच्चे के माता-पिता या विधिक अभिभावक हैं? बच्चे की जानकारी सहेजी नहीं जाएगी। · Are you the child’s parent or legal guardian? A child’s details are never saved.', ['हाँ, मैं अभिभावक हूँ (Yes)', 'नहीं (No)'], { is_minor: true });
      }
      if (/सहमत|agree/i.test(t)) return askName({});
      return miss(state, 'कृपया "सहमत हूँ" या "नहीं" चुनें। · Please choose I agree or No.');
    case 'guardian':
      if (/हाँ|yes/i.test(t)) return askName({ guardian: true });
      return { state: { ...fresh(), step: 'handoff' }, text: 'बच्चे की कुंडली केवल माता-पिता या अभिभावक बनवा सकते हैं। · Only a parent or guardian can ask for a child’s chart.' };
    case 'name':
      return next('dob', /छोड़ें|skip/i.test(t) ? {} : { name: t.slice(0, 80) }, 'जन्म तिथि? · Date of birth (DD-MM-YYYY)');
    case 'dob': {
      const date = parseDate(t);
      if (!date) return miss(state, 'तिथि DD-MM-YYYY में लिखें, जैसे 23-05-1985 · Use DD-MM-YYYY');
      if (isMinor(date) && !state.guardian) {
        return next('guardian', { date: undefined }, 'यह आयु 18 वर्ष से कम है। क्या आप माता-पिता या अभिभावक हैं? · Under 18. Are you the parent or guardian?', ['हाँ, मैं अभिभावक हूँ (Yes)', 'नहीं (No)'], { is_minor: true });
      }
      return next('time', { date }, 'जन्म समय? जैसे 5:00 AM या 17:30 · Time of birth', ['अंदाज़न (Approximate)', 'पता नहीं (Unknown)'], { is_minor: isMinor(date) });
    }
    case 'time': {
      if (/पता नहीं|unknown/i.test(t)) return next('place', { time: null, time_accuracy: 'unknown' }, 'बिना समय के लग्न, भाव, दशा और दोष नहीं बताए जाएँगे। जन्म स्थान? · Without a time there is no lagna, houses, dasha or indicators. Place of birth?');
      if (/अंदाज़न|approx/i.test(t)) return { state: { ...state, slots: { ...state.slots, time_accuracy: 'approximate' } }, text: 'अंदाज़न समय लिखें, जैसे 5:00 AM · Type the approximate time' };
      const time = parseTime(t);
      if (!time) return miss(state, 'AM/PM के साथ लिखें, जैसे 5:00 AM · Include AM or PM');
      return next('place', { time, time_accuracy: state.slots.time_accuracy ?? 'exact' }, 'जन्म स्थान (शहर)? · Place of birth (city)');
    }
    case 'place': {
      const found = search(t);
      if (!found.length) return miss(state, 'यह स्थान सूची में नहीं है। पास का बड़ा शहर लिखें। · Not found. Try the nearest large city.');
      return next('place_confirm', { place_query: t }, 'सही स्थान चुनें · Choose the place', found.map(p => `${p.name_hi}, ${p.region}`));
    }
    case 'place_confirm': {
      const p = search(state.slots.place_query ?? '').find(x => t === `${x.name_hi}, ${x.region}`);
      if (!p) return next('place', {}, 'फिर से शहर लिखें · Type the city again');
      const s = state.slots;
      return next('confirm', { place: { place_id: p.place_id, label: t, lat: p.lat, lon: p.lon, tz: p.tz } },
        `पुष्टि करें · Confirm: ${s.date}, ${s.time ?? 'समय अज्ञात'}, ${t}`, ['कुंडली बनाएँ (Calculate)', 'बदलें (Edit)']);
    }
    case 'confirm':
      if (/बदलें|edit/i.test(t)) return next('dob', {}, 'जन्म तिथि? · Date of birth (DD-MM-YYYY)');
      if (/बनाएँ|calculate|^haan|^हाँ|^yes/i.test(t)) return { ...next('done', {}, 'आपकी कुंडली · Your chart', DONE_BUTTONS(state.is_minor)), action: 'calculate' };
      return miss(state, '"कुंडली बनाएँ" या "बदलें" चुनें। · Choose Calculate or Edit.');
    case 'done': {
      const again = (action: Action, text: string): Reply => ({ state, action, text, buttons: DONE_BUTTONS(state.is_minor) });
      if (intent === 'kundli.report_pdf') return again('pdf', 'PDF रिपोर्ट निःशुल्क है · The PDF report is free');
      if (intent === 'kundli.dasha') return again('dasha', 'विंशोत्तरी दशा · Vimshottari dasha');
      if (/सहेज|save/i.test(t)) return state.is_minor ? again('calculate', 'बच्चे की जानकारी सहेजी नहीं जाती। · A child’s details are not saved.') : again('save', 'सहेजा जा रहा है · Saving');
      if (intent === 'kundli.create') return start();
      return { state, text: 'और कुछ सेवा? · Anything else?', buttons: DONE_BUTTONS(state.is_minor) };
    }
    case 'delete_confirm':
      if (/हाँ|yes|^haan/i.test(t)) return { state: { ...fresh(), step: 'handoff' }, action: 'delete', text: 'हटा दिया गया · Deleted' };
      return { ...start(), text: 'कुछ नहीं हटाया गया। · Nothing was deleted.\n' + start().text };
    default:
      if (intent) return start();
      return { state, text: 'कुंडली के लिए "कुंडली" लिखें। · Type "kundli" to begin.' };
  }
}
