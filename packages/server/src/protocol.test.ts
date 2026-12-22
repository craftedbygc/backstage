import * as shared from '@unseenco/backstage-shared/versionsProtocol'
import * as local from './protocol'

test("the versions server's protocol matches Studio's copy", () => {
  expect({...local}).toEqual({...shared})
})
