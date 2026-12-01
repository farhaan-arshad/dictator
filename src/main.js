import './styles.css';
import * as pdfjsLib from 'pdfjs-dist';
import { TextLayer } from 'pdfjs-dist';
import { classifyVoiceCommand, mapRenderedWords, normalizeWords, splitTextIntoSegments, splitTextIntoSentences, textForSpeech } from './dictation-core.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

document.querySelector('#app').innerHTML = `
  <header class="topbar">
    <div class="brand"><div class="brand-mark"><span></span><span></span><span></span></div><span>Dictator</span></div>
    <div class="top-actions">
      <button class="icon-button" id="infoButton" aria-label="How it works" title="How it works">
        <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.1"/></svg>
      </button>
      <button class="upload-button" id="headerUpload">
        <svg viewBox="0 0 24 24"><path d="M12 16V5m0 0L7.5 9.5M12 5l4.5 4.5M5 15v3.5A1.5 1.5 0 006.5 20h11a1.5 1.5 0 001.5-1.5V15"/></svg>Upload PDF
      </button>
    </div>
  </header>
  <main class="workspace">
    <aside class="sidebar">
      <div class="mode-switch" role="group" aria-label="Playback mode">
        <button id="dictateMode" class="mode-button active" aria-pressed="true">Dictate</button>
        <button id="listenMode" class="mode-button" aria-pressed="false">Listen</button>
      </div>
      <section class="control-section">
        <div class="section-heading"><span id="modeTitle">Dictation</span><span class="status-badge" id="statusBadge">Ready</span></div>
        <button class="primary-button" id="startButton" disabled>
          <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg><span>Start dictating</span>
        </button>
        <div class="transport">
          <button class="transport-button" id="previousButton" disabled aria-label="Previous"><svg viewBox="0 0 24 24"><path d="M18 5l-8 7 8 7zM6 5v14"/></svg></button>
          <button class="transport-button listen" id="repeatButton" disabled aria-label="Repeat"><svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 10-2.34 5.66M20 11V5m0 6h-6"/></svg></button>
          <button class="transport-button" id="nextButton" disabled aria-label="Next"><svg viewBox="0 0 24 24"><path d="M6 5l8 7-8 7zM18 5v14"/></svg></button>
          <button class="transport-button" id="pauseButton" disabled aria-label="Pause"><svg viewBox="0 0 24 24"><path d="M7 5h3v14H7zM14 5h3v14h-3z"/></svg></button>
        </div>
      </section>
      <section class="progress-section">
        <div class="progress-label"><span>Progress</span><span id="progressText">0 / 0</span></div>
        <div class="progress-track"><div class="progress-fill" id="progressFill"></div></div>
        <div class="word-control">
          <label for="wordCountRange" id="wordCountLabel">Words per section</label>
          <div class="word-control-row">
            <input type="range" id="wordCountRange" min="1" max="20" value="6" />
            <input type="number" id="wordCountValue" min="1" max="20" value="6" aria-label="Words per section" />
          </div>
        </div>
        <div class="speed-control">
          <label for="speedRange">Reading speed <span id="speedValue">1.0x</span></label>
          <input type="range" id="speedRange" min="0.5" max="1.5" step="0.1" value="0.9" />
        </div>
        <div class="resume-control">
          <label for="resumeSection">Resume at section</label>
          <div class="resume-control-row">
            <input type="number" id="resumeSection" min="1" value="1" aria-label="Resume section" />
            <button id="resumeButton" disabled>Go</button>
          </div>
        </div>
      </section>
      <section class="voice-settings">
        <label for="voiceSelect">Voice</label>
        <select id="voiceSelect" disabled><option>Loading voices…</option></select>
      </section>
      <section class="voice-section">
        <div class="section-heading"><span>Voice control</span></div>
        <button class="voice-button" id="voiceButton" disabled>
          <span class="mic-ring"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3M9 21h6"/></svg></span>
          <span><strong id="voiceTitle">Start listening</strong><small id="voiceHint">Say "next" to continue</small></span>
        </button>
      </section>
    </aside>
    <section class="document-area">
      <div class="document-toolbar">
        <div class="document-name"><svg viewBox="0 0 24 24"><path d="M6 2h8l4 4v16H6z"/><path d="M14 2v5h5M9 12h6M9 16h6"/></svg><span id="documentName">No document selected</span></div>
        <div class="zoom-controls"><button id="zoomOut" aria-label="Zoom out">−</button><span id="zoomLabel">100%</span><button id="zoomIn" aria-label="Zoom in">+</button></div>
      </div>
      <div class="viewer" id="viewer">
        <label class="drop-zone" id="dropZone">
          <input type="file" id="fileInput" accept="application/pdf" />
          <div class="drop-icon"><svg viewBox="0 0 24 24"><path d="M12 16V5m0 0L7.5 9.5M12 5l4.5 4.5M5 15v3.5A1.5 1.5 0 006.5 20h11a1.5 1.5 0 001.5-1.5V15"/></svg></div>
          <h2>Upload a PDF to begin</h2><p>Drag and drop a document here, or click to browse</p><span class="browse-button">Choose PDF</span>
        </label>
        <div class="pages" id="pages"></div>
      </div>
    </section>
  </main>
  <div class="toast" id="toast" role="status"></div>
  <div class="modal-backdrop" id="modal" hidden>
    <div class="modal"><button class="modal-close" id="modalClose" aria-label="Close">×</button><h2>How Dictator works</h2><ol><li>Upload a PDF document.</li><li>Choose Dictate for hand-paced writing or Listen to read continuously.</li><li>Adjust section size, voice, and speed to suit you.</li><li>Use the controls or keyboard to move around.</li></ol><div class="shortcut-list"><span><kbd>←</kbd> Previous</span><span><kbd>→</kbd> Next</span><span><kbd>R</kbd> Repeat</span><span><kbd>Space</kbd> Pause</span></div></div>
  </div>
`;

