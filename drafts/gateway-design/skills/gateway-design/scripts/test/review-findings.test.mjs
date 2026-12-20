// Regression tests for the PR #3 review findings. All secrets here are fake.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defaultPaths, describeServer, run } from "../inventory.mjs";

// Looks like an ordinary word on purpose: only the context around it marks it secret.
const WORD = "canarywordfake";
const MIXED = "CANARY-not-a-real-secret-7f3a";
// Prefixed canaries are concatenated so secret scanners don't trip on this file.
const PREFIXED = [
  "gh" + "p_canaryfake0000000000000000000000000000",
  "github_" + "pat_canaryfake00000000000000",
  "sk" + "-canaryfake000000000000",
  "xox" + "b-000000-canaryfake",
  "AK" + "IACANARYFAKE000000",
  "ey" + "JjYW5hcnk.eyJmYWtlIjoxfQ.canaryfake",
];

const io = (files, extra = {}) => {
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
      ...extra,
    },
  };
};

/** Runs one server through the CLI in both formats and asserts the canary never appears. */
function assertHidden(cfg, canary, { flagged = true } = {}) {
  const text = JSON.stringify({ mcpServers: { s: cfg } });
  for (const format of [[], ["--json"]]) {
    const { out, deps } = io({ "/repo/c.json": text });
    assert.equal(run(["/repo/c.json", ...format], deps), 0);
    const all = out.stdout + out.stderr;
    assert.ok(!all.toLowerCase().includes(canary.toLowerCase()), `leaked: ${JSON.stringify(cfg)}\n${all}`);
  }
  const s = describeServer("s", cfg, "c", "file");
  // The table truncates long targets, so also check the untruncated value.
  assert.ok(!JSON.stringify(s).includes(canary), `leaked: ${JSON.stringify(s)}`);
  if (flagged) assert.ok(s.literalSecrets.length, `not flagged: ${JSON.stringify(cfg)}`);
}

const args = (...a) => ({ command: "srv", args: a });

test("finding 1: secrets passed in args or command are redacted and flagged", () => {
  const forms = [
    args("--header", `Authorization: Bearer ${WORD}`),
    args("--header", `Authorization:Bearer ${WORD}`),
    args(`--header=Authorization: Bearer ${WORD}`),
    args("-H", `X-Custom: ${WORD}`),
    args("--header", WORD),
    args("-H", `X-Trace:${WORD}`),
    args(`--header=X-Trace:${WORD}`),
    args("--user", `admin:${WORD}`),
    args("--token", `\${T:-${WORD}}`),
    { url: "https://x.example", headers: { Authorization: `Bearer \${T:-${WORD}}` } },
    args(`Authorization: Bearer ${WORD}`),
    args("run", "-i", "-e", `GITHUB_PERSONAL_ACCESS_TOKEN=${WORD}`, "mcp/github"),
    args(`--env=GITHUB_TOKEN=${WORD}`),
    args(`-eTOKEN=${WORD}`),
    args(`-p${WORD}9`),
    args("-p", WORD),
    args("--key", WORD),
    args("--pat", WORD),
    args("--apiKey", WORD),
    args(`--pat=${WORD}`),
    args(`Server=db;User Id=sa;Password=${WORD};`),
    args(`Password="${WORD};${WORD}";Server=db`),
    args(`AccountName=x;AccountKey=${WORD}`),
    args(`host=db password=${WORD}`),
    args(`password='a ${WORD}'`),
    { command: "sh", args: ["-c", `TOKEN=${WORD} srv`] },
    { command: "sh", args: ["-c", `srv --token ${WORD}`] },
    { command: "sh", args: ["-c", `TOKEN="correct ${WORD} horse" srv`] },
    { command: "sh", args: ["-c", `echo ${WORD} | srv login`] },
    { command: "sh", args: ["-c", `srv --header Authorization: Bearer ${WORD}`] },
    { command: `srv --token ${WORD}` },
    { command: `TOKEN=${WORD} srv` },
    { command: "srv", args: [MIXED] },
    { command: "srv", args: [{ token: WORD }] },
  ];
  for (const cfg of forms) assertHidden(cfg, JSON.stringify(cfg).includes(WORD) ? WORD : MIXED);
  for (const t of PREFIXED) {
    assertHidden(args(t), t);
    assertHidden(args("--anything", t), t);
    assertHidden({ command: `srv ${t}` }, t);
  }
});

