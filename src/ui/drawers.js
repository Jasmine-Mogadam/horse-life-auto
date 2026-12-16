// Drawer contents: horse / target editors, manual add (horse | target | foal | color tool), "closest" detail.
import { BODY_PARTS, GENDERS, newHorse, newTarget } from "../core/schema.js";
import { update } from "../core/store.js";
import { h, icon, swatch, colorChip, pct, toast, add, mount } from "./dom.js";
import { ctx, S, activeTarget, horseById, horseName, openDrawer, closeDrawer, field, confirmButton, confirmDialog } from "./ctx.js";
import { colorPicker, traitPicker, horseSelect } from "./pickers.js";
import { engine, predict, findColor, deltaEByName, getPalette, sortTraits } from "./deps.js";
import { deltaLabel, norm } from "./color-util.js";
import { pathLabel, shortPart } from "./sections.js";
import { uniqueText } from "./unique.js";
import { undoWithToast } from "./settings.js";

export const SIZES = ["Draft", "Giant", "Huge", "Big", "Normal", "Little", "Small", "Tiny", "Teeny"];
const same = (a, b) => !!a && norm(a) === norm(b);

/** file:// URL for a capture path (thumbnails); passes data:/file:/http URLs through. */
export function fileUrl(p) {
  if (!p) return null;
  if (/^(data:|blob:)/i.test(p)) return p;
  if (location.protocol !== "file:") return null; // web mode can't show local captures
  if (/^(data:|file:|https?:|blob:)/i.test(p)) return p;
  let s = String(p).replace(/\\/g, "/");
  if (!s.startsWith("/")) s = "/" + s;
  return "file://" + encodeURI(s);
}

function genderSeg(value, onChange) {
  const seg = h("div.seg", { role: "radiogroup", "aria-label": "Gender" });
  for (const g of GENDERS) {
    const b = h("button", { type: "button", role: "radio", "aria-checked": g === value ? "true" : "false", "aria-pressed": g === value ? "true" : "false" }, g === "Mare" ? "♀ Mare" : "♂ Stallion");
    b.addEventListener("click", () => {
      seg.querySelectorAll("button").forEach((x) => {
        const on = x === b;
        x.setAttribute("aria-checked", on ? "true" : "false");
        x.setAttribute("aria-pressed", on ? "true" : "false");
      });
      onChange(g);
    });
    seg.append(b);
  }
  return seg;
}

function colorGrid(colors, onChange, { target, lowconf = {}, placeholder } = {}) {
  const grid = h("div.cgrid");
  for (const p of BODY_PARTS) {
    const want = target?.colors?.[p];
    grid.append(
      h(
        "div.cg-row",
        { class: lowconf[p] ? "lowconf" : "" },
        h("span.cg-l", shortPart(p), want ? h("span.cg-want", { title: "Target: " + want }, swatch(want, { size: "xs" })) : null),
        colorPicker({ value: colors[p] || "", label: p, lowconf: lowconf[p], placeholder, onChange: (v) => onChange(p, v) })
      )
    );
  }
  return grid;
}

// ---------- review flags ("!" after an uncertain auto-add) ----------
function reviewFlags(review) {
  const f = new Set(review?.fields || []);
  const colors = {};
  for (const p of BODY_PARTS) colors[p] = f.has("colors." + p) || f.has("colors");
  return {
    any: !!review,
    name: f.has("name"),
    gender: f.has("gender"),
    colors,
    traits: [...f].some((x) => x === "traits" || x.startsWith("traits.") || x === "unknownTraits"),
  };
}

