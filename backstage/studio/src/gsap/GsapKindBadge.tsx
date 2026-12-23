import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {getAnimationEntryForSheetObject} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {
  ANIMATION_LIBRARY_DISPLAY_NAMES,
  SCROLL_CONTROLLER_DISPLAY_NAMES,
} from '@unseenco/backstage-shared/animationLibraries/libraryNames'
import type {AnimationLibraryId} from '@unseenco/backstage-shared/animationLibraries/types'
import {
  isGsapScrollTriggerSheetObjectKey,
  isGsapSheetObjectKey,
  libraryForSheetObjectKey,
} from '@unseenco/backstage-shared/gsap/gsapSheetObjectKey'
import React from 'react'
import styles from './GsapKindBadge.module.css'

type GsapKindBadgeKind = 'TW' | 'TL' | 'ST'

const BADGE_WIDTH = 16
const BADGE_HEIGHT = 14

export const GsapKindBadge: React.FC<{
  kind: GsapKindBadgeKind
  /** Defaults to GSAP. */
  library?: AnimationLibraryId
}> = ({kind, library = 'gsap'}) => (
  <KindBadge title={gsapKindBadgeTitle(kind, library)}>
    {/* Anime.js calls its scroll controller an observer. */}
    {kind === 'ST' && library === 'animejs' ? 'SO' : kind}
  </KindBadge>
)

/** Two letters in a box before a row's label, for what kind of thing it is. */
const KindBadge: React.FC<{title: string; children: string}> = ({
  title,
  children,
}) => (
  <svg
    className={styles.badge}
    width={BADGE_WIDTH}
    height={BADGE_HEIGHT}
    viewBox={`0 0 ${BADGE_WIDTH} ${BADGE_HEIGHT}`}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-label={title}
  >
    <title>{title}</title>
    <rect
      x="0.5"
      y="0.5"
      width={BADGE_WIDTH - 1}
      height={BADGE_HEIGHT - 1}
      rx="3"
      strokeWidth="1"
    />
    <text
      x={BADGE_WIDTH / 2}
      y={BADGE_HEIGHT / 2}
      textAnchor="middle"
      dominantBaseline="central"
    >
      {children}
    </text>
  </svg>
)

function gsapKindBadgeTitle(
  kind: GsapKindBadgeKind,
  library: AnimationLibraryId,
): string {
  const name = ANIMATION_LIBRARY_DISPLAY_NAMES[library]
  switch (kind) {
    case 'TW':
      // Anime.js has one `animate()`, so "tween" would be a GSAP-ism there.
      return library === 'gsap' ? `${name} tween` : `${name} animation`
    case 'TL':
      return `${name} timeline`
    case 'ST':
      return `${name} ${SCROLL_CONTROLLER_DISPLAY_NAMES[library]}`
  }
}

/** The library a sheet object's outline proxy belongs to (GSAP when unknown). */
export function libraryOfSheetObject(
  sheetObject: SheetObject,
): AnimationLibraryId {
  return libraryForSheetObjectKey(sheetObject.address.objectKey) ?? 'gsap'
}

export function gsapKindBadgeForSheetObject(
  sheetObject: SheetObject,
): GsapKindBadgeKind | null {
  const objectKey = sheetObject.address.objectKey
  if (!isGsapSheetObjectKey(objectKey)) {
    return null
  }
  if (isGsapScrollTriggerSheetObjectKey(objectKey)) {
    return 'ST'
  }
  const entry = getAnimationEntryForSheetObject(sheetObject)
  if (entry?.kind === 'timeline') {
    return 'TL'
  }
  return 'TW'
}

export function gsapKindBadgeForClipHasTimelineChildren(
  hasTimelineChildren: boolean,
): GsapKindBadgeKind {
  return hasTimelineChildren ? 'TL' : 'TW'
}

export function renderGsapListLabel(
  kind: GsapKindBadgeKind | null,
  text: React.ReactNode,
  library?: AnimationLibraryId,
): React.ReactNode {
  if (!kind) return text
  return (
    <span className={styles.labelRow}>
      <GsapKindBadge kind={kind} library={library} />
      <span>{text}</span>
    </span>
  )
}

/** An animation clip's label, with its badge. */
export const renderSequenceClipLabel = (text: string): React.ReactNode => (
  <span className={styles.labelRow}>
    <KindBadge title="Animation clip">CL</KindBadge>
    <span>{text}</span>
  </span>
)