const el = Object.fromEntries(['fileInput','dropZone','viewer','pages','documentName','startButton','previousButton','repeatButton','nextButton','pauseButton','voiceButton','voiceTitle','voiceHint','progressText','progressFill','statusBadge','zoomLabel','toast','wordCountRange','wordCountValue','speedRange','speedValue','resumeSection','resumeButton','voiceSelect','dictateMode','listenMode','modeTitle','wordCountLabel'].map(id => [id, document.querySelector('#'+id)]));

let pdfDoc = null, segments = [], currentIndex = -1, zoom = 1, pageRecords = [], recognition = null, listening = false, extractedText = '';
let playbackMode = 'dictate';
let playbackPaused = false;
let readingRate = 0.9;
let speechRunId = 0;
let renderObserver = null;
let visiblePageNumber = 1;
let layoutGeneration = 0;
const highlightedSpans = new Set();

const savedReadingRate = Number(localStorage.getItem('dictatorReadingRate'));
if (Number.isFinite(savedReadingRate) && savedReadingRate >= 0.5 && savedReadingRate <= 1.5) {
  readingRate = savedReadingRate;
  el.speedRange.value = String(readingRate);
  el.speedValue.textContent = `${readingRate.toFixed(1)}x`;
}

function toast(message) {
  el.toast.textContent = message;
  el.toast.classList.add('visible');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.toast.classList.remove('visible'), 2600);
}

function splitIntoSegments(text, wordsPerSection = 6) {
  return splitTextIntoSegments(text, wordsPerSection);
}

