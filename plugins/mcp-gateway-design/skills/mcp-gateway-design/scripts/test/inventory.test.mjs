import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultPaths, describeServer, extractServers, formatTable, redactArg, run, transportOf, urlHost } from "../inventory.mjs";

const CANARY = "CANARY-not-a-real-secret-7f3a";

const fixture = {
  mcpServers: {
    github: { type: "http", url: "https://api.example.com/mcp/?api_key=" + CANARY, headers: { Authorization: `Bearer ${CANARY}` } },
    db: { command: "npx", args: ["-y", "pg-mcp", `postgresql://admin:${CANARY}@db.internal:5432/prod`, `--token=${CANARY}`, "--password", CANARY] },
    slack: { command: "slack-mcp", env: { SLACK_BOT_TOKEN: CANARY, SLACK_TEAM: "${SLACK_TEAM}" } },
  },
};

test("transport: command is stdio, url defaults to http, streamable-http maps to http, sse is kept", () => {
  assert.equal(transportOf({ command: "npx" }), "stdio");
  assert.equal(transportOf({ url: "https://x.example" }), "http");
  assert.equal(transportOf({ type: "streamable-http", url: "https://x.example" }), "http");
  assert.equal(transportOf({ type: "sse", url: "https://x.example" }), "sse");
  assert.equal(transportOf({}), "unknown");
});

test("urlHost keeps only the host, never userinfo, path or query", () => {
  assert.equal(urlHost(`https://user:${CANARY}@mcp.example.com:8443/a?key=${CANARY}`), "mcp.example.com:8443");
  assert.equal(urlHost("not a url"), "<invalid url>");
});

test("redactArg hides URI credentials and secret-looking flag values", () => {
  assert.equal(redactArg(`postgresql://admin:${CANARY}@db.internal:5432/prod`), "postgresql://<redacted>@db.internal:5432/prod");
  assert.equal(redactArg(`--api-key=${CANARY}`), "--api-key=<redacted>");
  assert.equal(redactArg("https://x.example/p?token=abc"), "https://x.example/p?<redacted>");
  assert.equal(redactArg("-y"), "-y");
  assert.equal(redactArg("@modelcontextprotocol/server-filesystem"), "@modelcontextprotocol/server-filesystem");
});

test("describeServer lists env and header keys only and flags literal secrets", () => {
  const s = describeServer("slack", fixture.mcpServers.slack, "x/.mcp.json", "project");
  assert.deepEqual(s.envKeys, ["SLACK_BOT_TOKEN", "SLACK_TEAM"]);
  assert.deepEqual(s.literalSecrets, ["env.SLACK_BOT_TOKEN"]);
  const g = describeServer("github", fixture.mcpServers.github, "x", "project");
  assert.deepEqual(g.headerKeys, ["Authorization"]);
  assert.equal(g.target, "api.example.com");
  assert.ok(g.literalSecrets.includes("headers.Authorization"));
});

test("a value after a secret flag is redacted", () => {
  const s = describeServer("db", fixture.mcpServers.db, "x", "project");
  assert.match(s.target, /^npx -y pg-mcp postgresql:\/\/<redacted>@db\.internal:5432\/prod --token=<redacted> --password <redacted>$/);
  assert.ok(s.literalSecrets.length >= 1);
});

test("extractServers reads mcpServers, VS Code servers and ~/.claude.json project scopes", () => {
  assert.equal(extractServers(fixture, "a/.mcp.json", "project").length, 3);
  assert.equal(extractServers({ servers: { x: { type: "stdio", command: "x" } }, inputs: [] }, ".vscode/mcp.json", "workspace")[0].name, "x");
  const claudeJson = {
    oauthAccount: { emailAddress: "person@example.com" },
    mcpServers: { u: { type: "http", url: "https://u.example" } },
    projects: { "/repo": { mcpServers: { l: { command: "l" } }, history: ["secret prompt"] } },
  };
  const out = extractServers(claudeJson, "~/.claude.json", "user");
  assert.deepEqual(out.map((s) => [s.name, s.scope]), [["u", "user"], ["l", "local: /repo"]]);
  assert.doesNotMatch(JSON.stringify(out), /person@example\.com|secret prompt/);
});

test("defaultPaths is a pure function of cwd, home, platform and env", () => {
  const mac = defaultPaths({ cwd: "/repo", home: "/h", platform: "darwin", env: {} }).map((p) => p.path);
  assert.ok(mac.includes("/repo/.mcp.json"));
  assert.ok(mac.includes("/h/.claude.json"));
  assert.ok(mac.includes("/h/Library/Application Support/Claude/claude_desktop_config.json"));
  assert.ok(mac.includes("/repo/.cursor/mcp.json"));
  assert.ok(mac.includes("/repo/.vscode/mcp.json"));
  const win = defaultPaths({ cwd: "C:/r", home: "C:/h", platform: "win32", env: { APPDATA: "C:/h/AppData/Roaming" } }).map((p) => p.path);
  assert.ok(win.some((p) => p.includes("AppData/Roaming") && p.endsWith("claude_desktop_config.json")));
});

const io = (files) => {
  const out = { stdout: "", stderr: "" };
  return {
    out,
    deps: {
      readFile: (p) => {
        if (!(p in files)) throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
        return files[p];
      },
      cwd: "/repo",
      home: "/h",
      platform: "linux",
      env: {},
      stdout: (s) => (out.stdout += s),
      stderr: (s) => (out.stderr += s),
    },
  };
};

test("a secret value never appears in table or JSON output", () => {
  for (const flag of [[], ["--json"]]) {
    const { out, deps } = io({ "/repo/.mcp.json": JSON.stringify(fixture) });
    assert.equal(run(["/repo/.mcp.json", ...flag], deps), 0);
    assert.ok(out.stdout.length > 0);
    assert.ok(!out.stdout.includes(CANARY) && !out.stderr.includes(CANARY), `leaked with ${flag}`);
  }
});

test("invalid JSON reports the path only, never file contents", () => {
  const { out, deps } = io({ "/repo/bad.json": `{"mcpServers": {"x": {"env": {"K": "${CANARY}"}} ` });
  assert.equal(run(["/repo/bad.json"], deps), 1);
  assert.match(out.stderr, /bad\.json: invalid JSON/);
  assert.ok(!out.stderr.includes(CANARY));
});

test("exit codes: 2 for usage errors, 1 for a missing explicit file, 0 with no defaults found", () => {
  assert.equal(run(["--nope"], io({}).deps), 2);
  const missing = io({});
  assert.equal(run(["/repo/missing.json"], missing.deps), 1);
  assert.match(missing.out.stderr, /not found/);
  const none = io({});
  assert.equal(run([], none.deps), 0);
  assert.match(none.out.stdout, /No MCP config files found/);
});

test("--help prints usage and exits 0", () => {
  const { out, deps } = io({});
  assert.equal(run(["--help"], deps), 0);
  assert.match(out.stdout, /Usage: node inventory\.mjs/);
});

test("formatTable shows name, transport, target, scope and secret keys", () => {
  const rows = extractServers(fixture, ".mcp.json", "project");
  const t = formatTable(rows);
  assert.match(t, /NAME\s+TRANSPORT\s+TARGET/);
  assert.match(t, /slack\s+stdio/);
  assert.match(t, /env: SLACK_BOT_TOKEN, SLACK_TEAM/);
});
