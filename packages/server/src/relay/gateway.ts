/**
 * The Worker's side of the relay: finds an account's Durable Object and talks
 * to it. `createRelayGateway` is what the versions handler needs (accept a
 * tab, close sockets); `createRelayClient` is what the connector needs (list
 * tabs, choose one, call it).
 */
import type {RelayGateway} from '../handler'
import type {
  RelayCallRequest,
  RelayCallResponse,
  RelayTabsResponse,
} from './accountRelay'

/** The part of a Durable Object namespace binding this uses. */
export interface RelayNamespaceLike {
  idFromName(name: string): unknown
  get(id: unknown): {fetch(request: Request): Promise<Response>}
}

const stubOf = (ns: RelayNamespaceLike, accountId: string) =>
  ns.get(ns.idFromName(accountId))

async function post<T>(
  ns: RelayNamespaceLike,
  accountId: string,
  path: string,
  body: unknown,
): Promise<T> {
  const res = await stubOf(ns, accountId).fetch(
    new Request(`https://relay${path}`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  )
  if (!res.ok) throw new Error(`The relay answered ${res.status}`)
  return (await res.json()) as T
}

export function createRelayGateway(ns: RelayNamespaceLike): RelayGateway {
  return {
    connect(request, who) {
      return stubOf(ns, who.accountId).fetch(
        new Request('https://relay/connect', {
          // Only what the relay needs, never the page's own headers.
          headers: {
            upgrade: 'websocket',
            'x-relay-who': JSON.stringify({
              personId: who.personId,
              siteId: who.siteId,
              authSessionId: who.authSessionId,
              expiresAt: who.expiresAt,
            }),
          },
        }),
      )
    },
    async disconnect(accountId, match) {
      await post(ns, accountId, '/close', match)
    },
  }
}

export interface RelayClient {
  tabs(accountId: string, personId: string): Promise<RelayTabsResponse>
  /** `true` if the tab is open in that account's relay. */
  choose(accountId: string, personId: string, tabId?: string): Promise<boolean>
  call(accountId: string, request: RelayCallRequest): Promise<RelayCallResponse>
}

export function createRelayClient(ns: RelayNamespaceLike): RelayClient {
  return {
    tabs: (accountId, personId) => post(ns, accountId, '/tabs', {personId}),
    async choose(accountId, personId, tabId) {
      return (
        await post<{found: boolean}>(ns, accountId, '/choose', {
          personId,
          tabId,
        })
      ).found
    },
    call: (accountId, request) => post(ns, accountId, '/call', request),
  }
}
