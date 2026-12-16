// One-tap capture queue: each tap captures immediately and queues a Claude parse
// (main runs up to 3 at once). Parsed horses/targets are auto-added; uncertain ones get a "!" review flag.
import { BODY_PARTS, newHorse, newTarget, uid } from "../core/schema.js";
import { update } from "../core/store.js";
import { h, icon, toast, mount } from "./dom.js";
import { S, api, hasAPI, openDrawer, horseName } from "./ctx.js";
import { fingerprint, matchCandidates, hasAllColors } from "./fingerprint.js";
import { normalizeParse, errorBox, isPermissionError, showReview } from "./capture.js";
import { openManual, openHorseDrawer, openTargetDrawer } from "./drawers.js";

const MAX_PARALLEL = 3; // mirrors main's limit, only used for the "waiting" label
const jobs = []; // {id, mode, status:"capturing"|"parsing"|"error", pngPath, dataUrl, error, source, at}
let drawerHost = null;

export const getJobs = () => jobs;
const canCapture = () => hasAPI("capture") && hasAPI("parseCapture");
const manualType = (mode) => (mode === "colorTool" ? "colorTool" : mode === "target" ? "target" : "horse");

function changed() {
  renderQueueIndicator();
  if (drawerHost?.isConnected) renderQueueList(drawerHost);
}
function removeJob(job) {
  const i = jobs.indexOf(job);
  if (i >= 0) jobs.splice(i, 1);
  changed();
}

/** + Horse / + Target / header camera: capture now, parse in the background, auto-add. */
export async function quickAdd(mode = "horse") {
  if (!canCapture()) {
    openManual(manualType(mode), { notice: window.horseAPI ? null : h("p.hint", "Capture needs the desktop app, so add it by hand here.") });
    return;
  }
  const job = { id: uid(), mode, status: "capturing", source: "ui", at: Date.now() };
  jobs.push(job);
  changed();
  let shot;
  try {
    shot = await api().capture();
  } catch (e) {
    return fail(job, e?.message || String(e));
  }
  if (!jobs.includes(job)) return; // cancelled while capturing
  job.pngPath = shot?.pngPath;
  job.dataUrl = shot?.dataUrl;
  startParse(job);
}

function startParse(job) {
  job.status = "parsing";
  job.error = null;
  job.at = Date.now();
  changed();
  api()
    .parseCapture(job.pngPath, job.mode, job.id)
    .then((r) => jobs.includes(job) && finish(job, r))
    .catch((e) => jobs.includes(job) && fail(job, e?.message || String(e)));
}

