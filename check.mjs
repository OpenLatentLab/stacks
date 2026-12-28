import { open } from 'node:fs/promises'
import { readStack, summary, compareStacks, fileLimit, decodeUTF8 } from './stack.mjs'

async function inspect(path) {
  let file, text
  try {
    file = await open(path, 'r')
    const info = await file.stat()
    if (!info.isFile() || info.size > fileLimit) throw new Error()
    const bytes = new Uint8Array(fileLimit + 1)
    let at = 0
    while (at < bytes.length) {
      const { bytesRead } = await file.read(bytes, at, bytes.length - at)
      if (bytesRead === 0) break
      at += bytesRead
    }
    text = decodeUTF8(bytes.subarray(0, at))
  } catch {
    throw new Error('Choose a readable UTF-8 file up to 60,000 bytes.')
  } finally {
    await file?.close()
  }
  return readStack(text)
}

const args = process.argv.slice(2)
const help = 'Usage: node check.mjs FILE [SECOND_FILE]'
if (args.length === 1 && ['--help', '-h'].includes(args[0])) console.log(help)
else if (!args.length || args.length > 2) {
  console.error(help)
  process.exitCode = 1
} else {
  try {
    const reports = await Promise.all(args.map(inspect))
    const output = { files: reports.map(summary) }
    if (reports.length === 2) output.comparison = compareStacks(...reports)
    console.log(JSON.stringify(output, null, 2))
    if (reports.some(report => report.issues.length)) process.exitCode = 2
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
