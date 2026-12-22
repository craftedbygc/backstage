# Agent evals

Real requests ("fade the title in over half a second") sent to headless Claude
Code, which gets Studio's agent tools over MCP and nothing else. Studio runs in
Jest on one small scene ([fixture.ts](./fixture.ts)). Each request in
[cases.ts](./cases.ts) is checked by sampling the animated values, and fails if
anything it didn't mention changed.

```sh
yarn evals                                  # every request, on Haiku and Sonnet
EVAL_MODELS=sonnet EVAL_ONLY=stagger yarn evals
```

You need the `claude` command, signed in; the runs use that account's quota (the
full set takes 10 to 15 minutes). They aren't part of `yarn test` or CI. The
command succeeds even when requests fail, since models vary from run to run:
read the summary, and `results/latest.json` for each reply and the tools it
used.

Run them before and after changing a tool's name, description, schema or errors
(`backstage/studio/src/ai/toolDefinitions.ts`), and compare.
