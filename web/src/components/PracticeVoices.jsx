import { useState } from 'react';
import { api } from '../api.js';
import { speechUrl } from '../voice/speechUrl.js';
import * as player from '../voice/player.js';

export const voices = { hf_alpha: 'Asha', hf_beta: 'Meera', hm_omega: 'Kabir', provider: 'Cloud voice' };
export function voiceFor(user) {
  return user?.voice || (user?.mother_tongue === 'Hindi' ? 'hf_alpha' : 'provider');
}
export default function PracticeVoices({ user, onUserChange, playingId, onClose }) {
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const active = voiceFor(user);
  async function choose(id) {
    setSaving(true);
    try {
      const result = await api.settings(user.id, { voice: id });
      onUserChange(result.user);
      setFeedback(voices[id] + ' selected.');
    } catch { setFeedback('Could not save your voice. Try again.'); }
    finally { setSaving(false); }
  }
  return <div className="voice-backdrop" onClick={() => { player.stop(); onClose(); }}>
    <section className="voice-sheet" role="dialog" aria-modal="true" aria-label="Practice voice" onClick={e => e.stopPropagation()}>
      <div className="flex items-center justify-between"><h2>Practice voice</h2><button onClick={() => { player.stop(); onClose(); }}>Done</button></div>
      <p>Hear the same greeting in each voice.</p>
      {Object.entries(voices).map(([id, name]) => <div key={id} className="voice-row">
        <button aria-label={'Preview '+name} onClick={() => {
          const note = 'sample-' + id;
          if (playingId === note) return player.stop();
          setFeedback('');
          player.play({ id: note, text: 'नमस्ते!', audioUrl: speechUrl(user.id, { prompt: 'sample', voice: id }), providerOnly: true });
        }}>{playingId === 'sample-'+id ? '■' : '▶'}</button>
        <div><strong>{name}</strong><small>{id === 'provider' ? 'Configured speech provider' : 'Hindi · India'}</small></div>
        <button disabled={saving || active === id} onClick={() => choose(id)}>{active === id ? 'Selected' : 'Use voice'}</button>
      </div>)}
      <small role="status">{feedback}</small>
    </section>
  </div>;
}
