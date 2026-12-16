// Settings drawer + applying overlay settings to the Electron shell.
import { update, replace, undo, canUndo, getState } from "../core/store.js";
import { emptyState } from "../core/schema.js";
import { h, icon, toast } from "./dom.js";
import { ctx, S, api, hasAPI, settings, openDrawer, closeDrawer, field, confirmButton } from "./ctx.js";
import { status } from "./deps.js";
import { buildDemo } from "./demo.js";

const isMac = /Mac/i.test(navigator.platform || navigator.userAgent);
export const MOD = isMac ? "Cmd" : "Ctrl";

function setSetting(fn) {
  update((s) => {
    s.settings = s.settings || {};
    s.settings.overlay = s.settings.overlay || {};
    fn(s.settings);
  }, { undoable: false });
}

/** Push overlay settings to the shell (or emulate in the browser). */
export function applyOverlay() {
  const o = settings().overlay;
  if (hasAPI("setOpacity")) api().setOpacity(o.opacity);
  // Browser fallback: emulate window opacity with the panel background alpha.
  else document.documentElement.style.setProperty("--panel-alpha", String(Math.max(0.3, Math.min(1, o.opacity))));
  if (hasAPI("setDock")) api().setDock(o.dock);
}

export function undoWithToast() {
  if (undo()) toast("Undone");
  else toast("Nothing to undo");
}

