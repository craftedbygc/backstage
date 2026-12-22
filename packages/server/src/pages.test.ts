import {deriveStudioTokens} from '@unseenco/backstage/studio/styles/tokens'
import {pageFontDataUrl} from './pageFont'
import {PAGE_FONT} from './pageFont.generated'
import {PAGE_TOKENS, messagePage, signInPage} from './pages'

test("the pages use Studio's token values", () => {
  expect(deriveStudioTokens()).toMatchObject(PAGE_TOKENS)
})

test('pageFont.generated.ts is up to date (run build:admin-ui)', () => {
  expect(PAGE_FONT === pageFontDataUrl()).toBe(true)
})

test('escapes text, and allows no script unless the page brings one', async () => {
  const res = messagePage('<b>Hi</b>', '<img src=x onerror=alert(1)>', 400)
  expect(res.status).toBe(400)
  const html = await res.text()
  expect(html).not.toContain('<b>Hi')
  expect(html).not.toContain('<img')
  const csp = res.headers.get('content-security-policy')!
  expect(csp).toContain("default-src 'none'")
  expect(csp).toContain("frame-ancestors 'none'")
  expect(csp).not.toContain('script-src')
})

test('a script runs under a nonce that is new for each page', async () => {
  const nonceOf = async () => {
    const res = signInPage({title: 'x', script: 'window.close()'})
    const nonce = /script-src 'nonce-([^']+)'/.exec(
      res.headers.get('content-security-policy')!,
    )![1]
    expect(await res.text()).toContain(
      `<script nonce="${nonce}">window.close()</script>`,
    )
    return nonce
  }
  expect(await nonceOf()).not.toBe(await nonceOf())
})
