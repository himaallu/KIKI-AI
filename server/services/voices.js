export const hindiVoices = {
  hf_alpha: 'Asha',
  hf_beta: 'Meera',
  hm_omega: 'Kabir',
};
export const localVoice = () => process.env.KIKI_LOCAL_TTS_URL || '';
export function chosenVoice(user) {
  if (!localVoice()) return 'provider';
  return user.voice || (user.mother_tongue === 'Hindi' ? 'hf_alpha' : 'provider');
}
