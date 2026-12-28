---
title: Overview
order: 1
---

# Working with agents

AI agents can do two jobs in Backstage: write the code that declares what can
move, and change the motion itself in a Studio you have open. The second needs
no code at all.

## Which one do you need?

| You want to                                          | Use                                                  | Works with                                    |
| ---------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------- |
| Add Backstage to a project, or animate something new | [Writing Backstage code](./writing-code.md)          | Any coding agent                              |
| Change motion on a page you're developing            | [Editing on your machine](./edit-on-your-machine.md) | Claude Code, or another agent that speaks MCP |

You can use both together.

## You stay in charge

- **Edits are a preview.** An agent's changes show on your page and in the
  sequencer, with a bar to **Apply** or **Discard** them. It can't apply, save
  or publish.
- **It works in a tab you have open.** Close the tab and it can do nothing.
- **It makes ordinary keyframes,** so you can carry on by hand.

## What to ask for

Say what you want to see. The agent finds the objects and props itself.

- "Fade the title in over half a second, then slide the cards in one by one."
- "The camera move feels abrupt at the end. Ease it out."
- "Make the whole intro 20% faster."
- "On phones, stack the panels and drop the parallax."

It reads your page's objects by name, so clear names (`Hero / Title`, not
`obj3`) get better results. [What an agent can do](./what-agents-can-do.md) has
every tool and the limits.
