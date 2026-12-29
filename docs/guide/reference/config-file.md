---
title: 'backstage.config.json'
order: 2
---

# backstage.config.json

The file the [dev server](../ship/dev-server.md) reads: which state file each
project is saved to, and a few Studio settings for everyone on the project. The
dev server looks for it in the folder it starts in, then each folder above, or
takes `--config <file>`. `backstage validate` and `backstage resolve` read it
too.

## `projects`

Required. Maps each project id (the one you pass to `getProject()`) to its state
file.

```json
{
  "projects": {
    "Homepage": "src/backstage/homepage.json",
    "About": "src/backstage/about.json"
  }
}
```

Paths are relative to the config file's folder, must end in `.json` and must
stay inside that folder. A file doesn't have to exist yet: the first Publish
creates it.

## Project settings

Optional. Change them in Studio's
[Settings](../studio/settings-and-layout.md#project-settings), or by hand:

```json
{
  "projects": { "Homepage": "src/backstage/homepage.json" },
  "settings": {
    "theme": {
      "accent": "#c026d3",
      "dark": { "panel": "#1a141c" },
      "light": {}
    },
    "collapseOutlineFolders": true,
    "numberPrecision": 2,
    "previewSizes": {
      "Phone": { "width": 375, "height": 812 },
      "Laptop": { "width": 1280, "height": 800 }
    },
    "easePresets": {
      "Soft land": [0.2, 0.9, 0.3, 1.1],
      "Card pop": { "type": "spring", "bounce": 0.4 },
      "Drop": { "type": "bounce", "count": 3, "height": 0.5 }
    }
  }
}
```

| Setting                  | Value                                                                                                                                                                               |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `accentHex`              | Studio's accent colour, as `#rgb` or `#rrggbb`. Default: cream. An accent in `theme` wins over it.                                                                                  |
| `theme`                  | How Studio looks: colours for dark and light, corners, fonts and sizes ([Themes](../extend/themes.md)).                                                                             |
| `collapseOutlineFolders` | `true` starts outline folders you haven't opened collapsed. Default: `false`.                                                                                                       |
| `numberPrecision`        | Decimal places Studio shows, 0 to 10, unless a project or prop sets [its own](../build/prop-types.md#number-precision). Default: 3.                                                 |
| `previewSizes`           | Sizes for the [phone and tablet preview](../studio/page-sizes.md#phone-and-tablet-preview), by name. Up to 30; names up to 40 characters; sides are whole numbers from 200 to 4000. |
| `easePresets`            | [Your own eases](../studio/easing.md#your-own-presets), by name (up to 40 characters).                                                                                              |

In `previewSizes`, `Phone` and `Tablet` change the ones Studio has; other names
add to them.

An ease preset is one of:

- a bezier, `[x1, y1, x2, y2]`, with `x1` and `x2` from 0 to 1;
- `{ "type": "spring", "bounce": … }`, from 0 to 0.95;
- `{ "type": "bounce", "count": …, "height": … }`, with a whole `count` from 1
  to 8 and a `height` above 0 and up to 0.95.

Studio saves your presets here, and coding agents can use them by name. An
invalid setting or preset is skipped and reported; the others still load, and
saving state files still works.

## Where settings apply

Studio reads this file only through the dev server. On a deployed site, pass
what you need to `studio.initialize()`. It takes `accentHex`, `theme`,
`collapseOutlineFolders` and `easePresets`, and a value passed there wins over
the one in this file:

```ts
import config from '../backstage.config.json'

studio.initialize({
  theme: config.settings.theme,
  easePresets: config.settings.easePresets,
})
```

When you change a setting in Studio, the dev server only touches the `settings`
block: the rest of the file keeps its content. If you give the dev server its
config in code instead of as a file, Studio shows these settings but can't
change them.
