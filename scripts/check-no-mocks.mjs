import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const BUILD_DIR = 'dist'
const MOCK_CODE_MARKERS = /mockServiceWorker|auth\.mock|__mockReset|mock\.userId/
const BUNDLE_FILE = /\.(js|html|css)$/

function findFilesContainingMockCode(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return findFilesContainingMockCode(path)
    const isLeak = BUNDLE_FILE.test(entry.name) && MOCK_CODE_MARKERS.test(readFileSync(path, 'utf8'))
    return isLeak ? [path] : []
  })
}

rmSync(join(BUILD_DIR, 'mockServiceWorker.js'), { force: true })

const filesWithMockCode = findFilesContainingMockCode(BUILD_DIR)
if (filesWithMockCode.length) {
  console.error(`Mock code found in production build:\n  ${filesWithMockCode.join('\n  ')}`)
  process.exit(1)
}
