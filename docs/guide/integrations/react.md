---
title: React hooks
order: 6
---

# React hooks

`@unseenco/backstage/react` reads Backstage values in a component and re-renders
it when they change. You don't need it to use Backstage with React: core works
as it does anywhere. For Three.js in React, see
[React Three Fiber](./react-three-fiber.md).

```bash
npm install @unseenco/backstage react react-dom
```

## Read a sheet object

`useVal()` takes a pointer, such as an object's `props`:

```tsx
import { getProject, types } from '@unseenco/backstage'
import { useVal } from '@unseenco/backstage/react'

const sheet = getProject('My app').sheet('UI')
const card = sheet.object('Card', {
  x: 0,
  opacity: types.number(1, { range: [0, 1] }),
})

export function Card() {
  const { x, opacity } = useVal(card.props)
  return <div style={{ transform: `translateX(${x}px)`, opacity }}>Hello</div>
}
```

It works with a single prop (`useVal(card.props.x)`) and with the playhead
(`useVal(sheet.sequence.pointer.position)`).

A component that uses it renders on every change, so on every frame during
playback. For things that move a lot, write to the element from `onValuesChange`
instead, which renders nothing:

```tsx
import { useEffect, useRef } from 'react'

export function MovingCard() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(
    () =>
      card.onValuesChange(({ x }) => {
        ref.current!.style.transform = `translateX(${x}px)`
      }),
    [],
  )

  return <div ref={ref}>Hello</div>
}
```

## Creating objects

Create objects **outside components** when you can, as above.

Calling `sheet.object()` again with the same key returns the same object, as
long as the config is equal, so a second call under StrictMode is fine. Your own
functions are the exception: an `interpolate` or `nudgeFn` written inside a
component is a new function on every render, which throws "You seem to have
called sheet.object … twice" in development. Define those at module level.

For an object per component instance, create it in an effect and detach it in
the cleanup:

```tsx
import { getProject, types, type ISheetObject } from '@unseenco/backstage'
import { useVal } from '@unseenco/backstage/react'
import { useEffect, useState } from 'react'

const sheet = getProject('My app').sheet('UI')
const props = { opacity: types.number(1, { range: [0, 1] }) }

export function Item({ id }: { id: string }) {
  const [object, setObject] = useState<ISheetObject<typeof props>>()

  useEffect(() => {
    const key = `Item / ${id}`
    setObject(sheet.object(key, props))
    return () => sheet.detachObject(key)
  }, [id])

  return object ? <ItemView object={object} /> : null
}

function ItemView({ object }: { object: ISheetObject<typeof props> }) {
  const { opacity } = useVal(object.props)
  return <div style={{ opacity }}>Item</div>
}
```

Detaching keeps the object's saved values, so it gets them back when it mounts
again. See [Lifecycle](../build/lifecycle.md). Start Studio once, in your entry
file and in development only, not in a component.

## The other hooks

These work with [Dataverse](/api/backstage-dataverse), the reactive library
under Backstage.

| Hook                      | What it does                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| `useVal(pointerOrPrism)`  | The current value, re-rendering when it changes                                                  |
| `usePrism(fn, deps)`      | Computes a value from several others, like `useMemo` that is reactive                            |
| `usePrismInstance(prism)` | Subscribes to a prism you made yourself                                                          |
| `useAtom(initialValue)`   | An `Atom` that lasts as long as the component. Changing it doesn't re-render unless you read it. |

```tsx
import { getProject } from '@unseenco/backstage'
import { val } from '@unseenco/backstage/dataverse'
import { useAtom, usePrism, useVal } from '@unseenco/backstage/react'

const card = getProject('My app').sheet('UI').object('Card', { x: 0 })

export function Total() {
  const counter = useAtom({ count: 0 })
  const count = useVal(counter.pointer.count)
  const total = usePrism(() => val(card.props.x) + count, [count])

  return (
    <button onClick={() => counter.setByPointer((p) => p.count, count + 1)}>
      {total}
    </button>
  )
}
```

As with `useMemo`, list in `deps` every value from the component that `fn`
reads. `usePrismInstance` needs the same prism on every render.

## API reference

[@unseenco/backstage/react API](/api/backstage-react)
