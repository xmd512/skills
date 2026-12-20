#!/usr/bin/env node
// Read-only inventory of MCP servers from client config files.
// Prints server names, transports and targets; env, header and token VALUES are
// never printed (keys only). Zero dependencies, Node 22+.
//
// Usage: node inventory.mjs [paths...] [--json]
// Exit codes: 0 ok, 1 error (unreadable or invalid file), 2 usage.
import { readFileSync } from "node:fs";
import { homedir, platform as osPlatform } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const USAGE = `Usage: node inventory.mjs [paths...] [--json]

Lists MCP servers found in client config files. With no paths, checks the
known locations for Claude Code, Claude Desktop, Cursor, VS Code and GitHub
Copilot relative to the current directory and your home directory.
Values of env vars, headers and tokens are never printed: keys only.

Options:
  --json    print JSON instead of a table
  --help    show this help
`;

const REDACTED = "<redacted>";
const SECRET_NAME = /(token|secret|passw(or)?d|pwd|api[-_]?key|apikey|auth|credential|private[-_]?key|dsn|session|cookie|bearer)/i;
const isReference = (v) => typeof v === "string" && /\$\{[^}]+\}/.test(v);

/** Known config locations, as a pure function of the environment. */
export function defaultPaths({ cwd, home, platform, env }) {
  const desktop =
    platform === "darwin"
      ? join(home, "Library/Application Support/Claude/claude_desktop_config.json")
      : platform === "win32"
        ? join(env.APPDATA ?? join(home, "AppData/Roaming"), "Claude/claude_desktop_config.json")
        : join(home, ".config/Claude/claude_desktop_config.json");
  return [
    { path: join(cwd, ".mcp.json"), client: "Claude Code / Copilot", scope: "project" },
    { path: join(home, ".claude.json"), client: "Claude Code", scope: "user" },
    { path: desktop, client: "Claude Desktop", scope: "user" },
    { path: join(cwd, ".cursor/mcp.json"), client: "Cursor", scope: "project" },
    { path: join(home, ".cursor/mcp.json"), client: "Cursor", scope: "user" },
    { path: join(cwd, ".vscode/mcp.json"), client: "VS Code", scope: "workspace" },
    { path: join(env.COPILOT_HOME ?? join(home, ".copilot"), "mcp-config.json"), client: "GitHub Copilot", scope: "user" },
  ];
}

export function transportOf(cfg) {
  const type = cfg.type === "streamable-http" ? "http" : cfg.type;
  if (type) return type;
  if (cfg.command) return "stdio";
  if (cfg.url) return "http";
  return "unknown";
}

/** Host (and port) only: never userinfo, path or query. */
export function urlHost(url) {
  try {
    return new URL(url).host || "<invalid url>";
  } catch {
    return "<invalid url>";
  }
}

/** Redacts credentials inside one command-line argument. */
export function redactArg(arg) {
  if (typeof arg !== "string") return String(arg);
  let out = arg.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/@\s]+@/i, `$1${REDACTED}@`);
  out = out.replace(/^([a-z][a-z0-9+.-]*:\/\/[^?\s]*\?).+$/i, `$1${REDACTED}`);
  const flag = out.match(/^(--?[\w-]+)=(.+)$/);
  if (flag && SECRET_NAME.test(flag[1])) out = `${flag[1]}=${REDACTED}`;
  return out;
}

export function describeServer(name, cfg, source, scope) {
  cfg = cfg && typeof cfg === "object" ? cfg : {};
  const transport = transportOf(cfg);
  const literalSecrets = [];
  let target;
  if (cfg.command) {
    const args = Array.isArray(cfg.args) ? cfg.args : [];
    const shown = args.map((a, i) => {
      const prev = i > 0 ? String(args[i - 1]) : "";
      const r = /^--?[\w-]+$/.test(prev) && SECRET_NAME.test(prev) ? REDACTED : redactArg(a);
      if (r !== a && !isReference(a)) literalSecrets.push(`args[${i}]`);
      return r;
    });
    target = [redactArg(cfg.command), ...shown].join(" ");
  } else if (cfg.url) {
    target = urlHost(cfg.url);
    const u = String(cfg.url);
    if ((/\/\/[^/]*@/.test(u) || /\?.*=/.test(u)) && !isReference(u)) literalSecrets.push("url");
  } else target = "";
  const keysOf = (o) => (o && typeof o === "object" ? Object.keys(o) : []);
  const envKeys = keysOf(cfg.env);
  const headerKeys = keysOf(cfg.headers);
  for (const k of envKeys) if (SECRET_NAME.test(k) && !isReference(cfg.env[k])) literalSecrets.push(`env.${k}`);
  for (const k of headerKeys) if (SECRET_NAME.test(k) && !isReference(cfg.headers[k])) literalSecrets.push(`headers.${k}`);
  return {
    name,
    transport,
    target,
    scope,
    source,
    envKeys,
    headerKeys,
    literalSecrets,
    ...(transport === "sse" ? { note: "sse transport is deprecated; prefer http" } : {}),
  };
}

