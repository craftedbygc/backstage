export {}

// Jest runs tests in a vm context whose `Symbol.dispose` is not the one Node's
// own modules use. undici (via Miniflare) calls
// `events.addAbortListener(...)[Symbol.dispose]`, which is then `undefined`
// and later throws "removeAbortListener is not a function". Align the symbol
// with the one Node's `events` module actually uses.
{
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const {addAbortListener} = require('events')
  if (typeof addAbortListener === 'function') {
    const disposable = addAbortListener(new AbortController().signal, () => {})
    const [nodeDispose] = Object.getOwnPropertySymbols(disposable)
    if (nodeDispose && (Symbol as any).dispose !== nodeDispose) {
      Object.defineProperty(Symbol, 'dispose', {
        value: nodeDispose,
        configurable: true,
      })
    }
  }
}
