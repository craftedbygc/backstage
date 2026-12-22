import {
  isAllowedOriginEntry,
  isOriginPattern,
  originIsAllowed,
} from './allowedOrigins'

const PREVIEWS = 'https://deploy-preview-*--acme.netlify.app'

test.each([
  'https://review.example.com',
  'http://localhost:8080',
  'http://localhost:*',
  PREVIEWS,
  'https://*--acme.netlify.app',
])('%s can be listed', (entry) => {
  expect(isAllowedOriginEntry(entry)).toBe(true)
})

test.each([
  '*',
  'https://*',
  'http://*:8080',
  'localhost*',
  'http://localhost*',
  'https://localhost:*',
  'http://127.0.0.1:*',
  'https://*.netlify.app',
  'https://deploy-preview-*.netlify.app',
  'https://deploy-*-acme.netlify.app',
  'https://*--.netlify.app',
  'https://*--acme.app',
  'https://a-*-b-*--acme.netlify.app',
  'https://x.*--acme.netlify.app',
  'http://deploy-preview-*--acme.netlify.app',
  'https://deploy-preview-*--acme.netlify.app:*',
  'https://deploy-preview-*--acme.netlify.app/',
  'https://review.example.com/path',
  'ftp://review.example.com',
  'not a url',
])('%s cannot be listed', (entry) => {
  expect(isAllowedOriginEntry(entry)).toBe(false)
  expect(isOriginPattern(entry)).toBe(false)
})

test('localhost matches any port, and nothing else', () => {
  const allowed = (o: string) => originIsAllowed(['http://localhost:*'], o)
  expect(allowed('http://localhost')).toBe(true)
  expect(allowed('http://localhost:8083')).toBe(true)
  for (const o of [
    'https://localhost:8083',
    'http://localhost.evil.com',
    'http://localhost:80.evil.com',
    'http://localhost:8083/',
    'http://evil.localhost:8083',
    'null',
  ])
    expect([o, allowed(o)]).toEqual([o, false])
})

test("previews match one site's, and nothing else", () => {
  const allowed = (o: string) => originIsAllowed([PREVIEWS], o)
  expect(allowed('https://deploy-preview-12--acme.netlify.app')).toBe(true)
  for (const o of [
    'https://acme.netlify.app',
    'https://deploy-preview---acme.netlify.app',
    'https://deploy-preview-12--other.netlify.app',
    'https://deploy-preview-12--evil--acme.netlify.app',
    'https://deploy-preview-12--acme.netlify.app.evil.com',
    'https://deploy-preview-12--acmeXnetlify.app',
    'https://deploy-preview-1.evil.com--acme.netlify.app',
    'http://deploy-preview-12--acme.netlify.app',
  ])
    expect([o, allowed(o)]).toEqual([o, false])
})

test('nothing listed allows nothing', () => {
  expect(originIsAllowed(undefined, 'http://localhost:1')).toBe(false)
  expect(originIsAllowed([], 'http://localhost:1')).toBe(false)
})
