import React, {useState} from 'react'
import {
  AlertDialog,
  Button,
  Caret,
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
import {Section, SpecGrid, stateCells} from './Spec'
import type {SpecRow} from './Spec'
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

export const SegmentedSection: React.FC = () => {
  const sizes = ['toolbar', 'row', 'bare'] as const
  const segCells = (size: typeof sizes[number], iconOnly: boolean) =>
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
      note="The first option is selected, so the selected column is the default one. Pins sit on the second option; disabled disables the whole control."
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