function reviewBox(review) {
  if (!review) return null;
  const dups = (review.duplicateOf || []).filter((id) => horseById(id));
  const url = fileUrl(review.pngPath);
  const img = url ? h("img.thumb", { src: url, alt: "Screenshot this was read from", title: "Click to enlarge" }) : null;
  if (img) {
    img.addEventListener("click", () => img.classList.toggle("big"));
    img.addEventListener("error", () => img.replaceWith(h("small.muted", "(screenshot no longer available)")));
  }
  return h(
    "div.review-box",
    h("div.rv-h", h("span.flag", "!"), " Auto-filled from a screenshot: check the highlighted fields."),
    review.note ? h("p.hint", review.note) : null,
    dups.length ? h("div.row.wrap", h("small", "Possible duplicate of:"), dups.map((id) => h("button.btn.sm", { type: "button", on: { click: () => openHorseDrawer(id) } }, horseName(id)))) : null,
    img
  );
}

// ---------- horse edit ----------
export async function deleteHorse(id, { after } = {}) {
  const x = horseById(id);
  if (!x) return false;
  const label = horseName(id);
  const uniq = ctx.derived.unique?.get(id);
  if (uniq?.length) {
    const ok = await confirmDialog({
      title: `Delete ${horseName(id)}?`,
      body: h("div", h("p", "★ This is the only horse with:"), h("ul.lose", uniq.map((u) => h("li", u.item, h("small.muted", ` (${u.targetName})`)))), h("p.hint", "You would lose these for breeding.")),
      confirmLabel: "Delete anyway",
    });
    if (!ok) return false;
  }
  update((s) => {
    s.horses = s.horses.filter((y) => y.id !== id);
  });
  after?.();
  toast(`Deleted ${label}`, "info", 5000, { label: "Undo", fn: undoWithToast });
  return true;
}

export function openHorseDrawer(id) {
  const x0 = horseById(id);
  if (!x0) return;
  const review = x0.review || null;
  if (review)
    // Opening the detail acknowledges the review flag (undoable like any edit).
    update((s) => {
      const x = s.horses.find((y) => y.id === id);
      if (x) delete x.review;
    });
  const flags = reviewFlags(review);
  const target = activeTarget();
  const uniq = ctx.derived.unique?.get(id);
  const mut = (fn, coalesce) =>
    update((s) => {
      const x = s.horses.find((y) => y.id === id);
      if (x) fn(x);
    }, coalesce ? { coalesce: id + coalesce } : {});

  openDrawer((uniq?.length ? "★ " : "") + horseName(id), (d) => {
    const name = h("input.inp", { type: "text", value: x0.name, autofocus: true, "aria-label": "Name" });
    name.addEventListener("input", () => {
      mut((x) => (x.name = name.value), ":name");
      d.setTitle((uniq?.length ? "★ " : "") + (name.value || "Horse"));
    });
    const size = h("select.inp", { "aria-label": "Size" }, h("option", { value: "" }, "—"), SIZES.map((z) => h("option", { value: z }, z)));
    size.value = x0.size || "";
    size.addEventListener("change", () => mut((x) => (x.size = size.value || undefined)));
    const notes = h("textarea.inp", { rows: 2, placeholder: "Notes", "aria-label": "Notes" }, x0.notes || "");
    notes.addEventListener("input", () => mut((x) => (x.notes = notes.value), ":notes"));
    const sc = target ? engine.scoreHorse(x0, target) : null;
    const parents = x0.parentIds ? x0.parentIds.split(",").map(horseName).join(" × ") : null;
    const del = h("button.btn.sm.danger", { type: "button", on: { click: () => deleteHorse(id, { after: closeDrawer }) } }, icon("trash", 13), " Delete");
    // Gender, colors and traits never change after birth: locked unless fixing a misread.
    let unlocked = flags.gender || Object.values(flags.colors).some(Boolean) || flags.traits;
    const fixedHost = h("div.fixed-fields");
    const fixBtn = h("button.btn.sm.ghost.fixbtn", { type: "button", "aria-pressed": "false" });
    const renderFixed = () => {
      fixBtn.setAttribute("aria-pressed", unlocked ? "true" : "false");
      fixBtn.replaceChildren(icon(unlocked ? "check" : "pencil", 12), unlocked ? " Done fixing" : " Fix misread");
      const cur = horseById(id) || x0;
      mount(
        fixedHost,
        unlocked
          ? [
              field("Gender", genderSeg(cur.gender, (g) => mut((x) => (x.gender = g))), { lowconf: flags.gender }),
              h("div.sub-h", "Colors"),
              colorGrid(cur.colors || {}, (p, v) => mut((x) => (x.colors[p] = v)), { target, lowconf: flags.colors , placeholder: "unknown" }),
              h("div.sub-h", "Traits"),
              traitPicker({ value: cur.traits || [], highlight: target?.traits, lowconf: flags.traits, onChange: (v) => mut((x) => (x.traits = v)) }),
            ]
          : lockedView(cur, target)
      );
    };
    fixBtn.addEventListener("click", () => {
      unlocked = !unlocked;
      renderFixed();
    });
    renderFixed();
    return h(
      "div.form",
      h("div.field", { class: flags.name ? "lowconf" : "" }, h("span.fl", "Name", flags.name ? h("em.lc", " check") : null), name),
      h("div.row.toprow", del, h("span.grow"), h("button.btn.sm.primary", { type: "button", on: { click: closeDrawer } }, "Done")),
      reviewBox(review),
      uniq?.length ? h("p.star-line", { title: uniqueText(uniq) }, "★ ", uniqueText(uniq)) : null,
      sc ? h("p.sub", "Matches ", h("b", pct(sc.percent)), " of ", h("i", target.name), sc.closeness != null ? h("span.muted", ` · closeness ${pct(sc.closeness)}`) : null) : null,
      h("div.row.lockrow", h("span.sub-h", "Born with"), h("span.grow"), fixBtn),
      fixedHost,
      field("Size", size),
      field("Notes", notes),
      parents ? h("p.sub", "Parents: ", parents) : null
    );
  });
}

