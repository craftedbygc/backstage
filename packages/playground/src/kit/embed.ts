/**
 * A demo inside a docs page (`<Demo>` in `docs/.vitepress/theme`): no caption,
 * only the parts of Studio the page is about, and the same starting state every
 * time.
 *
 * `?embed=sequencer,details` lists the parts to show: `outline`, `details` and
 * `sequencer`. `?embed` alone shows none, only the toolbar.
 * `&select=Sheet::Object` starts with that object selected.
 */
const params = new URLSearchParams(location.search)
const param = params.get('embed')

export const isEmbed = param !== null

/**
 * Prepares Studio's saved layout for an embed and returns the persistence key
 * to initialise it with. Separate from the demo's own key, so an embed never
 * touches edits made in the full demo.
 */
export function prepareEmbed(projectId: string): string {
  const key = `playground-embed/${projectId}`
  const shown = new Set(param!.split(','))
  const [sheetId, objectKey] = params.get('select')?.split('::') ?? []
  localStorage.removeItem(`${key}.project`)
  // Studio's own storage format. A docs page has less room than a window, so
  // Studio is drawn a little smaller.
  localStorage.setItem(
    `${key}.studio`,
    JSON.stringify({
      historic: {
        commitsByHash: {},
        listOfCommitHashes: [],
        innerState: {
          projects: {stateByProjectId: {}},
          autoKey: true,
          dockedLayout: {sequencerHeight: 250},
          ...(objectKey && {
            panels: {
              outlinePanel: {
                selection: [
                  {type: 'SheetObject', projectId, sheetId, objectKey},
                ],
              },
            },
          }),
        },
      },
      ahistoric: {
        visibilityState: 'everythingIsVisible',
        dockedMode: true,
        pinOutline: shown.has('outline'),
        pinDetails: shown.has('details'),
        pinSequenceEditor: shown.has('sequencer'),
        // The docs are dark whatever the reader's system is set to.
        userSettings: {
          colorScheme: 'dark',
          uiScale: 90,
          updateNotifications: false,
        },
        theTrigger: {
          position: {
            closestCorner: 'bottomLeft',
            distanceFromHorizontalEdge: 0.02,
            distanceFromVerticalEdge: 0.02,
          },
        },
        projects: {stateByProjectId: {}},
      },
    }),
  )
  return key
}
