/*
 * @jest-environment jsdom
 */
import {
  accessKeyRequest,
  cancelAccessKey,
  setRemoteVersionsOption,
  signedInPerson,
  startSignIn,
  withAccess,
} from './remoteVersions'
import {RemoteVersionsError} from './types'
import type {RemoteVersionsProvider, StudioSignIn} from './types'

const person = {id: 'p', name: 'Ada', email: 'a@x.test'}

function fakeProvider(opts: {signedIn: boolean; withKeys?: boolean}) {
  let session = opts.signedIn ? 'bs_user_a_b' : undefined
  const listeners = new Set<() => void>()
  const signIn: StudioSignIn = {
    endpoint: 'https://s.test/v1',
    site: 's',
    session: () => session,
    person: () => (session ? person : undefined),
    start: jest.fn(async () => {
      session = 'bs_user_new_x'
      listeners.forEach((l) => l())
      return {ok: true as const, person}
    }),
    cancel: jest.fn(),
    signOut: async () => {},
    expire() {
      session = undefined
      listeners.forEach((l) => l())
    },
    onChange(cb) {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
  }
  const provider = {
    site: 's',
    signIn,
    accessKey: {has: () => false, set() {}},
    checkAccess: async () => ({site: {id: 's', name: 'S'}}),
  } as unknown as RemoteVersionsProvider
  return {provider, signIn}
}

afterEach(() => setRemoteVersionsOption(undefined))

describe('withAccess with sign-in', () => {
  test('a signed-in person needs no key', async () => {
    const {provider} = fakeProvider({signedIn: true})
    setRemoteVersionsOption({mode: 'remote', provider})
    expect(signedInPerson.get()).toEqual(person)
    expect(await withAccess('save', async () => 'done')).toBe('done')
    expect(accessKeyRequest.get()).toBeUndefined()
  })

  test('signed out: asks, with sign-in offered first', async () => {
    const {provider} = fakeProvider({signedIn: false})
    setRemoteVersionsOption({mode: 'remote', provider})
    const result = withAccess('save', async () => 'done')
    expect(accessKeyRequest.get()).toMatchObject({
      reason: 'save',
      canSignIn: true,
    })
    void startSignIn()
    expect(await result).toBe('done')
    expect(signedInPerson.get()).toEqual(person)
  })

  test('an expired session leads back to sign-in', async () => {
    const {provider, signIn} = fakeProvider({signedIn: true})
    setRemoteVersionsOption({mode: 'remote', provider})
    let tries = 0
    const result = withAccess('view', async () => {
      if (tries++ === 0)
        throw new RemoteVersionsError('unauthorized', 'no', 401)
      return 'again'
    })
    await Promise.resolve()
    await Promise.resolve()
    expect(signedInPerson.get()).toBeUndefined()
    expect(accessKeyRequest.get()).toMatchObject({canSignIn: true})
    void startSignIn()
    expect(await result).toBe('again')
    expect(signIn.start).toHaveBeenCalledTimes(1)
  })

  test('cancelling the dialog resolves undefined', async () => {
    const {provider, signIn} = fakeProvider({signedIn: false})
    setRemoteVersionsOption({mode: 'remote', provider})
    const result = withAccess('view', async () => 'x')
    cancelAccessKey()
    expect(await result).toBeUndefined()
    expect(signIn.cancel).toHaveBeenCalled()
  })

  test('a provider without sign-in behaves as before', async () => {
    let key: string | undefined
    const provider = {
      site: 's',
      accessKey: {has: () => !!key, set: (k: string | undefined) => (key = k)},
      checkAccess: async () => ({site: {id: 's', name: 'S'}}),
    } as unknown as RemoteVersionsProvider
    setRemoteVersionsOption({mode: 'remote', provider})
    const result = withAccess('save', async () => 'ok')
    expect(accessKeyRequest.get()).toMatchObject({canSignIn: false})
    cancelAccessKey()
    expect(await result).toBeUndefined()
  })
})
