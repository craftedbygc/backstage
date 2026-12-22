/**
 * The connector's MCP backend: an agent's tool calls, as one person, reach
 * that person's own open Studio tabs through the accounts' relays. Never
 * anyone else's: every lookup starts from the person's memberships, and the
 * relay matches the person again.
 */
import {McpToolError} from '@unseenco/backstage/dev-server/mcp-core'
import type {McpBackend} from '@unseenco/backstage/dev-server/mcp-core'
import type {IdentityStore, MembershipRecord} from '../identity/types'
import type {RelayClient} from '../relay/gateway'
import type {RelayTab} from '../relay/accountRelay'
import type {Directory} from '../storage/types'

export type ConnectorBackendOptions = {
  personId: string
  /** The agent's own name for itself (display only). */
  agentName: string
  /** Only this account's tabs. Default: every account the person belongs to. */
  accountId?: string
  store: IdentityStore
  directory: Directory
  relay: RelayClient
  now?: () => Date
}

/** The memberships a token reaches: the person's, or its one account's. */
export async function reachableAccounts(
  store: IdentityStore,
  who: {personId: string; accountId?: string},
): Promise<MembershipRecord[]> {
  const memberships = await store.listMemberships(who.personId)
  return who.accountId === undefined
    ? memberships
    : memberships.filter((m) => m.accountId === who.accountId)
}

type OwnTab = RelayTab & {accountId: string}

export function createConnectorBackend(
  options: ConnectorBackendOptions,
): McpBackend {
  const {personId, store, directory, relay} = options
  const now = options.now ?? (() => new Date())

  async function audit(tool: string, outcome: string, siteId?: string) {
    try {
      await store.addAudit({
        at: now().toISOString(),
        personId,
        siteId,
        tool,
        outcome,
      })
    } catch {
      // A log that can't be written must not stop the call.
    }
  }

  /** The person's open tabs in every account in reach, and their choice. */
  async function ownTabs(): Promise<{tabs: OwnTab[]; chosen?: string}> {
    const memberships = await reachableAccounts(store, options)
    const answers = await Promise.all(
      memberships.map(async (m) => ({
        accountId: m.accountId,
        answer: await relay.tabs(m.accountId, personId),
      })),
    )
    const tabs = answers.flatMap(({accountId, answer}) =>
      answer.tabs.map((t) => ({...t, accountId})),
    )
    const chosen = answers.find((a) => a.answer.chosen)?.answer.chosen
    return {tabs, chosen}
  }

  /** The chosen tab, else the one focused most recently. */
  function pick(tabs: OwnTab[], chosen?: string): OwnTab | undefined {
    return (
      tabs.find((t) => t.tabId === chosen) ??
      [...tabs].sort(
        (a, b) =>
          b.info.focusedAt - a.info.focusedAt ||
          b.connectedAt - a.connectedAt ||
          (a.tabId < b.tabId ? -1 : 1),
      )[0]
    )
  }

  return {
    async listSessions() {
      const {tabs, chosen} = await ownTabs()
      const selected = pick(tabs, chosen)
      const siteNames = new Map<string, string>()
      for (const t of tabs)
        if (!siteNames.has(t.siteId))
          siteNames.set(
            t.siteId,
            (await directory.getSite(t.siteId))?.name ?? t.siteId,
          )
      await audit('listSessions', 'ok')
      return tabs.map((t) => ({
        sessionId: t.tabId,
        siteId: t.siteId,
        siteName: siteNames.get(t.siteId),
        pageUrl: t.info.pageUrl,
        title: t.info.title,
        projects: t.info.projects,
        focusedAt: t.info.focusedAt,
        selected: t.tabId === selected?.tabId,
      }))
    },

    async useSession(sessionId) {
      const memberships = await reachableAccounts(store, options)
      let found = false
      for (const m of memberships)
        if (await relay.choose(m.accountId, personId, sessionId)) found = true
      if (!found) {
        await audit('useSession', 'UNKNOWN_SESSION')
        throw new McpToolError(
          'UNKNOWN_SESSION',
          `No open Studio tab "${sessionId}". Use listSessions.`,
        )
      }
      await audit('useSession', 'ok')
    },

    async call(name, args) {
      const {tabs, chosen} = await ownTabs()
      const target = pick(tabs, chosen)
      if (!target) {
        await audit(name, 'NO_SESSION')
        throw new McpToolError(
          'NO_SESSION',
          'You have no Studio tab connected. Open the page with Studio, sign in there and wait for the agent indicator.',
        )
      }
      const {siteId, result} = await relay.call(target.accountId, {
        personId,
        tabId: target.tabId,
        name,
        args,
        agent: {name: options.agentName},
      })
      await audit(
        name,
        result.ok ? 'ok' : result.error.code,
        siteId ?? target.siteId,
      )
      return result
    },
  }
}
