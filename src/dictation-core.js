export function normalizeWords(text) {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []);
}

export function mapRenderedWords(expectedWords, spanTexts) {
  const entries = [];
  const actualWords = [];

  spanTexts.forEach((text, spanIndex) => {
    for (const match of text.matchAll(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)) {
      const word = match[0].toLowerCase();
      actualWords.push(word);
      entries.push({
        word,
        spanIndex,
        start: match.index,
        end: match.index + match[0].length,
      });
    }
  });

  return {
    entries,
    matches: actualWords.length === expectedWords.length
      && actualWords.every((word, index) => word === expectedWords[index]),
  };
}

export function splitTextIntoSegments(text, wordsPerSection = 6) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const chunks = [];
  const tokens = clean.match(/\S+/g) || [];
  const count = Math.min(20, Math.max(1, Number(wordsPerSection) || 6));

  for (let index = 0; index < tokens.length; index += count) {
    const chunk = tokens.slice(index, index + count);
    const chunkText = chunk.join(' ');
    chunks.push({
      text: chunkText,
      words: normalizeWords(chunkText),
    });
  }

  return chunks;
}

export function splitTextIntoSentences(text, maxWords = 80) {
  const sentences = text.match(/[^.!?]+(?:[.!?]+|$)/g) || [text];
  return sentences.flatMap(sentence => {
    const words = sentence.trim().match(/\S+/g) || [];
    const chunks = [];
    for (let index = 0; index < words.length; index += maxWords) {
      const chunk = words.slice(index, index + maxWords);
      chunks.push({
        text: chunk.join(' '),
        words: normalizeWords(chunk.join(' ')),
      });
    }
    return chunks;
  });
}

export function textForSpeech(text) {
  return text
    .replace(/\.{3}/g, ' ellipsis ')
    .replace(/([.!?])(?=\s|$)/g, match => ({
      '.': ' period',
      '!': ' exclamation mark',
      '?': ' question mark',
    })[match])
    .replace(/,/g, ' comma')
    .replace(/;/g, ' semicolon')
    .replace(/:/g, ' colon')
    .replace(/—/g, ' em dash ')
    .replace(/\(/g, ' open parenthesis ')
    .replace(/\)/g, ' close parenthesis ')
    .replace(/"/g, ' quote ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function classifyVoiceCommand(transcript) {
  const spoken = transcript
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (/(^|\s)(next|neckst|nex|texts|nets|nest|continue|go forward|move forward|forward)(\s|$)/.test(spoken)) return 'next';
  if (/(^|\s)(previous|back|go back|move back|before|earlier)(\s|$)/.test(spoken)) return 'previous';
  if (/(^|\s)(repeat|repeater|replay|again|say that again|one more time)(\s|$)/.test(spoken)) return 'repeat';
  return null;
}
