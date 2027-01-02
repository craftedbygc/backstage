import React, {useState} from 'react'
import type {PreviewSizes} from '@unseenco/backstage-shared/devServerProtocol'
import {val} from '@unseenco/backstage/dataverse'
import {usePrism, useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {
  floatingCardStyle,
  panelZIndexes,
} from '@unseenco/backstage/studio/panels/BasePanel/common'
import BasePanel, {
  usePanel,
} from '@unseenco/backstage/studio/panels/BasePanel/BasePanel'
import PanelResizers from '@unseenco/backstage/studio/panels/BasePanel/PanelResizers'
import {
  PaneGrip,
  dragZoneClassName,
  usePaneDrag,
} from '@unseenco/backstage/studio/panels/BasePanel/PanelDragZone'
import {
  floatingPaneBaseZIndex,
  useFloatingPaneLayer,
} from '@unseenco/backstage/studio/panels/BasePanel/paneStack'
import {
  defaultPosition,
  minDims,
} from '@unseenco/backstage/studio/panels/DetailPanel/DetailPanel'
import {
  Button,
  IconButton,
  ScrollArea,
  SegmentedControl,
  Tooltip,
} from '@unseenco/backstage/studio/primitives'
import type {SegmentedOption} from '@unseenco/backstage/studio/primitives'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import {useLayoutMode} from '@unseenco/backstage/studio/UIRoot/LayoutModeContext'
import {
  ArrowClockwise,
  Close,
} from '@unseenco/backstage/studio/uiComponents/icons'
import {devServerStatus} from '@unseenco/backstage/studio/devServer/devServerClient'
import type {DevServerStatus} from '@unseenco/backstage/studio/devServer/devServerClient'
import {
  settingDefs,
  settingIds,
} from '@unseenco/backstage/studio/settings/definitions'
import type {
  SettingDef,
  SettingId,
} from '@unseenco/backstage/studio/settings/definitions'
import {useSetting} from '@unseenco/backstage/studio/settings/settings'
import {
  previewSetting,
  saveSetting,
  settingSource,
  toggleSettingsPane,
} from '@unseenco/backstage/studio/settings/settingsStore'
import {
  lockedColorScheme,
  studioTheme,
} from '@unseenco/backstage/studio/settings/studioTheme'
import {useStudioColorScheme} from '@unseenco/backstage/studio/styles/studioColorScheme'
import {themeAccent} from '@unseenco/backstage/studio/styles/theme'
import {startTour} from '@unseenco/backstage/studio/tour/tourState'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {detailPanelId} from '@unseenco/backstage/studio/panels/BasePanel/mergedPanesState'
import CombinePanesButton from '@unseenco/backstage/studio/panels/BasePanel/CombinePanesButton'
import {STUDIO_PROJECT_ID} from '@unseenco/backstage/studio/panels/OutlinePanel/outlinePanelUtils'
import {FixedSettingValue, SettingControl} from './SettingControl'
import {PreviewSizesControl} from './PreviewSizesControl'
import {ShortcutsRow} from './ShortcutsDialog'
import styles from './SettingsPanel.module.css'

type Tab = 'user' | 'project'
type SimpleValue = string | number | boolean

const tabs: SegmentedOption<Tab>[] = [
  {value: 'user', label: 'You', className: styles.tab},
  {value: 'project', label: 'Project', className: styles.tab},
]

/** The ids of a tab's settings by group, both in the order they're declared. */
function groupsOf(scope: Tab): [group: string, ids: SettingId[]][] {
  const groups = new Map<string, SettingId[]>()
  for (const id of settingIds) {
    const def: SettingDef = settingDefs[id]
    if (def.scope !== scope) continue
    if (def.notInLite && isBackstageLiteStudio()) continue
    groups.set(def.group, [...(groups.get(def.group) ?? []), id])
  }
  return [...groups]
}

const loadedProjects = () =>
  Object.values(val(getStudio().projectsP)).filter(
    (p) => p.address.projectId !== STUDIO_PROJECT_ID,
  )

/** The precision the loaded projects set in code, when all of them do. */
function useNumberPrecisionFromCode(): number | undefined {
  return usePrism(() => {
    const precisions = loadedProjects().map((p) => p.config.numberPrecision)
    return precisions.every((p) => p !== undefined) ? precisions[0] : undefined
  }, [])
}

const SettingRow: React.FC<{id: SettingId; editable: boolean}> = ({
  id,
  editable,
}) => {
  const def: SettingDef = settingDefs[id]
  const source = usePrism(() => settingSource(id), [id])
  const setting = useSetting(id)
  const precisionFromCode = useNumberPrecisionFromCode()
  const theme = useVal(studioTheme)
  const colorScheme = useStudioColorScheme()
  const fromCode =
    id === 'numberPrecision' && precisionFromCode !== undefined
      ? precisionFromCode
      : source === 'code'
        ? setting
        : source === 'theme'
          ? (themeAccent(theme, colorScheme) ?? setting)
          : undefined
  const canEdit = editable && fromCode === undefined
  const projectSizes = useSetting('previewSizes')
  const isList = def.type === 'previewSizes'

  return (
    <div
      className={styles.row}
      data-setting={id}
      data-stacked={isList ? '' : undefined}
    >
      <div className={styles.text}>
        <span className={styles.label}>
          {def.label}
          {canEdit && source === 'stored' && !isList && (
            <Tooltip content="Back to the default">
              <IconButton
                label={`Reset ${def.label}`}
                size="sm"
                className={styles.reset}
                onClick={() => void saveSetting(id, undefined)}
              >
                <ArrowClockwise />
              </IconButton>
            </Tooltip>
          )}
        </span>
        <span className={styles.hint}>
          {fromCode === undefined
            ? def.hint
            : source === 'theme'
              ? 'Set by the theme.'
              : 'Set in your code.'}
        </span>
      </div>
      {isList ? (
        <PreviewSizesControl
          value={setting as PreviewSizes}
          inherited={id === 'ownPreviewSizes' ? projectSizes : undefined}
          onChange={
            canEdit ? (value) => void saveSetting(id, value) : undefined
          }
        />
      ) : (
        <div className={styles.control}>
          {canEdit ? (
            <SettingControl
              def={def}
              value={setting as SimpleValue}
              onChange={(value) =>
                void saveSetting(id, value as typeof setting)
              }
              onPreview={(value) => previewSetting(id, value as typeof setting)}
            />
          ) : (
            <FixedSettingValue
              def={def}
              value={(fromCode ?? setting) as SimpleValue}
            />
          )}
        </div>
      )}
    </div>
  )
}

const Group: React.FC<{name: string; children: React.ReactNode}> = ({
  name,
  children,
}) => (
  <section className={styles.group} aria-label={name}>
    <h3 className={styles.groupName}>{name}</h3>
    {children}
  </section>
)

/** Why the project's settings can't be changed here, or `undefined`. */
function readOnlyReason(status: DevServerStatus): string | undefined {
  switch (status.state) {
    case 'disabled':
      return 'Here these come from your code. To change them, open the site locally with the dev server running.'
    case 'checking':
    case 'absent':
      return 'No dev server found. The dev server saves these settings, so start it to change them.'
    case 'connected':
      if (status.configError) return status.configError
      if (!status.settings) {
        return 'This dev server can’t save settings yet. Update @unseenco/backstage and restart it.'
      }
      if (!status.settingsWritable) {
        return 'The dev server’s config is set in code, so change these there.'
      }
      return undefined
  }
}

const FixedRow: React.FC<{label: string; hint?: string; value: string}> = ({
  label,
  hint,
  value,
}) => (
  <div className={styles.row}>
    <div className={styles.text}>
      <span className={styles.label}>{label}</span>
      {hint && <span className={styles.hint}>{hint}</span>}
    </div>
    <span className={styles.fixed}>{value}</span>
  </div>
)

const ProjectTab: React.FC = () => {
  const status = useVal(devServerStatus.pointer) as DevServerStatus
  const connected = status.state === 'connected'
  const reason = readOnlyReason(status)
  const projectIds = usePrism(
    () => loadedProjects().map((p) => p.address.projectId),
    [],
  )

  return (
    <>
      <div className={styles.notes}>
        <p className={styles.note}>
          {reason ??
            'Saved in backstage.config.json, for everyone on the project.'}
        </p>
        {connected && status.settingsError && (
          <p className={styles.note} role="alert">
            Ignored in backstage.config.json: {status.settingsError}
          </p>
        )}
      </div>
      {groupsOf('project').map(([name, ids]) => (
        <Group key={name} name={name}>
          {ids.map((id) => (
            <SettingRow key={id} id={id} editable={reason === undefined} />
          ))}
        </Group>
      ))}
      <Group name="Dev server">
        <FixedRow
          label="Connection"
          value={
            connected
              ? status.url
              : status.state === 'disabled'
                ? 'Off'
                : 'Not found'
          }
        />
        {connected &&
          status.files &&
          projectIds.map((projectId) => (
            <FixedRow
              key={projectId}
              label="State file"
              hint={projectId}
              value={status.files?.[projectId] ?? 'Not in the config'}
            />
          ))}
      </Group>
    </>
  )
}

const UserTab: React.FC = () => {
  // A theme for one colour mode leaves nothing to pick.
  const modeIsLocked = useVal(lockedColorScheme) !== undefined
  return (
    <>
      <p className={styles.note}>
        Only for you: saved in this browser, for this address.
      </p>
      {groupsOf('user').map(([name, ids]) => (
        <Group key={name} name={name}>
          {ids.map((id) =>
            id === 'colorScheme' && modeIsLocked ? null : (
              <SettingRow key={id} id={id} editable />
            ),
          )}
        </Group>
      ))}
      <Group name="Help">
        <div className={styles.row}>
          <div className={styles.text}>
            <span className={styles.label}>Tour of Studio</span>
            <span className={styles.hint}>Shows the main parts in turn.</span>
          </div>
          <Button data-testid="SettingsPanel-StartTour" onClick={startTour}>
            Start tour
          </Button>
        </div>
      </Group>
    </>
  )
}

const SettingsPanelBody: React.FC<{docked: boolean}> = ({docked}) => {
  const visible = useVal(getStudio().atomP.ahistoric.pinDetails) !== false
  const panel = usePanel()
  const [headNode, setHeadNode] = useState<HTMLDivElement | null>(null)
  const isDragging = usePaneDrag(headNode, !docked)
  const layer = useFloatingPaneLayer(floatingPaneBaseZIndex.propsPanel, !docked)
  const [tab, setTab] = useState<Tab>('user')

  return (
    <aside
      className={styles.panel}
      aria-label="Settings"
      data-testid="SettingsPanel"
      data-docked={docked ? '' : undefined}
      data-pane-card={docked ? undefined : ''}
      data-hidden={visible ? undefined : ''}
      style={
        docked
          ? {zIndex: panelZIndexes.propsPanel}
          : {zIndex: layer.zIndex, ...floatingCardStyle(panel)}
      }
      onPointerDownCapture={layer.onPointerDownCapture}
    >
      {!docked && <PanelResizers />}
      <div
        ref={setHeadNode}
        className={cx(styles.head, !docked && dragZoneClassName)}
        data-pane-bar={docked ? undefined : ''}
        data-dragging={isDragging || undefined}
      >
        {!docked && <PaneGrip />}
        <h2 className={styles.title}>Settings</h2>
        <CombinePanesButton />
        <Tooltip content="Close settings">
          <IconButton
            label="Close settings"
            size="sm"
            data-testid="SettingsPanel-CloseButton"
            onClick={() => toggleSettingsPane(false)}
          >
            <Close />
          </IconButton>
        </Tooltip>
      </div>
      <div className={styles.tabs}>
        <SegmentedControl
          className={styles.seg}
          aria-label="Whose settings"
          value={tab}
          onChange={(next: Tab) => setTab(next)}
          options={tabs}
        />
      </div>
      <ScrollArea className={styles.body} key={tab}>
        <div className={styles.groups}>
          <ShortcutsRow />
          {tab === 'user' ? <UserTab /> : <ProjectTab />}
        </div>
      </ScrollArea>
    </aside>
  )
}

/** Takes the details pane's slot while open, floating and docked. */
const SettingsPanel: React.FC = () => {
  const {fillsSlot: isDocked, detailsWidth, viewportHeight} = useLayoutMode()
  return (
    <BasePanel
      panelId={detailPanelId}
      defaultPosition={defaultPosition}
      minDims={minDims}
      overrideDims={
        isDocked
          ? {width: detailsWidth, height: viewportHeight, left: 0, top: 0}
          : undefined
      }
      positionUnit="px"
    >
      <SettingsPanelBody docked={isDocked} />
    </BasePanel>
  )
}

export default SettingsPanel
