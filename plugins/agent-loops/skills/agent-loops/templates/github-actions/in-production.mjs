// Moves Project cards from "Done" to "In Production" when Vercel reports a
// successful Production deployment. Pure logic here; GitHub calls are injected
// (see makeGitHub) so the behaviour is unit-tested without the network.

/**
 * @typedef {{ id: number; sha: string; environment: string }} Deployment
 * @typedef {{ itemId: string; number: number; status: string | null }} ProjectItem
 */

/**
 * The parts of a `deployment_status` webhook payload read here.
 * @typedef {object} DeploymentStatusEvent
 * @property {Deployment} deployment
 * @property {{ state: string; environment?: string }} deployment_status
 */

/**
 * Vercel names environments "Production" or "Production – <project>".
 * @param {unknown} env
 */
export function isProductionEnvironment(env) {
  return env === "Production" || (typeof env === "string" && env.startsWith("Production – "));
}

/** @param {Partial<DeploymentStatusEvent> | null | undefined} event a `deployment_status` webhook payload */
export function isProductionSuccess(event) {
  const env = event?.deployment_status?.environment ?? event?.deployment?.environment;
  return event?.deployment_status?.state === "success" && isProductionEnvironment(env);
}

/** @param {ProjectItem[]} items */
export function movesFor(items, doneStatus = "Done") {
  return items.filter((i) => i.status === doneStatus).map(({ itemId, number }) => ({ itemId, number }));
}

/**
 * @typedef {{
 *   doneStatus?: string;
 *   previousProductionSha(current: Deployment): Promise<string | null>;
 *   commitsBetween(base: string, head: string): Promise<string[]>;
 *   pullRequestsForCommit(sha: string): Promise<number[]>;
 *   closingIssues(pr: number): Promise<number[]>;
 *   projectItems(numbers: number[]): Promise<ProjectItem[]>;
 *   setInProduction(itemId: string): Promise<void>;
 * }} GitHub
 */

/** @param {DeploymentStatusEvent} event @param {GitHub} gh */
export async function run(event, gh) {
  if (!isProductionSuccess(event)) return { skipped: true, moved: [] };
  const { id, sha } = event.deployment;
  const environment = event.deployment_status?.environment ?? event.deployment.environment;
  const previous = await gh.previousProductionSha({ id, sha, environment });
  const commits = previous ? await gh.commitsBetween(previous, sha) : [sha];

  /** @type {Set<number>} */
  const prs = new Set();
  for (const c of commits) for (const pr of await gh.pullRequestsForCommit(c)) prs.add(pr);
  const numbers = new Set(prs);
  for (const pr of prs) for (const issue of await gh.closingIssues(pr)) numbers.add(issue);

  const moves = movesFor(await gh.projectItems([...numbers]), gh.doneStatus ?? "Done");
  for (const m of moves) await gh.setInProduction(m.itemId);
  return { skipped: false, moved: moves.map((m) => m.number) };
}

/**
 * @typedef {object} GitHubOptions
 * @property {string} token
 * @property {string} owner
 * @property {string} repo
 * @property {string} projectId
 * @property {string} statusFieldId
 * @property {string} inProductionOptionId
 * @property {string} [statusFieldName]
 * @property {string} [doneStatus]
 */

/**
 * Responses, reduced to the fields read below.
 * @typedef {{ commits: { sha: string }[]; total_commits: number }} Comparison
 * @typedef {{ repository: { pullRequest: { closingIssuesReferences: { nodes: { number: number; repository: { nameWithOwner: string } }[] } } } }} ClosingIssuesData
 * @typedef {{ id: string; project: { id: string }; fieldValueByName: { name?: string } | null }} ProjectItemNode
 * @typedef {{ repository: { issueOrPullRequest: { projectItems: { nodes: ProjectItemNode[] } } | null } }} ProjectItemsData
 */

/**
 * Real GitHub client: REST for deployments/commits, GraphQL for the Project.
 * @param {GitHubOptions} options
 * @returns {GitHub}
 */
