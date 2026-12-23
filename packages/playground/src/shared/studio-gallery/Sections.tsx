import React, {useMemo, useRef, useState} from 'react'
import {
  AlertDialog,
  Button,
  Caret,
  Checkbox,
  Chip,
  CloseIcon,
  ContextMenu,
  Dialog,
  DialogClose,
  FieldLabel,
  IconButton,
  Kbd,
  Menu,
  MenuHeader,
  MenuItem,
  MenuSeparator,
  Popover,
  PopoverBody,
  PopoverFoot,
  PopoverHead,
  PopoverSurface,
  ScrollArea,
  SearchInput,
  SegmentedControl,
  TextArea,
  TextInput,
  Tooltip,
  TooltipContent,
} from '@unseenco/backstage/studio/primitives'
import type {
  ButtonVariant,
  PinnedState,
} from '@unseenco/backstage/studio/primitives'
import CurveSegmentEditor from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/BasicKeyframedTrack/KeyframeEditor/CurveEditorPopover/CurveSegmentEditor'
import EasePresetNameField from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/BasicKeyframedTrack/KeyframeEditor/CurveEditorPopover/EasePresetNameField'
import EasingSettings from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/BasicKeyframedTrack/KeyframeEditor/CurveEditorPopover/EasingSettings'
import easingStyles from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/BasicKeyframedTrack/KeyframeEditor/CurveEditorPopover/CurveEditorPopover.module.css'
import type {Easing} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/BasicKeyframedTrack/KeyframeEditor/CurveEditorPopover/shared'
import BasicNumberInput from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import BasicSelect from '@unseenco/backstage/studio/uiComponents/form/BasicSelect'
import BasicStringInput from '@unseenco/backstage/studio/uiComponents/form/BasicStringInput'
import BasicToggle from '@unseenco/backstage/studio/uiComponents/form/BasicToggle'
import {RgbaColorPicker} from '@unseenco/backstage/studio/uiComponents/colorPicker'
import ImagePropEditor from '@unseenco/backstage/studio/propEditors/simpleEditors/ImagePropEditor'
import RgbaPropEditor from '@unseenco/backstage/studio/propEditors/simpleEditors/RgbaPropEditor'
import {decorateRgba} from '@unseenco/backstage-shared/utils/color'
import type {Rgba} from '@unseenco/backstage-shared/utils/color'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'
import PointerEventsHandler from '@unseenco/backstage/studio/uiComponents/PointerEventsHandler'
import {Section, SpecGrid, stateCells} from './Spec'
import type {SpecRow, StateProps} from './Spec'
import {
  BellIcon,
  ChevronDownIcon,
  CopyIcon,
  EyeIcon,
  GearIcon,
  GraphIcon,
  ListIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  TrashIcon,
} from './icons'

const noop = () => {}

/* ------------------------------------------------------------------ */

const buttonVariants: ButtonVariant[] = [
  'secondary',
  'primary',
  'ghost',
  'quiet',
  'danger',
]

export const ButtonsSection: React.FC = () => {
  const rows: SpecRow[] = [
    ...buttonVariants.map((variant) => ({
      label: variant,
      cells: stateCells((p) => (
        <Button variant={variant} {...p}>
          {variant === 'danger' ? 'Delete' : 'Save version'}
        </Button>
      )),
    })),
    ...(['remote', 'local'] as const).map((tone) => ({
      label: `tone · ${tone}`,
      cells: stateCells((p) => (
        <Button tone={tone} {...p}>
          {tone === 'remote' ? 'Accept theirs' : 'Accept mine'}
        </Button>
      )),
    })),
    {
      label: 'secondary + icon',
      cells: stateCells((p) => (
        <Button icon={<PlusIcon />} {...p}>
          New state
        </Button>
      )),
    },
  ]
  return (
    <Section title="Buttons" note="Selected sets aria-pressed.">
      <SpecGrid rows={rows} />
    </Section>
  )
}

/* ------------------------------------------------------------------ */

export const IconButtonsSection: React.FC = () => {
  const rows: SpecRow[] = [
    {
      label: 'md',
      cells: stateCells((p) => (
        <IconButton label="Settings" {...p}>
          <GearIcon />
        </IconButton>
      )),
    },
    {
      label: 'sm',
      cells: stateCells((p) => (
        <IconButton label="Settings" size="sm" {...p}>
          <GearIcon />
        </IconButton>
      )),
    },
    {
      label: 'play',
      cells: stateCells((p) => (
        <IconButton label="Play" variant="play" {...p}>
          <PlayIcon />
        </IconButton>
      )),
    },
    {
      label: 'badge',
      cells: stateCells((p) => (
        <IconButton label="Notifications" badge={3} {...p}>
          <BellIcon />
        </IconButton>
      )),
    },
  ]
  return (
    <Section title="Icon buttons">
      <SpecGrid rows={rows} />
    </Section>
  )
}

