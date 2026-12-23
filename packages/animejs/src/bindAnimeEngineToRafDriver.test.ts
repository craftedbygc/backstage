import {createRafDriver} from '@unseenco/backstage'
import * as animeV5 from 'animejs'
import * as animeV4 from 'animejs-v4'
import {bindEngineToRafDriver} from './bindAnimeEngineToRafDriver'

describe.each([
  ['v5', animeV5.engine],
  ['v4', animeV4.engine],
])('bindEngineToRafDriver (%s)', (_name, engine) => {
  afterEach(() => {
    engine.useDefaultMainLoop = true
  })

  test('takes over the engine loop and updates it on every driver tick', () => {
    const rafDriver = createRafDriver({name: 'test'})
    const update = jest.spyOn(engine, 'update').mockImplementation(() => {})
    const wake = jest.spyOn(engine, 'wake').mockImplementation(() => engine)

    const unbind = bindEngineToRafDriver(engine, rafDriver)
    expect(engine.useDefaultMainLoop).toBe(false)

    rafDriver.tick(16)
    rafDriver.tick(32)
    expect(update).toHaveBeenCalledTimes(2)

    unbind()
    expect(engine.useDefaultMainLoop).toBe(true)
    expect(wake).toHaveBeenCalled()
    rafDriver.tick(48)
    expect(update).toHaveBeenCalledTimes(2)

    update.mockRestore()
    wake.mockRestore()
  })

  test('still ticks the Backstage driver', () => {
    const rafDriver = createRafDriver({name: 'test'})
    const original = rafDriver.tick
    const unbind = bindEngineToRafDriver(engine, rafDriver)
    expect(rafDriver.tick).not.toBe(original)
    unbind()
    expect(rafDriver.tick).toBe(original)
  })

  test('moves a running animation when the driver ticks', async () => {
    const {animate} = engine === animeV5.engine ? animeV5 : animeV4
    const rafDriver = createRafDriver({name: 'test'})
    const unbind = bindEngineToRafDriver(engine, rafDriver)
    // Drop a frame an earlier test left scheduled.
    engine.pause()
    engine.resume()
    const target = {x: 0}
    const tween = animate(target, {x: 100, duration: 10000, ease: 'linear'})
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(target.x).toBe(0)
    rafDriver.tick(performance.now())
    expect(target.x).toBeGreaterThan(0)
    tween.pause()
    unbind()
  })

  test('stops an Anime.js loop that is already running', async () => {
    const {animate} = engine === animeV5.engine ? animeV5 : animeV4
    const target = {x: 0}
    const tween = animate(target, {x: 100, duration: 10000, ease: 'linear'})
    expect(engine.reqId).toBeTruthy()

    const rafDriver = createRafDriver({name: 'test'})
    const unbind = bindEngineToRafDriver(engine, rafDriver)
    expect(engine.reqId).toBeFalsy()
    const x = target.x
    await new Promise((resolve) => setTimeout(resolve, 40))
    expect(target.x).toBe(x)
    expect(engine.reqId).toBeFalsy()

    tween.pause()
    unbind()
  })

  test('leaves an engine the app paused alone', () => {
    const rafDriver = createRafDriver({name: 'test'})
    const resume = jest.spyOn(engine, 'resume')
    engine.pause()
    const unbind = bindEngineToRafDriver(engine, rafDriver)
    expect(resume).not.toHaveBeenCalled()
    resume.mockRestore()
    unbind()
  })
})