async function loadPdf(file) {
  if (!file || file.type !== 'application/pdf') return toast('Please choose a PDF file');
  renderObserver?.disconnect();
  pageRecords.forEach(record => record.renderTask?.cancel());
  clearHighlights();
  layoutGeneration++;
  speechRunId++;
  window.speechSynthesis.cancel();
  pageRecords = [];
  segments = [];
  extractedText = '';
  currentIndex = -1;
  el.documentName.textContent = file.name;
  el.statusBadge.textContent = 'Loading';
  el.startButton.disabled = true;
  el.previousButton.disabled = true;
  el.repeatButton.disabled = true;
  el.nextButton.disabled = true;
  el.pauseButton.disabled = true;
  el.resumeButton.disabled = true;
  el.pages.innerHTML = '<div class="loading">Loading document…</div>';
  el.dropZone.classList.add('hidden');
  try {
    pdfDoc = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    pageRecords = [];
    segments = [];
    currentIndex = -1;
    await preparePages();
    extractedText = pageRecords.map(page => page.items
      .map(item => typeof item.str === 'string' ? item.str : '')
      .join(' ')).join(' ');
    rebuildSegments();
    if (!segments.length) throw new Error('No readable text found in this PDF');
    [el.startButton, el.previousButton, el.repeatButton, el.nextButton, el.voiceButton].forEach(button => button.disabled = false);
    el.pauseButton.disabled = false;
    el.resumeButton.disabled = false;
    el.resumeSection.max = String(segments.length);
    el.resumeSection.value = '1';
    el.statusBadge.textContent = 'Ready';
    updateProgress();
    await renderPage(pageRecords[0]);
    highlightCurrentSegment(false);
    toast(`${pdfDoc.numPages} pages ready`);
  } catch (error) {
    console.error(error);
    el.statusBadge.textContent = 'Error';
    toast(error.message || 'Could not open this PDF');
  }
}

function pageScale(baseViewport) {
  const width = Math.max(240, Math.min(780, el.viewer.clientWidth - 48));
  return Math.min(width / baseViewport.width, 1.45) * zoom;
}

function createPageShell(record) {
  const pageWrap = document.createElement('div');
  pageWrap.className = 'pdf-page';
  pageWrap.dataset.page = String(record.pageNumber);
  pageWrap.style.width = `${record.viewport.width}px`;
  pageWrap.style.height = `${record.viewport.height}px`;
  record.element = pageWrap;
  return pageWrap;
}

async function preparePages() {
  renderObserver?.disconnect();
  layoutGeneration++;
  el.pages.replaceChildren();
  pageRecords = [];
  let wordIndex = 0;

  for (let pageNumber = 1; pageNumber <= pdfDoc.numPages; pageNumber++) {
    const page = await pdfDoc.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const baseViewport = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: pageScale(baseViewport) });
    const record = {
      pageNumber,
      page,
      items: textContent.items,
      textContent,
      viewport,
      baseViewport,
      rendered: false,
      rendering: null,
      wordStart: wordIndex,
      wordEntries: [],
      expectedWords: [],
    };

    textContent.items.forEach(item => {
      if (typeof item.str !== 'string' || !item.str) return;
      for (const match of item.str.matchAll(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)) {
        record.expectedWords.push(match[0].toLowerCase());
        wordIndex++;
      }
    });

    record.wordEnd = wordIndex;
    pageRecords.push(record);
    el.pages.append(createPageShell(record));
  }

  renderObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const record = pageRecords[Number(entry.target.dataset.page) - 1];
      visiblePageNumber = record.pageNumber;
      renderObserver.unobserve(entry.target);
      renderPage(record).catch(error => {
        console.error(error);
        toast(`Could not render page ${record.pageNumber}`);
      });
    });
  }, { root: el.viewer, rootMargin: '700px 0px', threshold: 0 });

  pageRecords.forEach(record => renderObserver.observe(record.element));
}

