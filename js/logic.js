/* Pure calculations: no DOM, no storage, so they can be tested with Node. */
(function (root) {
  const STAGES = [
    { key: 'u', label: 'Understand', hint: 'Know the definition and motivation' },
    { key: 'd', label: 'Derive', hint: 'Reproduce the derivation without looking' },
    { key: 's', label: 'Solve', hint: 'Solve a fresh calculation or proof' },
    { key: 'e', label: 'Explain', hint: 'Explain what the result means' },
  ];

  const stagesDone = (p) => STAGES.filter((s) => p && p[s.key]).length;
  const topicScore = (p) => stagesDone(p) / STAGES.length;

  function statsFor(topics, progress) {
    let stages = 0, mastered = 0, flagged = 0;
    for (const t of topics) {
      const p = progress[t.id];
      stages += stagesDone(p);
      if (stagesDone(p) === STAGES.length) mastered++;
      if (p && p.flagged) flagged++;
    }
    const total = topics.length;
    return { total, mastered, flagged, score: total ? stages / (total * STAGES.length) : 0 };
  }

  const allTopics = (subject) => subject.chapters.flatMap((c) => c.topics);

  // Local calendar date as YYYY-MM-DD (toISOString would shift it to UTC).
  const dayKey = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  // Whole calendar days from `from` to `to`, both YYYY-MM-DD.
  const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

  function studyQueue(subject, progress, today, priority) {
    const daysToExam = subject.examDate ? daysBetween(today, subject.examDate) : null;
    const rows = [];
    for (const chapter of subject.chapters) {
      const chapterScore = statsFor(chapter.topics, progress).score;
      for (const topic of chapter.topics) {
        const p = progress[topic.id] || {};
        const rank = priority({
          score: topicScore(p),
          flagged: !!p.flagged,
          daysSince: p.updated ? daysBetween(p.updated, today) : null,
          chapterScore,
          daysToExam,
        });
        if (rank > 0) rows.push({ chapter, topic, rank });
      }
    }
    return rows.sort((a, b) => b.rank - a.rank); // stable: ties keep syllabus order
  }

  // Consecutive study days ending today (or yesterday, so a streak isn't lost at midnight).
  function streak(sessions, now) {
    const days = new Set(sessions.map((s) => s.date));
    let i = days.has(dayKey(now)) ? 0 : 1;
    let n = 0;
    while (days.has(dayKey(addDays(now, -i)))) { n++; i++; }
    return n;
  }

  const api = { STAGES, stagesDone, topicScore, statsFor, allTopics, dayKey, daysBetween, addDays, studyQueue, streak };
  root.Logic = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