/** Read-only gender / colors / traits (identity of the horse). */
function lockedView(x, target) {
  const tw = new Set((target?.traits || []).map(norm));
  return h(
    "div.locked",
    h("div.lk-g", x.gender === "Stallion" ? "♂ Stallion" : "♀ Mare"),
    h(
      "div.lk-colors",
      BODY_PARTS.map((p) => {
        const hit = target?.colors?.[p] && same(x.colors?.[p], target.colors[p]);
        return h("div.lk-c", { class: hit ? "hit" : "" }, h("span.lk-l", shortPart(p)), swatch(x.colors?.[p], { size: "sm" }), h("span.lk-n", x.colors?.[p] || "—"));
      })
    ),
    h("div.chips", (x.traits || []).length ? sortTraits(x.traits).map((t) => h("span.chip", { class: tw.has(norm(t)) ? "want" : "" }, t)) : h("small.muted", "no traits recorded"))
  );
}

// ---------- target edit ----------
export function openTargetDrawer(id) {
  if (!id) return openManual("target");
  const t0 = S().targets.find((t) => t.id === id);
  if (!t0) return;
  const review = t0.review || null;
  if (review)
    update((s) => {
      const t = s.targets.find((y) => y.id === id);
      if (t) delete t.review;
    });
  const flags = reviewFlags(review);
  const mut = (fn, coalesce) =>
    update((s) => {
      const t = s.targets.find((y) => y.id === id);
      if (t) fn(t);
    }, coalesce ? { coalesce: id + coalesce } : {});
  openDrawer("Edit target", () => {
    const name = h("input.inp", { type: "text", value: t0.name, autofocus: true, "aria-label": "Target name" });
    name.addEventListener("input", () => mut((t) => (t.name = name.value), ":name"));
    const ends = endsInput(t0.endsAt, (v) => mut((t) => (t.endsAt = v)));
    return h(
      "div.form",
      field("Name", name, { lowconf: flags.name }),
      h(
        "div.row.toprow",
        confirmButton(h("span", icon("trash", 13), " Delete target"), "Really delete?", () => {
          update((s) => {
            s.targets = s.targets.filter((t) => t.id !== id);
            if (s.activeTargetId === id) s.activeTargetId = s.targets[0]?.id || null;
          });
          closeDrawer();
        }, "btn sm danger"),
        h("span.grow"),
        h("button.btn.sm.primary", { type: "button", on: { click: closeDrawer } }, "Done")
      ),
      reviewBox(review),
      field("Contest ends (optional)", ends),
      h("div.sub-h", "Colors ", h("small.muted", "(empty = any)")),
      colorGrid(t0.colors || {}, (p, v) => mut((t) => (t.colors[p] = v)), { lowconf: flags.colors }),
      h("div.sub-h", "Traits"),
      traitPicker({ value: t0.traits || [], lowconf: flags.traits, onChange: (v) => mut((t) => (t.traits = v)) })
    );
  });
}

