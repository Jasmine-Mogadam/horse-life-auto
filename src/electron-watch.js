// `npm run dev`: run Electron and react to changes under src/.
//  - main-process files (main.js, preload.js, main/**) -> restart Electron
//  - everything else (html/css/renderer js/data)       -> reload the renderer in place
// chokidar v4 has no glob support, so we watch the folder and filter with a function.
const path = require("path");
const { spawn } = require("child_process");
const chokidar = require("chokidar");
const electronBin = require("electron"); // resolves to the Electron executable path when required from Node

const SRC = __dirname;
const ROOT = path.join(SRC, "..");
let child = null;
let restarting = false;

function start() {
  child = spawn(electronBin, ["."], {
    cwd: ROOT,
    stdio: ["pipe", "inherit", "inherit"],
    env: { ...process.env, HLA_DEV: "1" },
  });
  child.stdin.on("error", () => {});
  child.on("exit", (code) => {
    child = null;
    if (restarting) return;
    if (code === 0) {
      // Quit on purpose (e.g. the overlay's close button): stop the dev watcher too.
      console.log("[watch] Electron quit. Bye.");
      process.exit(0);
    }
    console.log(`[watch] Electron exited (${code}). Waiting for changes...`);
  });
}

function restart() {
  if (!child) return start();
  restarting = true;
  const old = child;
  old.once("exit", () => {
    restarting = false;
    start();
  });
  old.kill();
}

const isMainFile = (rel) => rel === "main.js" || rel === "preload.js" || rel.startsWith(`main${path.sep}`);

let timer = null;
let pendingRestart = false;
function onChange(file) {
  const rel = path.relative(SRC, file);
  if (rel === "electron-watch.js") return;
  pendingRestart ||= isMainFile(rel);
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (pendingRestart || !child) {
      console.log(`[watch] ${rel} changed -> restarting Electron`);
      restart();
    } else {
      console.log(`[watch] ${rel} changed -> reloading renderer`);
      child.stdin.write("reload\n");
    }
    pendingRestart = false;
  }, 150);
}

chokidar
  .watch(SRC, {
    ignoreInitial: true,
    ignored: (p) => /(^|[\/\\])\.|node_modules|\.tmp$/.test(path.relative(ROOT, p)),
  })
  .on("ready", start)
  .on("add", onChange)
  .on("change", onChange)
  .on("unlink", onChange);

const cleanup = () => {
  if (child) child.kill();
  process.exit();
};
process.on("SIGINT", cleanup);
process.on("SIGTERM", cleanup);
