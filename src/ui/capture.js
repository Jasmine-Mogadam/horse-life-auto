// ParseResult handling: normalization + uncertainty detection (for auto-add), error box,
// and the review card (still used for color-tool captures, which can't be auto-applied).
import { BODY_PARTS, GENDERS, newHorse, newTarget } from "../core/schema.js";
import { update } from "../core/store.js";
import { h, icon, toast, add, mount } from "./dom.js";
import { api, hasAPI, openDrawer, closeDrawer, field } from "./ctx.js";
import { colorPicker, traitPicker } from "./pickers.js";
import { findColor, fuzzyTrait, sortTraits } from "./deps.js";
import { norm } from "./color-util.js";
import { parseColorList } from "./drawers.js";

/** Fields below this confidence are flagged for review. */
export const LOW = 0.8;

function confOf(result, key) {
  const c = result.confidence || {};
  const v = c[key] ?? c["colors." + key] ?? c["colorTool." + key] ?? c["traits." + key] ?? (typeof c.colors === "object" ? c.colors?.[key] : BODY_PARTS.includes(key) ? c.colors : undefined);
  return typeof v === "number" ? v : null;
}
const low = (result, key) => {
  const v = confOf(result, key);
  return v != null && v < LOW;
};

/**
 * Normalize a ParseResult against the palette / trait catalogue and list uncertain fields.
 * uncertain: "name" | "gender" | "colors.<Part>" | "traits" | "traits.<Name>" | "unknownTraits"
 */
export function normalizeParse(result = {}) {
  const kind = result.kind || "horse";
  const uncertain = new Set();
  const notes = [];
  const colors = {};
  const hints = result.colorHints || {};
  const hinted = [];
  for (const p of BODY_PARTS) {
    const raw = result.colors?.[p] || "";
    const c = raw ? findColor(raw) : null;
    colors[p] = c?.name || "";
    if (raw && !c) {
      uncertain.add("colors." + p);
      notes.push(`${p}: unreadable "${raw}"`);
    }
    if (raw && c && norm(c.name) !== norm(raw)) uncertain.add("colors." + p); // fuzzy-matched
    if (low(result, p) && (raw || kind === "horse")) uncertain.add("colors." + p);
    if (!colors[p] && hints[p]?.nearest) {
      colors[p] = findColor(hints[p].nearest)?.name || "";
      uncertain.add("colors." + p);
      hinted.push(`${p}≈${colors[p]}`);
    }
  }
  if (hinted.length) notes.push(`Guessed from swatch: ${hinted.join(", ")}`);

  const unknownTraits = [...(result.unknownTraits || [])];
  const traits = [];
  for (const t of sortTraits(result.traits)) {
    const f = fuzzyTrait(t);
    if (!f) {
      unknownTraits.push(t);
      continue;
    }
    if (!traits.includes(f)) traits.push(f);
    if (norm(f) !== norm(t) || low(result, "traits." + f) || low(result, "traits." + t)) uncertain.add("traits." + f);
  }
  const c = result.confidence || {};
  if (typeof c.traitsComplete === "number" && c.traitsComplete < LOW) {
    uncertain.add("traits");
    notes.push("Traits list may be cut off");
  }
  if (unknownTraits.length) {
    uncertain.add("unknownTraits");
    notes.push(`Unrecognised traits: ${unknownTraits.join(", ")}`);
  }

  const name = String(result.name || "").trim();
  if (!name || low(result, "name")) uncertain.add("name");
  let gender = GENDERS.includes(result.gender) ? result.gender : /stal|male|♂/i.test(result.gender || "") && !/female/i.test(result.gender || "") ? "Stallion" : "";
  if (kind === "horse" && (!gender || low(result, "gender"))) uncertain.add("gender");
  if (!gender) gender = "Mare";
  if (result.notes) notes.push(`Claude: ${result.notes}`);
  return { kind, name, gender, colors, traits, unknownTraits, uncertain: [...uncertain], note: notes.join(" · ") };
}

/** Capture/parse error with a permission button for [SCREEN_PERMISSION]. */
export function errorBox(msg) {
  const text = String(msg || "Unknown error");
  const perm = isPermissionError(text);
  return h(
    "div.err-box",
    h("b", perm ? "Screen Recording permission needed. " : "Capture failed. "),
    text.replace(/^\[[A-Z_]+\]\s*/, ""),
    perm && hasAPI("openPermissionSettings") ? h("div.row", { style: { marginTop: "6px" } }, h("button.btn.sm", { type: "button", on: { click: () => api().openPermissionSettings("screen") } }, "Open permission settings")) : null
  );
}
export const isPermissionError = (msg) => /\[SCREEN_PERMISSION\]/.test(String(msg || ""));

