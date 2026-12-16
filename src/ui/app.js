// Renderer entry: layout, derived-state recompute (debounced), header, keyboard, hotkeys.
import { load, subscribe, update, getState } from "../core/store.js";
import { h, icon, ring, mount, pct, debounce, toast, fmtDuration } from "./dom.js";
import { ctx, S, api, hasAPI, activeTarget, horseName, isDrawerOpen, closeDrawer, settings } from "./ctx.js";
import { initDeps, engine, fitModel } from "./deps.js";
import { renderProgress, renderPairs, renderMissing, buildStableShell, renderStableList } from "./sections.js";
import { openManual, openRecordFoal } from "./drawers.js";
import { quickAdd, onCaptureEvent, renderQueueIndicator, openQueueDrawer, refreshQueue, getJobs } from "./queue.js";
import { uniqueHolders } from "./unique.js";
import { openSettings, applyOverlay, undoWithToast, MOD } from "./settings.js";

const $ = (id) => document.getElementById(id);
let lastObsSig = "";

// ---------- derived ----------
function safe(name, fn, fallback) {
  try {
    return fn() ?? fallback;
  } catch (e) {
    console.error(`[engine] ${name} failed`, e);
    return fallback;
  }
}

function compute() {
  const s = getState();
  const target = activeTarget(s);
  const obsSig = s.observations.length + ":" + (s.observations.at(-1)?.at || 0);
  if (obsSig !== lastObsSig) {
    lastObsSig = obsSig;
    if (s.observations.length) fitModel(s.observations);
  }
  const d = { target, progress: null, pairs: [], missing: null, releasable: [], scores: new Map() };
  if (target) {
    d.progress = safe("progress", () => engine.progress(s, target), null);
    d.pairs = safe("recommendPairs", () => engine.recommendPairs(s, target, { limit: 5 }), []);
    d.missing = safe("missing", () => engine.missing(s, target), null);
    for (const x of s.horses) d.scores.set(x.id, safe("scoreHorse", () => engine.scoreHorse(x, target).percent, 0));
  }
  d.releasable = s.targets.length ? safe("releasable", () => engine.releasable(s, s.targets), []) : [];
  d.unique = safe("uniqueHolders", () => uniqueHolders(s), new Map());
  ctx.derived = d;
}

function renderAll() {
  renderHeader();
  renderPill();
  renderBanner();
  renderProgress($("sec-progress"));
  renderPairs($("sec-pairs"));
  renderMissing($("sec-missing"));
  renderStableList();
}

const recompute = debounce(() => {
  compute();
  renderAll();
}, 150);

ctx.refresh = (renderOnly) => {
  if (!renderOnly) compute();
  renderAll();
};

// ---------- header ----------
function renderHeader() {
  const s = S();
  const sel = $("target-select");
  const cur = s.activeTargetId || "";
  sel.replaceChildren(
    ...(s.targets.length ? [] : [h("option", { value: "" }, "No target")]),
    ...s.targets.map((t) => h("option", { value: t.id }, (t.review ? "! " : "") + (t.name || "Untitled"))),
    h("option", { value: "__new" }, "+ New target…")
  );
  sel.value = cur;
  mount($("ring-host"), ring(ctx.derived.progress?.percent ?? 0, 46));
  $("ring-host").title = ctx.derived.target ? `Best horse matches ${pct(ctx.derived.progress?.percent)} of ${ctx.derived.target.name}` : "No target";
  renderQueueIndicator();
}

function renderPill() {
  const top = ctx.derived.pairs?.[0];
  mount(
    $("pill-info"),
    ring(ctx.derived.progress?.percent ?? 0, 34),
    h("span.pill-txt", top ? [h("b", horseName(top.mareId)), " × ", h("b", horseName(top.stallionId)), h("span.muted", " " + pct(top.expectedPercent))] : ctx.derived.target ? "No pairs yet" : "No target")
  );
}

