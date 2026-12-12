import type { Board } from '../server/schema.ts'

export type Media = Record<string, string | null>
type Source = { key: string; board: Board; media: Media }
export type Entry = Source | { key: string; error: string }

type Timing = { start: number; end: number; duration: number }
export type Cut = Board['cuts'][number] & Timing & { index: number; title: string; url?: string }
export type Sound = Omit<Board['audio'][number], 'start'> & Timing & { url?: string }
export type Kind = Sound['kind']
export type Selection =
  | { kind: 'sound'; id: string }
  | { kind: 'motion'; cutId: string }
export const tracks = { voice: 'セリフ', se: '効果音', ambience: '環境音', bgm: '音楽' }
export type Timeline = Pick<Board, 'title' | 'aspect'> & {
  key: string
  cuts: Cut[]
  sounds: Sound[]
  duration: number
}

export const numberOf = (cut: Cut) => String(cut.index + 1).padStart(2, '0')
export const seconds = (time: number) => String(Number(time.toFixed(3))) + '秒'

export function clock(time: number, decimal = true) {
  const ticks = Math.floor(Math.max(0, time) * 10 + 1e-6)
  const minutes = String(Math.floor(ticks / 600)).padStart(2, '0')
  const secs = String(Math.floor(ticks / 10) % 60).padStart(2, '0')
  return minutes + ':' + secs + (decimal ? '.' + (ticks % 10) : '')
}

export function timecode(time: number) {
  const ms = Math.round(Math.abs(time) * 1000)
  return (time < 0 ? '-' : '') + clock(ms / 1000, false) + '.' + String(ms % 1000).padStart(3, '0')
}

export function timeline({ key, board, media }: Source): Timeline {
  let cursor = 0
  const cuts: Cut[] = board.cuts.map((item, index) => {
    const start = cursor
    cursor = Number((start + item.duration).toFixed(9))
    return {
      ...item,
      index,
      title: item.title || item.text?.trim().split('\n')[0].slice(0, 32) || item.id,
      start,
      end: cursor,
      url: item.image ? (media[item.image] ?? undefined) : undefined,
    }
  })
  const byId = new Map(cuts.map((cut) => [cut.id, cut]))
  const sounds = board.audio
    .map((item) => {
      const start =
        typeof item.start === 'number' ? item.start : byId.get(item.start.cut)!.start + item.start.offset
      return {
        ...item,
        start,
        end: start + item.duration,
        url: item.src ? (media[item.src] ?? undefined) : undefined,
      }
    })
    .sort((a, b) => a.start - b.start)
  const duration = sounds.reduce((d, sound) => Math.max(d, sound.end), cursor) || 3

  if (!cuts.length) {
    cuts.push({ id: '', title: board.title, index: 0, start: 0, end: duration, duration })
  }
  return { key, title: board.title, aspect: board.aspect, cuts, sounds, duration }
}

export function cutAt({ cuts }: Timeline, time: number) {
  return cuts.findLast((cut) => cut.start <= time) ?? cuts[0]
}

export function activeAt(sound: Sound, time: number) {
  return sound.start <= time && time < sound.end
}

function displayEnd(show: Timeline, cut: Cut, marginBeforeNext = 0) {
  return cut.index === show.cuts.length - 1 ? show.duration : cut.end - marginBeforeNext
}

export function soundsIn(show: Timeline, cut: Cut) {
  const end = displayEnd(show, cut)
  return show.sounds.filter((sound) => sound.start < end && sound.end > cut.start)
}

export function afterUpdate(before: Timeline, after: Timeline, time: number) {
  const current = cutAt(before, time)
  const next = after.cuts.find((cut) => cut.id === current.id)
  if (!next) return Math.min(time, after.duration)
  const lastPosition = displayEnd(after, next, Math.min(0.001, next.duration / 2))
  return Math.min(time + (next.start - current.start), lastPosition)
}

export function reference(show: Timeline, time: number, selection?: Selection) {
  if (selection?.kind === 'sound') {
    const sound = show.sounds.find((s) => s.id === selection.id)
    if (sound) {
      const current = cutAt(show, time)
      const cutEnd = displayEnd(show, current)
      const cut =
        sound.start < cutEnd && sound.end > current.start
          ? current
          : cutAt(show, Math.max(0, sound.start))
      return `「${show.title}」(boards/${show.key}/board.json) ${tracks[sound.kind]}「${sound.label}」[audio=${sound.id}]（${timecode(sound.start)}〜${timecode(sound.end)}${cut.id ? ` / CUT ${numberOf(cut)}[id=${cut.id}]` : ''}）`
    }
  }
  if (selection?.kind === 'motion') {
    const cut = show.cuts.find((c) => c.id === selection.cutId)
    if (cut?.motion) {
      return `「${show.title}」(boards/${show.key}/board.json) CUT ${numberOf(cut)}「${cut.title}」[id=${cut.id}] のカメラ・動き`
    }
  }
  const cut = cutAt(show, time)
  const id = cut.id ? ` CUT ${numberOf(cut)}「${cut.title}」[id=${cut.id}]` : ''
  return `「${show.title}」(boards/${show.key}/board.json)${id} ${timecode(time)}（カット開始から +${seconds(time - cut.start)}）`
}

export function selectionCopyMeta(show: Timeline, selection?: Selection): { label: string; toast: string } {
  if (selection?.kind === 'sound') {
    const sound = show.sounds.find((s) => s.id === selection.id)
    if (sound) {
      return {
        label: `${tracks[sound.kind]}をコピー`,
        toast: `${tracks[sound.kind]}をコピーしました`,
      }
    }
  }
  if (selection?.kind === 'motion') {
    const cut = show.cuts.find((c) => c.id === selection.cutId)
    if (cut?.motion) {
      return {
        label: '動きをコピー',
        toast: 'カメラ・動きをコピーしました',
      }
    }
  }
  return {
    label: '位置をコピー',
    toast: 'カットと再生位置をコピーしました',
  }
}

export function soundLanes(show: Timeline) {
  const result: { kind: Kind; clips: Sound[] }[] = []
  for (const kind of Object.keys(tracks) as Kind[]) {
    for (const sound of show.sounds) {
      if (sound.kind !== kind || sound.end <= 0) continue
      let lane = result.find((lane) => lane.kind === kind && lane.clips.at(-1)!.end <= sound.start)
      if (!lane) {
        lane = { kind, clips: [] }
        result.push(lane)
      }
      lane.clips.push(sound)
    }
  }
  return result
}
