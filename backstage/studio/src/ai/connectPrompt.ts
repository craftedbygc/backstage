// Whether the toolbar still offers "Connect Claude". Nothing else tells people
// they have to connect it themselves: an organisation adding the connector
// doesn't connect its members, unless it also turns auto-connect on. Someone
// who needn't connect it is told how to start instead.

import {Atom} from '@unseenco/backstage/dataverse'
import {remoteVersionsConfig} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import type {RemoteVersionsAccess} from '@unseenco/backstage/studio/remoteVersions/types'
import type {AiBridgeState} from './bridge'

const STORAGE_KEY = 'backstage.ai.connectPromptDone'

function readDone(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * True once an agent has reached a tab in this browser, or the person hid the
 * prompt. Remembered, as `mcpClient` is only known after a call to this page.
 */
export const connectPromptDone = new Atom<boolean>(readDone())

/**
 * What the server says about this person and Claude. Undefined: nothing known,
 * so the prompt shows every step.
 */
export const claudeSetup = new Atom<RemoteVersionsAccess['claude']>(undefined)

/** Asks again, as the person may have just connected it in another tab. */
export async function refreshClaudeSetup(): Promise<void> {
  try {
    const access = await remoteVersionsConfig.get()?.provider.checkAccess()
    if (access) claudeSetup.set(access.claude)
  } catch {
    // Keep what we had: the prompt works either way.
  }
}

export function finishConnectPrompt() {
  if (connectPromptDone.get()) return
  connectPromptDone.set(true)
  try {
    localStorage.setItem(STORAGE_KEY, '1')
  } catch {
    // Blocked storage: offered again after a reload.
  }
}

/**
 * Only on the relay, and only once it has let this tab in: that's what says the
 * person is signed in and the site has agents turned on. While the prompt is
 * open, a dropped connection doesn't take it away.
 */
export function shouldOfferConnect(
  state: AiBridgeState,
  done: boolean,
  open: boolean,
): boolean {
  return (
    !done &&
    !state.mcpClient &&
    state.transport === 'relay' &&
    (state.status === 'listening' || (open && state.status === 'retrying'))
  )
}
