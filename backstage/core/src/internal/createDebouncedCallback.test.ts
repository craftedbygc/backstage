import {createDebouncedCallback} from './createDebouncedCallback'

describe('createDebouncedCallback', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('runs once after delay when scheduled repeatedly', () => {
    const fn = jest.fn()
    const debounced = createDebouncedCallback(fn, 300)

    debounced.schedule()
    debounced.schedule()
    debounced.schedule()

    expect(fn).not.toHaveBeenCalled()

    jest.advanceTimersByTime(299)
    expect(fn).not.toHaveBeenCalled()

    jest.advanceTimersByTime(1)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('flush runs pending callback immediately', () => {
    const fn = jest.fn()
    const debounced = createDebouncedCallback(fn, 300)

    debounced.schedule()
    debounced.flush()

    expect(fn).toHaveBeenCalledTimes(1)

    jest.advanceTimersByTime(300)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('flush is a no-op when nothing is pending', () => {
    const fn = jest.fn()
    const debounced = createDebouncedCallback(fn, 300)

    debounced.flush()
    expect(fn).not.toHaveBeenCalled()
  })

  it('cancel prevents a scheduled run', () => {
    const fn = jest.fn()
    const debounced = createDebouncedCallback(fn, 300)

    debounced.schedule()
    debounced.cancel()

    jest.advanceTimersByTime(300)
    expect(fn).not.toHaveBeenCalled()
  })

  it('waits for quiet since the last call, not the first', () => {
    const fn = jest.fn()
    const debounced = createDebouncedCallback(fn, 100)

    debounced.schedule()
    jest.advanceTimersByTime(60)
    debounced.schedule()
    jest.advanceTimersByTime(99)
    expect(fn).not.toHaveBeenCalled()

    jest.advanceTimersByTime(1)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('keeps one timer, however often it is scheduled', () => {
    const debounced = createDebouncedCallback(() => {}, 100)

    for (let i = 0; i < 10; i++) debounced.schedule()

    expect(jest.getTimerCount()).toBe(1)
    debounced.cancel()
    expect(jest.getTimerCount()).toBe(0)
  })

  it('can be scheduled again by what it calls', () => {
    let calls = 0
    const debounced = createDebouncedCallback(() => {
      if (++calls === 1) debounced.schedule()
    }, 100)

    debounced.schedule()
    jest.advanceTimersByTime(200)

    expect(calls).toBe(2)
  })

  it('does not wait longer when the clock is set back', () => {
    const fn = jest.fn()
    const debounced = createDebouncedCallback(fn, 100)
    jest.setSystemTime(10_000)

    debounced.schedule()
    jest.setSystemTime(0)
    jest.advanceTimersByTime(100)

    expect(fn).toHaveBeenCalledTimes(1)
  })
})