function endsInput(endsAt, onChange) {
  const ends = h("input.inp", { type: "datetime-local", "aria-label": "Contest ends" });
  if (endsAt) {
    const dt = new Date(endsAt);
    ends.value = new Date(dt.getTime() - dt.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  }
  ends.addEventListener("change", () => onChange(ends.value ? new Date(ends.value).getTime() : undefined));
  return ends;
}

// ---------- manual add drawer ----------
const MANUAL_TYPES = [
  ["horse", "Horse"],
  ["target", "Target"],
  ["foal", "Foal"],
  ["colorTool", "Color tool"],
];

/**
 * Manual entry drawer with a type dropdown.
 * opts: { foal: {mareId, stallionId}, tool: {p1, p2, results}, notice: Node (e.g. capture error) }
 */
export function openManual(type = "horse", opts = {}) {
  openDrawer("Add manually", (d) => {
    const sel = h("select.inp.mtype", { "aria-label": "What to add" }, MANUAL_TYPES.map(([v, l]) => h("option", { value: v }, l)));
    sel.value = type;
    const host = h("div");
    const render = () => {
      const t = sel.value;
      mount(host, t === "horse" ? horseForm() : t === "target" ? targetForm() : t === "foal" ? foalForm(opts.foal || defaultFoalParents()) : colorToolForm(opts.tool || {}));
    };
    sel.addEventListener("change", render);
    render();
    return h("div.form", opts.notice || null, field("Type", sel), host);
  });
}

export function defaultFoalParents() {
  const b = S().breedingNow;
  if (b) {
    const [mareId, stallionId] = b.id.split("|");
    return { mareId, stallionId };
  }
  const p = ctx.derived.pairs?.[0];
  return { mareId: p?.mareId || "", stallionId: p?.stallionId || "" };
}

export function openRecordFoal(pre) {
  openManual("foal", { foal: pre || defaultFoalParents() });
}
export function openColorTool(pre) {
  openManual("colorTool", { tool: pre || {} });
}

function horseForm() {
  const target = activeTarget();
  const st = { name: "", gender: "Mare", size: "", colors: {}, traits: [], notes: "" };
  const name = h("input.inp", { type: "text", placeholder: `Horse ${S().horses.length + 1}`, autofocus: true, "aria-label": "Name", on: { input: (e) => (st.name = e.target.value) } });
  const size = h("select.inp", { "aria-label": "Size", on: { change: (e) => (st.size = e.target.value) } }, h("option", { value: "" }, "—"), SIZES.map((z) => h("option", { value: z }, z)));
  const save = () => {
    const x = newHorse({ name: st.name.trim() || `Horse ${S().horses.length + 1}`, gender: st.gender, size: st.size || undefined, colors: st.colors, traits: st.traits });
    update((s) => void s.horses.push(x));
    toast(`Added ${x.name}`, "ok");
    closeDrawer();
  };
  setTimeout(() => name.focus());
  return h(
    "div.form",
    field("Name", name),
    h("div.row2", field("Gender", genderSeg(st.gender, (g) => (st.gender = g))), field("Size", size)),
    h("div.sub-h", "Colors"),
    colorGrid(st.colors, (p, v) => (st.colors[p] = v), { target , placeholder: "unknown" }),
    h("div.sub-h", "Traits"),
    traitPicker({ value: [], highlight: target?.traits, onChange: (v) => (st.traits = v) }),
    h("div.row.actions", h("span.grow"), h("button.btn.primary", { type: "button", on: { click: save } }, icon("plus", 13), " Add horse"))
  );
}

function targetForm() {
  const st = { name: "", colors: {}, traits: [], endsAt: undefined };
  const name = h("input.inp", { type: "text", placeholder: "Contest " + (S().targets.length + 1), "aria-label": "Target name", on: { input: (e) => (st.name = e.target.value) } });
  const save = () => {
    const t = newTarget({ name: st.name.trim() || "Contest " + (S().targets.length + 1), colors: st.colors, traits: st.traits, endsAt: st.endsAt });
    update((s) => {
      s.targets.push(t);
      s.activeTargetId = t.id;
    });
    toast(`Target "${t.name}" is now active`, "ok");
    closeDrawer();
  };
  setTimeout(() => name.focus());
  return h(
    "div.form",
    field("Name", name),
    field("Contest ends (optional)", endsInput(undefined, (v) => (st.endsAt = v))),
    h("div.sub-h", "Colors ", h("small.muted", "(empty = any)")),
    colorGrid(st.colors, (p, v) => (st.colors[p] = v)),
    h("div.sub-h", "Traits"),
    traitPicker({ value: [], onChange: (v) => (st.traits = v) }),
    h("div.row.actions", h("span.grow"), h("button.btn.primary", { type: "button", on: { click: save } }, icon("target", 13), " Add target"))
  );
}

// ---------- record foal ----------
function foalForm({ mareId = "", stallionId = "" } = {}) {
  const act = S().horses.filter((x) => x.status !== "sold");
  const st = { mareId, stallionId, name: "", gender: "Mare", colors: {}, traits: [] };
  const touched = new Set();
  const target = activeTarget();
  const wrap = h("div.form");
  const gridHost = h("div");
  const traitHost = h("div");
  const hint = h("p.sub");

  function prefill() {
    const m = horseById(st.mareId), f = horseById(st.stallionId);
    if (m && f) {
      for (const p of BODY_PARTS) {
        if (touched.has(p)) continue;
        const dist = predict(m.colors?.[p], f.colors?.[p]);
        st.colors[p] = dist[0]?.color || "";
      }
      const both = (m.traits || []).filter((t) => (f.traits || []).some((u) => same(u, t)));
      if (!st.traits.length) st.traits = both;
      hint.textContent = "Colors prefilled with the most likely result; fix any that differ.";
    }
    gridHost.replaceChildren(colorGrid(st.colors, (p, v) => { touched.add(p); st.colors[p] = v; }, { target , placeholder: "unknown" }));
    traitHost.replaceChildren(traitPicker({ value: st.traits, highlight: target?.traits, onChange: (v) => (st.traits = v) }));
  }

  function save() {
    const m = horseById(st.mareId), f = horseById(st.stallionId);
    if (!m || !f) return toast("Pick both parents", "warn");
    const child = newHorse({ name: st.name.trim() || `Foal of ${m.name}`, gender: st.gender, colors: st.colors, traits: st.traits, parentIds: `${m.id},${f.id}` });
    const now = Date.now();
    update((s2) => {
      s2.horses.push(child);
      s2.foals.push({ p1Id: m.id, p2Id: f.id, childId: child.id, at: now });
      for (const p of BODY_PARTS) {
        const a = m.colors?.[p], b = f.colors?.[p], c = child.colors[p];
        if (a && b && c) s2.observations.push({ p1: a, p2: b, results: [c], source: "foal", at: now, part: p });
      }
      if (s2.breedingNow?.id === `${m.id}|${f.id}`) s2.breedingNow = null;
    });
    closeDrawer();
    toast(`${child.name} added + color observations logged`, "ok");
  }

  const name = h("input.inp", { type: "text", placeholder: "Foal name", "aria-label": "Foal name", on: { input: (e) => (st.name = e.target.value) } });
  add(
    wrap,
    h(
      "div.row2",
      field("Mother ♀", horseSelect(act.filter((x) => x.gender !== "Stallion"), { value: mareId, onChange: (v) => { st.mareId = v; prefill(); } })),
      field("Father ♂", horseSelect(act.filter((x) => x.gender === "Stallion"), { value: stallionId, onChange: (v) => { st.stallionId = v; prefill(); } }))
    ),
    h("div.row2", field("Name", name), field("Gender", genderSeg(st.gender, (g) => (st.gender = g)))),
    hint,
    h("div.sub-h", "Foal colors"),
    gridHost,
    h("div.sub-h", "Foal traits"),
    traitHost,
    h("div.row.actions", h("span.grow"), h("button.btn.primary", { type: "button", on: { click: save } }, icon("baby", 14), "Save foal"))
  );
  prefill();
  return wrap;
}

// ---------- color tool ----------
export function parseColorList(text) {
  return String(text || "")
    .split(/[,;\n\t]+|\s{2,}|\s*>\s*|\s*\|\s*/)
    .map((x) => x.replace(/^\s*\d+[.)]\s*/, "").replace(/\d+(\.\d+)?\s*%/, "").trim())
    .filter(Boolean)
    .map((raw) => ({ raw, color: findColor(raw)?.name || null }));
}