test("finding 1: ordinary arguments are still shown and not flagged", () => {
  for (const a of [
    ["-y", "@modelcontextprotocol/server-filesystem", "/Users/jane/Documents"],
    ["run", "-i", "--rm", "-e", "GITHUB_PERSONAL_ACCESS_TOKEN", "ghcr.io/github/github-mcp-server:v1.2"],
    ["-y", "mcp-remote@latest", "https://mcp.example.com/v1/sse", "--header", "Authorization:${AUTH_HEADER}"],
    ["--port", "3000", "--transport=stdio", "-p", "5432:5432"],
  ]) {
    const s = describeServer("s", { command: "npx", args: a }, "c", "file");
    assert.equal(s.target, ["npx", ...a].join(" "));
    assert.deepEqual(s.literalSecrets, []);
  }
});

test("finding 2: URL credentials are redacted wherever they appear", () => {
  for (const url of [
    `postgresql://a:p@${WORD}@db/prod`,
    `postgresql://a:p/${WORD}@db/prod`,
    `postgresql://a:p?${WORD}@db/prod`,
    `postgresql://a:p#${WORD}@db/prod`,
    `postgresql://a:12/${WORD}@db/prod`,
    `postgresql://${WORD}@db/prod`,
    `mongodb://a:${WORD}@h1:27017,h2:27017/db`,
    `https://a:${WORD}`,
    `jdbc:postgresql://db/prod?user=a&password=${WORD}`,
    `https://x.example/cb?to=a@${WORD}`,
  ]) {
    assertHidden(args(url), WORD);
    assertHidden(args(`--db=${url}`), WORD);
    assertHidden(args("--db", url), WORD);
    assertHidden(args(`DB=${url}`), WORD);
    assertHidden(args(`db is ${url}`), WORD);
    assertHidden({ command: `srv ${url}` }, WORD);
    assertHidden({ url }, WORD);
    assertHidden({ command: "srv", env: { SOMETHING: url } }, WORD);
  }
});

test("finding 3: a reference is only a reference if nothing secret remains", () => {
  for (const cfg of [
    { command: "srv", env: { API_TOKEN: `\${API_TOKEN:-${WORD}}` } },
    { command: "srv", env: { OTHER: `\${API_TOKEN:-${WORD}}` } },
    { command: "srv", env: { API_TOKEN: `${WORD}\${SUFFIX}` } },
    { command: "srv", args: [`\${API_TOKEN:-${WORD}}`] },
    { command: "srv", args: ["--token", `\${T:-${WORD}}`] },
    { command: "srv", args: [`--token=\${T:-\${U:-${WORD}}}`] },
    { url: `https://a:${WORD}@db.example/mcp?x=\${Y}` },
    { url: `https://x.example/mcp?key=\${K:-${WORD}}` },
    { url: "https://x.example/mcp", headers: { Authorization: `Bearer \${T:-${WORD}}` } },
    { command: "srv", env: { DATABASE_URL: `postgres://u:${WORD}@db/x` } },
    { command: "srv", env: { DATABASE_URL: `Server=db;Password=${WORD}` } },
    { command: "srv", env: { GITHUB_PAT: WORD } },
    { command: "srv", env: { SLACK_KEY: WORD } },
    { command: "srv", env: { SLACK_APP: PREFIXED[3] } },
    { url: "https://x.example/mcp", headers: { "X-Trace": PREFIXED[0] } },
    { url: `https://hooks.example.com/services/T000/B000/${MIXED}/mcp` },
    { url: `https://x.example/mcp/${PREFIXED[0]}` },
  ]) {
    const text = JSON.stringify(cfg);
    assertHidden(cfg, [WORD, MIXED, ...PREFIXED].find((c) => text.includes(c)));
  }
});