async function renderPage(record) {
  if (record.rendered) return;
  if (record.rendering) return record.rendering;

  const generation = layoutGeneration;
  record.renderGeneration = generation;
  record.rendering = (async () => {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const outputScale = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(record.viewport.width * outputScale);
    canvas.height = Math.floor(record.viewport.height * outputScale);
    canvas.style.width = `${record.viewport.width}px`;
    canvas.style.height = `${record.viewport.height}px`;

    const textLayer = document.createElement('div');
    textLayer.className = 'textLayer';
    textLayer.style.width = `${record.viewport.width}px`;
    textLayer.style.height = `${record.viewport.height}px`;

    record.element.replaceChildren(canvas, textLayer);
    const renderTask = record.page.render({
      canvasContext: context,
      canvas,
      viewport: record.viewport,
      transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null,
    });
    record.renderTask = renderTask;
    await renderTask.promise;
    if (generation !== layoutGeneration) return;
    await new TextLayer({
      textContentSource: record.textContent,
      container: textLayer,
      viewport: record.viewport,
    }).render();
    if (generation !== layoutGeneration) return;
    record.textLayer = textLayer;
    const textSpans = Array.from(textLayer.querySelectorAll('span'));
    const mapping = mapRenderedWords(
      record.expectedWords,
      textSpans.map(span => span.textContent),
    );
    record.highlightable = mapping.matches;
    record.wordEntries = mapping.entries.map((entry, index) => ({
      ...entry,
      wordIndex: record.wordStart + index,
      span: textSpans[entry.spanIndex],
    }));
    if (!record.highlightable) {
      console.warn(`PDF rendered text does not match extracted text on page ${record.pageNumber}`);
      toast(`Text/highlight mismatch on PDF page ${record.pageNumber}; skipping its highlight`);
    }
    record.rendered = true;
    applyHighlightToPage(record);
    releaseDistantPages();
  })();

  const renderPromise = record.rendering;
  try {
    await renderPromise;
  } catch (error) {
    if (error.name !== 'RenderingCancelledException') throw error;
  } finally {
    if (record.renderGeneration === generation) {
      record.rendering = null;
      record.renderTask = null;
    }
  }
}

function releaseDistantPages() {
  pageRecords.forEach(record => {
    if (!record.rendered || Math.abs(record.pageNumber - visiblePageNumber) <= 5) return;
    record.textLayer?.querySelectorAll('span.active-word').forEach(span => {
      highlightedSpans.delete(span);
    });
    record.element.replaceChildren();
    record.textLayer = null;
    record.rendered = false;
    renderObserver?.observe(record.element);
  });
}

function rebuildSegments() {
  segments = playbackMode === 'listen'
    ? splitTextIntoSentences(extractedText)
    : splitIntoSegments(extractedText, Number(el.wordCountValue.value));
  let wordIndex = 0;
  segments.forEach(segment => {
    segment.startWord = wordIndex;
    wordIndex += segment.words.length;
    segment.endWord = wordIndex;
  });
  currentIndex = -1;
}

async function rebuildPageLayouts() {
  renderObserver?.disconnect();
  clearHighlights();
  layoutGeneration++;
  for (const record of pageRecords) {
    record.renderTask?.cancel();
    record.renderTask = null;
    record.viewport = record.page.getViewport({ scale: pageScale(record.baseViewport) });
    record.rendered = false;
    record.rendering = null;
    record.textLayer = null;
    record.element = createPageShell(record);
  }
  el.pages.replaceChildren(...pageRecords.map(record => record.element));
  renderObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const record = pageRecords[Number(entry.target.dataset.page) - 1];
      visiblePageNumber = record.pageNumber;
      renderObserver.unobserve(entry.target);
      renderPage(record).catch(error => {
        console.error(error);
        toast(`Could not render page ${record.pageNumber}`);
      });
    });
  }, { root: el.viewer, rootMargin: '700px 0px', threshold: 0 });
  pageRecords.forEach(record => renderObserver.observe(record.element));
  if (currentIndex >= 0) highlightCurrentSegment();
  else await renderPage(pageRecords[0]);
}

function clearHighlights() {
  highlightedSpans.forEach(span => {
    span.classList.remove('active-word');
    span.textContent = span.dataset.originalText;
  });
  highlightedSpans.clear();
}

