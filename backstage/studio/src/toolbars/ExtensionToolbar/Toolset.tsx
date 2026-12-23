import didYouMean from '@unseenco/backstage-shared/utils/didYouMean'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import userReadableTypeOfValue from '@unseenco/backstage-shared/utils/userReadableTypeOfValue'
import type {
  ToolConfig,
  ToolsetConfig,
} from '@unseenco/backstage/studio/BackstageStudio'
import React from 'react'
import IconButton from './tools/IconButton'
import Switch from './tools/Switch'
import ExtensionFlyoutMenu from './tools/ExtensionFlyoutMenu'
import PaneButton from './tools/PaneButton'

const Toolset: React.FC<{
  config: ToolsetConfig
}> = (props) => {
  return (
    <>
      {props.config.map((toolConfig, i) => {
        return <Tool config={toolConfig} key={i} />
      })}
    </>
  )
}

const toolByType: {
  [Key in ToolConfig['type']]: React.FC<{
    config: Extract<ToolConfig, {type: Key}>
  }>
} = {
  Icon: IconButton,
  Switch: Switch,
  Flyout: ExtensionFlyoutMenu,
  Pane: PaneButton,
}

function getToolByType<Type extends ToolConfig['type']>(
  type: Type,
): React.FC<{config: Extract<ToolConfig, {type: Type}>}> {
  return toolByType[type] as $IntentionalAny
}

const Tool: React.FC<{config: ToolConfig}> = ({config}) => {
  const Comp = getToolByType(config.type)

  if (!Comp) {
    throw new Error(
      `No tool with tool.type ${userReadableTypeOfValue(
        config.type,
      )} exists. Did you mean ${didYouMean(
        config.type,
        Object.keys(toolByType),
      )}`,
    )
  }

  return <Comp config={config} />
}

export default Toolset
