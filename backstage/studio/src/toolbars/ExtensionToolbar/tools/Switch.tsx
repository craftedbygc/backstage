import React from 'react'
import type {ToolConfigSwitch} from '@unseenco/backstage/studio/BackstageStudio'
import ToolbarSwitchSelect from '@unseenco/backstage/studio/uiComponents/toolbar/ToolbarSwitchSelect'
import styles from './tools.module.css'

/** An extension's switch tool: an icon-only segmented control. */
const Switch: React.FC<{
  config: ToolConfigSwitch
}> = ({config}) => {
  return (
    <ToolbarSwitchSelect
      onChange={config.onChange}
      options={config.options.map(({label, value, svgSource}) => ({
        label,
        value,
        icon: (
          <span
            className={styles.toolIcon}
            dangerouslySetInnerHTML={{__html: svgSource}}
          />
        ),
      }))}
      value={config.value}
    />
  )
}

export default Switch
