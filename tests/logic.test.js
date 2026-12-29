const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const Store = require('../js/store.js');
const iqc = require('../js/data/iqc.js');
const ase = require('../js/data/ase.js');
const reai = require('../js/data/reai.js');

test('IQC seed has 9 chapters, unique ids and a 10-day plan', () => {
  const ids = L.allTopics(iqc).map((t) => t.id);
  assert.strictEqual(iqc.chapters.length, 9);
  assert.strictEqual(new Set(ids).size, ids.length);
  assert.strictEqual(iqc.plan.length, 10);
});

test('REAI seed is complete and keeps the course numbering', () => {
  assert.deepStrictEqual(reai.chapters.map((c) => c.label), ['0', '1a', '1b', '1c', '2', '3', '4', 'X']);
  assert.strictEqual(reai.plan.length, 10);
  assert.strictEqual(reai.readiness.length, 32);
  assert.deepStrictEqual(reai.look.stages.map((s) => s.key), L.STAGES.map((s) => s.key));
});

test('ASE seed is complete and no subjects share ids', () => {
  assert.strictEqual(ase.chapters.length, 10); // 9 lectures + cross-lecture revision
  assert.strictEqual(ase.plan.length, 10);
  assert.strictEqual(ase.readiness.length, 24);
  assert.deepStrictEqual(ase.look.stages.map((s) => s.key), L.STAGES.map((s) => s.key));
  const ids = [iqc, ase, reai].flatMap(L.allTopics).map((t) => t.id);
  assert.strictEqual(new Set(ids).size, ids.length);
});

test('a new seed joins existing saved data without touching progress', () => {
  const saved = Store.withSeeds(Store.empty(), [iqc]);
  saved.progress['iqc-c1-t1'] = { u: true };
  const next = Store.withSeeds(saved, [iqc, ase]);
  assert.deepStrictEqual(next.subjects.map((s) => s.id), ['iqc', 'ase']);
  assert.strictEqual(next.current, 'iqc');
  assert.deepStrictEqual(next.progress, { 'iqc-c1-t1': { u: true } });
  assert.strictEqual(next.subjects[1].look, undefined);
});

test('progress counts stages; mastered needs all four', () => {
  const topics = [{ id: 'a' }, { id: 'b' }];
  const stats = L.statsFor(topics, { a: { u: true, d: true, s: true, e: true }, b: { u: true, d: true, flagged: true } });
  assert.deepStrictEqual(stats, { total: 2, mastered: 1, flagged: 1, score: 0.75 });
  assert.strictEqual(L.statsFor([], {}).score, 0);
});

test('day arithmetic works across a year boundary', () => {
  assert.strictEqual(L.daysBetween('2026-12-29', '2027-01-02'), 4);
});

test('queue drops non-positive ranks and sorts by rank', () => {
  const subject = { examDate: '', chapters: [{ topics: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }] };
  const progress = { b: { u: true } };
  const queue = L.studyQueue(subject, progress, '2026-12-29', (t) => (t.score ? 2 : 1));
  assert.deepStrictEqual(queue.map((q) => q.topic.id), ['b', 'a', 'c']);
  assert.strictEqual(L.studyQueue(subject, progress, '2026-12-29', () => 0).length, 0);
});

test('streak survives until the end of the next day', () => {
  const sessions = [{ date: '2026-12-27' }, { date: '2026-12-28' }];
  assert.strictEqual(L.streak(sessions, new Date(2026, 11, 29)), 2);
  assert.strictEqual(L.streak(sessions, new Date(2026, 11, 30)), 0);
});

test('backup validation rejects other JSON; seeding keeps edits', () => {
  assert.strictEqual(Store.isValid({ hello: 1 }), false);
  const state = Store.withSeeds(Store.empty(), [iqc]);
  assert.strictEqual(Store.isValid(state), true);
  state.subjects[0].examDate = '2027-01-08';
  assert.strictEqual(Store.withSeeds(state, [iqc]).subjects[0].examDate, '2027-01-08');
});
