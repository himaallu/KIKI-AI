// Scripted calls for demo mode (no LLM key). Each user turn advances to the next line
// whatever was said, so the demo always works. Every line returns the same JSON shape the
// LLM will return in Phase 4, with recasts and words seeded so later phases (recap card,
// "My words") also work in demo mode.

// `suggest` = what the person could say next, shown on the call screen in demo mode so the
// scripted conversation makes sense (Kiki doesn't understand speech without an LLM key).
const line = (reply, extra = {}) => ({
  reply,
  suggest: extra.suggest || null,
  recasts: extra.recasts || [],
  target_words_user_used_correctly: extra.used || [],
  target_words_kiki_introduced: extra.introduced || [],
  new_memory_facts: extra.facts || [],
  user_struggling: false,
});

export const SCRIPTS = {
  // Hindi speaker practising English (main demo, from the plan §9)
  'hi-en': [
    line('Toh, aaj din kaisa tha? Tell me in English if you can, Hindi bhi chalega.', { suggest: 'Today I go to office and boss was angry' }),
    line('Oh no, you went to the office and your boss was angry? Kyun, kya hua?', {
      suggest: 'He shouted at me in the meeting',
      recasts: [{ user_said: 'Today I go to office and boss was angry', natural_version: 'you went to the office and your boss was angry' }],
      used: ['office', 'boss', 'angry'],
      facts: ['Had a tough day at the office; boss was angry'],
    }),
    line("Arre, that's not fair! What did you say to him?", { suggest: 'I said sorry and went back to work', introduced: ['fair'], used: ['today'] }),
    line("Nice! And tomorrow, what's your plan?", {
      suggest: 'Tomorrow I have interview',
      used: ['said', 'sorry'],
      introduced: ['plan'],
    }),
    line("Interview tomorrow? Wow! Chalo, let's practise. Tell me about yourself.", {
      suggest: 'I am a software engineer from Pune',
      recasts: [{ user_said: 'Tomorrow I have interview', natural_version: 'Interview tomorrow' }],
      used: ['tomorrow', 'interview'],
      introduced: ['practise'],
      facts: ['Has a job interview tomorrow'],
    }),
    line('Bahut accha bola aaj! Same time tomorrow?', { used: ['work', 'team'] }),
  ],

  // Tamil speaker practising Hindi (Kiki mixes Tamil + Hindi)
  'ta-hi': [
    line('Vanakkam! Aaj aapka din kaisa tha? Hindi-la sollunga, Tamil-um paravaillai.', { suggest: 'Main kal market jaata' }),
    line('Oh, aap kal market gaye the? Super! Market mein kya kharida?', {
      suggest: 'Maine kaaikari kharidi',
      recasts: [{ user_said: 'Main kal market jaata', natural_version: 'aap kal market gaye the' }],
      used: ['kal', 'market'],
      introduced: ['kharida'],
    }),
    line('Kaaikari? Sabzi! Romba nalla. Kaunsi sabzi sabse pasand hai?', { suggest: 'Mujhe bhindi pasand hai', introduced: ['sabzi', 'pasand'] }),
    line('Wah! Aur kal ka plan kya hai?', { suggest: 'Kal mera meeting hai', used: ['sabzi'], introduced: ['plan'] }),
    line('Office meeting? Chalo, practise karte hain. Apne baare mein bataiye.', {
      suggest: 'Mera naam Priya hai, main teacher hoon',
      recasts: [{ user_said: 'Kal mera meeting hai', natural_version: 'Office meeting' }],
      used: ['meeting'],
      facts: ['Has an office meeting tomorrow'],
    }),
    line('Romba nalla pesineenga! Kal isi time phir baat karein?', { used: ['naam', 'kaam'] }),
  ],

  // Hindi speaker practising Kannada (Kiki mixes Hindi + Kannada)
  'hi-kn': [
    line('Namaskara! Oota aaytha? Aaj din kaisa tha? Kannada-alli heli, Hindi bhi chalega.', { suggest: 'Naanu office hogu' }),
    line('Oh, neevu office-ge hodri? Chennagittha? Kya hua wahan?', {
      suggest: 'Traffic tumba ittu',
      recasts: [{ user_said: 'Naanu office hogu', natural_version: 'neevu office-ge hodri' }],
      used: ['office', 'oota'],
      introduced: ['chennagittha'],
    }),
    line('Arre, Bengaluru traffic, alva? Eshtu time aaytu?', { suggest: 'Ondu ghante aaytu', introduced: ['traffic', 'eshtu'] }),
    line('Sakkath! Naale plan enu? Kal kya karoge?', { suggest: 'Naale interview ide', used: ['eshtu'], introduced: ['naale'] }),
    line('Interview? Super! Chalo, practise maadona. Nimma bagge heli.', {
      suggest: 'Nanna hesaru Ravi, naanu engineer',
      recasts: [{ user_said: 'Naale interview ide', natural_version: 'Interview' }],
      used: ['naale'],
      facts: ['Has an interview tomorrow'],
    }),
    line('Thumba chennagi maathadidri! Naale same time?', { used: ['hesaru', 'kelsa'] }),
  ],

  // English speaker practising Hindi (Kiki speaks mostly English with easy Hindi)
  'en-hi': [
    line('Hi! Aaj ka din kaisa tha? How was your day? Try a little Hindi, English is fine too.', { suggest: 'Main office jaata' }),
    line('Oh, aap office gaye? You went to the office! Kaisa tha? How was it?', {
      suggest: 'Accha tha, thoda busy',
      recasts: [{ user_said: 'Main office jaata', natural_version: 'aap office gaye' }],
      used: ['office', 'aaj'],
      introduced: ['kaisa'],
    }),
    line('Achha! Khana khaya? Did you eat? What did you have?', { suggest: 'Maine dal chawal khaya', introduced: ['khana', 'khaya'] }),
    line("Wah, bahut accha! Kal ka plan kya hai? What's tomorrow's plan?", { suggest: 'Kal family dinner', used: ['khana'], introduced: ['kal'] }),
    line("Family dinner? Bahut badiya! Let's practise: say 'Mera naam ... hai'.", {
      suggest: 'Mera naam Sam hai',
      recasts: [{ user_said: 'Kal family dinner', natural_version: 'Family dinner' }],
      used: ['kal'],
      facts: ['Has a family dinner tomorrow'],
    }),
    line('Bahut accha bola! You did great. Kal phir baat karein? Same time tomorrow?', { used: ['mera', 'naam'] }),
  ],
};

// Line `index` of the script for this pair (index 0 is Kiki's greeting when the call starts).
// Returns { ...line, isLast }.
export function demoLine(pair, index) {
  const script = SCRIPTS[pair] || SCRIPTS['hi-en'];
  const i = Math.min(index, script.length - 1);
  return { ...script[i], isLast: i === script.length - 1 };
}