function applyHighlightToPage(record) {
  if (!record.rendered || !record.highlightable || currentIndex < 0 || !segments[currentIndex]) return;
  const segment = segments[currentIndex];
  const entriesBySpan = new Map();

  record.wordEntries.forEach(entry => {
    if (entry.wordIndex < segment.startWord || entry.wordIndex >= segment.endWord) return;
    const span = entry.span;
    if (!span) return;
    if (span.dataset.originalText == null) span.dataset.originalText = span.textContent;
    if (!entriesBySpan.has(span)) entriesBySpan.set(span, []);
    entriesBySpan.get(span).push(entry);
  });

  entriesBySpan.forEach((entries, span) => {
    span.classList.add('active-word');
    highlightedSpans.add(span);
    const original = span.dataset.originalText;
    const fragment = document.createDocumentFragment();
    let cursor = 0;
    entries.forEach(entry => {
      fragment.append(document.createTextNode(original.slice(cursor, entry.start)));
      const mark = document.createElement('mark');
      mark.className = 'dictation-highlight';
      mark.textContent = original.slice(entry.start, entry.end);
      fragment.append(mark);
      cursor = entry.end;
    });
    fragment.append(document.createTextNode(original.slice(cursor)));
    span.replaceChildren(fragment);
  });
}

async function highlightCurrentSegment(scroll = true) {
  clearHighlights();
  if (currentIndex < 0 || !segments[currentIndex]) return;

  const segment = segments[currentIndex];
  const targetPage = pageRecords.find(record =>
    segment.startWord >= record.wordStart && segment.startWord < record.wordEnd
  ) || pageRecords.at(-1);
  if (!targetPage) return;

  visiblePageNumber = targetPage.pageNumber;
  if (scroll) targetPage.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
  await renderPage(targetPage);
  if (segments[currentIndex] !== segment) return;
  pageRecords.forEach(applyHighlightToPage);
}

function updateProgress() {
  const position = currentIndex < 0 ? 0 : currentIndex + 1;
  el.progressText.textContent = `${position} / ${segments.length}`;
  el.progressFill.style.width = `${segments.length ? position / segments.length * 100 : 0}%`;
  el.previousButton.disabled = currentIndex <= 0;
  el.nextButton.disabled = !segments.length || currentIndex >= segments.length - 1;
  el.resumeSection.disabled = !segments.length;
  el.resumeButton.disabled = !segments.length;
  if (segments.length) el.resumeSection.max = String(segments.length);
  el.startButton.querySelector('span').textContent = playbackMode === 'listen'
    ? (currentIndex >= 0 ? 'Restart listening' : 'Listen to document')
    : (currentIndex >= 0 ? 'Restart dictation' : 'Start dictating');
}

async function speakCurrent() {
  if (currentIndex < 0 || currentIndex >= segments.length) return;
  window.speechSynthesis.cancel();
  const runId = ++speechRunId;
  const segment = segments[currentIndex];
  playbackPaused = false;
  updatePauseButton();
  await highlightCurrentSegment();
  if (runId !== speechRunId || segments[currentIndex] !== segment) return;

  const spokenText = playbackMode === 'dictate' ? textForSpeech(segment.text) : segment.text;
  const utterance = new SpeechSynthesisUtterance(spokenText);
  utterance.rate = readingRate;
  const selectedVoice = window.speechSynthesis
    .getVoices()
    .find(voice => voice.voiceURI === el.voiceSelect.value);
  if (selectedVoice) utterance.voice = selectedVoice;
  utterance.onstart = () => {
    el.statusBadge.textContent = playbackMode === 'listen' ? 'Reading' : 'Speaking';
  };
  utterance.onend = () => {
    if (runId !== speechRunId) return;
    if (playbackMode === 'listen' && !playbackPaused) {
      window.setTimeout(() => {
        if (runId === speechRunId && playbackMode === 'listen' && !playbackPaused) nextSegment();
      }, 120);
    } else {
      el.statusBadge.textContent = listening ? 'Listening' : 'Dictating';
    }
  };
  window.speechSynthesis.speak(utterance);
}

function startDictation() {
  currentIndex = 0;
  el.statusBadge.textContent = playbackMode === 'listen' ? 'Reading' : 'Dictating';
  updateProgress();
  speakCurrent();
  if (recognition && playbackMode === 'dictate') startListening();
}

