# Drafts

Skills that are not published. They are not in the marketplace, so they can't be installed with `claude plugin install`, and they are not listed in the root README.

A draft keeps its tests (they still run in `npm test`) and its evals. To publish one, move its folder back to `plugins/`, add its marketplace entry and README row, and make sure `npm run check` passes.

| Draft | Why it is here |
| --- | --- |
| [gateway-design](gateway-design) | Inventories MCP servers (secrets redacted) and writes a least-privilege gateway design. Hidden until it has been used on a real setup. |
