import type BackstageSequence from '@unseenco/backstage/sequences/BackstageSequence'

export function toggleSequencePlayback(_seq: BackstageSequence): void {}

export function getIsPlayheadAttachedToFocusRange(): boolean {
  return false
}

export function jumpToStart(_seq: BackstageSequence): void {}

export function jumpToEnd(_seq: BackstageSequence): void {}

export function stepFrame(
  _seq: BackstageSequence,
  _direction: -1 | 1,
  _count: number = 1,
): void {}

export function jumpToKeyframe(
  _seq: BackstageSequence,
  _direction: -1 | 1,
): boolean {
  return false
}
