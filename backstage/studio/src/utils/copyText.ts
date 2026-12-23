import {notify} from '@unseenco/backstage/studio/notify'

/** Copies text, and says so when the browser doesn't allow it. */
export async function copyText(text: string): Promise<boolean> {
  try {
    // Missing on pages served over plain HTTP
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    notify.error('Couldn’t copy', `The browser didn’t allow it: ${text}`)
    return false
  }
}
