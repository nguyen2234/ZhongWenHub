import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildQuestions, makeCloze, tokenize } from './generate.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8').replace(/^\uFEFF/, ''));

test('cloze only masks unique nonoverlapping words in passage order', () => {
  assert.deepEqual(makeCloze('我喜欢在这里学习新中文。', ['中文', '学习', '喜欢']), {
    masked: '我___在这里___新___。',
    blanks: [{ id: '1', answer: '喜欢', options: [] }, { id: '2', answer: '学习', options: [] }, { id: '3', answer: '中文', options: [] }],
  });
  assert.equal(makeCloze('学生和学生', ['学生']), null);
  assert.equal(makeCloze('学习中文', ['学习', '习中']).blanks.length, 1);
  assert.deepEqual(makeCloze('学习中文和汉语', ['学习', '中文', '汉语']), {
    masked: '___中文和___',
    blanks: [{ id: '1', answer: '学习', options: [] }, { id: '2', answer: '汉语', options: [] }],
  });
});

test('tokenization preserves Chinese characters in order', () => {
  assert.deepEqual(tokenize('我喜欢学习中文。', new Set(['喜欢', '学习', '中文'])), ['我', '喜欢', '学习', '中文']);
});

test('generated content has complete structures and reproducible source references', () => {
  const { questions, audio } = buildQuestions();
  assert.equal(questions.length, 80);
  assert.equal(audio.length, 20);
  assert.equal(new Set(questions.map(({ payload }) => payload.sourceId)).size, 80);
  for (const { payload: q } of questions) {
    assert.equal(q.status, 'DRAFT');
    assert.ok(q.hskLevel >= 1 && q.hskLevel <= 4);
    if (q.type === 'matching') {
      assert.equal(q.matchingPairs.length, 4);
      assert.equal(new Set(q.matchingPairs.map((p) => p.hanzi)).size, 4);
      assert.equal(new Set(q.matchingPairs.map((p) => p.meaning)).size, 4);
    } else if (q.type === 'listen-order') {
      assert.match(q.audioUrl, /^\/audio\/generated-practice\/v1\/hsk[1-4]-\d{2}\.wav$/);
      assert.equal(q.sentenceTokens.join(''), q.correctAnswer);
    } else {
      const text = q.type === 'reading-cloze' ? q.readingPassage : q.promptHanzi;
      if (q.type === 'listen-fill-blank') assert.match(q.audioUrl, /^\/audio\/generated-practice\/v1\//);
      assert.equal((text.match(/___/g) || []).length, q.clozeBlanks.length);
      assert.ok(q.clozeBlanks.length >= (q.type === 'reading-cloze' ? 2 : 1));
    }
  }
  const manifest = read('data/practice-generated/v1/questions.json');
  assert.deepEqual(manifest.questions, questions);
  assert.deepEqual(read('data/practice-generated/v1/import.json').items, questions.map((q) => q.payload));
  for (const entry of manifest.audio) {
    const wav = fs.readFileSync(path.join(root, 'Fontend/public/audio/generated-practice/v1', entry.filename));
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
    assert.equal(createHash('sha256').update(wav).digest('hex'), entry.sha256);
  }
});
