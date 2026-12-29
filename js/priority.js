/* Decides the order of the "Study next" list. */
(function (root) {
  /**
   * @param {object} t
   * @param {number}  t.score         0, .25, .5, .75 or 1 (share of the 4 stages done)
   * @param {boolean} t.flagged       you marked it "needs review"
   * @param {?number} t.daysSince     days since you last touched it (null = never)
   * @param {number}  t.chapterScore  0..1 progress of the whole chapter
   * @param {?number} t.daysToExam    null if no exam date is set
   * @returns {number} higher = study sooner; 0 or less = leave off the list
   */
  function priorityScore(t) {
    // TODO(you): replace this with your own study strategy (5-10 lines).
    // Default: every unfinished or flagged subtopic, in syllabus order.
    return t.score < 1 || t.flagged ? 1 : 0;
  }

  root.priorityScore = priorityScore;
  if (typeof module !== 'undefined') module.exports = priorityScore;
})(typeof window !== 'undefined' ? window : globalThis);
