import {useEffect, useMemo, useState} from 'react'
import {useStudioScale} from '@unseenco/backstage/studio/styles/studioScale'

type WindowSize = {width: number; height: number}

/**
 * The window's inner size in Studio px (see `studioScale.ts`), updated on
 * `resize` and when the UI scale changes. The initial values are only
 * used where there's no `window` (SSR).
 */
export default function useWindowSize(
  initialWidth: number = Infinity,
  initialHeight: number = Infinity,
): WindowSize {
  const [size, setSize] = useState<WindowSize>(() =>
    typeof window === 'undefined'
      ? {width: initialWidth, height: initialHeight}
      : {width: window.innerWidth, height: window.innerHeight},
  )

  useEffect(() => {
    const onResize = () => {
      const width = window.innerWidth
      const height = window.innerHeight
      setSize((prev) =>
        prev.width === width && prev.height === height ? prev : {width, height},
      )
    }
    // The window may have changed between the first render and this effect.
    onResize()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const scale = useStudioScale()
  return useMemo(
    () =>
      scale === 1
        ? size
        : {width: size.width / scale, height: size.height / scale},
    [size, scale],
  )
}