/* ------------------------------------------------------------------ */

const Seg: React.FC<{
  size: 'toolbar' | 'row' | 'bare'
  iconOnly?: boolean
  pin?: PinnedState
  disabled?: boolean
  disabledOption?: boolean
}> = ({size, iconOnly, pin, disabled, disabledOption}) => {
  const [value, setValue] = useState('a')
  return (
    <SegmentedControl
      size={size}
      value={value}
      onChange={setValue}
      disabled={disabled}
      aria-label="View"
      options={[
        {
          value: 'a',
          label: 'List',
          icon: iconOnly ? <ListIcon /> : undefined,
          iconOnly,
        },
        {
          value: 'b',
          label: 'Graph',
          icon: iconOnly ? <GraphIcon /> : undefined,
          iconOnly,
          'data-pin': pin,
        },
        {
          value: 'c',
          label: 'Preview',
          icon: iconOnly ? <EyeIcon /> : undefined,
          iconOnly,
          disabled: disabledOption,
        },
      ]}
    />
  )
}

/** Nothing selected until an option is pressed (a merge row's side). */
const EmptySeg: React.FC<{pin?: PinnedState; disabled?: boolean}> = ({
  pin,
  disabled,
}) => {
  const [value, setValue] = useState<string | null>(null)
  return (
    <SegmentedControl
      allowEmpty
      size="row"
      value={value}
      onChange={setValue}
      disabled={disabled}
      aria-label="Use value from"
      options={[
        {value: 'remote', label: 'Remote'},
        {value: 'local', label: 'Local', 'data-pin': pin},
        {value: 'published', label: 'Published'},
      ]}
    />
  )
}

export const SegmentedSection: React.FC = () => {
  const sizes = ['toolbar', 'row', 'bare'] as const
  const segCells = (size: (typeof sizes)[number], iconOnly: boolean) =>
    stateCells(
      (p) => (
        <Seg
          size={size}
          iconOnly={iconOnly}
          pin={p['data-pin']}
          disabled={p.disabled}
        />
      ),
      ['selected'],
    )
  const rows: SpecRow[] = [
    ...sizes.map((size) => ({
      label: `${size} · text`,
      cells: segCells(size, false),
    })),
    ...sizes.map((size) => ({
      label: `${size} · icons`,
      cells: segCells(size, true),
    })),
    {
      label: 'row · allowEmpty',
      cells: stateCells(
        (p) => <EmptySeg pin={p['data-pin']} disabled={p.disabled} />,
        ['selected'],
      ),
    },
    {
      label: 'disabled option',
      cells: {
        default: <Seg size="toolbar" disabledOption />,
        hover: <Seg size="row" iconOnly disabledOption />,
      },
    },
  ]
  return (
    <Section
      title="Segmented controls"
      note="The first option is selected, so the selected column is the default one (allowEmpty starts with none). Pins sit on the second option; disabled disables the whole control."
    >
      <SpecGrid
        rows={rows}
        states={['default', 'hover', 'focus', 'active', 'disabled']}
      />
    </Section>
  )
}

/* ------------------------------------------------------------------ */

const SearchDemo: React.FC<{pin?: PinnedState; disabled?: boolean}> = ({
  pin,
  disabled,
}) => {
  const [value, setValue] = useState('opacity')
  return (
    <SearchInput
      data-pin={pin}
      disabled={disabled}
      placeholder="Search properties"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onClear={() => setValue('')}
    />
  )
}

