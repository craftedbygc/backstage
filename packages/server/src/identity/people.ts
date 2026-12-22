import {generatePersonId} from '../crypto'
import type {GoogleProfile} from './google'
import type {IdentityStore, PersonRecord} from './types'
import {StorageConflictError} from '../storage/types'

/**
 * Who a Google sign-in is. A person exists once they have signed in with a
 * Workspace domain that an account lists (`account_domains`), or already did;
 * that domain also makes them a member of its account. Anyone else gets
 * `undefined` and no record is made.
 *
 * Removing someone: `IdentityStore.removeMembership`, from the root key's
 * `DELETE /admin/accounts/<id>/members/<personId>`. While their domain is
 * still listed, signing in again adds the membership back; unlist the domain
 * to stop that.
 */
export async function personForGoogle(
  store: IdentityStore,
  profile: GoogleProfile,
  now: string,
): Promise<PersonRecord | undefined> {
  const accountId = await store.accountForDomain(profile.hd)
  let person = await store.findPersonByIdentity('google', profile.sub)
  if (!person) {
    if (!accountId) return undefined
    const fresh: PersonRecord = {
      id: generatePersonId(),
      name: profile.name,
      email: profile.email,
      createdAt: now,
      emailVerifiedAt: now,
    }
    try {
      await store.createPerson(fresh, {
        provider: 'google',
        subject: profile.sub,
      })
      person = fresh
    } catch (e) {
      if (!(e instanceof StorageConflictError)) throw e
      // Two sign-ins at once: the other one made them.
      person = await store.findPersonByIdentity('google', profile.sub)
      if (!person) throw e
    }
  } else {
    // Every time: Claude's auto-connect goes by who last proved an address.
    const patch = {
      name: profile.name,
      email: profile.email,
      emailVerifiedAt: now,
    }
    await store.updatePerson(person.id, patch)
    person = {...person, ...patch}
  }
  if (accountId)
    await store.addMembership(
      {accountId, personId: person.id, role: 'member'},
      now,
    )
  return person
}
