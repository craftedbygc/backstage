---
title: Start with an agent
order: 7
---

# Start with an agent

A coding agent can set Backstage up in your project, then change the animation
in the Studio you have open. Copy this prompt, open your agent in the project's
folder and paste it:

<CopyPrompt label="Copy the setup prompt">

```text
Set up Backstage.js in this project. It is an animation library with a visual editor, Studio, that opens on top of the page. It is a fork of Theatre.js with different imports, so don't write its code from memory: read the docs that come with the package.

1. Look at the project first: its framework, bundler, package manager and what it animates with. If this folder has no web project, ask me before you make one.
2. Install @unseenco/backstage with the project's own package manager, then run: npx backstage agents
3. Read node_modules/@unseenco/backstage/dist/docs/AGENTS.md. Then follow node_modules/@unseenco/backstage/skills/backstage-setup/SKILL.md. If the page uses Three.js, also follow skills/backstage-threejs/SKILL.md beside it. For GSAP, Anime.js, React or Lenis, read their guide pages.
4. Load Studio in development only. Set up the dev server so that Studio can save to a file in this project, with its MCP server turned on so that you can edit in Studio.
5. Make the main part of the page editable: declare its elements as objects, with clear names and sensible ranges. Keep how the page looks now as the starting values, and keep animations that already work. If it isn't clear which part to start with, ask me.
6. Check it: type-check, run the production build and make sure no Studio code is in it. Then start the dev server.

When you're done, tell me the address to open, what I can edit and which files you changed. Don't commit anything.
```

</CopyPrompt>

It works in Claude Code, Codex, Cursor and [other agents](../agents/index.md).
To see what the agent does at each step, or to do it by hand, follow the
[Quick start](./quick-start.md).
[More on writing code with an agent](../agents/writing-code.md)

## Connect it to Studio

The steps from here use Claude Code. Start your page's dev server yourself, in a
terminal. With MCP on, it offers to add itself to Claude Code. Say yes, start a
new Claude Code session and open the page in your browser.
[Every way to connect](../agents/edit-on-your-machine.md)

## Ask for motion

> Fade the title in over half a second, then bring the image up with a soft
> spring.

The agent reads the objects on your page, writes keyframes and looks at the
result. You see a preview in Studio, with a bar to **Apply** or **Discard** it.
Nothing changes until you apply.

## Carry on by hand

Everything the agent made is ordinary keyframes. Move them in
[the sequencer](../studio/sequencer.md), press **Publish**, and commit the file.

## Next

- [What an agent can do](../agents/what-agents-can-do.md), and what it can't
- [Editing on your machine](../agents/edit-on-your-machine.md): connecting other
  agents, and troubleshooting
