/*
 * @jest-environment jsdom
 */
import {
  ACESFilmicToneMapping,
  AgXToneMapping,
  LinearToneMapping,
  NoToneMapping,
  ReinhardToneMapping,
} from 'three'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {autoAddRenderer} from './index'

async function setup() {
  const {sheet, ticker} = await setupTestSheet({
    staticOverrides: {byObject: {}},
    sequence: {
      type: 'PositionalSequence',
      subUnitsPerUnit: 30,
      length: 10,
      tracksByObject: {},
    },
  })
  return {sheet: sheet.publicApi, ticker}
}

describe('autoAddRenderer', () => {
  test('drives tone mapping and exposure on any renderer-like object', async () => {
    const {sheet, ticker} = await setup()
    const renderer = {
      toneMapping: ACESFilmicToneMapping,
      toneMappingExposure: 1,
    }
    const obj = autoAddRenderer(renderer, sheet)
    expect(obj.address.objectKey).toBe('Renderer')
    expect(obj.value).toEqual({
      toneMapping: 'ACESFilmic',
      toneMappingExposure: 1,
    })
    expect(privateAPI(obj).template.getTypeLabel()).toBe('WebGPURenderer')

    ticker.tick()
    obj.initialValue = {toneMapping: 'Reinhard', toneMappingExposure: 6.5}
    ticker.tick()
    expect(renderer.toneMapping).toBe(ReinhardToneMapping)
    expect(renderer.toneMappingExposure).toBe(6.5)

    obj.initialValue = {toneMapping: 'None', toneMappingExposure: 6.5}
    ticker.tick()
    expect(renderer.toneMapping).toBe(NoToneMapping)
  })

  test('uses the WebGLRenderer label and offers the modern mappings', async () => {
    const {sheet} = await setup()
    const renderer = {
      isWebGLRenderer: true,
      toneMapping: LinearToneMapping,
      toneMappingExposure: 0.5,
    }
    const obj = autoAddRenderer(renderer, sheet, {
      objectKey: 'GL',
      namespace: 'Main / ',
    })
    expect(obj.address.objectKey).toBe('Main / GL')
    expect(privateAPI(obj).template.getTypeLabel()).toBe('WebGLRenderer')
    expect((obj.value as {toneMapping: string}).toneMapping).toBe('Linear')
    expect(AgXToneMapping).toBeDefined()
  })

  test('supports transient props and stops driving the renderer on detach', async () => {
    const {sheet, ticker} = await setup()
    const renderer = {toneMapping: NoToneMapping, toneMappingExposure: 1}
    const obj = autoAddRenderer(renderer, sheet, {transient: ['toneMapping']})
    expect(privateAPI(obj).template.isTransientPropPath(['toneMapping'])).toBe(
      true,
    )
    ticker.tick()
    sheet.detachObject('Renderer')
    obj.initialValue = {toneMapping: 'None', toneMappingExposure: 3}
    ticker.tick()
    expect(renderer.toneMappingExposure).toBe(1)
  })
})
