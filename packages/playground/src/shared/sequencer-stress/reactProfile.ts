/**
 * With `?profile`, counts React renders by component, the way React DevTools
 * does, so a measurement can say which components render during playback or
 * scrubbing. Installs a minimal `__REACT_DEVTOOLS_GLOBAL_HOOK__`, so this
 * module must be imported before anything that loads `react-dom`.
 *
 * In the console: `stressProfile.reset()`, play or scrub, then
 * `stressProfile.report()`.
 */

type Fiber = {
  tag: number
  type: any
  flags: number
  child: Fiber | null
  sibling: Fiber | null
  alternate: Fiber | null
  actualDuration?: number
}

const PERFORMED_WORK = 1
// FunctionComponent, ClassComponent, ForwardRef, MemoComponent,
// SimpleMemoComponent
const componentTags = new Set([0, 1, 11, 14, 15])

const enabled =
  typeof window !== 'undefined' &&
  new URLSearchParams(location.search).has('profile')

const counts = new Map<string, number>()
let commits = 0
let renderMs = 0
let startedAt = performance.now()

function nameOf(fiber: Fiber): string {
  let t = fiber.type
  if (t && t.type) t = t.type // memo
  if (t && t.render) t = t.render // forwardRef
  return (
    fiber.type?.displayName || t?.displayName || t?.name || `tag${fiber.tag}`
  )
}

function count(fiber: Fiber) {
  if (!componentTags.has(fiber.tag)) return
  const name = nameOf(fiber)
  counts.set(name, (counts.get(name) ?? 0) + 1)
}

function mounted(fiber: Fiber) {
  count(fiber)
  for (let c = fiber.child; c; c = c.sibling) mounted(c)
}

function updated(next: Fiber, prev: Fiber) {
  if ((next.flags & PERFORMED_WORK) === PERFORMED_WORK) count(next)
  if (next.child === prev.child) return
  for (let c = next.child; c; c = c.sibling) {
    if (c.alternate) updated(c, c.alternate)
    else mounted(c)
  }
}

function onCommit(root: {current: Fiber}) {
  commits++
  const current = root.current
  renderMs += current.actualDuration ?? 0
  if (current.alternate) updated(current, current.alternate)
  else mounted(current)
}

if (enabled) {
  const w = window as any
  const existing = w.__REACT_DEVTOOLS_GLOBAL_HOOK__
  if (existing) {
    // Vite's React Refresh runtime installs a hook first: chain onto it.
    const prev = existing.onCommitFiberRoot
    existing.onCommitFiberRoot = function (
      id: number,
      root: any,
      ...rest: any[]
    ) {
      onCommit(root)
      return prev?.call(this, id, root, ...rest)
    }
  } else {
    w.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      isDisabled: false,
      renderers: new Map(),
      inject(renderer: unknown) {
        const id = this.renderers.size + 1
        this.renderers.set(id, renderer)
        return id
      },
      checkDCE() {},
      onScheduleFiberRoot() {},
      onCommitFiberUnmount() {},
      onPostCommitFiberRoot() {},
      onCommitFiberRoot(_id: number, root: {current: Fiber}) {
        onCommit(root)
      },
    }
  }
  ;(window as any).stressProfile = {
    reset() {
      counts.clear()
      commits = 0
      renderMs = 0
      startedAt = performance.now()
    },
    report(top = 25) {
      const seconds = (performance.now() - startedAt) / 1000
      const byName = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, top)
        .map(([name, n]) => [name, n, Math.round((n / seconds) * 10) / 10])
      return {
        seconds: Math.round(seconds * 10) / 10,
        commitsPerSecond: Math.round((commits / seconds) * 10) / 10,
        renderMsPerSecond: Math.round((renderMs / seconds) * 10) / 10,
        rendersPerSecond:
          Math.round(
            ([...counts.values()].reduce((a, b) => a + b, 0) / seconds) * 10,
          ) / 10,
        // [component, renders, renders per second]
        byName,
      }
    },
  }
}

export {}
