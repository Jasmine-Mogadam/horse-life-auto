// Tiny reactive store with persistence + undo (20 steps).
// Persistence: window.horseAPI.loadState/saveState when present, else localStorage.
// Contract (docs/ARCHITECTURE.md): load(), save(state), subscribe(fn), update(mutator).

import { migrate, emptyState } from "./schema.js";

const LS_KEY = "horse-life-auto.state.v2";
const UNDO_LIMIT = 20;
const COALESCE_MS = 1200;

let state = emptyState();
const listeners = new Set();
const undoStack = [];
let lastCoalesce = { key: null, at: 0 };
let saveTimer = null;

const api = () => (typeof window !== "undefined" ? window.horseAPI : undefined);
const clone = (o) => (typeof structuredClone === "function" ? structuredClone(o) : JSON.parse(JSON.stringify(o)));

export async function load() {
  let raw = null;
  try {
    if (api()?.loadState) raw = await api().loadState();
    else if (typeof localStorage !== "undefined") {
      const s = localStorage.getItem(LS_KEY);
      raw = s ? JSON.parse(s) : null;
    }
  } catch (e) {
    console.warn("[store] load failed, starting empty", e);
  }
  state = normalize(raw ? migrate(raw) : emptyState());
  // "sold" was removed from the UI: sold horses are gone from the game, so drop them.
  state.horses = state.horses.filter((x) => x.status !== "sold");
  undoStack.length = 0;
  emit();
  return state;
}

function normalize(s) {
  const base = emptyState();
  const out = { ...base, ...s };
  out.horses = Array.isArray(out.horses) ? out.horses : [];
  out.targets = Array.isArray(out.targets) ? out.targets : [];
  out.observations = Array.isArray(out.observations) ? out.observations : [];
  out.foals = Array.isArray(out.foals) ? out.foals : [];
  out.settings = out.settings && typeof out.settings === "object" ? out.settings : {};
  if (out.activeTargetId && !out.targets.some((t) => t.id === out.activeTargetId)) out.activeTargetId = null;
  if (!out.activeTargetId && out.targets[0]) out.activeTargetId = out.targets[0].id;
  return out;
}

export async function save(s = state) {
  try {
    if (api()?.saveState) await api().saveState(s);
    else if (typeof localStorage !== "undefined") localStorage.setItem(LS_KEY, JSON.stringify(s));
  } catch (e) {
    console.error("[store] save failed", e);
  }
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => save(state), 250);
}

export function getState() {
  return state;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) {
    try {
      fn(state);
    } catch (e) {
      console.error("[store] listener error", e);
    }
  }
}

/**
 * Mutate a draft copy of the state. mutator(draft) may mutate in place or return a new state.
 * opts.coalesce: key; consecutive updates with the same key within ~1s share one undo step.
 * opts.undoable=false: don't record an undo step (e.g. timers, UI-only settings).
 */
export function update(mutator, opts = {}) {
  const prev = state;
  const draft = clone(state);
  const ret = mutator(draft);
  const next = normalize(ret && typeof ret === "object" ? ret : draft);
  if (opts.undoable !== false) {
    const now = Date.now();
    const coalesced = opts.coalesce && lastCoalesce.key === opts.coalesce && now - lastCoalesce.at < COALESCE_MS;
    if (!coalesced) {
      undoStack.push(prev);
      if (undoStack.length > UNDO_LIMIT) undoStack.shift();
    }
    lastCoalesce = { key: opts.coalesce || null, at: now };
  }
  state = next;
  scheduleSave();
  emit();
  return state;
}

/** Replace the whole state (import / demo). Undoable. */
export function replace(next) {
  return update(() => migrate(next));
}

export function canUndo() {
  return undoStack.length > 0;
}

export function undo() {
  if (!undoStack.length) return false;
  state = undoStack.pop();
  lastCoalesce = { key: null, at: 0 };
  scheduleSave();
  emit();
  return true;
}
