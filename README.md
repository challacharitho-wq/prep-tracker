# prep-tracker

Full-stack Weekly Placement & DSA Spaced-Repetition Tracker built with Node.js, Express 5, and built-in SQLite (`node:sqlite`).

## Features

- 10-week structured roadmap (5-6 DSA problems/week + Core CS, portfolio, and internship outreach tasks).
- 53 curated high-yield problems across Arrays, Sliding Window, Strings, Stack/Heap, Binary Search, Trees, Graphs, Dynamic Programming, and SQL.
- Collapsed **Hint** and **Easy Solution** toggles per problem, plus 1-line personal notes.
- Automatic **3-7-21** spaced-repetition review queue persisted in SQLite (`data/prep.db`) and cached locally.
- Optional `ACCESS_KEY` passcode protection for public deployments.

## Run locally

Prerequisites: Node.js 22.5+ (uses built-in `node:sqlite`).

```bash
npm install
npm start
```

Open `http://localhost:3030`.

## Deploy (Render / Railway / Docker)

1. Push to GitHub and create a Web Service pointing to this repo.
2. Build command: `npm install`
3. Start command: `npm start`
4. Mount a persistent disk at `/app/data` (or set `DB_PATH`) and set `ACCESS_KEY` in environment variables so only you can save changes.
