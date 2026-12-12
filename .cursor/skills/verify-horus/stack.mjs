import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "../../..");
export const VERIFY_DIR = path.join(ROOT, ".verify");
const STACK_FILE = path.join(VERIFY_DIR, "stack.json");
const LOG_DIR = path.join(VERIFY_DIR, "logs");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (cmd, args) =>
  execFileSync(cmd, args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

export function readStack() {
  return existsSync(STACK_FILE)
    ? JSON.parse(readFileSync(STACK_FILE, "utf8"))
    : null;
}

export function urls(stack) {
  return {
    backend: `http://localhost:${stack.backendPort}`,
    frontend: `http://localhost:${stack.frontendPort}`,
  };
}

function sourceFingerprint() {
  const diff = sh("git", ["diff", "HEAD", "--", "Backend"]);
  return {
    head: sh("git", ["rev-parse", "HEAD"]),
    backendDiff: createHash("sha256").update(diff).digest("hex"),
  };
}

function listenerPids(port) {
  // Agent Linux images: lsof can miss Next's IPv6 LISTEN; fall through to ss/netstat.
  try {
    return sh("lsof", ["-tiTCP:" + port, "-sTCP:LISTEN"])
      .split("\n")
      .filter(Boolean)
      .map(Number);
  } catch {
    // no LISTEN match (or lsof missing)
  }
  try {
    return [...sh("ss", ["-ltnpH", `sport = :${port}`]).matchAll(/pid=(\d+)/g)].map(
      (m) => Number(m[1])
    );
  } catch {
    // ss missing or no match
  }
  // GNU netstat only; Darwin uses lsof above (BSD `netstat -ltnp` is invalid).
  if (process.platform === "darwin") return [];
  try {
    const re = new RegExp(`[:.]${port}\\s+\\S+\\s+LISTEN\\s+(\\d+)/`);
    const m = sh("netstat", ["-ltnp"]).match(re);
    return m ? [Number(m[1])] : [];
  } catch {
    return [];
  }
}

function ancestors(pid) {
  const chain = [];
  for (let p = pid; p > 1 && chain.length < 64; ) {
    chain.push(p);
    p = Number(sh("ps", ["-o", "ppid=", "-p", String(p)]) || 0);
  }
  return chain;
}

const ownedBy = (stackPid, port) =>
  listenerPids(port).some((pid) => ancestors(pid).includes(stackPid));

function descendants(pid) {
  const kids = (() => {
    try {
      return sh("pgrep", ["-P", String(pid)])
        .split("\n")
        .filter(Boolean)
        .map(Number);
    } catch {
      return [];
    }
  })();
  return [...kids.flatMap(descendants), ...kids];
}

async function waitFor(fn, timeoutMs, label) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timeout waiting for ${label}`);
    await sleep(500);
  }
}

const get = async (url) => {
  try {
    return await fetch(url, { signal: AbortSignal.timeout(5000) });
  } catch {
    return null;
  }
};

export async function up() {
  const existing = readStack();
  if (existing && alive(existing.pid))
    throw new Error(
      `stack already up (pid ${existing.pid}); run: node verify.mjs down`
    );
  if (existing) rmSync(STACK_FILE);
  const backendPort = Number(process.env.HORUS_BACKEND_PORT ?? 8080);
  const frontendPort = Number(process.env.HORUS_FRONTEND_PORT ?? 3333);
  mkdirSync(LOG_DIR, { recursive: true });
  const logPath = path.join(LOG_DIR, "dev-up.log");
  const fd = openSync(logPath, "w");
  const child = spawn("bash", ["scripts/dev-up.sh"], {
    cwd: ROOT,
    detached: true,
    stdio: ["ignore", fd, fd],
    env: {
      ...process.env,
      HORUS_LOG_DIR: LOG_DIR,
      HORUS_BACKEND_PORT: String(backendPort),
      HORUS_FRONTEND_PORT: String(frontendPort),
    },
  });
  closeSync(fd);
  child.unref();
  const stack = {
    pid: child.pid,
    backendPort,
    frontendPort,
    startedAt: new Date().toISOString(),
    ...sourceFingerprint(),
  };
  writeFileSync(STACK_FILE, JSON.stringify(stack, null, 2));
  try {
    await waitFor(
      () => {
        if (!alive(stack.pid))
          throw new Error(`dev-up exited early; see ${logPath}`);
        return readFileSync(logPath, "utf8").includes("Horus is ready.");
      },
      360_000,
      "Horus is ready."
    );
    const { frontend } = urls(stack);
    await waitFor(
      async () => (await get(`${frontend}/api/atis`))?.ok,
      120_000,
      "frontend → backend round trip"
    );
  } catch (e) {
    await down().catch(() => {});
    throw e;
  }
  return stack;
}

async function atisProblem(frontend) {
  const atis = await get(`${frontend}/api/atis`);
  return atis?.ok && Array.isArray(await atis.json().catch(() => null))
    ? []
    : ["frontend /api/atis does not return the backend ATIS list"];
}

export async function doctor(externalFrontend) {
  if (externalFrontend) {
    const problems = await atisProblem(externalFrontend);
    return {
      ok: problems.length === 0,
      problems,
      urls: { frontend: externalFrontend },
      head: "external",
    };
  }
  const stack = readStack();
  if (!stack)
    return { ok: false, problems: ["no stack: run node verify.mjs up"] };
  const problems = [];
  if (!alive(stack.pid)) problems.push(`launcher pid ${stack.pid} is gone`);
  for (const [name, port] of [
    ["backend", stack.backendPort],
    ["frontend", stack.frontendPort],
  ]) {
    if (!ownedBy(stack.pid, port))
      problems.push(`${name} port ${port} is not held by this stack`);
  }
  const { backend, frontend } = urls(stack);
  if (!(await get(`${backend}/docs.html`))?.ok)
    problems.push("backend /docs.html does not answer 200");
  problems.push(...(await atisProblem(frontend)));
  const now = sourceFingerprint();
  if (now.head !== stack.head)
    problems.push(
      `HEAD moved since boot (${stack.head.slice(0, 7)} → ${now.head.slice(0, 7)})`
    );
  if (now.backendDiff !== stack.backendDiff)
    problems.push("Backend changed since boot; run down then up");
  return {
    ok: problems.length === 0,
    problems,
    urls: urls(stack),
    head: stack.head.slice(0, 7),
  };
}

export async function down() {
  const stack = readStack();
  if (!stack) return false;
  if (alive(stack.pid)) {
    const kids = descendants(stack.pid);
    process.kill(stack.pid, "SIGTERM");
    const family = [stack.pid, ...kids];
    try {
      await waitFor(() => !family.some(alive), 30_000, "stack to stop");
    } catch {
      for (const pid of family) if (alive(pid)) process.kill(pid, "SIGKILL");
    }
  }
  rmSync(STACK_FILE, { force: true });
  const held = [stack.backendPort, stack.frontendPort].filter(
    (p) => listenerPids(p).length > 0
  );
  if (held.length)
    throw new Error(
      `ports still held after down: ${held.join(", ")} (not ours to kill)`
    );
  return true;
}