export const FieldsSection: React.FC = () => {
  const skip = ['active', 'selected'] as const
  const rows: SpecRow[] = [
    {
      label: 'TextInput · placeholder',
      cells: stateCells(
        (p) => <TextInput placeholder="Version name" {...p} />,
        skip,
      ),
    },
    {
      label: 'TextInput · value',
      cells: stateCells(
        (p) => <TextInput defaultValue="Intro sequence" {...p} />,
        skip,
      ),
    },
    {
      label: 'TextInput · icon',
      cells: stateCells(
        (p) => <TextInput icon={<EyeIcon />} defaultValue="Visible" {...p} />,
        skip,
      ),
    },
    {
      label: 'TextInput · error',
      cells: stateCells(
        (p) => <TextInput error defaultValue="not a number" {...p} />,
        skip,
      ),
    },
    {
      label: 'SearchInput · clear',
      cells: stateCells(
        (p) => <SearchDemo pin={p['data-pin']} disabled={p.disabled} />,
        skip,
      ),
    },
    {
      label: 'TextArea',
      cells: stateCells(
        (p) => (
          <TextArea
            defaultValue="A note about this version, a line or two long."
            {...p}
          />
        ),
        skip,
      ),
    },
    {
      label: 'FieldLabel + field',
      cells: stateCells(
        (p) => (
          <div className="g-stack">
            <FieldLabel aside="0–1">Opacity</FieldLabel>
            <TextInput defaultValue="0.8" {...p} />
          </div>
        ),
        skip,
      ),
    },
  ]
  return (
    <Section title="Fields">
      <SpecGrid
        rows={rows}
        states={['default', 'hover', 'focus', 'disabled']}
      />
    </Section>
  )
}

/* ------------------------------------------------------------------ */

export const ChipsSection: React.FC = () => {
  const rows: SpecRow[] = [
    {
      label: 'label + value',
      cells: stateCells((p) => <Chip label="Opacity" value="0.8" {...p} />),
    },
    {
      label: 'fill 0.4',
      cells: stateCells((p) => (
        <Chip label="Scale" value="0.4" fill={0.4} {...p} />
      )),
    },
    {
      label: 'compact',
      cells: stateCells((p) => <Chip compact label="X" value="12" {...p} />),
    },
    {
      label: 'compact + keyframed',
      cells: stateCells((p) => (
        <Chip compact keyframed label="X" value="12" {...p} />
      )),
    },
    {
      label: 'editing',
      cells: {
        default: (
          <Chip label="Opacity" value="0.8" state="editing">
            <Caret />
          </Chip>
        ),
      },
    },
    {
      label: 'dragging',
      cells: {
        default: (
          <Chip label="Opacity" value="0.62" fill={0.62} state="dragging" />
        ),
      },
    },
  ]
  return (
    <Section title="Chips">
      <SpecGrid rows={rows} />
    </Section>
  )
}

/* ------------------------------------------------------------------ */

const CheckboxDemo: React.FC<
  StateProps & {initial: boolean; indeterminate?: boolean}
> = ({initial, indeterminate, selected: _selected, ...p}) => {
  const [checked, setChecked] = useState(initial)
  return (
    <Checkbox
      aria-label="Paste values here"
      checked={checked}
      indeterminate={indeterminate}
      onCheckedChange={setChecked}
      {...p}
    />
  )
}

export const CheckboxSection: React.FC = () => {
  const skip = ['active', 'selected'] as const
  const rows: SpecRow[] = [
    {
      label: 'unchecked',
      cells: stateCells((p) => <CheckboxDemo initial={false} {...p} />, skip),
    },
    {
      label: 'checked',
      cells: stateCells((p) => <CheckboxDemo initial {...p} />, skip),
    },
    {
      label: 'indeterminate',
      cells: stateCells(
        (p) => <CheckboxDemo initial={false} indeterminate {...p} />,
        skip,
      ),
    },
  ]
  return (
    <Section
      title="Checkbox"
      note="Used by the outline while copying values to other objects."
    >
      <SpecGrid rows={rows} />
    </Section>
  )
}

/* ------------------------------------------------------------------ */

const scrollRows = Array.from({length: 24}, (_, i) => `Row ${i + 1}`)

const ScrollDemo: React.FC<{pinned?: boolean}> = ({pinned}) => (
  <div
    style={{
      height: 140,
      width: 200,
      display: 'flex',
      flexDirection: 'column',
      borderRadius: 8,
      background: 'var(--studio-panel)',
    }}
  >
    <ScrollArea grow data-pin={pinned ? 'hover' : undefined}>
      {scrollRows.map((row) => (
        <div key={row} style={{padding: '4px 10px'}}>
          {row}
        </div>
      ))}
    </ScrollArea>
  </div>
)

export const ScrollAreaSection: React.FC = () => (
  <Section
    title="Scroll area"
    note="Every Studio scroll container (the sequencer keeps its own horizontal bar). The thumb shows while the area is hovered or scrolling."
  >
    <div style={{display: 'flex', gap: 16}}>
      <ScrollDemo />
      <ScrollDemo pinned />
    </div>
  </Section>
)

/* ------------------------------------------------------------------ */

