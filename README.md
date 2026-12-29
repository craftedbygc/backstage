# @unseenco/backstage

A fork of [Theatre.js](https://github.com/theatre-js/theatre), maintained internally by Unseen Studio.

Docs: [backstage.unseen.co/docs](https://backstage.unseen.co/docs/guide/start/). See the [changelog](https://github.com/craftedbygc/backstage/blob/main/CHANGELOG.md) for what's changed.

Backstage.js is a motion-design library for the web: you define animations in code and refine them in a visual editor (Studio). This fork publishes under the `@unseenco` npm scope (e.g. `@unseenco/backstage`, `@unseenco/backstage/studio`).

For the original project, docs, and community, see [theatrejs.com](https://www.theatrejs.com/).

## Packages

| Package | Description |
| --- | --- |
| [`@unseenco/backstage`](https://backstage.unseen.co/docs/guide/start/) | Runtime animation library (ships in production bundles) |
| [`@unseenco/backstage/core-lite`](https://backstage.unseen.co/docs/guide/lite/) | Smaller runtime without sequence playback |
| [`@unseenco/backstage/controls`](https://backstage.unseen.co/docs/guide/build/visitor-controls) | Lets a page's visitors change the props you choose, without Studio; a ready-made panel is `/controls/elements` |
| [`@unseenco/backstage/studio`](https://backstage.unseen.co/docs/guide/reference/studio-options) | Visual editor (dev-time only) |
| [`@unseenco/backstage/studio-lite`](https://backstage.unseen.co/docs/guide/lite/) | Smaller editor for static values (dev-time only) |
| [`@unseenco/backstage/threejs`](https://backstage.unseen.co/docs/guide/integrations/three-js) | Three.js helpers (`autoAddObject`); the Studio extension is `/threejs/extension` (dev-time only), and React Three Fiber bindings are `/threejs/r3f` |
| [`@unseenco/backstage/gsap`](https://backstage.unseen.co/docs/guide/integrations/gsap) | Bridge between GSAP timelines and Backstage sequences |
| [`@unseenco/backstage/animejs`](https://backstage.unseen.co/docs/guide/integrations/animejs) | Bridge between Anime.js animations and Backstage sequences |
| [`@unseenco/backstage/dev-server`](https://backstage.unseen.co/docs/guide/ship/dev-server) | Dev server and Vite plugin that save Studio state to disk (`backstage dev`) |
| [`@unseenco/backstage/dataverse`](https://backstage.unseen.co/docs/api/backstage-dataverse) | Reactive dataflow library used internally |
| [`@unseenco/backstage/react`](https://github.com/craftedbygc/backstage/blob/main/packages/react/README.md) | React bindings |
| [`@unseenco/backstage/browser-bundles`](https://github.com/craftedbygc/backstage/blob/main/packages/browser-bundles/README.md) | Pre-built browser bundles |

## Development

```bash
yarn                  # install dependencies
yarn cli build        # build all packages
yarn typecheck        # typecheck
yarn test             # unit tests
yarn playground       # local dev playground (Vite)
```

See [AGENTS.md](https://github.com/craftedbygc/backstage/blob/main/AGENTS.md) and [CONTRIBUTING.md](https://github.com/craftedbygc/backstage/blob/main/CONTRIBUTING.md) for more detail.

## Release

Publishing is done via the release CLI (requires a clean git tree and npm access to the `unseenco` org):

```bash
yarn cli release x.y.z
```

## License

This fork inherits the upstream licenses:

- `@unseenco/backstage`, `/core-lite`, `/dataverse` and `/react`: **Apache-2.0**
- `/studio`, `/studio-lite` and `/dev-server`: **AGPL-3.0** (development only; not included in production bundles)
- `/threejs`, `/gsap` and `/animejs`: **AGPL-3.0**

Original copyright notices are preserved in each package's `LICENSE` file.
