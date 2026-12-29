/* Saved state in localStorage, plus backup validation. */
(function (root) {
  const KEY = 'study-dashboard-v1';

  const empty = () => ({
    version: 1, subjects: [], progress: {}, planDone: {}, readiness: {},
    mistakes: [], sessions: [], timer: null, current: '',
  });

  // Seeds are copied in once; your edits to a subject are never overwritten.
  function withSeeds(state, seeds) {
    for (const seed of seeds) {
      if (!state.subjects.some((s) => s.id === seed.id)) state.subjects.push(JSON.parse(JSON.stringify({ ...seed, look: undefined })));
    }
    if (!state.subjects.some((s) => s.id === state.current)) state.current = state.subjects[0]?.id || '';
    return state;
  }

  function isValid(data) {
    return !!data && data.version === 1 && Array.isArray(data.subjects) &&
      data.subjects.every((s) => s && s.id && Array.isArray(s.chapters) &&
        s.chapters.every((c) => c && Array.isArray(c.topics))) &&
      Array.isArray(data.mistakes) && Array.isArray(data.sessions) &&
      typeof data.progress === 'object' && data.progress !== null;
  }

  function load(seeds) {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      try {
        const data = JSON.parse(raw);
        if (isValid(data)) return withSeeds({ ...empty(), ...data }, seeds);
      } catch { /* fall through to the rescue copy */ }
      // Keep the unreadable data instead of silently overwriting it.
      localStorage.setItem(`${KEY}-corrupt-${Date.now()}`, raw);
    }
    return withSeeds(empty(), seeds);
  }

  function save(state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  root.Store = { load, save, isValid, withSeeds, empty };
  if (typeof module !== 'undefined') module.exports = root.Store;
})(typeof window !== 'undefined' ? window : globalThis);
