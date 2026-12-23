/*
 * @jest-environment jsdom
 */
import {
  isPageCovered,
  onPageCoveredToggle,
  setPageCovered,
  withPageDrawing,
} from './coveredPage'

afterEach(() => {
  setPageCovered(false)
  document.body.innerHTML = ''
})

test('tells listeners now and when it changes', () => {
  const seen: boolean[] = []
  const stop = onPageCoveredToggle((covered) => seen.push(covered))
  setPageCovered(true)
  setPageCovered(true)
  expect(isPageCovered()).toBe(true)
  setPageCovered(false)
  stop()
  setPageCovered(true)
  expect(seen).toEqual([false, true, false])
})

test('has the page draw for a picture', async () => {
  setPageCovered(true)
  const during = await withPageDrawing(async () => isPageCovered())
  expect(during).toBe(false)
  expect(isPageCovered()).toBe(true)

  // The preview can close meanwhile.
  await withPageDrawing(async () => setPageCovered(false))
  expect(isPageCovered()).toBe(false)
})

/** jsdom has no media playback. */
function addVideo(playing: boolean) {
  const video = document.createElement('video')
  let paused = !playing
  Object.defineProperty(video, 'paused', {get: () => paused})
  video.pause = () => {
    paused = true
  }
  video.play = async () => {
    paused = false
    video.dispatchEvent(new Event('play'))
  }
  document.body.append(video)
  return video
}

test('pauses what plays, and starts it again', () => {
  const playing = addVideo(true)
  const idle = addVideo(false)
  const late = addVideo(false)
  setPageCovered(true)
  void late.play()
  expect([playing, idle, late].map((v) => v.paused)).toEqual([true, true, true])
  setPageCovered(false)
  expect([playing, idle, late].map((v) => v.paused)).toEqual([
    false,
    true,
    false,
  ])
})
