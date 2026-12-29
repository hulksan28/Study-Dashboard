# Study Dashboard

Tracks exam preparation by subject, chapter and subtopic. Ships with IQC (Quantum Computation),
ASE (Agentic Software Engineering) and REAI (Resource-Efficient AI), taken from the roadmap PDFs in
this folder.

Each subject is one file in `js/data/`; its `look` block sets the theme, hero visual and stage names.

## Run

Open `index.html` in a browser. No install or build step. The fonts load from Google Fonts when
you are online; offline, the page uses fonts already on your computer.

## Features

- Four stages per subtopic (Understand, Derive, Solve, Explain) and a "needs review" flag
- A hero visual per subject (Bloch sphere, agent network, pruned neural network), and a circuit view with one gate per subtopic
- Overall and per-chapter progress, exam countdown with required daily pace
- "Study next" queue (ordering rule in `js/priority.js`)
- 10-day plan and exam-readiness checklist
- Focus timer following the daily study loop, 14-day history and streak
- Mistake log (concept / algebra / reasoning)
- Add subjects and chapters; export and restore backups

## Data

Progress lives in the browser's local storage, so it is per browser. Use **Manage → Export backup**
before clearing browser data or switching browsers.

## Tests

    node --test tests/*.test.js