function nextSegment() {
  if (!segments.length) return;
  if (currentIndex < segments.length - 1) {
    currentIndex++;
    updateProgress();
    speakCurrent();
  } else {
    speechRunId++;
    window.speechSynthesis.cancel();
    el.statusBadge.textContent = 'Complete';
    toast(playbackMode === 'listen' ? 'Document finished' : 'Dictation complete');
  }
}

function previousSegment() {
  if (currentIndex > 0) {
    currentIndex--;
    updateProgress();
    speakCurrent();
  }
}

function setPlaybackMode(mode) {
  if (mode === playbackMode) return;
  playbackMode = mode;
  speechRunId++;
  window.speechSynthesis.cancel();
  playbackPaused = false;
  if (listening && recognition) {
    listening = false;
    try { recognition.stop(); } catch {}
    updateListeningUi();
  }
  el.dictateMode.classList.toggle('active', mode === 'dictate');
  el.listenMode.classList.toggle('active', mode === 'listen');
  el.dictateMode.setAttribute('aria-pressed', String(mode === 'dictate'));
  el.listenMode.setAttribute('aria-pressed', String(mode === 'listen'));
  el.modeTitle.textContent = mode === 'listen' ? 'Listen' : 'Dictation';
  el.wordCountLabel.textContent = mode === 'listen' ? 'Listening follows sentences' : 'Words per section';
  el.wordCountRange.disabled = mode === 'listen';
  el.wordCountValue.disabled = mode === 'listen';
  rebuildSegments();
  updateProgress();
  clearHighlights();
  updatePauseButton();
  if (segments.length) highlightCurrentSegment(false);
}

function updatePauseButton() {
  const action = playbackMode === 'listen' ? 'reading' : 'dictation';
  el.pauseButton.classList.toggle('active', playbackPaused);
  el.pauseButton.setAttribute('aria-label', playbackPaused ? `Resume ${action}` : `Pause ${action}`);
  el.pauseButton.title = playbackPaused ? `Resume ${action} (Space)` : `Pause ${action} (Space)`;
  el.pauseButton.innerHTML = playbackPaused
    ? '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="M7 5h3v14H7zM14 5h3v14h-3z"/></svg>';
  if (playbackPaused) el.statusBadge.textContent = 'Paused';
}

function togglePause() {
  if (currentIndex < 0 || !segments.length) return;
  if (!playbackPaused && window.speechSynthesis.speaking) {
    window.speechSynthesis.pause();
    playbackPaused = true;
  } else if (playbackPaused) {
    window.speechSynthesis.resume();
    playbackPaused = false;
  }
  updatePauseButton();
  if (!playbackPaused && !window.speechSynthesis.speaking) speakCurrent();
}

function resumeAtSection() {
  if (!segments.length) return;
  const section = Math.min(segments.length, Math.max(1, Number(el.resumeSection.value) || 1));
  el.resumeSection.value = String(section);
  currentIndex = section - 1;
  playbackPaused = false;
  updateProgress();
  speakCurrent();
  toast(`Resumed at section ${section}`);
}

function processVoiceTranscript(transcript) {
  const now = Date.now();
  if (now - (recognition.lastCommandAt || 0) < 1400) return;

  const command = classifyVoiceCommand(transcript);
  if (command === 'next') {
    recognition.lastCommandAt = now;
    toast('Voice command: Next');
    nextSegment();
  } else if (command === 'previous') {
    recognition.lastCommandAt = now;
    toast('Voice command: Previous');
    previousSegment();
  } else if (command === 'repeat') {
    recognition.lastCommandAt = now;
    toast('Voice command: Repeat');
    speakCurrent();
  }
}

function setupVoiceRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    el.voiceButton.disabled = true;
    el.voiceHint.textContent = 'Use Chrome or Edge for voice control';
    el.voiceTitle.textContent = 'Browser unsupported';
    return;
  }
  if (!window.isSecureContext) {
    el.voiceHint.textContent = 'HTTPS or localhost is required';
  } else {
    el.voiceHint.textContent = 'Press to allow microphone';
  }
  recognition = new SpeechRecognition();
  recognition.continuous = !(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
  recognition.interimResults = true;
  recognition.lang = 'en-US';
  recognition.maxAlternatives = 3;
  recognition.onstart = () => {
    listening = true;
    updateListeningUi();
    el.voiceHint.textContent = 'Listening — say “next”';
  };
  recognition.onsoundstart = () => {
    el.voiceHint.textContent = 'Microphone heard sound';
  };
  recognition.onspeechstart = () => {
    el.voiceHint.textContent = 'Listening to your command';
  };
  recognition.onresult = event => {
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      let transcript = '';
      for (let n = 0; n < result.length; n++) transcript += ` ${result[n].transcript}`;
      transcript = transcript.trim().toLowerCase();
      el.voiceHint.textContent = transcript
        ? `Heard: “${transcript}”`
        : 'Listening — say “next”';
      if (!result.isFinal) continue;
      processVoiceTranscript(transcript);
    }
  };
  recognition.onspeechend = () => {
    el.voiceHint.textContent = 'Processing voice command';
  };
  recognition.onnomatch = () => {
    el.voiceHint.textContent = 'No command recognized — try “next”';
  };
  recognition.onend = () => {
    if (listening) {
      window.setTimeout(() => {
        if (listening) {
          try { recognition.start(); } catch {}
        }
      }, 700);
    }
  };
  recognition.onerror = event => {
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      listening = false;
      updateListeningUi();
      toast('Microphone permission was denied');
      el.voiceHint.textContent = 'Allow microphone access, then try again';
    } else if (event.error === 'audio-capture') {
      listening = false;
      updateListeningUi();
      toast('No working microphone was found');
      el.voiceHint.textContent = 'Check your microphone';
    } else if (event.error === 'network') {
      listening = false;
      updateListeningUi();
      toast('On-device voice recognition is unavailable here. Use Chrome or the arrow keys.');
      el.voiceHint.textContent = 'Cloud blocked — use arrows or Chrome';
    } else if (event.error === 'no-speech') {
      el.voiceHint.textContent = 'Listening — say “next”';
    }
  };
}

function updateListeningUi() {
  el.voiceButton.classList.toggle('active', listening);
  el.voiceTitle.textContent = listening ? 'Listening…' : 'Start listening';
  el.voiceHint.textContent = listening ? 'Say “next” to continue' : 'Voice commands are off';
}

function startListening() {
  if (!recognition) return;
  if (listening) return;
  listening = true;
  updateListeningUi();
  try {
    recognition.start();
  } catch (error) {
    listening = false;
    updateListeningUi();
    toast('Voice recognition could not start');
  }
}

function toggleListening() {
  if (!recognition) return;
  if (listening) {
    listening = false;
    try { recognition.stop(); } catch {}
    updateListeningUi();
  } else {
    startListening();
  }
}

el.fileInput.addEventListener('change', event => loadPdf(event.target.files[0]));
document.querySelector('#headerUpload').addEventListener('click', () => el.fileInput.click());
el.dropZone.addEventListener('dragover', event => { event.preventDefault(); el.dropZone.classList.add('dragging'); });
el.dropZone.addEventListener('dragleave', () => el.dropZone.classList.remove('dragging'));
el.dropZone.addEventListener('drop', event => { event.preventDefault(); el.dropZone.classList.remove('dragging'); loadPdf(event.dataTransfer.files[0]); });
el.startButton.addEventListener('click', startDictation);
el.dictateMode.addEventListener('click', () => setPlaybackMode('dictate'));
el.listenMode.addEventListener('click', () => setPlaybackMode('listen'));
el.nextButton.addEventListener('click', nextSegment);
el.previousButton.addEventListener('click', previousSegment);
el.repeatButton.addEventListener('click', speakCurrent);
el.voiceButton.addEventListener('click', toggleListening);
el.pauseButton.addEventListener('click', togglePause);
el.resumeButton.addEventListener('click', resumeAtSection);

