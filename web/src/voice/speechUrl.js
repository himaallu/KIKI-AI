export function speechUrl(userId, source) {
  return '/api/speech?' + new URLSearchParams({ userId, ...source });
}

// Local synthesis can prepare the next sentence while the first one plays.
export function playableNote(userId, msg, useProviderAudio, split, timing, id = msg.id) {
  if (split && useProviderAudio && msg.speechParts?.length > 1) {
    return msg.speechParts.map((text, part) => ({id, text, timing, audioUrl:speechUrl(userId,{message:msg.id,part})}));
  }
  return [{id, text:msg.text, timing, audioUrl:useProviderAudio && speechUrl(userId,{message:msg.id})}];
}