test("finding 3: pure references and plain settings are not flagged", () => {
  const s = describeServer(
    "s",
    {
      url: "${MCP_URL}",
      headers: { Authorization: "Bearer ${JIRA_TOKEN}", Accept: "application/json" },
    },
    "c",
    "file",
  );
  assert.deepEqual(s.literalSecrets, []);
  const e = describeServer(
    "e",
    {
      command: "srv",
      env: {
        API_TOKEN: "${input:api-token}",
        DB_HOST: "${DB_HOST:-localhost}",
        SERVICE_URL: "https://api.example.com",
        DEBUG: "true",
        SLACK_TEAM_ID: "T000EXAMPLE",
        PATH: "/usr/local/bin:/usr/bin",
      },
    },
    "c",
    "file",
  );
  assert.deepEqual(e.literalSecrets, []);
});

const SCRIPT = fileURLToPath(new URL("../inventory.mjs", import.meta.url));

test("finding 4: run by full path from the project, including through a symlink", () => {
  const dir = mkdtempSync(join(tmpdir(), "inv-"));
  try {
    const project = join(dir, "project");
    const home = join(dir, "home");
    mkdirSync(project);
    mkdirSync(home);
    writeFileSync(join(project, ".mcp.json"), JSON.stringify({ mcpServers: { fromproject: { command: "x" } } }));
    const link = join(dir, "linked-scripts");
    symlinkSync(fileURLToPath(new URL("..", import.meta.url)), link, "dir");
    for (const script of [SCRIPT, join(link, "inventory.mjs")]) {
      const r = spawnSync(process.execPath, [script], {
        cwd: project,
        encoding: "utf8",
        env: { HOME: home, USERPROFILE: home, APPDATA: home, COPILOT_HOME: home, XDG_CONFIG_HOME: home },
      });
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /fromproject/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const skill = readFileSync(new URL("../../SKILL.md", import.meta.url), "utf8");
  assert.match(skill, /node "<this skill's directory>\/scripts\/inventory\.mjs"/);
});

test("finding 5: JSONC comments, trailing commas and a BOM are accepted", () => {
  const text = `\uFEFF{
    // team servers
    "servers": {
      /* block */
      "a": { "type": "http", "url": "https://a.example/mcp", }, // trailing
      "b": { "command": "x", "args": ["a\\"//b", "/* not a comment */", ",}",], },
    },
  }`;
  const { out, deps } = io({ "/repo/.vscode/mcp.json": text });
  assert.equal(run(["--json"], deps), 0, out.stderr);
  const { servers } = JSON.parse(out.stdout);
  assert.deepEqual(servers.map((s) => s.name), ["a", "b"]);
  assert.equal(servers[0].target, "a.example");
  assert.equal(servers[1].target.split(" ").length >= 3, true);

  const bad = io({ "/repo/bad.json": `{ // c\n "k": "${WORD}" ` });
  assert.equal(run(["/repo/bad.json"], bad.deps), 1);
  assert.match(bad.out.stderr, /invalid JSON/);
  assert.ok(!bad.out.stderr.includes(WORD));
});

test("finding 6: the VS Code user profile mcp.json is scanned on every platform", () => {
  const user = (platform, env = {}) =>
    defaultPaths({ cwd: "/repo", home: "/h", platform, env })
      .filter((p) => p.client === "VS Code" && p.scope === "user")
      .map((p) => p.path);
  assert.deepEqual(user("darwin"), ["/h/Library/Application Support/Code/User/mcp.json"]);
  assert.deepEqual(user("linux"), ["/h/.config/Code/User/mcp.json"]);
  assert.deepEqual(user("linux", { XDG_CONFIG_HOME: "/x" }), ["/x/Code/User/mcp.json"]);
  assert.deepEqual(user("win32", { APPDATA: "/ad" }), ["/ad/Code/User/mcp.json"]);
  const docs = readFileSync(new URL("../../references/inventory.md", import.meta.url), "utf8");
  assert.match(docs, /Code\/User\/mcp\.json/);
});

test("finding 7: the same file is listed once when cwd is the home directory", () => {
  const { out, deps } = io({ "/h/.cursor/mcp.json": JSON.stringify({ mcpServers: { a: { command: "x" } } }) }, { cwd: "/h" });
  assert.equal(run(["--json"], deps), 0);
  const { servers, scanned } = JSON.parse(out.stdout);
  assert.equal(scanned.length, 1);
  assert.deepEqual(servers.map((s) => s.scope), ["user"]);
});

test("finding 8: --no-* and flag arguments are not treated as secret values", () => {
  for (const a of [["--no-auth", "serve"], ["--token", "--port", "3000"], ["--no-session-cookie", "stdio"]]) {
    const s = describeServer("s", { command: "srv", args: a }, "c", "file");
    assert.equal(s.target, ["srv", ...a].join(" "));
    assert.deepEqual(s.literalSecrets, []);
  }
});

test("finding 9: a non-string type is unknown and other servers still list", () => {
  const { out, deps } = io({
    "/repo/c.json": JSON.stringify({ mcpServers: { bad: { type: 5, command: "x" }, ok: { command: "y" } } }),
  });
  assert.equal(run(["/repo/c.json"], deps), 0);
  assert.match(out.stdout, /bad\s+unknown/);
  assert.match(out.stdout, /ok\s+stdio/);
});

// Ends in digits like a typical password, so it looks like an ordinary name to the redactor.
const PW = "Canary2024";

test("shell commands starting with a connection-string key don't print their secrets", () => {
  for (const line of [
    `host=db psql --password ${PW};`,
    `PORT=1 srv --token ${PW} && x`,
    `host=db psql ${PW};`,
    `server=x srv login ${PW} & wait`,
  ]) {
    assertHidden({ command: "sh", args: ["-c", line] }, PW);
    assertHidden({ command: line }, PW);
  }
});

test("credentials without a URL scheme are redacted and flagged", () => {
  for (const dsn of [`sa:${PW}@tcp(db:3306)/app`, `scott/${PW}@orcl`, `host:${PW}`]) {
    assertHidden(args(dsn), PW);
    assertHidden(args(`--db=${dsn}`), PW);
    assertHidden(args("--db", dsn), PW);
  }
});

test("--user and -p values are treated alike in the space and = forms", () => {
  for (const v of [`admin:${PW}`, `admin:${PW}/x`, PW]) {
    for (const flag of ["--user", "-u", "-p"]) {
      assertHidden(args(flag, v), PW);
      assertHidden(args(`${flag}=${v}`), PW);
      assertHidden({ command: `srv ${flag}=${v}` }, PW);
    }
  }
});

test("packages, images, ports and paths stay visible next to the credential rules", () => {
  for (const a of [
    ["-y", "@scope/pkg@1.2.3", "@scope/pkg@latest", "mcp-remote@latest", "npm:@scope/pkg@1.2.3"],
    ["ghcr.io/github/github-mcp-server:v1.2", "node:22-alpine", "python:3.12-slim", "localhost:3000"],
    ["registry.example:5000/team/server:v2", "node_modules/@scope/pkg/index.js", "server:start"],
    ["-p", "@scope/pkg", "--user=1000:1000", "-p", "5432:5432", "-p=8080:80/tcp", "-p", "127.0.0.1:3000:3000"],
    ["--user", "./data/users", "--user=/var/lib/app"],
  ]) {
    const s = describeServer("s", { command: "npx", args: a }, "c", "file");
    assert.equal(s.target, ["npx", ...a].join(" "));
    assert.deepEqual(s.literalSecrets, []);
  }
});

test("a header name and its value passed as separate args don't print the value", () => {
  for (const cfg of [
    args("--header", "Authorization", PW),
    args("-H", "X-Api-Key", WORD),
    args("--headers", "X-Trace", WORD),
    args("--header=Authorization", WORD),
    args("--header", "Authorization", "Bearer", WORD),
    { command: "srv --header Authorization " + WORD },
  ]) {
    assertHidden(cfg, JSON.stringify(cfg).includes(PW) ? PW : WORD);
  }
});

test("a header name ending in a colon still hides the value that follows", () => {
  for (const cfg of [
    args("--header", "X-Api-Key:", WORD),
    args("-H", "Authorization:", WORD),
    args("--header", "Authorization:", "Bearer", WORD),
    args(`--header=X-Api-Key: ${WORD}`),
    args(`--header=X-Api-Key: two ${WORD}`),
    args("--header=Authorization:", WORD),
    { command: `srv --header=X-Api-Key: two ${WORD}` },
  ]) {
    assertHidden(cfg, WORD);
  }
});

test("every word of a secret attached to its name is hidden", () => {
  for (const a of [`--password=correct ${WORD} horse`, `PASSWORD=correct ${WORD}`, `--api-key=abc ${WORD}`]) {
    assertHidden(args(a), WORD);
    assertHidden({ command: "srv", env: { OPTS: a } }, WORD);
  }
  const s = describeServer("s", { command: "TOKEN=${TOKEN} srv" }, "c", "file");
  assert.deepEqual(s.literalSecrets, []);
});

test("passphrases, access keys and master keys are secrets", () => {
  for (const name of ["passphrase", "accesskey", "access-key", "masterkey", "master_key"]) {
    assertHidden(args(`--${name}`, WORD), WORD);
    assertHidden(args(`--${name}=${WORD}`), WORD);
    assertHidden({ command: "srv", env: { [name.toUpperCase()]: WORD } }, WORD);
  }
});

test("short numeric values under a secret name are hidden", () => {
  for (const a of ["DB_PASSWORD=48213", "password=48213"]) {
    assertHidden(args(a), "48213");
    assertHidden({ command: `srv ${a}` }, "48213");
  }
});

test("git refs, image digests and app bundles are not mistaken for secrets", () => {
  const digest = `ghcr.io/org/server@sha256:${"a1".repeat(32)}`;
  for (const a of [
    ["git+https://github.com/org/repo@v1.0.0", "git+ssh://github.com/org/repo@main"],
    [digest, "/Applications/Foo.app/Contents/MacOS/foo", "DEBUG=true", "PORT=3000"],
  ]) {
    const s = describeServer("s", { command: "srv", args: a }, "c", "file");
    assert.equal(s.target, ["srv", ...a].join(" "));
    assert.deepEqual(s.literalSecrets, []);
  }
  assertHidden(args(`git+https://user:${WORD}@github.com/org/repo@v1.0.0`), WORD);
  assertHidden(args(`git+https://user:12/${WORD}@main`), WORD);
});

test("the password after redis-cli -a or --pass is hidden", () => {
  for (const cfg of [
    { command: "redis-cli", args: ["-a", WORD] },
    { command: "/usr/local/bin/redis-cli", args: ["-h", "cache", "-a", WORD] },
    { command: "redis-cli", args: ["--pass", WORD] },
    { command: "redis-cli", args: [`--pass=${WORD}`] },
    { command: "redis-cli", args: ["-a", `-${WORD}`] },
    { command: "redis-cli -h cache", args: ["-a", WORD] },
    { command: `redis-cli -a ${WORD}` },
    { command: "docker", args: ["run", "-i", "--rm", "redis", "redis-cli", "-a", WORD] },
    { command: "docker", args: ["run", "--entrypoint=redis-cli", "redis", "-a", WORD] },
    { command: "sh", args: ["-c", `redis-cli -a ${WORD} ping`] },
    { command: "sh", args: ["-c", `cd /tmp && /usr/bin/redis-cli --pass ${WORD}`] },
    { command: "srv", env: { CMD: `redis-cli -a ${WORD}` } },
  ]) {
    assertHidden(cfg, WORD);
  }
  for (const cfg of [
    { command: "redis-cli", args: ["-a", "${REDIS_PW}"] },
    { command: "srv", args: ["-a", "stdio"] },
  ]) {
    const s = describeServer("s", cfg, "c", "file");
    assert.equal(s.target, [cfg.command, ...cfg.args].join(" "));
    assert.deepEqual(s.literalSecrets, []);
  }
});

test("a header name padded with spaces still hides the value that follows", () => {
  for (const cfg of [
    args("--header", "X-Api-Key: ", WORD),
    args("-H", "X-Api-Key :", WORD),
    args("--header=X-Api-Key: ", WORD),
  ]) {
    assertHidden(cfg, WORD);
  }
});

test("a secret assigned behind a wrapper flag or leading space is hidden whole", () => {
  for (const a of [
    `--env=PASSWORD=correct ${WORD}`,
    `-e=PASSWORD=correct ${WORD}`,
    `--set=db.password=correct ${WORD}`,
    ` --password=correct ${WORD}`,
    `--password=a=b ${WORD}`,
  ]) {
    assertHidden(args(a), WORD);
  }
});
