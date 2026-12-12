import { numberOf, seconds, tracks, type Timeline } from './board.ts'

export type Change = {
  label: string
  detail: string
  time: number
  cut?: string
  sound?: string
}

export function changesBetween(before: Timeline, after: Timeline) {
  const changes: Change[] = []
  if (before.title !== after.title || before.aspect !== after.aspect) {
    changes.push({ label: after.title, detail: '作品情報を変更', time: 0 })
  }
  const oldCuts = new Map(before.cuts.map((cut) => [cut.id, cut]))
  const newIds = new Set(after.cuts.map((cut) => cut.id))
  const kept = before.cuts.filter((cut) => newIds.has(cut.id))
  let position = 0
  for (const cut of after.cuts) {
    const previous = oldCuts.get(cut.id)
    const reasons: string[] = []
    if (!previous) reasons.push('カットを追加')
    else {
      if (kept[position++].id !== cut.id) reasons.push('順番を変更')
      if (previous.duration !== cut.duration)
        reasons.push(`${seconds(previous.duration)} → ${seconds(cut.duration)}`)
      if (previous.url !== cut.url || previous.image !== cut.image) reasons.push('絵を変更')
      if (previous.title !== cut.title || previous.text !== cut.text) reasons.push('説明を変更')
      if (previous.motion !== cut.motion) reasons.push('動きを変更')
    }
    if (reasons.length) {
      changes.push({
        label: `CUT ${numberOf(cut)}　${cut.title}`,
        detail: reasons.join('、'),
        time: cut.start,
        cut: cut.id,
      })
    }
  }
  for (const cut of before.cuts) {
    if (!newIds.has(cut.id))
      changes.push({
        label: cut.title,
        detail: 'カットを削除',
        time: Math.min(after.duration, cut.start),
      })
  }
  const oldSounds = new Map(before.sounds.map((s) => [s.id, s]))
  for (const sound of after.sounds) {
    const previous = oldSounds.get(sound.id)
    oldSounds.delete(sound.id)
    if (JSON.stringify(previous) === JSON.stringify(sound)) continue
    let detail = previous ? '音を変更' : '音を追加'
    if (previous && previous.start !== sound.start)
      detail = `開始 ${seconds(previous.start)} → ${seconds(sound.start)}`
    else if (previous && previous.duration !== sound.duration)
      detail = `${seconds(previous.duration)} → ${seconds(sound.duration)}`
    changes.push({
      label: `${tracks[sound.kind]}　${sound.label}`,
      detail,
      time: Math.max(0, sound.start),
      sound: sound.id,
    })
  }
  for (const sound of oldSounds.values()) {
    changes.push({
      label: sound.label,
      detail: '音を削除',
      time: Math.max(0, Math.min(sound.start, after.duration)),
    })
  }
  return changes
}
