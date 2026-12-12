import { timecode, numberOf, seconds, timeline } from '../src/board.ts'
import { libraryRoot, readLibrary } from './library.ts'

const entries = await readLibrary(libraryRoot())
const names = new Set(process.argv.slice(2))
const targets = names.size ? entries.filter((b) => names.has(b.key)) : entries
for (const name of names) {
  if (!targets.some((b) => b.key === name)) {
    console.error('対象のボードが見つかりません。', name)
    process.exitCode = 1
  }
}
if (!names.size && !targets.length) {
  console.error('対象のボードが見つかりません。')
  process.exitCode = 1
}
for (const entry of targets) {
  console.log('\nboards/' + entry.key + '/board.json')
  if ('error' in entry) {
    console.error(entry.error)
    process.exitCode = 1
    continue
  }
  const show = timeline(entry)
  console.log(show.title, seconds(show.duration), show.aspect)
  for (const cut of show.cuts) {
    console.log(timecode(cut.start), 'CUT ' + numberOf(cut), cut.id, seconds(cut.duration), cut.title)
  }
  for (const sound of show.sounds) {
    console.log(timecode(sound.start), sound.kind, sound.id, seconds(sound.duration), sound.label)
  }
  for (const [asset, url] of Object.entries(entry.media)) {
    if (!url) {
      console.error('参照先の素材を確認してください。', asset)
      process.exitCode = 1
    }
  }
}
