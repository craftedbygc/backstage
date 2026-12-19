import {useVal} from '@unseenco/backstage/react'
import React from 'react'
import styled from 'styled-components'
import {pointerEventsAutoInNormalMode} from '@unseenco/backstage/studio/css'
import {DialogButton as Button} from '@unseenco/backstage/studio/uiComponents/StudioDialog'
import {
  dismissEditingNotice,
  editFromPreviewedVersion,
  exitPreview,
  previewState,
} from '@unseenco/backstage/studio/remoteVersions/preview'
import {relativeTime} from '@unseenco/backstage/studio/remoteVersions/relativeTime'

const Bar = styled.div`
  ${pointerEventsAutoInNormalMode};
  position: fixed;
  top: 52px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 50;
  max-width: calc(100vw - 32px);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 6px 6px 12px;
  border: 1px solid var(--studio-legacy-accent);
  border-radius: var(--studio-legacy-radius);
  background: var(--studio-panel-bg, #282b2f);
  box-shadow: var(--studio-shadow-dialog);
  font-family: var(--studio-font-ui);
  font-size: 12px;
  color: var(--studio-text-label);

  & > button {
    flex-shrink: 0;
    white-space: nowrap;
  }

  & strong {
    font-weight: 600;
    color: var(--studio-text-root);
  }
`

const Text = styled.div`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const Warning = styled.span`
  color: var(--studio-conflict);
`

const PrimaryButton = styled(Button)`
  background: var(--studio-legacy-accent);
  border-color: transparent;
  font-weight: 600;

  &:hover:not(:disabled) {
    background: var(--studio-accent-hover);
    border-color: transparent;
  }
`

/**
 * Shows while a remote version is previewed, and once after "Edit from this
 * version", so it's always clear whose animation is on screen.
 */
const PreviewBar: React.FC = () => {
  const state = useVal(previewState.pointer)
  if (!state) return null
  const {version} = state

  if (state.type === 'editing') {
    return (
      <Bar role="status" data-testid="PreviewBar">
        <Text>
          Now editing from <strong>{version.label}</strong>. Save it as a new
          version when you're done.
        </Text>
        <Button type="button" onClick={dismissEditingNotice}>
          OK
        </Button>
      </Bar>
    )
  }

  return (
    <Bar role="status" data-testid="PreviewBar">
      <Text>
        Previewing <strong>{version.label}</strong> · {version.author.name} ·{' '}
        {relativeTime(version.createdAt)} ·{' '}
        {state.deletedRemotely ? (
          <Warning>
            deleted on the server, this preview is the last copy
          </Warning>
        ) : (
          'read-only, your edits are kept'
        )}
      </Text>
      <Button type="button" onClick={editFromPreviewedVersion}>
        Edit from this version
      </Button>
      <PrimaryButton
        type="button"
        data-testid="PreviewBar-Exit"
        onClick={exitPreview}
      >
        Exit preview
      </PrimaryButton>
    </Bar>
  )
}

export default PreviewBar