/** Review card for a ParseResult (color tool captures, or anything that can't be auto-added). */
export function showReview(result, shot = {}) {
  const kind = result.kind || "horse";
  const thumb = shot?.dataUrl || result.dataUrl || null;
  const n = normalizeParse(result);
  const flagged = new Set(n.uncertain);
  const draft = { name: n.name, gender: n.gender, colors: { ...n.colors }, traits: [...n.traits] };
  const ct = result.colorTool || {};
  const tool = { p1: findColor(ct.p1)?.name || "", p2: findColor(ct.p2)?.name || "", results: (ct.results || []).map((r) => findColor(r)?.name || r) };
  const hints = result.colorHints || {};

  openDrawer("Review capture", () => {
    const wrap = h("div.form.review");
    if (thumb) {
      const img = h("img.thumb", { src: thumb, alt: "Captured screenshot", title: "Click to enlarge" });
      img.addEventListener("click", () => img.classList.toggle("big"));
      add(wrap, img);
    }
    if (kind === "colorTool") {
      const ta = h("textarea.inp", { rows: 2, "aria-label": "Results" });
      ta.value = tool.results.join(", ");
      add(
        wrap,
        h("div.row2", field("Color 1", colorPicker({ value: tool.p1, allowEmpty: false, lowconf: low(result, "p1") || !tool.p1, onChange: (v) => (tool.p1 = v) })), field("Color 2", colorPicker({ value: tool.p2, allowEmpty: false, lowconf: low(result, "p2") || !tool.p2, onChange: (v) => (tool.p2 = v) }))),
        field("Results (most likely first)", ta, { lowconf: low(result, "results") || low(result, "colorTool") }),
        h(
          "div.row.actions",
          h("span.grow"),
          h("button.btn.primary", {
            type: "button",
            on: {
              click: () => {
                const results = parseColorList(ta.value).map((x) => x.color).filter(Boolean);
                if (!tool.p1 || !tool.p2 || !results.length) return toast("Need both colors and at least one result", "warn");
                update((s) => void s.observations.push({ p1: tool.p1, p2: tool.p2, results, source: "tool", at: Date.now() }));
                toast("Color observation saved", "ok");
                closeDrawer();
              },
            },
          }, icon("flask", 14), " Save color observation")
        )
      );
    } else {
      const name = h("input.inp", { type: "text", value: draft.name, "aria-label": "Name", on: { input: (e) => (draft.name = e.target.value) } });
      const gender = h("select.inp", { "aria-label": "Gender", on: { change: (e) => (draft.gender = e.target.value) } }, GENDERS.map((g) => h("option", { value: g }, g)));
      gender.value = draft.gender;
      const grid = h("div.cgrid");
      for (const p of BODY_PARTS) {
        const hint = hints[p];
        const lc = flagged.has("colors." + p);
        const hintEl = hint?.swatchHex ? h("span.hintsw", { title: `Swatch seen in game${hint.readName ? `, read as "${hint.readName}"` : ""}; nearest palette color ${hint.nearest}` }, h("span.sw.sw-xs", { style: { background: hint.swatchHex } }), "seen") : null;
        grid.append(h("div.cg-row", { class: lc ? "lowconf" : "" }, h("span.cg-l", p, hintEl), colorPicker({ value: draft.colors[p], label: p, lowconf: lc, onChange: (v) => (draft.colors[p] = v) })));
      }
      const save = (asTarget) => {
        if (asTarget) {
          const t = newTarget({ name: draft.name || "Contest", colors: draft.colors, traits: draft.traits });
          update((s) => {
            s.targets.push(t);
            s.activeTargetId = t.id;
          });
        } else {
          const x = newHorse({ name: draft.name || "Captured horse", gender: draft.gender, colors: draft.colors, traits: draft.traits });
          update((s) => void s.horses.push(x));
        }
        toast("Saved", "ok");
        closeDrawer();
      };
      add(
        wrap,
        h("div.row2", field("Name", name, { lowconf: flagged.has("name") }), kind === "horse" ? field("Gender", gender, { lowconf: flagged.has("gender") }) : h("span")),
        h("div.sub-h", "Colors"),
        grid,
        h("div.sub-h", "Traits"),
        traitPicker({ value: draft.traits, lowconf: n.uncertain.some((f) => f.startsWith("traits") || f === "unknownTraits"), onChange: (v) => (draft.traits = v) }),
        n.note ? h("p.warn", n.note) : null,
        mount(h("div.row.actions.wrap"), h("button.btn.primary", { type: "button", on: { click: () => save(false) } }, icon("plus", 13), " Add as horse"), h("button.btn", { type: "button", on: { click: () => save(true) } }, icon("target", 13), " Set as target"))
      );
    }
    if (result.error) wrap.prepend(h("div.err-box", String(result.error)));
    if (typeof result.costUsd === "number") add(wrap, h("small.muted.cost", `parse cost $${result.costUsd.toFixed(4)}`));
    if (result.raw) add(wrap, h("details.raw", h("summary", "Raw Claude output"), h("pre", String(result.raw).slice(0, 4000))));
    return wrap;
  });
}

