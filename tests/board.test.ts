import { test } from 'node:test'
import assert from 'node:assert/strict'
import { boardSchema } from '../server/schema.ts'
import {
  afterUpdate,
  clock,
  cutAt,
  reference,
  selectionCopyMeta,
  soundLanes,
  soundsIn,
  timeline,
  type Media,
} from '../src/board.ts'
import { changesBetween } from '../src/changes.ts'
import { soundPlan } from '../src/audio.ts'

function create(cuts: object[], audio: object[] = [], media: Media = {}) {
  return timeline({ key: 'test', board: boardSchema.parse({ title: '試作', cuts, audio }), media })
}

const a = { id: 'a', title: '開始' }
const b = { id: 'b', title: '終了', duration: 4 }
const tone = { id: 'tone', kind: 'se', label: 'テスト音', start: 0, duration: 8 }
const voice = {
  id: 'voice',
  kind: 'voice',
  label: '開始。',
  start: { cut: 'b', offset: -1 },
  duration: 2,
}

test('a text outline plays without files, including on the exact cut boundaries', () => {
  const show = create([a, b])
  assert.equal(show.duration, 7)
  assert.equal(cutAt(show, 0).id, 'a')
  assert.equal(cutAt(show, 2.999).id, 'a')
  assert.equal(cutAt(show, 3).id, 'b')
  assert.equal(cutAt(show, 7).id, 'b')
  assert.equal(cutAt(show, 7).url, undefined)
  assert.equal(clock(4.1 + 0.2), '00:04.3')
  assert.equal(clock(123.49), '02:03.4')
  assert.equal(clock(60, false), '01:00')
  assert.equal(
    reference(show, 3.75),
    '「試作」(boards/test/board.json) CUT 02「終了」[id=b] 00:03.750（カット開始から +0.75秒）',
  )
})

test('reference and copy metadata format selected sounds, motion, and fallbacks', () => {
  const show = create([{ ...a, motion: 'ゆっくり寄る。' }, b], [tone, voice])
  assert.equal(
    reference(show, 3.5, { kind: 'sound', id: 'voice' }),
    '「試作」(boards/test/board.json) セリフ「開始。」[audio=voice]（00:02.000〜00:04.000 / CUT 02[id=b]）',
  )
  assert.equal(
    reference(show, 0, { kind: 'sound', id: 'voice' }),
    '「試作」(boards/test/board.json) セリフ「開始。」[audio=voice]（00:02.000〜00:04.000 / CUT 01[id=a]）',
  )
  assert.equal(
    reference(show, 0, { kind: 'sound', id: 'missing' }),
    '「試作」(boards/test/board.json) CUT 01「開始」[id=a] 00:00.000（カット開始から +0秒）',
  )
  assert.equal(
    reference(show, 0, { kind: 'motion', cutId: 'a' }),
    '「試作」(boards/test/board.json) CUT 01「開始」[id=a] のカメラ・動き',
  )
  assert.equal(
    reference(show, 3.5, { kind: 'motion', cutId: 'b' }),
    '「試作」(boards/test/board.json) CUT 02「終了」[id=b] 00:03.500（カット開始から +0.5秒）',
  )
  const audioOnly = create([], [tone])
  assert.equal(
    reference(audioOnly, 0, { kind: 'sound', id: 'tone' }),
    '「試作」(boards/test/board.json) 効果音「テスト音」[audio=tone]（00:00.000〜00:08.000）',
  )

  assert.deepEqual(selectionCopyMeta(show), {
    label: '位置をコピー',
    toast: 'カットと再生位置をコピーしました',
  })
  assert.deepEqual(selectionCopyMeta(show, { kind: 'sound', id: 'voice' }), {
    label: 'セリフをコピー',
    toast: 'セリフをコピーしました',
  })
  assert.deepEqual(selectionCopyMeta(show, { kind: 'sound', id: 'tone' }), {
    label: '効果音をコピー',
    toast: '効果音をコピーしました',
  })
  assert.deepEqual(selectionCopyMeta(show, { kind: 'motion', cutId: 'a' }), {
    label: '動きをコピー',
    toast: 'カメラ・動きをコピーしました',
  })
  assert.deepEqual(selectionCopyMeta(show, { kind: 'motion', cutId: 'b' }), {
    label: '位置をコピー',
    toast: 'カットと再生位置をコピーしました',
  })
  assert.deepEqual(selectionCopyMeta(show, { kind: 'sound', id: 'missing' }), {
    label: '位置をコピー',
    toast: 'カットと再生位置をコピーしました',
  })
})

