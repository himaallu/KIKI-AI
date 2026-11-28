// Onboarding by voice with simple keyword detection (works with no keys).
// Handles romanised Hinglish, Devanagari (Chrome's hi-IN output), Tamil and Kannada script.
import { PAIRS } from './languages.js';

const LATIN = /^[a-z' ]+$/;

function norm(text) {
  return String(text || '').toLowerCase().normalize('NFC');
}

function tokens(text) {
  return norm(text).split(/[^\p{L}\p{M}']+/u).filter(Boolean);
}

// Latin keywords match whole words; other scripts match as substrings
// (Indic words take suffixes, e.g. "इंग्लिश" in "इंग्लिशमें").
function has(text, keywords) {
  const t = norm(text);
  return keywords.some((kw) => {
    if (LATIN.test(kw)) return new RegExp(`(^|[^a-z])${kw}([^a-z]|$)`).test(t);
    return t.includes(kw);
  });
}

const LANG_WORDS = {
  English: ['english', 'inglish', 'angrezi', 'angreji', 'angrezee', 'इंग्लिश', 'इंगलिश', 'अंग्रेज़ी', 'अंग्रेजी', 'ஆங்கிலம்', 'இங்கிலீஷ்', 'ಇಂಗ್ಲಿಷ್', 'ಇಂಗ್ಲೀಷ್'],
  Hindi: ['hindi', 'हिंदी', 'हिन्दी', 'இந்தி', 'ஹிந்தி', 'ಹಿಂದಿ'],
  Tamil: ['tamil', 'thamizh', 'tamizh', 'तमिल', 'தமிழ்', 'ತಮಿಳು'],
  Kannada: ['kannada', 'kanada', 'kannad', 'कन्नड़', 'कन्नड', 'कन्नडा', 'கன்னடம்', 'ಕನ್ನಡ'],
};

const LEARN_WORDS = ['learn', 'learning', 'seekh', 'seekhna', 'seekhni', 'sikhna', 'sikhni', 'seekhu', 'sikh', 'सीख', 'सिख', 'kathu', 'kathukka', 'கத்து', 'கற்க', 'கற்று'];

// Returns 'hi-en' | 'ta-hi' | 'hi-kn' | null.
export function detectPair(text, sttLang) {
  const m = Object.fromEntries(Object.entries(LANG_WORDS).map(([lang, kws]) => [lang, has(text, kws)]));
  const tamilSpeaker = sttLang === 'ta-IN' || /[஀-௿]/.test(text);
  if (m.Tamil && m.Hindi) return 'ta-hi';
  if (m.Kannada) return 'hi-kn';
  if (m.English) return 'hi-en';
  // "Hindi" alone could be the mother tongue ("main Hindi bolta hoon"): only treat it
  // as the target when the speaker uses Tamil or says they want to learn it.
  if (m.Hindi) return tamilSpeaker || has(text, LEARN_WORDS) ? 'ta-hi' : null;
  if (m.Tamil) return 'ta-hi';
  return null;
}

// Goal categories, in priority order. `phrase` is how Kiki says it back.
const GOALS = [
  { key: 'interview', label: 'Job interview', phrase: { hi: 'Interview', ta: 'Interview' },
    words: ['interview', 'intervew', 'interviews', 'इंटरव्यू', 'इंटरव्यु', 'इंटरवियू', 'இன்டர்வியூ', 'இண்டர்வியூ', 'ಇಂಟರ್ವ್ಯೂ'] },
  { key: 'abroad', label: 'Moving abroad', phrase: { hi: 'Abroad jaane', ta: 'Abroad pogradhu' },
    words: ['abroad', 'videsh', 'foreign', 'canada', 'usa', 'america', 'uk', 'london', 'dubai', 'australia', 'germany', 'विदेश', 'अमेरिका', 'कनाडा', 'दुबई', 'லண்டன்', 'வெளிநாடு'] },
  { key: 'move', label: 'Moving to a new city', phrase: { hi: 'Naye sheher', ta: 'Pudhu ooru' },
    words: ['shift', 'shifting', 'moving', 'move', 'bangalore', 'bengaluru', 'chennai', 'delhi', 'mumbai', 'transfer', 'relocate', 'बैंगलोर', 'बेंगलुरु', 'बेंगलुरू', 'शिफ्ट', 'दिल्ली', 'मुंबई', 'பெங்களூரு', 'டெல்லி', 'மும்பை'] },
  { key: 'job', label: 'Getting a job', phrase: { hi: 'Job', ta: 'Velai' },
    words: ['job', 'jobs', 'naukri', 'naukari', 'placement', 'placements', 'career', 'नौकरी', 'जॉब', 'प्लेसमेंट', 'velai', 'வேலை'] },
  { key: 'studies', label: 'Studies', phrase: { hi: 'Padhai', ta: 'Padippu' },
    words: ['college', 'exam', 'exams', 'study', 'studies', 'padhai', 'padai', 'school', 'university', 'पढ़ाई', 'पढाई', 'कॉलेज', 'परीक्षा', 'padippu', 'படிப்பு', 'காலேஜ்'] },
  { key: 'work', label: 'Work', phrase: { hi: 'Kaam', ta: 'Office' },
    words: ['office', 'work', 'kaam', 'boss', 'client', 'clients', 'meeting', 'meetings', 'ऑफिस', 'काम', 'बॉस', 'ஆபீஸ்'] },
  { key: 'friends', label: 'Talking with friends', phrase: { hi: 'Dosto se baat', ta: 'Friends' },
    words: ['friends', 'friend', 'dost', 'dosto', 'doston', 'दोस्त', 'दोस्तों', 'நண்பர்கள்'] },
  { key: 'confidence', label: 'Speaking with confidence', phrase: { hi: 'Confidence', ta: 'Confidence' },
    words: ['confidence', 'confident', 'darr', 'dar', 'hesitation', 'कॉन्फिडेंस', 'डर', 'பயம்'] },
];

export const GOAL_CHOICES = GOALS.slice(0, 4).map(({ key, label }) => ({ key, label }));

export function detectGoal(text) {
  return GOALS.find((g) => has(text, g.words)) || null;
}

export function goalByKey(key) {
  return GOALS.find((g) => g.key === key) || null;
}

export function goalByLabel(label) {
  return GOALS.find((g) => g.label === label) || null;
}

// Opportunistic: "my name is Riya" / "mera naam Riya hai" / "मेरा नाम रिया है".
export function detectName(text) {
  const t = String(text || '');
  const m =
    t.match(/\bmy name is\s+([\p{L}]+)/iu) ||
    t.match(/\b(?:mera|mere)\s+naam\s+([\p{L}]+)/iu) ||
    t.match(/मेरा\s+नाम\s+([\p{L}\p{M}]+)/u) ||
    t.match(/\b(?:en|yen|enn)\s+peru?\s+([\p{L}]+)/iu);
  if (!m) return null;
  const name = m[1];
  if (/^(hai|he|is|h)$/i.test(name)) return null;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

const NO_WORDS = ['no', 'nope', 'nahi', 'nahin', 'nai', 'later', 'mat', 'dont', "don't", 'illa', 'illai', 'vendam', 'venam', 'apram', 'नहीं', 'नही', 'बाद', 'இல்ல', 'இல்லை', 'வேண்டாம்', 'அப்புறம்', 'ಬೇಡ'];
const YES_WORDS = ['yes', 'yeah', 'yep', 'ya', 'haan', 'haa', 'ha', 'han', 'hanji', 'ji', 'ok', 'okay', 'sure', 'chalo', 'call', 'karo', 'kar', 'aama', 'seri', 'sari', 'हाँ', 'हां', 'हा', 'जी', 'ठीक', 'चलो', 'करो', 'कॉल', 'ஆமா', 'ஆமாம்', 'சரி', 'ಹೌದು', 'ಸರಿ'];

export function isNo(text) {
  const t = norm(text);
  if (/not now|baad mein|baad me|abhi nahi/.test(t)) return true;
  return tokens(t).some((w) => NO_WORDS.includes(w));
}

export function isYes(text) {
  return !isNo(text) && tokens(text).some((w) => YES_WORDS.includes(w));
}

export function isCallRequest(text) {
  return has(text, ['call', 'phone', 'baat', 'कॉल', 'फोन', 'बात', 'கால்', 'பேசலாம்']);
}

// ---- What Kiki says (romanised so the browser's Indian-English voice reads it naturally) ----
const LINES = {
  hi: {
    askGoal: (target) => `${target}, wah! Aur kyun seekhni hai? Job, travel, ya dosto ke liye?`,
    confirm: (target, goal) =>
      goal ? `${goal.phrase.hi} ke liye ${target}? Bahut badiya! Hum saath mein practise karenge.`
           : `Achha, samajh gayi! ${target} hum saath mein practise karenge, bina tension.`,
    offer: 'Shall I call you now? Bas 5 minute.',
    notNow: "Koi baat nahi! Jab mann ho, bas bolo 'call me'.",
    letsCall: 'Chalo, call pe baat karte hain!',
  },
  ta: {
    askGoal: (target) => `${target}, super! Yen ${target} kathukkanum? Velai, travel, illa friends-ku?`,
    confirm: (target, goal) =>
      goal ? `${goal.phrase.ta}-ku ${target}? Romba nalla! Saath mein practise karenge.`
           : `Purinjudhu! ${target} saath mein practise pannalaam, tension illama.`,
    offer: 'Ippo call pannalaama? Bas 5 minute.',
    notNow: "Paravaillai! Ready-aa irundha 'call me' sollunga.",
    letsCall: 'Vaanga, call-la pesalaam!',
  },
};

function lines(pair) {
  return pair && PAIRS[pair]?.mother === 'Tamil' ? LINES.ta : LINES.hi;
}

export const GREETING = "Hi! I'm Kiki. Which language do you want to speak, and why?";
export const NOT_HEARD = 'Kuch suna nahi! Mic ko daba ke rakho aur bolo.';
export const NOT_UNDERSTOOD =
  'Sorry, samajh nahi aaya. English, Hindi ya Kannada — kaunsi bhasha bolni hai? Neeche button bhi daba sakte ho.';

export const say = {
  askGoal: (pair) => lines(pair).askGoal(PAIRS[pair].target),
  confirm: (pair, goal) => lines(pair).confirm(PAIRS[pair].target, goal),
  offer: (pair) => lines(pair).offer,
  notNow: (pair) => lines(pair).notNow,
  letsCall: (pair) => lines(pair).letsCall,
};
