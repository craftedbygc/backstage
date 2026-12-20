import {useEffect, useState} from 'react'

export type WindowSize = {width: number; height: number}

/**
 * The window's inner size, updated on `resize`. The initial values are only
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

  return size
}
