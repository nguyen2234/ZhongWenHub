import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const staging = 'data/hsk30/staging';
const output = 'data/practice-generated/v1/questions.json';
const importOutput = 'data/practice-generated/v1/import.json';
const audioDir = 'Fontend/public/audio/generated-practice/v1';
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8').replace(/^\uFEFF/, ''));
const hanziOnly = (s) => typeof s === 'string' && /^\p{Script=Han}+$/u.test(s);
const count = (text, word) => text.split(word).length - 1;

// Match only unique, nonoverlapping occurrences, in passage order.
export function makeCloze(passage, candidates, max = 3) {
  if (typeof passage !== 'string') return null;
  const spans = [];
  for (const word of [...new Set(candidates ?? [])]) {
    if (!hanziOnly(word) || word.length < 2 || count(passage, word) !== 1) continue;
    const start = passage.indexOf(word);
    const end = start + word.length;
    // Adjacent masks would merge into one run of underscores in the renderer.
    if (!spans.some((span) => start <= span.end && end >= span.start)) spans.push({ start, end, word });
  }
  spans.sort((a, b) => a.start - b.start);
  const chosen = spans.slice(0, max);
  if (!chosen.length) return null;
  let masked = passage;
  for (const span of [...chosen].reverse()) masked = masked.slice(0, span.start) + '___' + masked.slice(span.end);
  return { masked, blanks: chosen.map((span, i) => ({ id: String(i + 1), answer: span.word, options: [] })) };
}

// Longest vocabulary match gives stable word boundaries without platform-specific ICU.
export function tokenize(sentence, dictionary) {
  const chars = [...sentence].filter((c) => /\p{Script=Han}/u.test(c));
  const tokens = [];
  for (let i = 0; i < chars.length;) {
    let token = chars[i];
    for (let length = Math.min(8, chars.length - i); length > 1; length--) {
      const candidate = chars.slice(i, i + length).join('');
      if (dictionary.has(candidate)) { token = candidate; break; }
    }
    tokens.push(token);
    i += [...token].length;
  }
  return tokens;
}

export function buildQuestions() {
  const questions = [];
  const audio = [];
  const levels = [];
  for (let level = 1; level <= 4; level++) {
    const vocabFile = `${staging}/hsk${level}_${level === 1 ? 'vocabulary_examples' : 'vocabulary_enrichment'}.json`;
    const readingFile = `${staging}/hsk${level}_reading_passages.json`;
    levels.push({ level, vocabFile, readingFile, vocab: readJson(vocabFile), readings: readJson(readingFile) });
  }
  const dictionary = new Set(levels.flatMap((l) => l.vocab.map((v) => v.hanzi)).filter(hanziOnly));
  const add = (level, type, index, source, fields) => {
    const key = `practice-v1:hsk${level}:${type}:${String(index).padStart(2, '0')}`;
    questions.push({
      source,
      payload: {
        type, hskLevel: level, difficulty: level === 1 ? 'EASY' : 'MEDIUM',
        skill: type.startsWith('listen-') ? 'listening' : type === 'matching' ? 'vocabulary' : 'reading',
        title: `HSK ${level} · ${{ matching: 'Nối cặp tương ứng', 'listen-fill-blank': 'Nghe điền từ', 'listen-order': 'Nghe sắp xếp câu', 'reading-cloze': 'Đọc điền nhiều chỗ trống' }[type]} ${index}`,
        status: 'DRAFT', xpReward: 10, sourceId: key,
        sourceLicense: 'PROJECT_STAGING_REVIEW_REQUIRED',
        tags: 'practice-generated-v1,source-review-required',
        ...fields,
      },
    });
  };
  for (const { level, vocabFile, readingFile, vocab, readings } of levels) {
    const unique = [];
    for (let i = 0; i < vocab.length; i++) {
      const v = vocab[i];
      if (!hanziOnly(v.hanzi) || !v.meaningVi?.trim() || unique.some((u) => u.v.hanzi === v.hanzi || u.v.meaningVi === v.meaningVi)) continue;
      unique.push({ v, i });
      if (unique.length === 20) break;
    }
    if (unique.length < 20) throw new Error(`HSK ${level}: insufficient distinct vocabulary`);
    for (let group = 0; group < 5; group++) {
      const entries = unique.slice(group * 4, group * 4 + 4);
      const pairs = entries.map(({ v }, i) => ({ id: String(i + 1), hanzi: v.hanzi, meaning: v.meaningVi.trim() }));
      add(level, 'matching', group + 1, { file: vocabFile, indices: entries.map((e) => e.i) }, {
        instruction: 'Nối mỗi từ tiếng Trung với nghĩa tiếng Việt tương ứng.',
        promptHanzi: '请将词语与意思配对。', matchingPairs: pairs,
        correctAnswer: pairs.map((p) => `${p.hanzi}=${p.meaning}`).join('; '),
        explanation: 'Đối chiếu nghĩa của từng từ: ' + entries.map(({ v }) => `${v.hanzi} (${v.pinyin}): ${v.meaningVi}`).join('; '),
      });
    }
    let listeningCount = 0;
    const usedSentences = new Set();
    for (let i = 0; i < vocab.length && listeningCount < 5; i++) {
      const v = vocab[i];
      const example = v.examples?.[0] ?? (v.examplesJson ? JSON.parse(v.examplesJson)[0] : null);
      const sentence = example?.zh ?? example?.chinese ?? v.exampleSentenceZh;
      if (typeof sentence !== 'string' || !/^[\p{Script=Han}，。！？]+$/u.test(sentence) || sentence.length < 6 || sentence.length > 24 || usedSentences.has(sentence)) continue;
      const tokens = tokenize(sentence, dictionary);
      if (tokens.length < 3 || tokens.length > 18 || !hanziOnly(v.hanzi) || count(sentence, v.hanzi) !== 1) continue;
      const cloze = makeCloze(sentence, [v.hanzi], 1);
      if (!cloze) continue;
      usedSentences.add(sentence);
      listeningCount++;
      const filename = `hsk${level}-${String(listeningCount).padStart(2, '0')}.wav`;
      const audioUrl = `/audio/generated-practice/v1/${filename}`;
      const source = { file: vocabFile, index: i, audio: { filename, transcript: sentence, engine: 'espeak-ng@1.0.2', voice: 'cmn', speed: 140 } };
      audio.push(source.audio);
      const translation = example?.meaningVi ?? example?.translation ?? v.exampleSentenceVi ?? '';
      add(level, 'listen-fill-blank', listeningCount, source, {
        instruction: 'Nghe câu tiếng Trung và nhập từ còn thiếu.',
        promptHanzi: cloze.masked, audioUrl, clozeBlanks: cloze.blanks,
        correctAnswer: sentence, explanation: `Từ ${v.hanzi} (${v.pinyin}) có nghĩa là ${v.meaningVi}. Trong câu: ${sentence} ${translation}`.trim(),
        tags: 'practice-generated-v1,synthetic-mandarin,source-review-required',
      });
      add(level, 'listen-order', listeningCount, source, {
        instruction: 'Nghe và sắp xếp các từ thành câu hoàn chỉnh.',
        promptHanzi: '请听录音并排列词语。', audioUrl, sentenceTokens: tokens,
        correctAnswer: tokens.join(''), explanation: `Thứ tự các từ tạo thành câu ${sentence} ${translation}`.trim(),
        tags: 'practice-generated-v1,synthetic-mandarin,source-review-required',
      });
    }
    if (listeningCount !== 5) throw new Error(`HSK ${level}: insufficient listening sentences`);
    let readingCount = 0;
    for (let i = 0; i < readings.length && readingCount < 5; i++) {
      const reading = readings[i];
      let cloze = makeCloze(reading.passageZh, reading.targetWords);
      if (!cloze || cloze.blanks.length < 2) {
        const extraWords = vocab.map((v) => v.hanzi).filter((word) => hanziOnly(word) && word.length >= 2 && count(reading.passageZh, word) === 1);
        cloze = makeCloze(reading.passageZh, [...(reading.targetWords ?? []), ...extraWords]);
      }
      if (!cloze || cloze.blanks.length < 2) continue;
      readingCount++;
      add(level, 'reading-cloze', readingCount, { file: readingFile, index: i }, {
        instruction: 'Đọc đoạn văn và điền từ vào từng chỗ trống theo thứ tự.',
        promptHanzi: '请阅读并填写空缺。', readingPassage: cloze.masked, clozeBlanks: cloze.blanks,
        correctAnswer: reading.passageZh,
        explanation: 'Các chỗ trống theo thứ tự trong đoạn là ' + cloze.blanks.map((b) => {
          const word = vocab.find((v) => v.hanzi === b.answer);
          return word ? `${b.answer} (${word.meaningVi})` : b.answer;
        }).join(', ') + '.',
      });
    }
    if (readingCount !== 5) throw new Error(`HSK ${level}: insufficient reading passages`);
  }
  return { questions, audio };
}