export const KbdSection: React.FC = () => (
  <Section title="Kbd">
    <div className="g-kbds">
      <Kbd>⌘S</Kbd>
      <Kbd>Shift+D</Kbd>
      <Kbd>Esc</Kbd>
    </div>
  </Section>
)

/* ------------------------------------------------------------------ */

export const TooltipSection: React.FC = () => (
  <Section
    title="Tooltip"
    note="Open tooltips are controlled with open. Hover the row below to try the live ones."
  >
    <div className="g-stage">
      <div className="g-tipcell">
        <span className="g-caption">plain</span>
        <Tooltip open content="Save version">
          <Button>Plain</Button>
        </Tooltip>
      </div>
      <div className="g-tipcell">
        <span className="g-caption">with shortcut</span>
        <Tooltip open content="Save version" shortcut="⌘S">
          <Button>Shortcut</Button>
        </Tooltip>
      </div>
      <div className="g-tipcell" style={{minHeight: 160}}>
        <span className="g-caption">rich, wrapped</span>
        <Tooltip
          open
          wrap
          content={
            <TooltipContent title="Snap to keyframes">
              Moves the playhead to the nearest keyframe on the selected track,
              so values line up exactly.
            </TooltipContent>
          }
        >
          <Button>Rich</Button>
        </Tooltip>
      </div>
    </div>
    <div className="g-live">
      <span className="g-caption">live: hover or focus</span>
      <Tooltip content="Play" shortcut="Space">
        <IconButton label="Play" variant="play">
          <PlayIcon />
        </IconButton>
      </Tooltip>
      <Tooltip content="Pause">
        <IconButton label="Pause">
          <PauseIcon />
        </IconButton>
      </Tooltip>
      <Tooltip content="Notifications">
        <IconButton label="Notifications" badge={3}>
          <BellIcon />
        </IconButton>
      </Tooltip>
      <Tooltip content="Settings" shortcut="⌘,">
        <IconButton label="Settings">
          <GearIcon />
        </IconButton>
      </Tooltip>
    </div>
  </Section>
)

/* ------------------------------------------------------------------ */

const menuItems = (
  <>
    <MenuHeader aside="2 items">Clip</MenuHeader>
    <MenuItem icon={<CopyIcon />} shortcut="⌘C">
      Copy
    </MenuItem>
    <MenuItem icon={<PlusIcon />} shortcut="Shift+D" data-pin="hover">
      Duplicate (hover)
    </MenuItem>
    <MenuItem data-pin="focus" shortcut="F2">
      Rename (focus)
    </MenuItem>
    <MenuItem data-pin="active">Move (active)</MenuItem>
    <MenuSeparator />
    <MenuHeader>Interpolation</MenuHeader>
    <MenuItem selected>Bezier (selected)</MenuItem>
    <MenuItem>Linear</MenuItem>
    <MenuSeparator />
    <MenuItem variant="danger" icon={<TrashIcon />}>
      Delete
    </MenuItem>
    <MenuItem disabled>Paste (disabled)</MenuItem>
  </>
)

export const MenuSection: React.FC = () => (
  <Section
    title="Menu"
    note="Rendered open (controlled, no-op onOpenChange) with a pinned state on each row. Below: a live menu and a context menu."
  >
    <div className="g-stage g-menustage">
      <Menu
        open
        onOpenChange={noop}
        modal={false}
        trigger={<Button icon={<ChevronDownIcon />}>Open menu</Button>}
      >
        {menuItems}
      </Menu>
    </div>
    <div className="g-live">
      <span className="g-caption">live</span>
      <Menu trigger={<Button icon={<ChevronDownIcon />}>Live menu</Button>}>
        {menuItems}
      </Menu>
      <ContextMenu content={menuItems}>
        <div className="g-rclick">Right-click here</div>
      </ContextMenu>
    </div>
  </Section>
)

/* ------------------------------------------------------------------ */

export const PopoverSection: React.FC = () => {
  const [open, setOpen] = useState(false)
  return (
    <Section title="Popover">
      <div className="g-stage">
        <div className="g-popstatic">
          <PopoverSurface>
            <PopoverHead
              aside={
                <IconButton label="Close" size="sm">
                  <CloseIcon />
                </IconButton>
              }
            >
              Frame rate
            </PopoverHead>
            <PopoverBody>
              Playback and export use this rate. Changing it keeps keyframe
              times in seconds.
            </PopoverBody>
            <PopoverFoot>
              <Button variant="quiet">Cancel</Button>
              <Button variant="primary">Save</Button>
            </PopoverFoot>
          </PopoverSurface>
        </div>
      </div>
      <div className="g-live">
        <span className="g-caption">live</span>
        <Popover
          open={open}
          onOpenChange={setOpen}
          trigger={<Button>Open popover</Button>}
          title="Frame rate"
          closeButton
          arrow
          width={318}
          footer={
            <>
              <Button variant="quiet" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={() => setOpen(false)}>
                Save
              </Button>
            </>
          }
        >
          Playback and export use this rate. Changing it keeps keyframe times in
          seconds.
        </Popover>
      </div>
    </Section>
  )
}

