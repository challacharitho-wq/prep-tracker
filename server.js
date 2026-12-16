import express from "express";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3030);
const DB_PATH = process.env.DB_PATH || path.join(__dirname, "data", "prep.db");
const ACCESS_KEY = (process.env.ACCESS_KEY || "").trim();

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec(`
  CREATE TABLE IF NOT EXISTS tracker_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

const DEFAULT_STATE = {
  activeWeek: 1,
  todosDone: {},
  customTodos: {},
  dsa: {},
};

function readState() {
  const row = db.prepare("SELECT payload, updated_at FROM tracker_state WHERE id = 1").get();
  if (!row) return { state: DEFAULT_STATE, updatedAt: null };
  try {
    return { state: { ...DEFAULT_STATE, ...JSON.parse(row.payload) }, updatedAt: row.updated_at };
  } catch {
    return { state: DEFAULT_STATE, updatedAt: row.updated_at };
  }
}

function writeState(nextState) {
  const now = new Date().toISOString();
  const payload = JSON.stringify(nextState);
  db.prepare(`
    INSERT INTO tracker_state (id, payload, updated_at)
    VALUES (1, ?, ?)
    ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at
  `).run(payload, now);
  return now;
}

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

function requireAccessKey(req, res, next) {
  if (!ACCESS_KEY) return next();
  const provided = String(req.headers["x-access-key"] || "").trim();
  if (provided !== ACCESS_KEY) {
    return res.status(401).json({ error: "Invalid or missing X-Access-Key" });
  }
  next();
}

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", authRequired: Boolean(ACCESS_KEY) });
});

app.get("/api/state", (_req, res) => {
  const { state, updatedAt } = readState();
  res.json({ state, updatedAt, authRequired: Boolean(ACCESS_KEY) });
});

app.put("/api/state", requireAccessKey, (req, res) => {
  const body = req.body;
  if (!body || typeof body !== "object") {
    return res.status(400).json({ error: "Expected JSON state object" });
  }
  const clean = {
    activeWeek: Number(body.activeWeek) || 1,
    todosDone: body.todosDone && typeof body.todosDone === "object" ? body.todosDone : {},
    customTodos: body.customTodos && typeof body.customTodos === "object" ? body.customTodos : {},
    dsa: body.dsa && typeof body.dsa === "object" ? body.dsa : {},
  };
  const updatedAt = writeState(clean);
  res.json({ ok: true, updatedAt });
});

app.listen(PORT, () => {
  console.log(`prep-tracker listening on http://localhost:${PORT} (db=${DB_PATH})`);
});