function setPill(on) {
  ctx.ui.pill = on;
  document.body.classList.toggle("pill", on);
  update((s) => void ((s.settings = s.settings || {}).pill = on), { undoable: false });
  if (hasAPI("setCompact")) api().setCompact(on);
}

// ---------- quit ----------
async function quitApp() {
  const busy = getJobs().filter((j) => j.status === "parsing" || j.status === "capturing").length;
  if (busy && !confirm(`${busy} capture${busy > 1 ? "s are" : " is"} still being read. Quit anyway?`)) return;
  if (hasAPI("quit")) await api().quit();
  else window.close();
}

// ---------- breeding-now banner ----------
let notifiedFor = null;
function renderBanner() {
  const el = $("breeding");
  const b = S().breedingNow;
  if (!b) {
    el.hidden = true;
    return;
  }
  const [mareId, stallionId] = b.id.split("|");
  const left = b.startedAt + b.durationMs - Date.now();
  const done = left <= 0;
  el.hidden = false;
  el.classList.toggle("done", done);
  mount(
    el,
    icon("timer", 15),
    h("span.bn-names", horseName(mareId), " × ", horseName(stallionId)),
    h("b.bn-time#bn-time", done ? "Ready!" : fmtDuration(left)),
    h("button.btn.sm", { type: "button", on: { click: () => openRecordFoal({ mareId, stallionId }) } }, "Record foal"),
    h("button.ibtn", { type: "button", title: "Stop timer", "aria-label": "Stop timer", on: { click: () => update((s) => void (s.breedingNow = null)) } }, icon("x", 13))
  );
  if (done && notifiedFor !== b.id + b.startedAt) {
    notifiedFor = b.id + b.startedAt;
    toast(`Foal ready: ${horseName(mareId)} × ${horseName(stallionId)}`, "ok", 6000);
  }
}

function tick() {
  const b = S().breedingNow;
  if (!b) return;
  const left = b.startedAt + b.durationMs - Date.now();
  const t = $("bn-time");
  if (left <= 0 && !$("breeding").classList.contains("done")) return renderBanner();
  if (t && left > 0) t.textContent = fmtDuration(left);
}

// ---------- layout ----------
function buildLayout() {
  const app = $("app");
  const sel = h("select#target-select.inp.tsel", { "aria-label": "Active target" });
  sel.addEventListener("change", () => {
    if (sel.value === "__new") {
      sel.value = S().activeTargetId || "";
      quickAdd("target");
    } else update((s) => void (s.activeTargetId = sel.value || null));
  });
  const header = h(
    "header.hdr",
    h("div.brand", { title: "Horse Life Auto" }, icon("heart", 14)),
    sel,
    h("div#ring-host.ring-host"),
    h("button#queue-ind.qind", { type: "button", hidden: true, on: { click: openQueueDrawer } }),
    h("button.ibtn.cap", { type: "button", title: "Capture from game (default capture mode)", "aria-label": "Capture", on: { click: () => quickAdd(settings().captureMode || "horse") } }, icon("camera", 18)),
    h("button.ibtn", { type: "button", title: "Collapse to pill", "aria-label": "Collapse to pill", on: { click: () => setPill(true) } }, icon("pill", 16)),
    h("button.ibtn", { type: "button", title: "Settings", "aria-label": "Settings", on: { click: openSettings } }, icon("gear", 17)),
    h("button.ibtn.quit", { type: "button", title: "Quit Horse Life Auto", "aria-label": "Quit", on: { click: quitApp } }, icon("x", 16))
  );
  const pill = h(
    "div.pillbar",
    h("div#pill-info.pill-info"),
    h("button.ibtn", { type: "button", title: "Add horse from screen", "aria-label": "Add horse from screen", on: { click: () => quickAdd("horse") } }, icon("plus", 15)),
    h("button.ibtn", { type: "button", title: "Expand", "aria-label": "Expand overlay", on: { click: () => setPill(false) } }, icon("expand", 15)),
    h("button.ibtn.quit", { type: "button", title: "Quit Horse Life Auto", "aria-label": "Quit", on: { click: quitApp } }, icon("x", 14))
  );
  const main = h(
    "main.main",
    h("div#breeding.banner", { hidden: true, role: "status" }),
    h("section#sec-progress.sec"),
    h("section#sec-pairs.sec"),
    h("section#sec-missing.sec"),
    h("section#sec-stable.sec")
  );
  const bar = h(
    "nav.qbar",
    { "aria-label": "Quick actions" },
    h("button.qb-main", { type: "button", title: "Capture the horse panel on screen and add it (n)", on: { click: () => quickAdd("horse") } }, icon("plus", 15), h("span", "Horse")),
    h("button", { type: "button", title: "Capture the contest horse on screen as a new target", on: { click: () => quickAdd("target") } }, icon("target", 15), h("span", "Target")),
    h("button", { type: "button", title: "Add by hand: horse, target, foal or color tool", on: { click: () => openManual("horse") } }, icon("pencil", 15), h("span", "Manual"))
  );
  mount(app, header, pill, main, bar);
  buildStableShell($("sec-stable"));
}