function download(name, text) {
  const a = h("a", { href: URL.createObjectURL(new Blob([text], { type: "application/json" })), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}

export function openSettings() {
  const st = settings();
  openDrawer("Settings", () => {
    const opacity = h("input", { type: "range", min: "0.3", max: "1", step: "0.05", value: String(st.overlay.opacity), "aria-label": "Opacity" });
    const opVal = h("span.muted", Math.round(st.overlay.opacity * 100) + "%");
    opacity.addEventListener("input", () => {
      const v = +opacity.value;
      opVal.textContent = Math.round(v * 100) + "%";
      setSetting((s) => (s.overlay.opacity = v));
      applyOverlay();
    });

    const dock = h("div.seg", { role: "group", "aria-label": "Dock" });
    for (const k of ["left", "right", "free"]) {
      const b = h("button", { type: "button", "aria-pressed": st.overlay.dock === k ? "true" : "false" }, k);
      b.addEventListener("click", () => {
        dock.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
        setSetting((s) => (s.overlay.dock = k));
        applyOverlay();
      });
      dock.append(b);
    }

    const ct = h("input", { type: "checkbox", checked: !!ctx.ui.clickThrough });
    ct.addEventListener("change", () => {
      ctx.ui.clickThrough = ct.checked;
      document.body.classList.toggle("clickthrough", ct.checked);
      if (hasAPI("setClickThrough")) api().setClickThrough(ct.checked);
    });
    const dockIcon = h("input", { type: "checkbox", checked: !!st.overlay.hideDockIcon });
    dockIcon.addEventListener("change", () => setSetting((s) => (s.overlay.hideDockIcon = dockIcon.checked)));

    // hotkeys: Electron accelerators, applied by main when state is saved
    const hkDefaults = ctx.info?.hotkeys || { toggle: "Alt+H", capture: "Alt+C", clickThrough: "Alt+T" };
    const hk = { ...hkDefaults, ...(st.hotkeys || {}) };
    const hkInput = (name, label) => {
      const i = h("input.inp.sm", { type: "text", value: hk[name] || "", "aria-label": label + " hotkey", spellcheck: "false", placeholder: hkDefaults[name] || "" });
      i.addEventListener("change", () =>
        setSetting((s) => {
          s.hotkeys = { ...(s.hotkeys || {}), [name]: i.value.trim() || hkDefaults[name] };
        })
      );
      return h("label.hk", h("span", label), i);
    };
    const hotkeys = h("div.hks", hkInput("capture", "Capture"), hkInput("toggle", "Show/hide"), hkInput("clickThrough", "Click-through"));

    const minutes = h("input.inp", { type: "number", min: "1", max: "1440", value: String(st.breedMinutes), "aria-label": "Breeding timer minutes" });
    minutes.addEventListener("change", () => setSetting((s) => (s.breedMinutes = Math.max(1, +minutes.value || 30))));

    const claude = h("input.inp", { type: "text", value: st.claude.path || "", placeholder: "claude (auto-detect)", "aria-label": "Claude CLI path", spellcheck: "false" });
    claude.addEventListener("change", () => setSetting((s) => (s.claude = { ...(s.claude || {}), path: claude.value.trim() })));
    const model = h("select.inp", { "aria-label": "Claude model" }, ["sonnet", "opus", "haiku"].map((m) => h("option", { value: m }, m)));
    model.value = st.claude.model || "sonnet";
    model.addEventListener("change", () => setSetting((s) => (s.claude = { ...(s.claude || {}), model: model.value })));

    const modeSel = h("select.inp", { "aria-label": "Default capture mode" }, [["horse", "Horse"], ["target", "Target"], ["colorTool", "Color tool"]].map(([v, l]) => h("option", { value: v }, l)));
    modeSel.value = st.captureMode || "horse";
    modeSel.addEventListener("change", () => setSetting((s) => (s.captureMode = modeSel.value)));

    const file = h("input", { type: "file", accept: "application/json,.json", hidden: true });
    file.addEventListener("change", async () => {
      const f = file.files?.[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        replace(data);
        toast("Imported (Ctrl+Z to undo)", "ok");
        closeDrawer();
      } catch (e) {
        toast("Import failed: " + e.message, "err", 5000);
      }
    });

    const winHost = h("div.wins");
    const pickWindow = async () => {
      winHost.replaceChildren(h("span.spinner"), " Looking for windows…");
      try {
        const wins = await api().listWindows();
        winHost.replaceChildren(
          ...wins.map((w) =>
            h(
              "button.win",
              { type: "button", class: w.isRoblox ? "roblox" : "", on: { click: async () => { await api().selectWindow(w.id); setSetting((s) => (s.windowName = w.name)); toast("Docked to " + w.name, "ok"); winHost.replaceChildren(); } } },
              w.thumbnail ? h("img", { src: w.thumbnail, alt: "" }) : null,
              h("span", w.name)
            )
          )
        );
      } catch (e) {
        winHost.replaceChildren(h("span.err", "Could not list windows: " + e.message));
      }
    };

    return h(
      "div.form",
      h("div.sub-h", "Overlay"),
      hasAPI("listWindows") ? field("Game window", h("div", h("button.btn.sm", { type: "button", on: { click: pickWindow } }, icon("window", 13), st.windowName ? " " + st.windowName : " Pick window…"), winHost)) : null,
      field("Opacity", h("div.row", opacity, opVal)),
      field("Dock", dock),
      field("Click-through", h("label.check", ct, " Let clicks pass to the game"), { hint: `Toggle anytime with ${hk.clickThrough}.` }),
      window.horseAPI && /Mac/i.test(navigator.platform) ? h("label.check", dockIcon, " Hide Dock icon") : null,
      field("Hotkeys", hotkeys, { hint: "Electron accelerator syntax, e.g. Alt+C, CommandOrControl+Shift+H." }),
      !window.horseAPI ? h("p.hint", "Running as a web page: overlay, hotkeys and capture need the desktop app.") : null,
      h("div.sub-h", "Breeding"),
      field("Breeding timer (minutes)", minutes),
      h("div.sub-h", "Capture"),
      h("div.row2", field("Claude CLI path", claude, { hint: "Used by screen-capture autofill (claude -p)." }), field("Model", model)),
      field("Default capture mode", modeSel),
      h("div.sub-h", "Data"),
      h(
        "div.row.wrap",
        h("button.btn.sm", { type: "button", on: { click: () => download(`horse-life-auto-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(getState(), null, 2)) } }, icon("download", 13), " Export JSON"),
        h("button.btn.sm", { type: "button", on: { click: () => file.click() } }, icon("upload", 13), " Import JSON"),
        file,
        h("button.btn.sm", { type: "button", disabled: !canUndo(), on: { click: undoWithToast } }, icon("undo", 13), ` Undo (${MOD}+Z)`)
      ),
      h(
        "div.row.wrap",
        h("button.btn.sm", { type: "button", on: { click: () => { replace({ ...buildDemo(), settings: S().settings }); toast("Demo data loaded (Ctrl+Z to undo)", "ok"); closeDrawer(); } } }, icon("sparkle", 13), " Load demo data"),
        confirmButton("Clear all data", "Really clear?", () => {
          const keep = S().settings;
          replace({ ...emptyState(), settings: keep });
          closeDrawer();
          toast("Cleared (Ctrl+Z to undo)");
        }, "btn sm danger")
      ),
      h("div.sub-h", "Keyboard"),
      h("p.hint", `/ search stable · n new horse · Esc close · ${MOD}+Z undo`),
      ctx.info ? h("p.hint.muted", `v${ctx.info.version} · ${ctx.info.platform} · screen permission: ${ctx.info.screenPermission}`) : null,
      h("p.hint.muted", `Modules: palette ${status.palette}, color model ${status.model}, engine ${status.engine}, traits ${status.traits}`)
    );
  });
}