/** Server entries only; anything else in the file (accounts, history) is ignored. */
export function extractServers(json, source, scope) {
  const out = [];
  const add = (servers, sc) => {
    if (!servers || typeof servers !== "object") return;
    for (const [name, cfg] of Object.entries(servers)) out.push(describeServer(name, cfg, source, sc));
  };
  if (!json || typeof json !== "object") return out;
  add(json.mcpServers, scope);
  add(json.servers, scope);
  if (json.projects && typeof json.projects === "object") {
    for (const [path, p] of Object.entries(json.projects)) add(p?.mcpServers, `local: ${path}`);
  }
  return out;
}

export function formatTable(rows) {
  const head = ["NAME", "TRANSPORT", "TARGET", "SCOPE", "SECRETS (keys only)"];
  const body = rows.map((r) => [
    r.name,
    r.transport,
    r.target.length > 100 ? `${r.target.slice(0, 97)}...` : r.target,
    r.scope,
    [r.envKeys.length ? `env: ${r.envKeys.join(", ")}` : "", r.headerKeys.length ? `headers: ${r.headerKeys.join(", ")}` : ""].filter(Boolean).join("; ") || "-",
  ]);
  const widths = head.map((h, i) => Math.max(h.length, ...body.map((b) => b[i].length)));
  const line = (cells) => cells.map((c, i) => (i === cells.length - 1 ? c : c.padEnd(widths[i]))).join("  ");
  return [line(head), ...body.map(line)].join("\n");
}

function findings(rows) {
  const out = [];
  for (const r of rows) {
    if (r.literalSecrets.length) out.push(`- ${r.name} (${r.source}): literal secret in ${r.literalSecrets.join(", ")}. Move it to a secret store or an env-var reference and rotate it.`);
    if (r.note) out.push(`- ${r.name} (${r.source}): ${r.note}.`);
  }
  return out;
}

/** CLI entry point with injected I/O so it can be tested without touching the real disk. */
export function run(argv, deps) {
  const flags = argv.filter((a) => a.startsWith("-"));
  const paths = argv.filter((a) => !a.startsWith("-"));
  if (flags.includes("--help") || flags.includes("-h")) {
    deps.stdout(USAGE);
    return 0;
  }
  const unknown = flags.filter((f) => f !== "--json");
  if (unknown.length) {
    deps.stderr(`inventory: unknown option ${unknown[0]}\n\n${USAGE}`);
    return 2;
  }
  const explicit = paths.length > 0;
  const targets = explicit ? paths.map((path) => ({ path, scope: "file" })) : defaultPaths(deps);
  const rows = [];
  const scanned = [];
  let failed = false;
  for (const t of targets) {
    let text;
    try {
      text = deps.readFile(t.path);
    } catch (err) {
      if (err.code === "ENOENT" && !explicit) continue;
      deps.stderr(`inventory: ${t.path}: ${err.code === "ENOENT" ? "not found" : "cannot read"}\n`);
      failed = true;
      continue;
    }
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      // Never echo the parser message: it can quote file contents (secrets).
      deps.stderr(`inventory: ${t.path}: invalid JSON\n`);
      failed = true;
      continue;
    }
    scanned.push(t.path);
    rows.push(...extractServers(json, t.path, t.scope));
  }
  if (flags.includes("--json")) {
    deps.stdout(`${JSON.stringify({ scanned, servers: rows, findings: findings(rows) }, null, 2)}\n`);
  } else if (!scanned.length && !failed) {
    deps.stdout("No MCP config files found. Pass paths explicitly, or interview the team.\n");
  } else if (scanned.length) {
    const f = findings(rows);
    deps.stdout(`Scanned: ${scanned.join(", ")}\n\n${rows.length ? formatTable(rows) : "(no servers defined)"}\n${f.length ? `\nFindings:\n${f.join("\n")}\n` : ""}`);
  }
  return failed ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = run(process.argv.slice(2), {
    readFile: (p) => readFileSync(p, "utf8"),
    cwd: process.cwd(),
    home: homedir(),
    platform: osPlatform(),
    env: process.env,
    stdout: (s) => process.stdout.write(s),
    stderr: (s) => process.stderr.write(s),
  });
}
