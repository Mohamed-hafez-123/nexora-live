/* nxai Runtime — خدمة وظائف صغيرة بلا اعتماديات
   التشغيل: node assets/nxai/runtime/server.mjs
   المتغيرات: NXAI_PORT (افتراضي 8787) و NXAI_TOKEN (اختياري)
*/
import { createServer } from "node:http";
import { createServer as createSecureServer } from "node:https";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = Number(process.env.NXAI_PORT || 8787);
const TOKEN = process.env.NXAI_TOKEN || "";
const TLS_CERT = process.env.NXAI_TLS_CERT || "";
const TLS_KEY = process.env.NXAI_TLS_KEY || "";
const jobs = new Map();
const MAX_JOBS = 50;

function auth(req) {
  if (!TOKEN) return true;
  const h = req.headers.authorization || "";
  return h === "Bearer " + TOKEN;
}
function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type,authorization",
    "access-control-allow-methods": "GET,POST,DELETE,OPTIONS"
  });
  res.end(body);
}
async function body(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const t = Buffer.concat(chunks).toString("utf8");
  return t ? JSON.parse(t) : {};
}

async function runJob(job) {
  const dir = await mkdtemp(join(tmpdir(), "nxai-job-"));
  job.dir = dir;
  job.state = "running";
  job.startedAt = Date.now();
  for (const f of job.files || []) {
    await writeFile(join(dir, f.name.replace(/[^\w.\-]/g, "_")), String(f.content || ""));
  }
  const [cmd, ...args] = job.command;
  const child = spawn(cmd, args, { cwd: dir, env: { ...process.env, ...(job.env || {}) } });
  job.pid = child.pid;
  const push = (s) => {
    job.logs.push(s);
    if (job.logs.length > 4000) job.logs.splice(0, 1000);
  };
  child.stdout.on("data", (d) => push(d.toString()));
  child.stderr.on("data", (d) => push(d.toString()));
  const timer = setTimeout(() => {
    push("\n[nxai] timeout — killing\n");
    try { child.kill("SIGKILL"); } catch (e) {}
  }, Math.min(Number(job.timeoutSec || 1800), 1800) * 1000);

  child.on("close", async (code) => {
    clearTimeout(timer);
    job.exitCode = code;
    job.state = code === 0 ? "done" : "failed";
    job.finishedAt = Date.now();
    try { await rm(dir, { recursive: true, force: true }); } catch (e) {}
  });
}

const handler = async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (req.method === "OPTIONS") return json(res, 204, {});
  if (!auth(req)) return json(res, 401, { error: "unauthorized" });

  if (url.pathname === "/health") {
    return json(res, 200, {
      ok: true, service: "nxai-runtime", node: process.version,
      platform: process.platform, arch: process.arch,
      cpus: (await import("node:os")).cpus().length,
      memMB: Math.round((await import("node:os")).totalmem() / 1048576),
      gpu: false, jobs: jobs.size, uptimeSec: Math.round(process.uptime())
    });
  }
  if (url.pathname === "/jobs" && req.method === "POST") {
    let b;
    try { b = await body(req); } catch (e) { return json(res, 400, { error: "bad json" }); }
    if (!b || !Array.isArray(b.command) || !b.command.length) return json(res, 400, { error: "command مطلوب" });
    if (jobs.size >= MAX_JOBS) return json(res, 429, { error: "عدد الوظائف كبير، انتظر" });
    const id = randomUUID();
    const job = {
      id, type: b.type || "run", framework: b.framework || "",
      command: b.command, files: b.files || [], env: b.env || {},
      timeoutSec: b.timeoutSec || 1800, state: "queued", logs: [], createdAt: Date.now()
    };
    jobs.set(id, job);
    runJob(job).catch((e) => { job.state = "failed"; job.logs.push(String(e)); });
    return json(res, 202, { id, state: job.state });
  }
  const m = url.pathname.match(/^\/jobs\/([\w-]+)(\/logs)?$/);
  if (m) {
    const job = jobs.get(m[1]);
    if (!job) return json(res, 404, { error: "وظيفة غير موجودة" });
    if (req.method === "DELETE") {
      try { if (job.pid) process.kill(job.pid, "SIGKILL"); } catch (e) {}
      job.state = "canceled";
      return json(res, 200, { id: job.id, state: job.state });
    }
    if (m[2] === "/logs") {
      const since = Number(url.searchParams.get("since") || 0);
      return json(res, 200, { id: job.id, state: job.state, lines: job.logs.slice(since), next: job.logs.length });
    }
    return json(res, 200, {
      id: job.id, state: job.state, exitCode: job.exitCode == null ? null : job.exitCode,
      ms: job.finishedAt ? job.finishedAt - job.startedAt : Date.now() - job.startedAt,
      command: job.command
    });
  }
  json(res, 404, { error: "not found" });
};

const server = TLS_CERT && TLS_KEY
  ? createSecureServer({ cert: readFileSync(TLS_CERT), key: readFileSync(TLS_KEY) }, handler)
  : createServer(handler);

server.listen(PORT, "0.0.0.0", () => {
  const scheme = TLS_CERT && TLS_KEY ? "https" : "http";
  console.log("nxai-runtime on " + scheme + "://0.0.0.0:" + PORT + (TOKEN ? " (token required)" : ""));
});
