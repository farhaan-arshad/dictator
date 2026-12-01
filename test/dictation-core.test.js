import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyVoiceCommand, mapRenderedWords, normalizeWords, splitTextIntoSegments, splitTextIntoSentences, textForSpeech } from '../src/dictation-core.js';

test('splits text into exact requested sections', () => {
  const segments = splitTextIntoSegments('one two three four five six seven', 3);
  assert.equal(segments.length, 3);
  assert.deepEqual(segments.map(segment => segment.text), ['one two three', 'four five six', 'seven']);
});

test('listen mode keeps sentence boundaries', () => {
  const segments = splitTextIntoSentences('First sentence. Second one!', 80);
  assert.deepEqual(segments.map(segment => segment.text), ['First sentence.', 'Second one!']);
});

test('normalizes words for exact highlight matching', () => {
  assert.deepEqual(normalizeWords('Hello, WORLD! 123'), ['hello', 'world', '123']);
});

test('maps rendered words across spans instead of assuming PDF item indexes', () => {
  const mapping = mapRenderedWords(
    ['first', 'second', 'third'],
    ['first ', 'second', ' third'],
  );
  assert.equal(mapping.matches, true);
  assert.deepEqual(mapping.entries.map(entry => entry.spanIndex), [0, 1, 2]);
});

test('rejects rendered text that cannot match the spoken sequence', () => {
  const mapping = mapRenderedWords(['first', 'second'], ['first', 'different']);
  assert.equal(mapping.matches, false);
});

test('expands dictation punctuation', () => {
  const spoken = textForSpeech('Hello, world! Are we ready?');
  assert.match(spoken, /comma/);
  assert.match(spoken, /exclamation mark/);
  assert.match(spoken, /question mark/);
});

test('classifies common next, repeat, and previous speech variants', () => {
  assert.equal(classifyVoiceCommand('next'), 'next');
  assert.equal(classifyVoiceCommand('please go to the next section'), 'next');
  assert.equal(classifyVoiceCommand('repeat that'), 'repeat');
  assert.equal(classifyVoiceCommand('go back'), 'previous');
  assert.equal(classifyVoiceCommand('hello there'), null);
});
