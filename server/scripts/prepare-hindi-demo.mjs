// Run on macOS. Only the scripted public lines are packaged with the demo.
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { SCRIPTS } from '../services/demoScript.js';
import { say } from '../services/onboarding.js';
import { callPrompts } from '../services/callPrompts.js';

const root = fileURLToPath(new URL('../demo-audio/', import.meta.url));
mkdirSync(root, { recursive: true });
const lines = new Map();
const add = (display, words, voice = 'Lekha (Hindi (India))') => lines.set(display, { words, voice });
const script = SCRIPTS['hi-en'];
const first = 'तो, आज दिन कैसा था? Tell me in English if you can. हिंदी भी चलेगी।';
add(script[0].reply, first);
add(script[1].reply, 'Oh no, you went to the office and your boss was angry? क्यों, क्या हुआ?');
add(script[2].reply, "अरे, that's not fair! What did you say to him?");
add(script[3].reply, script[3].reply, 'Tara');
add(script[4].reply, "Interview tomorrow? Wow! चलो, let's practise. Tell me about yourself.");
add(script[5].reply, 'बहुत अच्छा बोला आज! Same time tomorrow?');
for (const [display, words] of [
  ['So, did your boss calm down?', 'So, did your boss calm down?'],
  ['So, interview kaisa gaya?', 'तो, इंटरव्यू कैसा गया?'],
  ['Meeting kaisi rahi?', 'मीटिंग कैसी रही?'],
  ['Dinner kaisa tha?', 'डिनर कैसा था?'],
  ['Kal bahut maza aaya!', 'कल बहुत मज़ा आया!'],
]) add(display + ' ' + script[0].reply, words + ' ' + first);
add(say.askGoal('hi-en'), 'इंग्लिश, वाह! और क्यों सीखनी है? जॉब, ट्रैवल, या दोस्तों के लिए?');
const prompts = callPrompts({ pair: 'hi-en', mother_tongue: 'Hindi' });
add(prompts.takeYourTime, 'कोई बात नहीं, take your time.');
add(prompts.easyQuestion, 'Did you have chai today?', 'Tara');
add(prompts.timeUp, "Time’s up for today! कल फिर बात करते हैं। Bye!");
for (const [display, { words, voice }] of lines) {
  const filename = createHash('sha256').update(display).digest('hex') + '.m4a';
  execFileSync('say', ['-v', voice, '--file-format=m4af', '--data-format=aac', '-o', root + filename, words]);
}
console.log('Prepared', lines.size, 'Hindi demo clips.');
