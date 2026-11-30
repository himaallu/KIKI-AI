export function callPrompts(user) {
  if (user.explanation_language === 'Hindi') return {
    takeYourTime:'आराम से बोलिए।', fillers:['अच्छा।', 'हम्म।'], easyQuestion:'आज आपका दिन कैसा था?', timeUp:'आज इतना ही। फिर बात करेंगे।',
  };
  return {
    takeYourTime: 'Take your time.', fillers: ['Okay.', 'Mm-hmm.'],
    easyQuestion: 'How was your day?',
    timeUp: 'That’s our time for today. See you soon.' ,
  };
}