test('audio with no visual, and sound tails, keep a viewable frame', () => {
  assert.equal(create([]).duration, 3)
  const audio = create([], [tone])
  assert.equal(audio.cuts[0].title, '試作')
  assert.equal(audio.duration, 8)
  const show = create([a, b], [tone, voice, { ...tone, id: 'tail', start: 7, duration: 0.8 }])
  assert.equal(show.duration, 8)
  assert.equal(cutAt(show, 7.7).id, 'b')
  const revised = create([a, { ...b, duration: 2 }], [tone])
  assert.equal(afterUpdate(show, revised, 7.7), 7.7)
  assert.equal(afterUpdate(show, revised, 8), 8)
  assert.deepEqual(
    soundsIn(show, show.cuts[0]).map((s) => s.id),
    ['tone', 'voice'],
  )
  assert.deepEqual(
    soundsIn(show, show.cuts[1]).map((s) => s.id),
    ['tone', 'voice', 'tail'],
  )
})

test('relative audio moves with a cut, absolute audio stays put, and the playhead follows the cut id', () => {
  const before = create([a, b], [voice, tone])
  const after = create([{ ...a, duration: 4.5 }, b], [voice, tone])
  assert.deepEqual(
    before.sounds.map((s) => s.start),
    [0, 2],
  )
  assert.deepEqual(
    after.sounds.map((s) => s.start),
    [0, 3.5],
  )
  assert.equal(afterUpdate(before, after, 4.1), 5.6)
  assert.deepEqual(
    changesBetween(before, after).map((c) => c.detail),
    ['3秒 → 4.5秒', '開始 2秒 → 3.5秒'],
  )
  const shorter = create([{ ...a, duration: 1 }, b])
  assert.equal(cutAt(shorter, afterUpdate(before, shorter, 2.6)).id, 'a')
  assert.equal(afterUpdate(before, create([a]), 6.7), 3)
})

test('change summary distinguishes additions, reorderings, overwritten assets and removals', () => {
  const c = { id: 'c', image: 'c.png' }
  const original = create([a, b, c], [tone])
  const revised = create([c, b, { id: 'new' }], [], { 'c.png': '/file?v=1' })
  const changes = changesBetween(original, revised)
  assert.deepEqual(
    changes.map((c) => c.detail),
    ['順番を変更、絵を変更', '順番を変更', 'カットを追加', 'カットを削除', '音を削除'],
  )
  const replaced = create([c, b, { id: 'new' }], [], { 'c.png': '/file?v=2' })
  assert.equal(changesBetween(revised, replaced)[0].detail, '絵を変更')
  assert.equal(changesBetween(original, original).length, 0)
})

test('the timeline places concurrent audio on different lanes, reusing free space', () => {
  const steps = { ...tone, id: 'steps', start: 2, duration: 2 }
  const wind = { ...tone, id: 'wind', start: 4, duration: 2 }
  const lanes = soundLanes(create([a, b], [tone, voice, wind, steps]))
  assert.deepEqual(
    lanes.map((l) => l.clips.map((c) => c.id)),
    [['voice'], ['tone'], ['steps', 'wind']],
  )
})

test('seeking into a trimmed loop preserves the exact file offset and the fade envelope', () => {
  const [sound] = create(
    [a],
    [{ ...tone, trim: 1, loop: true, volume: 0.8, fadeIn: 2, fadeOut: 2 }],
  ).sounds
  const fromStart = soundPlan(sound, 1, 3)!
  assert.equal(fromStart.offset, 2)
  assert.deepEqual(fromStart.envelope, [
    { time: 0, gain: 0.4 },
    { time: 1, gain: 0.8 },
    { time: 5, gain: 0.8 },
    { time: 7, gain: 0 },
  ])
  const late = soundPlan(sound, 7.25, 3)!
  assert.equal(late.offset, 2.25)
  assert.equal(late.duration, 0.75)
  assert.equal(soundPlan(sound, 8, 3), undefined)
  assert.equal(soundPlan(sound, 0, 0.8), undefined)
})

test('negative pre-roll trims the source, short files stop, and future clips are delayed', () => {
  const clip = create([a], [{ ...voice, start: { cut: 'a', offset: -0.75 } }]).sounds[0]
  const now = soundPlan(clip, 0, 1)!
  assert.equal(now.offset, 0.75)
  assert.equal(now.duration, 0.25)
  assert.equal(soundPlan(clip, 0.3, 1), undefined)
  const later = create([a, b], [voice]).sounds[0]
  assert.equal(soundPlan(later, 1, 4)?.delay, 1)
})

test('invalid timing, duplicate ids, paths outside the board and orphaned audio are rejected', () => {
  assert.throws(() => create([a, a]), /重複/)
  assert.throws(() => create([a], [voice]), /見つかりません/)
  assert.throws(() => create([{ ...a, duration: 0 }]))
  assert.throws(() => create([a], [{ ...tone, fadeIn: 6, fadeOut: 4 }]))
  for (const path of [
    '../me.png',
    '/file.png',
    'assets/../img.jpg',
    'https://example.test/img.jpg',
    'C:\\file.png',
  ]) {
    assert.throws(() => create([{ ...a, image: path }]))
  }
})
