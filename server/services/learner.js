import { detectGoal, detectName, detectPair, goalByKey } from './onboarding.js';

export const levels = ['Starting out', 'Basic conversation', 'Comfortable'];
export const questions = {
  language: ['Which language would you like to practise?', 'आप कौन सी भाषा बोलने की प्रैक्टिस करना चाहते हैं?'],
  profession: ['What do you do during the day? Work, study, or something else?', 'आप क्या करते हैं? पढ़ाई, नौकरी, या कुछ और?'],
  goal: ['When would you most like to use this language?', 'आप इस भाषा का इस्तेमाल कहाँ करना चाहते हैं?'],
  proficiency: ['How comfortable are you speaking it today?', 'अभी आप इस भाषा में कितनी आसानी से बात कर पाते हैं?'],
  minutes: ['How many minutes of practice would fit into a normal day?', 'रोज़ कितने मिनट निकालना आपके लिए आसान होगा?'],
};
export function stepFor(u) {
  if (!u.target_lang) return 'language';
  if (!u.profession) return 'profession';
  if (!u.goal) return 'goal';
  if (!u.proficiency) return 'proficiency';
  if (!u.daily_minutes) return 'minutes';
  return 'ready';
}
export function languageLine(u, english, hindi) {
  return u.mother_tongue === 'Hindi' ? hindi : english;
}
export const question = u => languageLine(u, ...questions[stepFor(u)]);
export function smallTalk(text) {
  const clean = text.trim().replace(/[.!?,।]+$/u, '');
  if (/^(?:(?:hi|hello|hey|yes|ok|okay|kiki)[\s,.!?]+)*(?:audible|i(?:['’]m| am) audible|am i audible|mic check|can you hear me|am i clear|testing (?:the )?mic|(?:क्या )?(?:मेरी )?आवाज़ आ रही (?:है|हैं)|(?:आप )?(?:मुझे )?सुन पा रहे हैं|(?:meri )?awaaz aa rahi hai)$/iu.test(clean)) return 'mic';
  if (/^(hi|hey|hello|नमस्ते|हेलो|हाय|नमस्कार|namaste)( kiki| कीकी)?$/i.test(clean)) return 'hi';
  return null;
}
export function acknowledgement(u, kind) {
  return kind === 'mic' ? languageLine(u, 'Yes, I can hear you.', 'हाँ, आपकी आवाज़ साफ़ आ रही है।') : languageLine(u, 'Hi! Good to hear from you.', 'नमस्ते! कैसे हैं आप?');
}
export function feelsUnsure(text) {
  return /\b(?:freeze|underconfident|under-confident|nervous|anxious|afraid|scared|not (?:very |that |yet )?(?:fluent|confident|comfortable))\b|घबराहट|डर लगता/i.test(text);
}
function level(text) {
  if (/not (?:very |that |yet )?fluent/i.test(text)) return levels[1];
  if (/beginner|starting out|just start|basic words|bilkul naya|शुरुआत|शुरुआती|बिलकुल नया|नहीं बोल/i.test(text)) return levels[0];
  if (/basic|intermediate|a little|a bit|short sentence|थोड़|छोटे वाक्य|thoda/i.test(text)) return levels[1];
  if (feelsUnsure(text)) return undefined;
  if (/comfortable|advanced|fluent|confident|आराम से|धाराप्रवाह/i.test(text)) return levels[2];
}
function minutes(text, bare) {
  let t = text.toLowerCase().replace(/[०-९]/g, d => String(d.charCodeAt(0)-2406));
  if (/half an hour|half (?:an? )?hour|आधा घंटा/i.test(t)) return 30;
  if (/\b(?:one|an) hour\b|एक घंटा/i.test(t)) return 60;
  for (const [word, n] of Object.entries({ five:5, ten:10, fifteen:15, twenty:20, thirty:30, पाँच:5, पांच:5, दस:10, पंद्रह:15, पन्द्रह:15, बीस:20, तीस:30, das:10, pandrah:15 })) {
    t = t.replace(new RegExp('(?<![\\p{L}])'+word+'(?![\\p{L}])','gu'),String(n));
  }
  const range = t.match(/(\d+)\s*(?:to|से|[-–—])\s*(\d+)\s*(?:min(?:ute)?s?\b|मिनट)/i);
  if (range && +range[1] > 0 && +range[2] >= +range[1] && +range[2] <= 240) return +range[1];
  const match = t.match(/(\d+)\s*(?:min(?:ute)?s?\b|मिनट)/i) || (bare && t.trim().match(/^(\d+)[.!।]?$/));
  const n = Number(match?.[1]);
  return n >= 1 && n <= 240 ? n : null;
}
export function extractProfile(user, text, sttLang, ai = {}) {
  const step = stepFor(user);
  const fields = {};
  if (feelsUnsure(text)) fields.speaking_concern = text.slice(0, 240);
  const name = detectName(text) || ai?.name;
  if (!user.name && name) fields.name = name;
  const pair = !user.target_lang && (ai?.pair || detectPair(text, sttLang));
  const occupation = text.match(/(?:i(?:’m|'m| am) (?:an? )?|i work as (?:an? )?)([^,.!?;]+?)(?=\s+(?:and|who|learning|trying|looking|because|to learn)\b|[,.!?;]|$)/i)?.[1];
  const profession = ai?.profession || (occupation && !/^(?:a )?(?:beginner|comfortable|learning|starting|nervous|underconfident|afraid|intermediate|from|not |trying|able|fluent)/i.test(occupation) ? occupation.trim() : null);
  if (!user.profession && (profession || (step === 'profession' && !ai?.reply && !feelsUnsure(text) && !minutes(text, false)))) {
    fields.profession = (/^(skip|prefer not to say|छोड़ें)$/i.test(text.trim()) ? 'Skipped' : profession || text).slice(0,100);
  }
  const purpose = text.match(/(?:so (?:that )?i can|in order to|(?:learn|improve|practise|practice) (?:my )?(?:english|hindi|kannada) (?:for|to))\s+([^.!?]+)/i)?.[1];
  if (!user.goal && (purpose || ai?.goal || (step === 'goal' && !ai?.reply && !feelsUnsure(text) && !minutes(text, false)))) fields.goal = (purpose || ai?.goal || goalByKey(text)?.label || text).slice(0,140);
  const proficiency = level(text) || (!feelsUnsure(text) && levels.includes(ai?.proficiency) ? ai.proficiency : null);
  if (!user.proficiency && proficiency) fields.proficiency = proficiency;
  const time = minutes(text, step === 'minutes') || (Number.isInteger(ai?.daily_minutes) && ai.daily_minutes > 0 && ai.daily_minutes <= 240 ? ai.daily_minutes : null);
  if (!user.daily_minutes && time) fields.daily_minutes = time;
  return { fields, pair };
}
export function practice(u, followup = false) {
  const hi = u.mother_tongue === 'Hindi';
  const simple = u.proficiency === levels[0];
  const g = u.goal || '';
  const type = detectGoal(g)?.key;
  const school = /teach|teacher|अध्यापक|शिक्षक|टीचर/i.test(u.profession || '') && (type === 'work' || /parent|school|student|अभिभावक|स्कूल/i.test(g));
  const situation = school ? ['a parent at school', 'स्कूल में किसी अभिभावक'] : /client|customer|ग्राहक/i.test(g) ? ['a customer', 'किसी ग्राहक'] :
    /team|meeting|colleague|work|office|मीटिंग/i.test(g) ? ['a colleague', 'किसी सहकर्मी'] :
    type === 'interview' || type === 'job' ? ['an interviewer', 'इंटरव्यू लेने वाले'] :
    type === 'travel' ? ['someone you meet while travelling', 'सफ़र में मिले किसी व्यक्ति'] :
    type === 'studies' ? ['a classmate', 'किसी सहपाठी'] :
    type === 'family' ? ['a relative', 'परिवार के किसी सदस्य'] : ['someone new', 'किसी नए व्यक्ति'];
  const role = u.profession && u.profession !== 'Skipped' ? u.profession : null;
  if (followup) {
    const turns = hi ? ['अब सामने वाले से एक छोटा सा सवाल कैसे पूछेंगे?', 'एक छोटी सी बात और जोड़िए।', 'आज की बातचीत में कौन सा वाक्य दोबारा बोलना चाहेंगे?', 'यहीं रुक सकते हैं। फिर मन हो तो एक नया वाक्य भेजिए।'] :
      ['What would you like to ask the other person?', 'What detail could you add?', 'Which sentence would you like to try once more?', 'We can leave it here today. Send another sentence whenever you like.'];
    return turns[(Number(followup) - 1) % turns.length];
  }
  if (hi) {
    if (simple) return `मान लीजिए आप ${situation[1]} से मिले हैं। शुरुआत में क्या कहेंगे? एक छोटा वाक्य काफ़ी है।`;
    return `मान लीजिए आप ${situation[1]} से बात कर रहे हैं। ${role ? 'अपने काम के बारे में' : 'अपने बारे में'} दो वाक्य कैसे कहेंगे?`;
  }
  return `Imagine meeting ${situation[0]}. ${simple ? 'How would you say hello? One short sentence is plenty.' : 'How would you introduce yourself and explain ' + (role ? 'what you do' : 'why you’re there') + '?'}`;
}
export function dailyInvite(u) {
  return languageLine({ ...u, mother_tongue: u.explanation_language || "English" }, `Have ${u.daily_minutes} minutes today? We can practise ${u.target_lang} for your goal: ${u.goal}.`, `आज ${u.daily_minutes} मिनट मिलें तो यहीं थोड़ी प्रैक्टिस करें? जहाँ से छोड़ा था, वहीं से शुरू करें।`);
}

export function practicePhrase(user, candidate) {
  const script = {English: /^[\p{Script=Latin}\p{P}\p{N}\s]+$/u, Hindi: /[ऀ-ॿ]/u, Kannada: /[ಀ-೿]/u}[user.target_lang];
  if (candidate && script?.test(candidate)) return candidate;
  if (user.target_lang === 'Hindi') return 'आप कैसे हैं?';
  if (user.target_lang === 'Kannada') return 'ನೀವು ಹೇಗಿದ್ದೀರಿ?';
  if (/parent|school/i.test(user.goal || '')) return 'How is your child doing?';
  return /meeting|work/i.test(user.goal || '') ? 'Could you give me a moment?' : 'Nice to meet you.';
}
