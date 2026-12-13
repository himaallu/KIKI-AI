import React, { useEffect, useState } from 'react';
import './landing.css';

async function signup(path, body) {
  const r = await fetch('/signup/'+path, body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {});
  if (!r.ok) {
    const problem = await r.json().catch(()=>({}));
    throw Error(problem.error || 'Something went wrong. Please try again.');
  }
  return r.status === 204 ? null : r.json();
}

export default function Landing() {
  const [phone,setPhone] = useState('+91 ');
  const [code,setCode] = useState('');
  const [consent,setConsent] = useState(false);
  const [challenge,setChallenge] = useState('');
  const [ready,setReady] = useState(false);
  const [minutes,setMinutes] = useState(null);
  const [signed,setSigned] = useState(false);
  const [chatUrl,setChatUrl] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  useEffect(()=>{signup('session').then(s=>{setChatUrl(s.chatUrl); setReady(s.ready); setSigned(s.signedIn);}).catch(()=>{});},[]);
  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      if (challenge) {const result=await signup('verify',{challenge,code}); setChatUrl(result.chatUrl); setReady(result.ready); setSigned(true);}
      else {const result=await signup('start',{phone,consent,src:new URLSearchParams(location.search).get('code') || new URLSearchParams(location.search).get('src')}); setMinutes(result.validMinutes); setChallenge(result.challenge);}
    } catch (e) {setError(e.message);} finally {setBusy(false);}
  }
  return <main className="join">
    <header><span className="kiki-mark" aria-hidden="true">k</span> Kiki</header>
    <div className="join-grid"><section>
      <h1>Find your voice.<br/><em>One note at a time.</em></h1>
      <p className="join-lead">Meet Kiki on WhatsApp. Send a voice note about your English goal, then join a five-minute practice call in your browser.</p>
      <div className="join-wave" aria-hidden="true">{Array.from({length:43},(_,i)=><i key={i} style={{height:(10+Math.abs(Math.sin(i*.61)*Math.cos(i*.15))*56)+'px'}}/>)}</div>
    </section><section className="join-card">
      {signed ? <div role="status"><h2>{ready?'Welcome back!':'You’re signed in'}</h2>
        <p>{ready?'Ready for a practice call? Send “call” on WhatsApp or tell Kiki what time works for you.':'Open WhatsApp to continue where you left off with Kiki.'}</p>
        {ready && <p><a href="/me">View my dashboard</a></p>}{chatUrl && <a className="join-chat" href={chatUrl}>Open Kiki on WhatsApp</a>}</div> :
        <form onSubmit={submit}><h2>{challenge?'Check WhatsApp':'Log in to Kiki'}</h2>
        <p>{challenge?`Enter the six-digit code sent to ${phone}. ${minutes ? 'It expires in '+minutes+' minutes.' : ''}`:`Enter your WhatsApp number to get a login code. New here? We’ll create your account after verification.`}</p>
        {challenge?<label>Verification code<input autoFocus autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e=>setCode(e.target.value)}/></label>:
        <><label>WhatsApp number<input autoComplete="tel" type="tel" required placeholder="+91 98765 43210" value={phone} onChange={e=>setPhone(e.target.value)}/></label>
        <label className="consent"><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/> <span>I agree to receive Kiki’s login code and WhatsApp voice notes. Kiki saves conversation transcripts to personalise my practice.</span></label></>}
        <button className="join-action" disabled={busy}>{busy?'Please wait…':challenge?'Verify and sign in':'Send login code'}</button>
        {challenge && <button type="button" className="join-link" onClick={()=>{setChallenge('');setCode('');setError('');}}>Change number or request another code</button>}
        </form>}
      {error && <p role="alert" className="join-error">{error}</p>}
    </section></div>
  </main>;
}
