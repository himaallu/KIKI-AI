const sentences = new Intl.Segmenter(undefined, {granularity:'sentence'});

export function speechParts(text) {
  if (!text) return [];
  return [...sentences.segment(text)].map(part => part.segment.trim()).filter(Boolean);
}

export function briefReply(text) {
  return speechParts(text).slice(0,2).join(' ');
}