function updateWordCount(nextValue) {
  const count = Math.min(20, Math.max(1, Number(nextValue) || 6));
  el.wordCountRange.value = String(count);
  el.wordCountValue.value = String(count);
  if (!extractedText) return;
  segments = splitIntoSegments(extractedText, count);
  currentIndex = -1;
  playbackPaused = false;
  window.speechSynthesis.cancel();
  updatePauseButton();
  updateProgress();
  document.querySelectorAll('.textLayer span').forEach(span => {
    span.classList.remove('active-word');
    if (span.dataset.originalText != null) span.textContent = span.dataset.originalText;
  });
  toast(`Each section now has ${count} word${count === 1 ? '' : 's'}`);
}

el.wordCountRange.addEventListener('input', event => updateWordCount(event.target.value));
el.wordCountValue.addEventListener('change', event => updateWordCount(event.target.value));

el.speedRange.addEventListener('input', event => {
  readingRate = Number(event.target.value);
  el.speedValue.textContent = `${readingRate.toFixed(1)}x`;
  localStorage.setItem('dictatorReadingRate', String(readingRate));
});

el.voiceSelect.addEventListener('change', () => {
  localStorage.setItem('dictatorVoice', el.voiceSelect.value);
  toast('Voice updated');
  if (currentIndex >= 0) speakCurrent();
});

function populateVoices() {
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return;
  const selected = localStorage.getItem('dictatorVoice');
  const preferredNames = /(samantha|alex|ava|allison|susan|serena|victoria|daniel|karen|moira|tessa|rishi|aria|jenny|guy|sonia|zira|david|mark|google us english|google uk english|microsoft)/i;
  const curated = voices.filter(voice =>
    /^en[-_]/i.test(voice.lang) && preferredNames.test(`${voice.name} ${voice.voiceURI}`)
  );
  const sorted = (curated.length ? curated : voices.filter(voice => /^en[-_]/i.test(voice.lang))).sort((a, b) => {
    if (a.lang.startsWith('en') !== b.lang.startsWith('en')) return a.lang.startsWith('en') ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  el.voiceSelect.innerHTML = '';
  sorted.forEach(voice => {
    const option = document.createElement('option');
    option.value = voice.voiceURI;
    option.textContent = `${voice.name} — ${voice.lang}${voice.localService ? '' : ' (network)'}`;
    el.voiceSelect.append(option);
  });
  el.voiceSelect.disabled = false;
  if (sorted.some(voice => voice.voiceURI === selected)) el.voiceSelect.value = selected;
  else {
    const preferred = sorted.find(voice => voice.lang.startsWith('en')) || sorted[0];
    el.voiceSelect.value = preferred.voiceURI;
  }
}

populateVoices();
window.speechSynthesis?.addEventListener?.('voiceschanged', populateVoices);

window.addEventListener('keydown', event => {
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target.isContentEditable) return;
  if (event.repeat) {
    event.preventDefault();
    return;
  }
  if (event.key === 'ArrowRight') {
    event.preventDefault();
    nextSegment();
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault();
    previousSegment();
  } else if (event.key.toLowerCase() === 'r') {
    event.preventDefault();
    speakCurrent();
  } else if (event.code === 'Space') {
    event.preventDefault();
    togglePause();
  }
}, true);

document.querySelector('#zoomIn').addEventListener('click', async () => {
  if (!pdfDoc) return;
  zoom = Math.min(1.6, zoom + .1);
  el.zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
  await rebuildPageLayouts();
});
document.querySelector('#zoomOut').addEventListener('click', async () => {
  if (!pdfDoc) return;
  zoom = Math.max(.6, zoom - .1);
  el.zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
  await rebuildPageLayouts();
});
document.querySelector('#infoButton').addEventListener('click', () => document.querySelector('#modal').hidden = false);
document.querySelector('#modalClose').addEventListener('click', () => document.querySelector('#modal').hidden = true);
document.querySelector('#modal').addEventListener('click', event => { if (event.target.id === 'modal') event.target.hidden = true; });
window.addEventListener('beforeunload', () => { window.speechSynthesis.cancel(); if (recognition) recognition.stop(); });

setupVoiceRecognition();