function fail(job, msg) {
  if (/cancel/i.test(msg) && !/\[/.test(msg)) return removeJob(job);
  if (isPermissionError(msg)) {
    removeJob(job);
    openManual(manualType(job.mode), { notice: errorBox(msg) });
    return;
  }
  job.status = "error";
  job.error = String(msg).replace(/^Error invoking remote method '[^']+': (Error: )?/, "");
  changed();
  toast(`Capture failed: ${job.error.slice(0, 80)}`, "err", 5000, { label: "Details", fn: openQueueDrawer });
}

function finish(job, result = {}) {
  if (result.error && !result.name && !result.colors && !result.colorTool) return fail(job, result.error);
  removeJob(job);
  const kind = result.kind || job.mode;
  if (kind === "colorTool") return showReview({ ...result, kind }, job);
  if (kind === "target") applyTarget(result, job);
  else applyHorse(result, job);
}

function reviewFor(n, job) {
  return n.uncertain.length ? { fields: n.uncertain, note: n.note, pngPath: job.pngPath || null, at: Date.now() } : null;
}

/**
 * Auto-add a parsed horse. Identity is the fingerprint (gender + 9 colors + traits), never the name:
 * names repeat and can be renamed, but colors/traits never change after birth.
 * - complete capture with an exact fingerprint match: same horse, don't add (rename only).
 * - partial capture: match only if every known field matches and exactly one candidate exists;
 *   several candidates: add it, flagged "possible duplicate of …".
 * - otherwise always add a new horse (even if the name collides).
 * Existing horses' colors/traits are never changed by a capture.
 */
export function applyHorse(result, job = {}) {
  const n = normalizeParse({ ...result, kind: "horse" });
  const s0 = S();
  const flagged = new Set(n.uncertain);
  const nameOk = !!n.name && !flagged.has("name");
  const probe = { gender: n.gender, colors: n.colors, traits: n.traits };
  const complete = hasAllColors(probe) && !n.uncertain.some((f) => f !== "name");
  let candidates;
  if (complete) {
    const fp = fingerprint(probe);
    candidates = s0.horses.filter((x) => x.status !== "sold" && fingerprint(x) === fp);
  } else {
    const parts = BODY_PARTS.filter((p) => n.colors[p] && !flagged.has("colors." + p));
    const traitsUnsure = n.uncertain.some((f) => f === "traits" || f === "unknownTraits" || f.startsWith("traits."));
    const knownTraits = n.traits.filter((t) => !flagged.has("traits." + t));
    candidates =
      parts.length >= 3
        ? matchCandidates(s0.horses, { ...probe, traits: knownTraits }, { gender: !flagged.has("gender"), parts, traits: traitsUnsure ? "subset" : "exact" })
        : [];
  }

  if (candidates.length === 1 || (complete && candidates.length > 1)) {
    const match = candidates[0];
    const id = match.id;
    const before = horseName(id);
    if (nameOk && n.name !== match.name) {
      update((s) => {
        const x = s.horses.find((y) => y.id === id);
        if (x) x.name = n.name;
      });
      toast(`Renamed ${before} → ${n.name}`, "ok", 4000, { label: "Open", fn: () => openHorseDrawer(id) });
    } else toast(`Already in stable: ${before}`, "info", 4000, { label: "Open", fn: () => openHorseDrawer(id) });
    return id;
  }

  let review = reviewFor(n, job);
  if (candidates.length > 1) {
    review = review || { fields: [], note: "", pngPath: job.pngPath || null, at: Date.now() };
    review.duplicateOf = candidates.map((c) => c.id);
    review.note = [`Possible duplicate of ${candidates.map((c) => horseName(c.id)).join(", ")}`, review.note].filter(Boolean).join(" · ");
  }
  const name = n.name || `Horse ${s0.horses.length + 1}`;
  const x = newHorse({ name, gender: n.gender, colors: n.colors, traits: n.traits });
  if (review) x.review = review;
  update((s) => void s.horses.push(x));
  toast(`Added ${horseName(x.id)}${review ? " (!)" : ""}`, "ok", 4000, { label: "Open", fn: () => openHorseDrawer(x.id) });
  return x.id;
}

export function applyTarget(result, job = {}) {
  const n = normalizeParse({ ...result, kind: "target" });
  const review = reviewFor(n, job);
  const t = newTarget({ name: n.name || "Contest " + (S().targets.length + 1), colors: n.colors, traits: n.traits });
  if (review) t.review = review;
  update((s) => {
    s.targets.push(t);
    s.activeTargetId = t.id;
  });
  toast(`Target "${t.name}" is now active${review ? " (!)" : ""}`, "ok", 4000, { label: "Open", fn: () => openTargetDrawer(t.id) });
  return t.id;
}

export function cancelJob(job) {
  removeJob(job);
  if (hasAPI("cancelParse")) api().cancelParse(job.id);
}

export function retryJob(job) {
  if (job.pngPath && canCapture()) startParse(job);
  else {
    removeJob(job);
    quickAdd(job.mode);
  }
}

/** horseAPI.onCaptureParsed: hotkey captures run in main; mirror them as jobs and auto-add. */
export function onCaptureEvent(ev = {}) {
  const id = ev.jobId || ev.id || "hk-" + (ev.pngPath || Date.now());
  let job = jobs.find((j) => j.id === id);
  if (!job && ev.status !== "cancelled") {
    job = { id, mode: ev.mode || "horse", status: "parsing", source: "hotkey", at: Date.now() };
    jobs.push(job);
  }
  if (ev.pngPath) job.pngPath = ev.pngPath;
  if (ev.dataUrl) job.dataUrl = ev.dataUrl;
  if (ev.status === "captured") {
    job.status = "parsing";
    changed();
  } else if (ev.status === "parsed") finish(job, ev.result || {});
  else if (ev.status === "error") fail(job, ev.code && !String(ev.error).startsWith("[") ? `[${ev.code}] ${ev.error}` : ev.error);
  else if (ev.status === "cancelled") job && removeJob(job);
  else if (ev.kind || ev.colors || ev.colorTool) finish(job, ev); // bare ParseResult
}

// ---------- header indicator + list ----------
export function reviewItems(s = S()) {
  return [
    ...s.horses.filter((x) => x.review).map((x) => ({ type: "horse", id: x.id, name: x.name, review: x.review })),
    ...s.targets.filter((t) => t.review).map((t) => ({ type: "target", id: t.id, name: t.name, review: t.review })),
  ];
}

export function renderQueueIndicator() {
  const el = document.getElementById("queue-ind");
  if (!el) return;
  const busy = jobs.filter((j) => j.status !== "error").length;
  const failed = jobs.filter((j) => j.status === "error").length;
  const rev = reviewItems().length;
  el.hidden = !busy && !failed && !rev;
  mount(
    el,
    busy ? h("span.qi.busy", h("span.spinner"), ` ${busy} parsing`) : null,
    failed ? h("span.qi.bad", `⚠ ${failed}`) : null,
    rev ? h("span.qi.rev", { title: `${rev} need review` }, h("span.flag", "!"), ` ${rev}`, h("span.qi-long", " need review")) : null
  );
  el.title = [busy && `${busy} parsing`, failed && `${failed} failed`, rev && `${rev} need review`].filter(Boolean).join(" · ") || "";
}

function statusLabel(job, i) {
  if (job.status === "capturing") return "capturing…";
  if (job.status === "error") return "failed";
  const ahead = jobs.slice(0, i).filter((j) => j.status === "parsing").length;
  return ahead >= MAX_PARALLEL ? "waiting…" : "reading…";
}

function renderQueueList(host) {
  const s = S();
  const rev = reviewItems(s);
  const modeName = { horse: "Horse", target: "Target", colorTool: "Color tool" };
  mount(
    host,
    h("div.sub-h", "Captures"),
    jobs.length
      ? h(
          "div.list",
          jobs.map((j, i) =>
            h(
              "div.li.job",
              { class: j.status },
              j.dataUrl ? h("img.jthumb", { src: j.dataUrl, alt: "" }) : h("span.jthumb"),
              h("span.jinfo", h("b", modeName[j.mode] || j.mode), " ", j.status === "error" ? null : h("span.spinner.sm"), h("small", " ", statusLabel(j, i), j.source === "hotkey" ? " (hotkey)" : ""), j.error ? h("small.err.jerr", j.error) : null),
              h("span.grow"),
              j.status === "error"
                ? [h("button.btn.sm", { type: "button", on: { click: () => retryJob(j) } }, "Retry"), h("button.btn.sm.ghost", { type: "button", on: { click: () => removeJob(j) } }, "Dismiss")]
                : h("button.btn.sm.ghost", { type: "button", on: { click: () => cancelJob(j) } }, "Cancel")
            )
          )
        )
      : h("p.empty", "Nothing in the queue."),
    jobs.some((j) => j.status !== "error") ? h("button.btn.sm.ghost", { type: "button", on: { click: () => [...jobs].filter((j) => j.status !== "error").forEach(cancelJob) } }, "Cancel all") : null,
    h("div.sub-h", "Needs review"),
    rev.length
      ? h(
          "div.list",
          rev.map((r) =>
            h(
              "button.li",
              { type: "button", on: { click: () => (r.type === "horse" ? openHorseDrawer(r.id) : openTargetDrawer(r.id)) } },
              h("span.flag", "!"),
              h("b", r.name),
              h("small.muted", r.type === "target" ? " target" : ""),
              h("span.grow"),
              h("small.muted.rv-fields", (r.review.fields || []).slice(0, 4).join(", "))
            )
          )
        )
      : h("p.empty", "All auto-added horses have been checked.")
  );
}

export function openQueueDrawer() {
  openDrawer("Capture queue", () => {
    drawerHost = h("div.form");
    renderQueueList(drawerHost);
    return drawerHost;
  });
}

/** Re-render indicator + open queue list (call on state changes: review flags live in state). */
export const refreshQueue = () => changed();