function colorToolForm(pre = {}) {
  const st = { p1: pre.p1 || "", p2: pre.p2 || "" };
  const preview = h("div.chips");
  const model = h("div.model");
  const history = h("div.obs-list");
  const ta = h("textarea.inp", { rows: 2, placeholder: "Results in tool order, e.g. Lipstick, Flamingo, Punch", "aria-label": "Results" });
  ta.value = (pre.results || []).join(", ");

  function refresh() {
    const parsed = parseColorList(ta.value);
    preview.replaceChildren(...parsed.map((x, i) => (x.color ? h("span.chip.on", swatch(x.color, { size: "xs" }), ` ${i + 1}. ${x.color}`) : h("span.chip.bad", { title: "Unknown color" }, `? ${x.raw}`))));
    if (st.p1 && st.p2) {
      const dist = predict(st.p1, st.p2).slice(0, 5);
      model.replaceChildren(h("small.muted", "Model predicts: "), ...dist.map((x) => colorChip(x.color, `${x.color} ${Math.round(x.p * 100)}%`)));
    } else model.replaceChildren();
    const obs = S().observations.filter((o) => (same(o.p1, st.p1) && same(o.p2, st.p2)) || (same(o.p1, st.p2) && same(o.p2, st.p1)));
    history.replaceChildren(...(obs.length ? [h("small.muted", "Already recorded for this pair:")] : []), ...obs.slice(-5).map((o) => h("div.obs", h("span.badge", o.source), " ", o.results.join(", "))));
  }
  ta.addEventListener("input", refresh);
  setTimeout(refresh);

  const save = () => {
    const parsed = parseColorList(ta.value);
    const results = parsed.map((x) => x.color).filter(Boolean);
    if (!st.p1 || !st.p2) return toast("Pick both parent colors", "warn");
    if (!results.length) return toast("Enter at least one result color", "warn");
    if (parsed.some((x) => !x.color)) toast(`Skipped unknown: ${parsed.filter((x) => !x.color).map((x) => x.raw).join(", ")}`, "warn");
    update((s) => void s.observations.push({ p1: st.p1, p2: st.p2, results, source: "tool", at: Date.now() }));
    toast("Color observation saved", "ok");
    ta.value = "";
    refresh();
  };
  ta.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
  });

  const recent = S().observations.slice(-8).reverse();
  return h(
    "div.form",
    h("p.sub", "Enter the two colors you tested in the in-game color tool and the outcomes it shows, most likely first."),
    h("div.row2", field("Color 1", colorPicker({ value: st.p1, allowEmpty: false, label: "Color 1", onChange: (v) => { st.p1 = v; refresh(); } })), field("Color 2", colorPicker({ value: st.p2, allowEmpty: false, label: "Color 2", onChange: (v) => { st.p2 = v; refresh(); } }))),
    field("Results", ta, { hint: "Paste-friendly: commas, new lines or '>' separate colors. Ctrl/Cmd+Enter saves." }),
    preview,
    model,
    history,
    h("div.row.actions", h("span.grow"), h("button.btn.primary", { type: "button", on: { click: save } }, icon("flask", 14), "Save observation")),
    recent.length
      ? h("details.recent", h("summary", `Recent observations (${S().observations.length})`), recent.map((o) => h("div.obs", h("span.badge", o.source), " ", o.p1, " + ", o.p2, " → ", (o.results || []).join(", "))))
      : null
  );
}

