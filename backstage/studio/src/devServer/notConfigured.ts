import {notify} from '@unseenco/backstage/studio/notify'

/** Says which projects the dev server's config doesn't list, if any. */
export function warnNotConfigured(projectIds: string[], configError?: string) {
  if (projectIds.length === 0) return
  notify.warning(
    `Not in backstage.config.json: ${projectIds.join(', ')}`,
    configError ??
      `Add ${projectIds
        .map((id) => `\`"${id}": "path/to/${id}.json"\``)
        .join(
          ', ',
        )} to \`projects\` in \`backstage.config.json\` so the dev server knows where to save it.`,
    [],
    true,
  )
}