async function main() {
  const mode = process.argv[2] ?? '--dry-run';
  if (!['--dry-run', '--write', '--check'].includes(mode)) throw new Error('Use --dry-run, --write, or --check');
  const { questions, audio } = buildQuestions();
  if (mode === '--dry-run') {
    console.log(JSON.stringify({ questions: questions.length, audio: audio.length, byType: Object.fromEntries(
      [...new Set(questions.map((q) => q.payload.type))].map((t) => [t, questions.filter((q) => q.payload.type === t).length])
    ) }, null, 2));
    return;
  }
  let synth;
  if (mode === '--write') synth = (await import('espeak-ng')).default;
  if (mode === '--write') fs.mkdirSync(path.join(root, audioDir), { recursive: true });
  const audioManifest = [];
  for (const record of audio) {
    const file = path.join(root, audioDir, record.filename);
    if (mode === '--write') {
      const engine = await synth({ arguments: ['-v', record.voice, '-s', String(record.speed), '-w', 'output.wav', record.transcript], print: () => {}, printErr: (message) => { throw new Error(message); } });
      fs.writeFileSync(file, engine.FS.readFile('output.wav'));
    }
    const bytes = fs.readFileSync(file);
    if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE' || bytes.length < 1000)
      throw new Error(`Invalid WAV: ${record.filename}`);
    audioManifest.push({ ...record, sha256: hash(bytes) });
  }
  const json = JSON.stringify({ version: 1, provenance: 'Project-local staging; synthetic Mandarin audio; academic and source-rights review required.', audio: audioManifest, questions }, null, 2) + '\n';
  const importJson = JSON.stringify({ items: questions.map((q) => q.payload), dryRun: true }, null, 2) + '\n';
  const destination = path.join(root, output);
  if (mode === '--write') {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, json);
    fs.writeFileSync(path.join(root, importOutput), importJson);
  } else if (fs.readFileSync(destination, 'utf8') !== json || fs.readFileSync(path.join(root, importOutput), 'utf8') !== importJson) {
    throw new Error('Generated manifest differs; regenerate with --write');
  }
  console.log(`${mode}: ${questions.length} questions, ${audio.length} WAV files`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