// ---------- closest (click on a missing part / trait) ----------
export function openClosest(kind, key) {
  const s = S();
  const target = activeTarget();
  if (!target) return;
  const act = s.horses.filter((x) => x.status !== "sold");
  let pairs = [];
  try {
    pairs = engine.recommendPairs(s, target, { limit: 500 }) || [];
  } catch (e) {
    console.error(e);
  }
  const body = h("div.form");
  if (kind === "part") {
    const want = target.colors[key];
    const horses = act
      .filter((x) => x.colors?.[key])
      .map((x) => ({ x, d: same(x.colors[key], want) ? 0 : deltaEByName(x.colors[key], want) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 6);
    const pp = pairs
      .map((p) => ({ p, v: (p.perPart?.[key] || []).filter((d) => same(d.color, want)).reduce((a, d) => a + d.p, 0) }))
      .filter((x) => x.v > 0)
      .sort((a, b) => b.v - a.v)
      .slice(0, 5);
    const miss = (ctx.derived.missing?.colors || []).find((c) => c.part === key);
    add(
      body,
      h("p.sub", "Target ", swatch(want, { size: "sm" }), " ", h("b", want)),
      h("div.sub-h", "Closest horses"),
      horses.length ? h("div.list", horses.map(({ x, d }) => h("button.li", { type: "button", on: { click: () => openHorseDrawer(x.id) } }, swatch(x.colors[key], { size: "sm" }), h("span", x.colors[key]), h("span.muted", x.name), h("span.grow"), h("small", d === 0 ? "exact" : isFinite(d) ? `ΔE ${d.toFixed(0)} ${deltaLabel(d)}` : "")))) : h("p.empty", "No horse has this part's color recorded."),
      h("div.sub-h", "Pairs most likely to give it"),
      pp.length ? h("div.list", pp.map(({ p, v }) => h("div.li", h("span", "♀ ", horseName(p.mareId), " × ♂ ", horseName(p.stallionId)), h("span.grow"), h("b", pct(v * 100, 1))))) : h("p.empty", "No current pair can produce it directly."),
      miss?.paths?.length ? [h("div.sub-h", "Breeding paths"), h("div.list", miss.paths.map((x) => h("div.li", pathLabel(x))))] : null
    );
  } else {
    const info = ctx.derived.progress?.traits?.[key];
    const pp = pairs
      .map((p) => ({ p, v: p.perTrait?.[key] || 0 }))
      .filter((x) => x.v > 0)
      .sort((a, b) => b.v - a.v)
      .slice(0, 5);
    add(
      body,
      info?.have ? h("p.sub", "Owned by: ", info.horseIds.map(horseName).join(", ")) : h("p.sub", "No active horse has ", h("b", key), " yet."),
      h("div.sub-h", "Pairs most likely to pass it on"),
      pp.length ? h("div.list", pp.map(({ p, v }) => h("div.li", h("span", "♀ ", horseName(p.mareId), " × ♂ ", horseName(p.stallionId)), h("span.grow"), h("b", pct(v * 100, 1))))) : h("p.empty", "No pair carries it. Look for a horse with this trait (market, wild, friends).")
    );
  }
  openDrawer(kind === "part" ? `${key}` : key, body);
}

export { getPalette };
