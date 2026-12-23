# Backstage.js browser bundles

A custom build of Backstage.js that you can use via a `<script>` tag rather than using a bundler.

## How to use

There are currently two builds:

* `dist/core-and-studio.js`
* `dist/core-only.min.js`

In the npm package they are `@unseenco/backstage/browser-bundles/core-and-studio.js` and `@unseenco/backstage/browser-bundles/core-only.min.js`.

As the names imply, one includes both `@unseenco/backstage/studio` and `@unseenco/backstage`, while the other is a minified version of `@unseenco/backstage`.

Example:

```html
<script src="path/to/core-and-studio.js"></script>
<script>
  // here, core is equal to `import * as core from '@unseenco/backstage`
  const core = Backstage.core
  // here, studio is equal to `import studio from '@unseenco/backstage/studio`.
  // Note this would be undefined if you're using `core-only.min.js`
  const studio = Backstage.studio

  // only call this if you're using the core-and-studio.js bundle
  studio.initialize()

  const project = core.getProject("My project")
  const sheet = project.sheet("...")
  // and so on...
</script>
```