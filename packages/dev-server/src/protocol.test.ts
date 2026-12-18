import * as shared from '@unseenco/backstage-shared/devServerProtocol'
import * as local from './protocol'

test("the dev server's protocol matches Studio's copy", () => {
  expect({...local}).toEqual({...shared})
})