/* ------------------------------------------------------------------ */

const easingDemos: Array<[caption: string, easing: Easing]> = [
  ['curve', [0.2, 0.9, 0.3, 1.1]],
  ['spring', {type: 'spring', bounce: 0.5}],
  ['bounce', {type: 'bounce', count: 3, height: 0.25}],
  ['hold', 'hold'],
]

export const EasingSection: React.FC = () => (
  <Section
    title="Easing"
    note="The lower half of the popover for the line between two keyframes: the curve, its numbers or code, and the row that names a new preset. The popover itself needs a running Studio."
  >
    <PointerEventsHandler>
      <div className="g-stage">
        {easingDemos.map(([caption, easing]) => (
          <EasingDemo key={caption} caption={caption} initial={easing} />
        ))}
        <div className="g-popstatic">
          <span className="g-caption">naming a preset</span>
          <PopoverSurface>
            <PopoverBody style={{paddingTop: 14}}>
              <EasePresetNameField onSubmit={noop} onCancel={noop} />
            </PopoverBody>
          </PopoverSurface>
        </div>
      </div>
    </PointerEventsHandler>
  </Section>
)

const EasingDemo: React.FC<{caption: string; initial: Easing}> = ({
  caption,
  initial,
}) => {
  const [easing, setEasing] = useState(initial)
  return (
    <div className="g-popstatic">
      <span className="g-caption">{caption}</span>
      <PopoverSurface>
        <PopoverBody style={{paddingTop: 14}}>
          <div className={easingStyles.canvas} style={{height: 138}}>
            <CurveSegmentEditor
              easing={easing}
              otherEasings={[]}
              clampValues={false}
              onCurveChange={setEasing}
              onCancelCurveChange={() => setEasing(initial)}
            />
          </div>
          <div className={easingStyles.settings}>
            <EasingSettings
              easing={easing}
              duration={1.4}
              onChange={setEasing}
            />
          </div>
        </PopoverBody>
      </PopoverSurface>
    </div>
  )
}

/* ------------------------------------------------------------------ */

export const DialogSection: React.FC = () => {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [alertOpen, setAlertOpen] = useState(false)
  return (
    <Section title="Dialog">
      <div className="g-stage">
        <Button onClick={() => setDialogOpen(true)}>Open dialog</Button>
        <Button variant="danger" onClick={() => setAlertOpen(true)}>
          Open alert dialog
        </Button>
      </div>
      <Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Access key"
        description="Paste the key from your Backstage dashboard."
        footer={
          <>
            <DialogClose>
              <Button variant="quiet">Cancel</Button>
            </DialogClose>
            <Button variant="primary" onClick={() => setDialogOpen(false)}>
              Save
            </Button>
          </>
        }
      >
        <TextInput placeholder="bk_live_…" />
      </Dialog>
      <AlertDialog
        open={alertOpen}
        onOpenChange={setAlertOpen}
        title="Clear state?"
        description="All local changes are discarded. This can't be undone."
        footer={
          <>
            <DialogClose>
              <Button variant="quiet">Cancel</Button>
            </DialogClose>
            <Button variant="danger" onClick={() => setAlertOpen(false)}>
              Clear state
            </Button>
          </>
        }
      />
    </Section>
  )
}

/* ------------------------------------------------------------------ */

