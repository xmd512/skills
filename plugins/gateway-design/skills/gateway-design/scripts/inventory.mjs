#!/usr/bin/env node
// Read-only inventory of MCP servers from client config files.
// Prints server names, transports and targets; env and header VALUES are never
// printed (keys only), and anything in a command or URL that isn't recognisably
// harmless is redacted (see redact.mjs). Zero dependencies, Node 22+.
//
// Usage: node inventory.mjs [paths...] [--json]
// Exit codes: 0 ok, 1 error (unreadable or invalid file), 2 usage.
import { readFileSync, realpathSync } from "node:fs";
import { homedir, platform as osPlatform } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { hasLiteral, isSecretName, redactArgs, redactValue } from "./redact.mjs";

const USAGE = `Usage: node inventory.mjs [paths...] [--json]

Lists MCP servers found in client config files. With no paths, checks the
known locations for Claude Code, Claude Desktop, Cursor, VS Code and GitHub
Copilot relative to the current directory and your home directory.
Values of env vars and headers are never printed (keys only); anything in a
command or URL that isn't recognisably harmless is redacted.

Options:
  --json    print JSON instead of a table
  --help    show this help
`;

/** Known config locations, as a pure function of the environment. */
export function defaultPaths({ cwd, home, platform, env }) {
  const desktop =
    platform === "darwin"
      ? join(home, "Library/Application Support/Claude/claude_desktop_config.json")
      : platform === "win32"
        ? join(env.APPDATA ?? join(home, "AppData/Roaming"), "Claude/claude_desktop_config.json")
        : join(home, ".config/Claude/claude_desktop_config.json");
  const codeUser =
    platform === "darwin"
      ? join(home, "Library/Application Support/Code/User/mcp.json")
      : platform === "win32"
        ? join(env.APPDATA ?? join(home, "AppData/Roaming"), "Code/User/mcp.json")
        : join(env.XDG_CONFIG_HOME ?? join(home, ".config"), "Code/User/mcp.json");
  return [
    { path: join(cwd, ".mcp.json"), client: "Claude Code / Copilot", scope: "project" },
    { path: join(home, ".claude.json"), client: "Claude Code", scope: "user" },
    { path: desktop, client: "Claude Desktop", scope: "user" },
    { path: join(cwd, ".cursor/mcp.json"), client: "Cursor", scope: "project" },
    { path: join(home, ".cursor/mcp.json"), client: "Cursor", scope: "user" },
    { path: join(cwd, ".vscode/mcp.json"), client: "VS Code", scope: "workspace" },
    { path: codeUser, client: "VS Code", scope: "user" },
    { path: join(env.COPILOT_HOME ?? join(home, ".copilot"), "mcp-config.json"), client: "GitHub Copilot", scope: "user" },
  ];
}

export function transportOf(cfg) {
  // A type that isn't a string can't be trusted to name a transport.
  if (cfg.type && typeof cfg.type !== "string") return "unknown";
  const type = cfg.type === "streamable-http" ? "http" : cfg.type;
  if (type) return type;
  if (cfg.command) return "stdio";
  if (cfg.url) return "http";
  return "unknown";
}

/** Host (and port) only: never userinfo, path or query. */
export function urlHost(url) {
  const { text } = redactValue(url);
  if (/^\$\{[^{}]*\}$/.test(text)) return text;
  const host = text.match(/^[a-z][a-z0-9+.:-]*:\/\/(?:[^@/?#]*@)?([^/?#]*)/i)?.[1];
  return host && !host.includes("<redacted>") ? host : "<invalid url>";
}

/** Redacts anything in one command-line argument that isn't recognisably harmless. */
export function redactArg(arg) {
  return redactArgs([arg])[0].text;
}

/** Whether an env or header entry holds (or may hold) a literal secret. */
function isLiteralSecret(key, value) {
  if (isSecretName(key)) return !/^(true|false)?$/i.test(value) && hasLiteral(value);
  // Opaque identifiers (team, project, region) are expected here.
  if (/(_|-)(id|name|region)$/i.test(key) && /^[\w-]{1,32}$/.test(value) && !/^[a-z]+_|^AKIA/i.test(value)) return false;
  return redactValue(value).secret;
}

export function describeServer(name, cfg, source, scope) {
  cfg = cfg && typeof cfg === "object" ? cfg : {};
  const transport = transportOf(cfg);
  const literalSecrets = [];
  let target = "";
  if (cfg.command) {
    const command = redactValue(cfg.command);
    if (command.secret) literalSecrets.push("command");
    const args = redactArgs(Array.isArray(cfg.args) ? cfg.args : [], cfg.command);
    args.forEach((a, i) => a.secret && literalSecrets.push(`args[${i}]`));
    target = [command.text, ...args.map((a) => a.text)].join(" ");
  }
  if (cfg.url) {
    if (redactValue(cfg.url).secret) literalSecrets.push("url");
    if (!cfg.command) target = urlHost(cfg.url);
  }
  const keysOf = (o) => (o && typeof o === "object" ? Object.keys(o) : []);
  const envKeys = keysOf(cfg.env);
  const headerKeys = keysOf(cfg.headers);
  for (const k of envKeys) if (isLiteralSecret(k, String(cfg.env[k]))) literalSecrets.push(`env.${k}`);
  for (const k of headerKeys) if (isLiteralSecret(k, String(cfg.headers[k]))) literalSecrets.push(`headers.${k}`);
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
    if (r.literalSecrets.length) out.push(`- ${r.name} (${r.source}): possible literal secret in ${r.literalSecrets.join(", ")}. If it is one, move it to a secret store or an env-var reference and rotate it.`);
    if (r.note) out.push(`- ${r.name} (${r.source}): ${r.note}.`);
  }
  return out;
}

/** VS Code reads JSONC: drop a BOM, comments and trailing commas, leaving strings alone. */
export function parseJsonc(text) {
  const clean = text
    .replace(/^\uFEFF/, "")
    .replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, string) => string ?? " ")
    .replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, (_, string) => string ?? "");
  return JSON.parse(clean);
}

/** One entry per file; if two locations are the same file, the user-level one wins. */
function uniqueTargets(targets, cwd) {
  const byPath = new Map();
  for (const t of targets) {
    const key = resolve(cwd, t.path);
    if (!byPath.has(key) || t.scope === "user") byPath.set(key, t);
  }
  return [...byPath.values()];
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
  const targets = uniqueTargets(explicit ? paths.map((path) => ({ path, scope: "file" })) : defaultPaths(deps), deps.cwd);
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
      json = parseJsonc(text);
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

// Compare real paths so the CLI also runs when invoked through a symlink (e.g. a plugin cache).
const invokedDirectly = () => {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
};

if (process.argv[1] && invokedDirectly()) {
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