// ---------- keyboard ----------
function isEditable(el) {
  return el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

function onKey(e) {
  if (e.key === "Escape") {
    if (isDrawerOpen()) {
      e.preventDefault();
      closeDrawer();
    } else if (document.activeElement?.id === "stable-search") document.activeElement.blur();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
    if (isEditable(e.target) && e.target.type !== "checkbox" && e.target.type !== "range") return; // native text undo
    e.preventDefault();
    undoWithToast();
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey || isEditable(e.target) || isDrawerOpen()) return;
  if (e.key === "/") {
    e.preventDefault();
    if (ctx.ui.pill) setPill(false);
    const s = $("stable-search");
    s.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    s.focus();
  } else if (e.key === "n") {
    e.preventDefault();
    quickAdd("horse");
  }
}

// ---------- boot ----------
async function boot() {
  buildLayout();
  try {
    await initDeps();
  } catch (e) {
    console.error("[deps] init failed", e);
  }
  await load();
  ctx.ui.pill = !!S().settings?.pill;
  document.body.classList.toggle("pill", ctx.ui.pill);
  document.body.classList.toggle("web", !window.horseAPI);
  applyOverlay();
  compute();
  renderAll();
  subscribe(() => {
    refreshQueue();
    renderHeader();
    recompute();
  });
  document.addEventListener("keydown", onKey);
  setInterval(tick, 1000);

  // Main runs hotkey captures itself and streams progress through onCaptureParsed.
  if (hasAPI("onHotkey"))
    api().onHotkey((name, status) => {
      if (name === "clickThrough") {
        const on = status ? !!status.clickThrough : !ctx.ui.clickThrough;
        ctx.ui.clickThrough = on;
        document.body.classList.toggle("clickthrough", on);
        toast(on ? "Click-through on: clicks go to the game" : "Click-through off");
      }
    });
  if (hasAPI("onCaptureParsed")) api().onCaptureParsed((ev) => onCaptureEvent(ev || {}));
  if (hasAPI("getInfo"))
    api()
      .getInfo()
      .then((info) => {
        ctx.info = info;
        if (info?.overlay) {
          ctx.ui.clickThrough = !!info.overlay.clickThrough;
          document.body.classList.toggle("clickthrough", ctx.ui.clickThrough);
        }
        if (info?.hotkeyErrors?.length) toast("Hotkey problem: " + info.hotkeyErrors.join("; "), "warn", 6000);
      })
      .catch(() => {});

  if (!S().horses.length && !S().targets.length) {
    toast(h("span", "New here? Open settings → ", h("b", "Load demo data"), "."), "info", 6000);
  }
  document.title = "Horse Life Auto";
  void MOD;
}

boot().catch((e) => {
  console.error(e);
  document.body.append(h("pre.fatal", "Failed to start: " + (e?.stack || e)));
});