const swatchSvg = (colors: [string, string, string]) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><defs><linearGradient id="g" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${colors[0]}"/><stop offset=".55" stop-color="${colors[1]}"/><stop offset="1" stop-color="${colors[2]}"/></linearGradient></defs><rect width="40" height="40" fill="url(#g)"/></svg>`,
  )}`

/** A chip stand-in: click anywhere on it reaches the control, as in a Details row. */
const GChip: React.FC<{
  label?: string
  flush?: boolean
  children: (
    hostClickRef: React.MutableRefObject<
      ((e: React.MouseEvent) => void) | null
    >,
  ) => React.ReactNode
}> = ({label, flush, children}) => {
  const hostClickRef = useRef<((e: React.MouseEvent) => void) | null>(null)
  return (
    <div
      className="g-chip"
      data-detail-prop-chip=""
      data-flush={flush ? '' : undefined}
      onClick={(e) => hostClickRef.current?.(e)}
    >
      {label && <span className="g-lbl">{label}</span>}
      {children(hostClickRef)}
    </div>
  )
}

const GProp: React.FC<{caption: string; children: React.ReactNode}> = ({
  caption,
  children,
}) => (
  <div className="g-prop">
    <span className="g-caption">{caption}</span>
    {children}
  </div>
)

const numberNudge = ({deltaX}: {deltaX: number}) => deltaX * 0.01

const NumberDemo: React.FC<{
  initial: number
  range?: [number, number]
  label?: string
}> = ({initial, range, label}) => {
  const [value, setValue] = useState(initial)
  return (
    <BasicNumberInput
      value={value}
      temporarilySetValue={setValue}
      discardTemporaryValue={noop}
      permanentlySetValue={setValue}
      range={range}
      label={label}
      embedded={!!label}
      nudge={numberNudge}
    />
  )
}

const StringDemo: React.FC<{
  initial: string
  variant?: 'embedded' | 'field'
}> = ({initial, variant}) => {
  const [value, setValue] = useState(initial)
  return (
    <BasicStringInput
      value={value}
      variant={variant}
      temporarilySetValue={setValue}
      discardTemporaryValue={noop}
      permanentlySetValue={setValue}
    />
  )
}

const makeEditingTools = <T,>(set: (v: T) => void) => ({
  temporarilySetValue: set,
  discardTemporaryValue: noop,
  permanentlySetValue: set,
  getAssetUrl: () => swatchSvg(['#9fb6d6', '#e9dcc5', '#5e5a52']),
  createAsset: async (blob: Blob) => (blob as File).name ?? 'upload.png',
})

const ColourDemo: React.FC<{
  initial: Rgba
  hostClickRef: React.MutableRefObject<((e: React.MouseEvent) => void) | null>
}> = ({initial, hostClickRef}) => {
  const [value, setValue] = useState(() => decorateRgba(initial))
  const tools = useMemo(
    () => makeEditingTools((v: Rgba) => setValue(decorateRgba(v))),
    [],
  )
  return (
    <RgbaPropEditor
      propConfig={{type: 'rgba'} as $FixMe}
      editingTools={tools as $FixMe}
      value={value}
      hostClickRef={hostClickRef}
    />
  )
}

const ImageDemo: React.FC<{
  initial: string | undefined
  hostClickRef: React.MutableRefObject<((e: React.MouseEvent) => void) | null>
}> = ({initial, hostClickRef}) => {
  const [value, setValue] = useState({type: 'image', id: initial})
  const tools = useMemo(
    () => makeEditingTools((v: typeof value) => setValue(v)),
    [],
  )
  return (
    <ImagePropEditor
      propConfig={{type: 'image'} as $FixMe}
      editingTools={tools as $FixMe}
      value={value as $FixMe}
      hostClickRef={hostClickRef}
    />
  )
}

/** Two objects' values behind one control, as when both are selected. */
function useTwo<T>(a: T, b: T) {
  const [values, setValues] = useState([a, b])
  const start = useRef(values)
  const setBoth = (v: T) => setValues([v, v])
  return {
    value: values[0],
    mixed: JSON.stringify(values[0]) !== JSON.stringify(values[1]),
    setBoth,
    offset: {
      temporarilyOffset: (delta: number) => {
        setValues(start.current.map((v) => ((v as number) + delta) as T))
      },
      permanentlyOffset: (delta: number) => {
        start.current = start.current.map((v) => ((v as number) + delta) as T)
        setValues(start.current)
      },
    },
    note: values
      .map((v) => (typeof v === 'number' ? v.toFixed(2) : String(v)))
      .join(' and '),
  }
}

const MixedNumberDemo: React.FC<{label: string; range?: [number, number]}> = ({
  label,
  range,
}) => {
  const two = useTwo(0.2, 0.5)
  return (
    <GProp caption={`Number${range ? ' · range' : ''}: ${two.note}`}>
      <GChip flush>
        {() => (
          <BasicNumberInput
            value={two.value}
            mixed={two.mixed ? two.offset : undefined}
            temporarilySetValue={two.setBoth}
            discardTemporaryValue={noop}
            permanentlySetValue={two.setBoth}
            range={range}
            label={label}
            embedded
            nudge={numberNudge}
          />
        )}
      </GChip>
    </GProp>
  )
}

export const MixedSection: React.FC = () => {
  const name = useTwo('Pie', 'Cake')
  const flag = useTwo(true, false)
  const choice = useTwo<'a' | 'b' | 'c'>('a', 'c')
  const colour = useTwo<Rgba>(
    {r: 0.2, g: 0.5, b: 1, a: 1},
    {r: 1, g: 0.5, b: 0.2, a: 1},
  )
  const image = useTwo(
    {type: 'image', id: 'a.png'},
    {type: 'image', id: 'b.png'},
  )
  return (
    <Section
      title="Mixed values"
      note="What the controls show for several selected objects whose values differ. Dragging a number moves each value by the same amount; anything else sets them all."
    >
      <PointerEventsHandler>
        <div className="g-props">
          <MixedNumberDemo label="x" />
          <MixedNumberDemo label="opacity" range={[0, 1]} />
          <GProp caption="String">
            <GChip label="name">
              {() => (
                <BasicStringInput
                  value={name.value}
                  mixed={name.mixed}
                  temporarilySetValue={name.setBoth}
                  discardTemporaryValue={noop}
                  permanentlySetValue={name.setBoth}
                />
              )}
            </GChip>
          </GProp>
          <GProp caption="Boolean">
            <GChip label="bool">
              {() => (
                <BasicToggle
                  value={flag.mixed ? null : flag.value}
                  onChange={flag.setBoth}
                />
              )}
            </GChip>
          </GProp>
          <GProp caption="String literal · menu">
            <GChip label="testLiteral">
              {() => (
                <BasicSelect
                  value={choice.mixed ? null : choice.value}
                  onChange={choice.setBoth}
                  options={literalOptions}
                />
              )}
            </GChip>
          </GProp>
          <GProp caption="Colour">
            <GChip label="color">
              {(ref) => (
                <RgbaPropEditor
                  propConfig={{type: 'rgba'} as $FixMe}
                  editingTools={makeEditingTools(colour.setBoth) as $FixMe}
                  value={decorateRgba(colour.value)}
                  mixed={colour.mixed}
                  hostClickRef={ref}
                />
              )}
            </GChip>
          </GProp>
          <GProp caption="Image">
            <GChip label="map">
              {(ref) => (
                <ImagePropEditor
                  propConfig={{type: 'image'} as $FixMe}
                  editingTools={makeEditingTools(image.setBoth) as $FixMe}
                  value={image.value as $FixMe}
                  mixed={image.mixed}
                  hostClickRef={ref}
                />
              )}
            </GChip>
          </GProp>
        </div>
      </PointerEventsHandler>
    </Section>
  )
}

const literalOptions: Record<'a' | 'b' | 'c', string> = {
  a: 'Option A',
  b: 'Option B',
  c: 'Option C',
}

export const PropControlsSection: React.FC = () => {
  const [flag, setFlag] = useState(false)
  const [choice, setChoice] = useState<'a' | 'b' | 'c'>('a')
  const [segChoice, setSegChoice] = useState<'a' | 'b' | 'c'>('b')
  const [picker, setPicker] = useState({r: 0.2, g: 0.5, b: 1, a: 1})
  const segOptions = (
    Object.keys(literalOptions) as Array<'a' | 'b' | 'c'>
  ).map((value) => ({value, label: literalOptions[value]}))

  return (
    <Section
      title="Prop controls"
      note="The controls of a Details row in a chip stand-in (the real row owns the chip). Number controls fill the chip edge to edge; the rest are the value, right-aligned. Drag the numbers, edit the text, click a chip anywhere, drop an image on the image chips."
    >
      <PointerEventsHandler>
        <div className="g-props">
          <GProp caption="Number · range">
            <GChip flush>
              {() => (
                <NumberDemo initial={0.64} range={[0, 1]} label="opacity" />
              )}
            </GChip>
          </GProp>
          <GProp caption="Number · range, near the end">
            <GChip flush>
              {() => (
                <NumberDemo initial={0.96} range={[0, 1]} label="roughness" />
              )}
            </GChip>
          </GProp>
          <GProp caption="Number · no range">
            <GChip flush>{() => <NumberDemo initial={10} label="$" />}</GChip>
          </GProp>
          <GProp caption="String">
            <GChip label="name">{() => <StringDemo initial="Pie" />}</GChip>
          </GProp>
          <GProp caption="Boolean">
            <GChip label="bool">
              {(ref) => {
                ref.current = () => setFlag((f) => !f)
                return <BasicToggle value={flag} onChange={setFlag} />
              }}
            </GChip>
          </GProp>
          <GProp caption="String literal · menu">
            <GChip label="testLiteral">
              {() => (
                <BasicSelect
                  value={choice}
                  onChange={setChoice}
                  options={literalOptions}
                />
              )}
            </GChip>
          </GProp>
          <GProp caption="String literal · segmented">
            <GChip label="mode">
              {() => (
                <SegmentedControl<'a' | 'b' | 'c'>
                  size="row"
                  value={segChoice}
                  onChange={setSegChoice}
                  options={segOptions}
                />
              )}
            </GChip>
          </GProp>
          <GProp caption="Colour (click to open the picker)">
            <GChip label="color">
              {(ref) => (
                <ColourDemo
                  initial={{r: 0.2, g: 0.5, b: 1, a: 1}}
                  hostClickRef={ref}
                />
              )}
            </GChip>
          </GProp>
          <GProp caption="Colour · translucent">
            <GChip label="tint">
              {(ref) => (
                <ColourDemo
                  initial={{r: 0.2, g: 0.5, b: 1, a: 0.6}}
                  hostClickRef={ref}
                />
              )}
            </GChip>
          </GProp>
          <GProp caption="Image · empty">
            <GChip label="map">
              {(ref) => <ImageDemo initial={undefined} hostClickRef={ref} />}
            </GChip>
          </GProp>
          <GProp caption="Image · filled (delete on hover)">
            <GChip label="envMap">
              {(ref) => <ImageDemo initial="studio.hdr" hostClickRef={ref} />}
            </GChip>
          </GProp>
          <GProp caption="Standalone number (sequencer popovers)">
            <NumberDemo initial={12.5} />
          </GProp>
          <GProp caption="Standalone string · variant=field">
            <StringDemo initial="Intro marker" variant="field" />
          </GProp>
          <GProp caption="Colour picker (in a popover)">
            <div className="g-popbox">
              <RgbaColorPicker
                color={picker}
                temporarilySetValue={setPicker}
                permanentlySetValue={setPicker}
                discardTemporaryValue={noop}
              />
            </div>
          </GProp>
        </div>
      </PointerEventsHandler>
    </Section>
  )
}

/* ------------------------------------------------------------------ */

/** Plain HTML with the classes extension panes can use (`paneClasses.ts`). */
export const PaneClassesSection: React.FC = () => {
  const attrs = ({selected, ...p}: StateProps) => ({
    ...p,
    'aria-pressed': selected,
  })
  const rows: SpecRow[] = [
    ...[undefined, ...buttonVariants.slice(1)].map((variant) => ({
      label: variant ? `bs-button · ${variant}` : 'bs-button',
      cells: stateCells((p) => (
        <button className="bs-button" data-variant={variant} {...attrs(p)}>
          Shuffle
        </button>
      )),
    })),
    {
      label: 'bs-icon-button',
      cells: stateCells((p) => (
        <button className="bs-icon-button" aria-label="Settings" {...attrs(p)}>
          <GearIcon />
        </button>
      )),
    },
    {
      label: 'bs-input',
      cells: stateCells(
        ({selected, ...p}) => (
          <input
            className="bs-input"
            aria-label="Search"
            placeholder="Search"
            {...p}
          />
        ),
        ['active', 'selected'],
      ),
    },
    {
      label: 'bs-segmented',
      cells: {
        default: (
          <div className="bs-segmented" role="group" aria-label="View">
            <button className="bs-segmented-option" aria-pressed="true">
              Objects
            </button>
            <button className="bs-segmented-option" aria-pressed="false">
              Textures
            </button>
          </div>
        ),
      },
    },
  ]
  return (
    <Section
      title="Pane classes"
      note="Public CSS for extension panes, on plain HTML."
    >
      <SpecGrid rows={rows} />
      <div style={{width: 240, marginTop: 16}}>
        <div className="bs-section">bs-section, bs-scroll and bs-row</div>
        <div className="bs-scroll" role="listbox" style={{height: 90}}>
          {['Camera', 'Hero', 'Key light', 'Floor', 'Fog'].map((name) => (
            <div
              key={name}
              className="bs-row"
              role="option"
              aria-selected={name === 'Hero'}
              tabIndex={0}
            >
              {name}
            </div>
          ))}
        </div>
        <textarea className="bs-input" aria-label="Notes" rows={2} />
      </div>
    </Section>
  )
}
