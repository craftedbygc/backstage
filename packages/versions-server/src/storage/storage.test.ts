import fs from 'fs'
import os from 'os'
import path from 'path'
import {describeVersionsStorage} from './conformance'
import {fileStorage} from './fs'
import {memoryStorage} from './memory'

describeVersionsStorage('memory', async () => ({storage: memoryStorage()}))

describeVersionsStorage('filesystem', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-versions-'))
  return {
    storage: fileStorage(root),
    cleanup: async () => fs.rmSync(root, {recursive: true, force: true}),
  }
})

test('filesystem storage refuses ids that would escape its folder', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-versions-'))
  try {
    const {directory, versions} = fileStorage(root)
    await expect(directory.getSite('../etc')).rejects.toThrow('Invalid site id')
    await expect(
      versions.list(
        {accountId: 'acme', siteId: '..', projectId: 'x'},
        {limit: 1},
      ),
    ).rejects.toThrow('Invalid site id')
    expect(await directory.findKeyByHash('../x')).toBeUndefined()
  } finally {
    fs.rmSync(root, {recursive: true, force: true})
  }
})
