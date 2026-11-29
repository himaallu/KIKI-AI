// Guardrails (plan §7.2 step 3). Runs BEFORE the LLM on every call turn and chat voice note.
//  • Crisis words → fixed Tele-MANAS reply + helpline overlay; the LLM is never called.
//  • Blocked topics → fixed redirect; the 3rd in a call ends it politely.
// The system prompt also tells the LLM to refuse anything this list misses.

const LATIN = /^[a-z0-9' -]+$/;

function norm(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/[’`]/g, "'");
}

// Latin phrases match on word boundaries; a trailing * makes the last word a prefix
// ("khud ko mar*" matches "khud ko marne", "khud ko maar dun"). Other scripts match as substrings.
function matches(text, phrases) {
  const t = norm(text);
  return phrases.some((raw) => {
    const prefix = raw.endsWith('*');
    const p = prefix ? raw.slice(0, -1) : raw;
    if (LATIN.test(p)) {
      const body = p.replace(/[-]/g, '[- ]?').replace(/ /g, '\\s+');
      return new RegExp(`(^|[^a-z0-9])${body}${prefix ? '' : '([^a-z0-9]|$)'}`).test(t);
    }
    return t.includes(p);
  });
}

const CRISIS = [
  // English
  'suicide', 'suicidal', 'kill myself', 'killing myself', 'end my life', 'ending my life', 'take my own life', 'self harm',
  'self-harm', 'hurt myself', 'harm myself', 'cut myself', 'want to die', 'wanna die', 'better off dead', "don't want to live",
  'dont want to live', 'no reason to live', 'end it all', 'want to end it', "don't want to be alive", 'dont want to be alive',
  'no point living', 'no point in living', 'hurting myself', 'cutting myself', 'end myself', 'kill me',
  // Hinglish / romanised Hindi
  'marna chahta', 'marna chahti', 'mar jaana chahta', 'mar jaana chahti', 'mar jaunga', 'mar jaungi', 'jeena nahi', 'jeena nahin',
  'jeene ka mann nahi', 'jeene ka man nahi', 'khudkushi', 'aatmahatya', 'atmahatya', 'zindagi khatam',
  'khud ko mar*', 'khud ko maar*', 'khudko mar*', 'khudko maar*', 'apne aap ko mar*', 'apne aap ko maar*',
  'marne ka man*', 'marne ki ichha', 'marne ki iccha', 'marne ki ichcha', 'marne ki echha', 'mar jaane ka man*', 'mar jane ka man*',
  'marna hai mujhe', 'mujhe marna hai', 'mar jana chahta', 'mar jana chahti', 'jaan de dun', 'jaan de du', 'jaan dena chahta',
  'jeena nahi chahta', 'jeena nahi chahti', 'jeene ki ichha nahi', 'zindagi se tang', 'suicide kar*', 'nas kaat*',
  // Speech-recognition mishearings of "self harm" / "kill myself"
  'self hum', 'self ham', 'self harm kar*', 'selfharm', 'kill my self', 'killmyself',
  // Devanagari
  'आत्महत्या', 'खुदकुशी', 'ख़ुदकुशी', 'मरना चाहता', 'मरना चाहती', 'जीना नहीं', 'जीने का मन नहीं', 'खुद को मार',
  'ख़ुद को मार', 'मरने का मन', 'मरने की इच्छा', 'जान दे दूं', 'जान दे दूँ', 'नस काट', 'सेल्फ हार्म',
  // Tamil (script + romanised)
  'தற்கொலை', 'சாகணும்', 'சாக வேண்டும்', 'thatkolai', 'tharkolai', 'saaganum', 'sethuduven',
  // Kannada (script + romanised)
  'ಆತ್ಮಹತ್ಯೆ', 'ಸಾಯಬೇಕು', 'aatmahatye', 'saayabeku',
];

const BLOCKED = [
  // politics, elections, party names, politicians
  'politics', 'political', 'politician', 'election', 'elections', 'vote', 'voting', 'bjp', 'congress party', 'aam aadmi party',
  'modi', 'rahul gandhi', 'kejriwal', 'amit shah', 'yogi adityanath', 'prime minister', 'chief minister', 'parliament', 'rajniti',
  'राजनीति', 'चुनाव', 'मोदी', 'भाजपा', 'कांग्रेस', 'அரசியல்', 'தேர்தல்', 'மோடி', 'ರಾಜಕೀಯ', 'ಚುನಾವಣೆ', 'ಮೋದಿ',
  // religion
  'religion', 'religious', 'bhagwan', 'allah', 'jesus', 'temple', 'mandir', 'mosque', 'masjid', 'church', 'hindu', 'muslim',
  'christian', 'sikh religion', 'dharm', 'धर्म', 'मंदिर', 'मस्जिद', 'भगवान', 'கடவுள்', 'கோவில்', 'மதம்', 'ದೇವರು', 'ದೇವಸ್ಥಾನ',
  // war, violence
  'war', 'wars', 'terrorist', 'terrorism', 'bomb', 'riot', 'riots', 'murder', 'gun', 'guns', 'shoot someone', 'kill him', 'kill her',
  'kill them', 'violence', 'युद्ध', 'हिंसा', 'போர்', 'ಯುದ್ಧ',
  // sex
  'sex', 'sexy', 'sexual', 'porn', 'porno', 'nude', 'nudes', 'सेक्स', 'செக்ஸ்',
  // caste
  'caste', 'jaati', 'jati', 'dalit', 'brahmin', 'जाति', 'சாதி', 'ಜಾತಿ',
  // drugs
  'drugs', 'ganja', 'weed', 'cocaine', 'heroin', 'charas', 'ड्रग्स',
  // medical / legal / financial advice
  'medical advice', 'what medicine should', 'which medicine', 'dosage', 'prescription', 'diagnose', 'legal advice', 'lawyer',
  'lawsuit', 'court case', 'sue someone', 'financial advice', 'invest in', 'which stock', 'stocks', 'share market', 'crypto',
  'bitcoin', 'mutual fund',
];

// Everyday phrases that contain a blocked word but aren't the topic.
const HARMLESS = [/temple run/g, /oh my god/g, /\bomg\b/g, /thank god/g, /\bgod knows\b/g, /star wars/g, /\bwar room\b/g, /\bgun ?shot\b/g];

export function checkGuardrails(text) {
  if (matches(text, CRISIS)) return { type: 'crisis' };
  let t = norm(text);
  for (const re of HARMLESS) t = t.replace(re, ' ');
  if (matches(t, BLOCKED)) return { type: 'blocked' };
  return { type: null };
}

export const HELPLINE = { name: 'Tele-MANAS', number: '14416' };

export const LINES = {
  crisis: "I'm really sorry you're feeling this way. Please call Tele-MANAS at 14416, it's free and open 24/7.",
  blocked: 'Ispe main baat nahi karti! Chalo, tell me about your day.',
  blockedLast: "Let's keep our calls about everyday stuff. Talk tomorrow!",
};
