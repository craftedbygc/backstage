import {Atom} from '@unseenco/backstage/dataverse'
import {useVal} from '@unseenco/backstage/react'
import type {IExtension} from '@unseenco/backstage/studio'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {ToolsetConfig} from '@unseenco/backstage/studio/BackstageStudio'
import React, {useLayoutEffect, useMemo} from 'react'
import Toolset from './Toolset'
import styles from './ExtensionToolbar.module.css'

const ExtensionToolsetRender: React.FC<{
  extension: IExtension
  toolbarId: string
}> = ({extension, toolbarId}) => {
  const toolsetConfigBox = useMemo(() => new Atom<ToolsetConfig>([]), [])

  const attachFn = extension.toolbars?.[toolbarId]

  useLayoutEffect(() => {
    const detach = attachFn?.(
      toolsetConfigBox.set.bind(toolsetConfigBox),
      getStudio()!.publicApi,
    )

    if (typeof detach === 'function') return detach
  }, [extension, toolbarId, attachFn])

  const config = useVal(toolsetConfigBox.prism)

  return <Toolset config={config} />
}

/**
 * The tools extensions add to a toolbar: a capsule of its own in Studio's
 * toolbar (`inToolbar`), or a standalone capsule where the host page asks
 * for one (`studio.ui.renderToolset`). Each extension's tools are a group.
 */
export const ExtensionToolbar: React.FC<{
  toolbarId: string
  /** Rendered inside Studio's global toolbar. */
  inToolbar?: boolean
}> = ({toolbarId, inToolbar}) => {
  const groups: Array<React.ReactNode> = []
  const extensionsById = useVal(getStudio().atomP.ephemeral.extensions.byId)

  for (const [, extension] of Object.entries(extensionsById)) {
    if (!extension || !extension.toolbars?.[toolbarId]) continue

    groups.push(
      <React.Fragment key={'extensionToolbar-' + extension.id}>
        {groups.length > 0 && <span className={styles.sep} />}
        <ExtensionToolsetRender extension={extension} toolbarId={toolbarId} />
      </React.Fragment>,
    )
  }

  if (groups.length === 0) return null

  return (
    <div
      className={styles.toolset}
      data-in-toolbar={inToolbar ? '' : undefined}
      data-testid={`backstage-extensionToolbar-${toolbarId}`}
    >
      {groups}
    </div>
  )
}

export default ExtensionToolbar