export function makeGitHub({ token, owner, repo, projectId, statusFieldId, inProductionOptionId, statusFieldName = "Status", doneStatus = "Done" }) {
  const headers = { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" };
  /** @param {string} path */
  const rest = async (path) => {
    const res = await fetch(`https://api.github.com${path}`, { headers });
    if (!res.ok) throw new Error(`GET ${path}: ${res.status}`);
    return res.json();
  };
  /** @param {string} query @param {Record<string, string | number>} variables */
  const graphql = async (query, variables) => {
    const res = await fetch("https://api.github.com/graphql", { method: "POST", headers, body: JSON.stringify({ query, variables }) });
    const json = await res.json();
    if (!res.ok || json.errors) throw new Error(`GraphQL: ${JSON.stringify(json.errors ?? res.status)}`);
    return json.data;
  };

  return {
    doneStatus,
    async previousProductionSha(current) {
      // Query the environment exactly as Vercel named it, and page past runs of
      // failed or same-sha deploys so the real previous release is found.
      const env = encodeURIComponent(current.environment);
      for (let page = 1; page <= 10; page++) {
        /** @type {{ id: number; sha: string }[]} */
        const deployments = await rest(`/repos/${owner}/${repo}/deployments?environment=${env}&per_page=100&page=${page}`);
        for (const d of deployments) {
          // Only deployments created before this one: a newer deploy that already
          // succeeded must not become this run's base (ids increase over time).
          if (d.id >= current.id || d.sha === current.sha) continue;
          /** @type {{ state: string }[]} */
          const statuses = await rest(`/repos/${owner}/${repo}/deployments/${d.id}/statuses?per_page=10`);
          if (statuses.some((s) => s.state === "success")) return d.sha;
        }
        if (deployments.length < 100) return null;
      }
      return null;
    },
    async commitsBetween(base, head) {
      // The compare API pages its commit list (100 per page, 250 without paging).
      /** @type {string[]} */
      const shas = [];
      for (let page = 1; ; page++) {
        /** @type {Comparison} */
        const cmp = await rest(`/repos/${owner}/${repo}/compare/${base}...${head}?per_page=100&page=${page}`);
        shas.push(...cmp.commits.map((c) => c.sha));
        if (cmp.commits.length < 100 || shas.length >= cmp.total_commits) return shas;
      }
    },
    async pullRequestsForCommit(sha) {
      /** @type {{ number: number; merged_at: string | null }[]} */
      const prs = await rest(`/repos/${owner}/${repo}/commits/${sha}/pulls`);
      return prs.filter((p) => p.merged_at).map((p) => p.number);
    },
    async closingIssues(pr) {
      /** @type {ClosingIssuesData} */
      const data = await graphql(
        `query($owner:String!,$repo:String!,$pr:Int!){repository(owner:$owner,name:$repo){pullRequest(number:$pr){closingIssuesReferences(first:20){nodes{number repository{nameWithOwner}}}}}}`,
        { owner, repo, pr },
      );
      // Skip issues in other repos: their numbers would match this repo's issues.
      return data.repository.pullRequest.closingIssuesReferences.nodes
        .filter((n) => n.repository.nameWithOwner.toLowerCase() === `${owner}/${repo}`.toLowerCase())
        .map((n) => n.number);
    },
    async projectItems(numbers) {
      /** @type {ProjectItem[]} */
      const items = [];
      for (const number of numbers) {
        /** @type {ProjectItemsData} */
        const data = await graphql(
          `query($owner:String!,$repo:String!,$n:Int!,$field:String!){repository(owner:$owner,name:$repo){issueOrPullRequest(number:$n){
            ... on Issue { projectItems(first:10){nodes{id project{id} fieldValueByName(name:$field){... on ProjectV2ItemFieldSingleSelectValue{name}}}} }
            ... on PullRequest { projectItems(first:10){nodes{id project{id} fieldValueByName(name:$field){... on ProjectV2ItemFieldSingleSelectValue{name}}}} }
          }}}`,
          { owner, repo, n: number, field: statusFieldName },
        );
        for (const node of data.repository.issueOrPullRequest?.projectItems.nodes ?? []) {
          if (node.project.id === projectId) items.push({ itemId: node.id, number, status: node.fieldValueByName?.name ?? null });
        }
      }
      return items;
    },
    async setInProduction(itemId) {
      await graphql(
        `mutation($p:ID!,$i:ID!,$f:ID!,$o:String!){updateProjectV2ItemFieldValue(input:{projectId:$p,itemId:$i,fieldId:$f,value:{singleSelectOptionId:$o}}){projectV2Item{id}}}`,
        { p: projectId, i: itemId, f: statusFieldId, o: inProductionOptionId },
      );
    },
  };
}

/**
 * What the workflow provides: the runner sets the GITHUB_* variables and the
 * workflow file passes the rest.
 * @typedef {object} WorkflowEnv
 * @property {string} GITHUB_EVENT_PATH
 * @property {string} GITHUB_REPOSITORY
 * @property {string} PROJECT_TOKEN
 * @property {string} PROJECT_ID
 * @property {string} STATUS_FIELD_ID
 * @property {string} IN_PRODUCTION_OPTION_ID
 * @property {string} [STATUS_FIELD_NAME]
 * @property {string} [DONE_STATUS]
 */

// CLI entry: node scripts/in-production.mjs (reads GITHUB_EVENT_PATH and env)
if (import.meta.url === `file://${process.argv[1]}`) {
  const { readFileSync } = await import("node:fs");
  const env = /** @type {WorkflowEnv} */ (process.env);
  /** @type {DeploymentStatusEvent} */
  const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, "utf8"));
  const [owner, repo] = env.GITHUB_REPOSITORY.split("/");
  const required = ["PROJECT_TOKEN", "PROJECT_ID", "STATUS_FIELD_ID", "IN_PRODUCTION_OPTION_ID"];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    console.error(`Missing ${missing.join(", ")}. See docs/ARCHITECTURE.md (Project automation).`);
    process.exit(1);
  }
  const gh = makeGitHub({
    token: env.PROJECT_TOKEN,
    owner,
    repo,
    projectId: env.PROJECT_ID,
    statusFieldId: env.STATUS_FIELD_ID,
    inProductionOptionId: env.IN_PRODUCTION_OPTION_ID,
    statusFieldName: env.STATUS_FIELD_NAME || "Status",
    doneStatus: env.DONE_STATUS || "Done",
  });
  const res = await run(event, gh);
  console.log(res.skipped ? "Not a successful Production deployment; nothing to do." : `Moved to In Production: ${res.moved.map((n) => `#${n}`).join(", ") || "none"}`);
}
