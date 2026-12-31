import {val} from '@unseenco/backstage/dataverse'
import {
  canPublish,
  devServerStatus,
} from '@unseenco/backstage/studio/devServer/devServerClient'
import {isPanelShown} from '@unseenco/backstage/studio/panels/BasePanel/mergedPanes'
import {
  detailPanelId,
  outlinePanelId,
  sequencerPanelId,
} from '@unseenco/backstage/studio/panels/BasePanel/mergedPanesState'
import {versionPlaces} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {shortcutLabel} from '@unseenco/backstage/studio/shortcuts/shortcuts'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {isSinglePane} from '@unseenco/backstage/studio/utils/studioLayout'

/** What a step points at. */
export type TourTarget = {
  elements: Element[]
  /** The step is about a pane that's hidden, and this is the button for it. */
  opensPane?: boolean
}

export type TourStep = {
  id: string
  title: string
  text: () => string
  /** Looks in Studio's shadow root. Without a target, the card is centred. */
  find?: (root: ParentNode) => TourTarget | undefined
}

/** Parts of Studio carry `data-tour="<name>"`. The ones that show. */
function findParts(root: ParentNode, name: string): Element[] {
  return Array.from(root.querySelectorAll(`[data-tour="${name}"]`)).filter(
    (el) => {
      const {width, height} = el.getBoundingClientRect()
      return width > 0 && height > 0
    },
  )
}

const target = (elements: Element[]): TourTarget | undefined =>
  elements.length > 0 ? {elements} : undefined

/** The pane, or the toolbar button that shows it. */
function findPane(
  root: ParentNode,
  name: string,
  panelId: Parameters<typeof isPanelShown>[0],
): TourTarget | undefined {
  const isShown = isPanelShown(panelId)
  const pane = isShown ? findParts(root, name) : []
  if (pane.length > 0) return {elements: pane}
  const button = target(findParts(root, `${name}-button`))
  return button && {...button, opensPane: !isShown}
}

const findDetails = (root: ParentNode) =>
  findPane(root, 'details', detailPanelId)

/** A prop that can be animated, if one is in view, or else the whole pane. */
function findAnimatableProp(root: ParentNode): TourTarget | undefined {
  const details = findDetails(root)
  if (!details || details.opensPane) return details
  for (const pane of details.elements) {
    const {top, bottom} = pane.getBoundingClientRect()
    const row = Array.from(pane.querySelectorAll('[data-action="sequence"]'))
      .map((mark) => mark.closest('[data-prop-row]'))
      .find((el) => {
        const rect = el?.getBoundingClientRect()
        return rect?.height && rect.top >= top && rect.bottom <= bottom
      })
    if (row) return {elements: [row]}
  }
  return details
}

function savingText(): string {
  const kept = 'Your edits are kept in this browser as you make them.'
  const status = val(devServerStatus.pointer)
  if (canPublish(status)) {
    return status.state === 'connected'
      ? `${kept} Publish writes them into the project, for everyone.`
      : `${kept} Publish downloads them as a file to add to the project.`
  }
  return versionPlaces().length > 0
    ? `${kept} Save version stores a copy that others on the project can open.`
    : `${kept} Nobody else sees them yet: ask the site’s developer how to send them.`
}

/** The steps that apply to this Studio, in order. */
export function tourSteps(): TourStep[] {
  const steps: TourStep[] = [
    {
      id: 'welcome',
      title: 'Welcome to Studio',
      text: () =>
        'Studio edits this page while it runs. Take a short tour to see what’s where.',
    },
  ]
  if (!isSinglePane()) {
    steps.push({
      id: 'outline',
      title: 'Pick something to edit',
      text: () =>
        'The outline lists everything you can edit on this page. Click an object to select it.',
      find: (root) => findPane(root, 'outline', outlinePanelId),
    })
  }
  steps.push({
    id: 'details',
    title: 'Change its values',
    text: () =>
      `${
        isSinglePane()
          ? 'Each object is a folder here, with its props inside.'
          : 'Details shows the props of what you selected.'
      } Drag a number or pick a colour, and the page changes straight away. ${shortcutLabel('undo')} undoes it.`,
    find: findDetails,
  })
  if (!isBackstageLiteStudio()) {
    steps.push(
      {
        id: 'animate',
        title: 'Animate a prop',
        text: () =>
          `${
            isSinglePane() ? 'Point' : 'With an object selected, point'
          } at a prop and click the diamond on its left. That adds a keyframe. Move the playhead and change the value to add another.`,
        find: findAnimatableProp,
      },
      {
        id: 'sequencer',
        title: 'Time it and play it',
        text: () =>
          `The sequencer shows keyframes along a timeline. Drag one to change when it happens, or click the line between two to change the easing. ${shortcutLabel('playPause')} plays and pauses.`,
        find: (root) => findPane(root, 'sequencer', sequencerPanelId),
      },
    )
  }
  steps.push(
    {
      id: 'saving',
      title: 'Save your work',
      text: savingText,
      find: (root) => target(findParts(root, 'saving')),
    },
    {
      id: 'finish',
      title: 'That’s the tour',
      text: () =>
        `Settings has the colour mode, the size of Studio and this tour. ${shortcutLabel('toggleStudio')} hides Studio, and shows it again.`,
      find: (root) => target(findParts(root, 'settings-button')),
    },
  )
  return steps
}
