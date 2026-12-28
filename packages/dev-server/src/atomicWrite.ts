import fs from 'fs'
import path from 'path'

let tmpCounter = 0

/** Writes via a temp file and a rename, so a reader never sees half a file. */
export function writeFileAtomic(file: string, contents: string) {
  fs.mkdirSync(path.dirname(file), {recursive: true})
  const tmp = `${file}.${process.pid}.${Date.now()}.${tmpCounter++}.tmp`
  fs.writeFileSync(tmp, contents, 'utf8')
  try {
    fs.renameSync(tmp, file)
  } catch (e) {
    fs.rmSync(tmp, {force: true})
    throw e
  }
}
