import { createEffect, createMemo, createSignal, For, onSettled, Show } from 'solid-js'
import { Clock3, Film, VolumeX } from '@lucide/solid'
import {
  clock,
  numberOf,
  seconds,
  soundLanes,
  tracks,
  type Cut,
  type Selection,
  type Sound,
  type Timeline as Sequence,
} from '../board.ts'
import type { Player } from '../player.ts'
import type { Change } from '../changes.ts'
import { peaks } from '../audio.ts'
import { AudioIcon } from './AudioIcon.tsx'
import { Frame } from './Frame.tsx'

function Wave(props: { clip: Sound; buffer: AudioBuffer }) {
  let element!: SVGSVGElement
  const [bars, setBars] = createSignal(100)
  onSettled(() => {
    const observer = new ResizeObserver(([entry]) =>
      setBars(Math.min(1400, Math.ceil(entry.contentRect.width / 3))),
    )
    observer.observe(element)
    return () => observer.disconnect()
  })
  const lines = createMemo(() =>
    peaks(props.clip, props.buffer, bars())
      .map((level, i) => {
        const y = Math.max(0.6, level * 12)
        return `M ${i + 0.5} ${12 - y} V ${12 + y}`
      })
      .join(' '),
  )
  return (
    <svg
      ref={(el) => {
        element = el
      }}
      class="wave"
      viewBox={`0 0 ${Math.max(1, bars())} 24`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d={lines()} fill="none" stroke="currentColor" stroke-width=".56" stroke-linecap="round" />
    </svg>
  )
}

function timeMarks(duration: number, width: number) {
  const target = Math.max(0.1, duration / Math.max(1, width / 90))
  const unit = 10 ** Math.floor(Math.log10(target))
  const step = [1, 2, 5, 10].map((x) => x * unit).find((x) => x >= target) ?? 1
  const points = Array.from({ length: Math.ceil(duration / step) }, (_, i) => i * step).filter(
    (v) => ((duration - v) / duration) * width >= 66,
  )
  return { points: [...points, duration], step }
}

export function Timeline(props: {
  show: Sequence
  cut: Cut
  player: Player
  changes: Change[]
  selection?: Selection
  select: (next?: Selection) => void
}) {
  const p = props.player
  const lanes = createMemo(() => soundLanes(props.show))
  const ratio = (seconds: number) => (seconds / props.show.duration) * 100 + '%'
  const [width, setWidth] = createSignal(1000)
  const [hover, setHover] = createSignal<number>()
  const guide = createMemo(() => {
    const time = hover()
    if (time === undefined) return
    const x = (time / props.show.duration) * width()
    return {
      left: ratio(time),
      label: clock(time),
      labelLeft: `clamp(${-x}px, -28px, ${width() - x - 58}px)`,
    }
  })
  const ruler = createMemo(() => timeMarks(props.show.duration, width()))
  const min = createMemo(() =>
    Math.max(props.show.cuts.length * 96, Math.min(20000, props.show.duration * 10)),
  )
  let strip!: HTMLDivElement
  let scroller!: HTMLDivElement
  let drag:
    | { startX: number; resume: boolean; moved: boolean; snap?: string; soundId?: string }
    | undefined
  const at = (x: number) =>
    Math.min(1, Math.max(0, (x - strip.getBoundingClientRect().left) / strip.clientWidth)) *
    props.show.duration
  function down(e: PointerEvent) {
    if (e.button !== 0 || !e.isPrimary) return
    const target = e.target as Element
    const touchScroll = e.pointerType === 'touch' && !target.closest('.ruler')
    if (touchScroll) return
    const snap = target.closest<HTMLElement>('[data-snap]')?.dataset.snap
    const soundId = target.closest<HTMLElement>('[data-sound]')?.dataset.sound
    drag = { startX: e.clientX, resume: p.playing(), moved: false, snap, soundId }
    strip.setPointerCapture(e.pointerId)
    p.pause()
    if (!snap) p.seek(at(e.clientX))
  }
  function move(e: PointerEvent) {
    if (!e.isPrimary || (!drag && e.pointerType === 'touch')) return
    const time = at(e.clientX)
    setHover(time)
    if (!drag) return
    if (Math.abs(e.clientX - drag.startX) > 3) drag.moved = true
    if (drag.moved) p.seek(time)
  }
  function up(e: PointerEvent) {
    if (!drag || !e.isPrimary) return
    const time = drag.snap && !drag.moved ? Number(drag.snap) : at(e.clientX)
    if (!drag.moved && drag.soundId) props.select({ kind: 'sound', id: drag.soundId })
    else props.select(undefined)
    if (drag.resume) p.play(time)
    else p.seek(time)
    drag = undefined
    setHover(undefined)
  }
  function cancel() {
    if (drag?.resume) p.play()
    drag = undefined
    setHover(undefined)
  }
  onSettled(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(strip)
    return () => observer.disconnect()
  })
  createEffect(
    () => (p.time() / props.show.duration) * width(),
    (x) => {
      if (drag || scroller.scrollWidth <= scroller.clientWidth) return
      if (x < scroller.scrollLeft || x > scroller.scrollLeft + scroller.clientWidth - 2) {
        scroller.scrollLeft = x - scroller.clientWidth * 0.2
      }
    },
  )
  return (
    <section class="timeline" aria-label="タイムライン">
      <div class="track-labels">
        <div class="ruler-label">
          <Clock3 size={15} />
        </div>
        <div class="cut-label">
          <Film size={16} />
          <span>映像</span>
        </div>
        <For each={lanes()}>
          {(lane) => (
            <div class={['sound-label', lane.kind]}>
              <AudioIcon kind={lane.kind} />
              <span>{tracks[lane.kind]}</span>
            </div>
          )}
        </For>
      </div>
      <div
        class="scroller"
        ref={(el) => {
          scroller = el
        }}
      >
        <div
          ref={(el) => {
            strip = el
          }}
          class="strip"
          style={{ 'min-width': min() + 'px' }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={cancel}
          onPointerLeave={() => setHover(undefined)}
        >
          <div class="ruler" style={{ '--tick': ratio(ruler().step / 5) }}>
            <For each={ruler().points}>
              {(t) => (
                <span style={{ left: ratio(t) }}>{clock(t, ruler().step < 1 || t % 1 !== 0)}</span>
              )}
            </For>
          </div>
          <div class="film">
            <For each={props.show.cuts}>
              {(cut) => (
                <button
                  data-snap={cut.start}
                  class={['tile', { active: props.cut.id === cut.id }]}
                  style={{ left: ratio(cut.start), width: ratio(cut.duration) }}
                  title={cut.title + ' ・ ' + seconds(cut.duration)}
                  aria-label={`カット ${numberOf(cut)} ${cut.title}`}
                  aria-current={props.cut.id === cut.id ? 'true' : 'false'}
                  onClick={() => {
                    props.select(undefined)
                    p.seek(cut.start)
                  }}
                >
                  <div class="tile-face">
                    <Frame cut={cut} compact />
                    <div class="tile-name">
                      <b>{numberOf(cut)}</b>
                      <span>{cut.title}</span>
                    </div>
                    <Show when={props.changes.some((c) => c.cut === cut.id)}>
                      <i class="update-dot" />
                    </Show>
                  </div>
                </button>
              )}
            </For>
          </div>
          <For each={lanes()}>
            {(lane) => (
              <div class={['audio-track', lane.kind]}>
                <For each={lane.clips}>
                  {(sound) => {
                    const start = Math.max(0, sound.start)
                    const selected = () =>
                      props.selection?.kind === 'sound' && props.selection.id === sound.id
                    return (
                      <button
                        class={[
                          'clip',
                          {
                            silent: p.isSilent(sound),
                            changed: props.changes.some((c) => c.sound === sound.id),
                            selected: selected(),
                          },
                        ]}
                        data-snap={start}
                        data-sound={sound.id}
                        aria-label={tracks[sound.kind] + ' ' + sound.label}
                        aria-pressed={selected() ? 'true' : 'false'}
                        title={`${sound.label} ・ ${clock(sound.start)} ～ ${clock(sound.end)}`}
                        style={{
                          left: ratio(start),
                          width: ratio(sound.end - start),
                        }}
                        onClick={() => {
                          props.select({ kind: 'sound', id: sound.id })
                          p.seek(sound.start)
                        }}
                      >
                        <Show when={p.bufferFor(sound)}>
                          {(buffer) => <Wave clip={sound} buffer={buffer()} />}
                        </Show>
                        <span class="clip-label">
                          <Show when={p.isSilent(sound)}>
                            <VolumeX size={12} />
                          </Show>
                          <span>{sound.label}</span>
                        </span>
                      </button>
                    )
                  }}
                </For>
              </div>
            )}
          </For>
          <Show when={guide()}>
            {(position) => (
              <div class="time-guide" style={{ left: position().left }}>
                <span style={{ left: position().labelLeft }}>{position().label}</span>
              </div>
            )}
          </Show>
          <div class="playhead" style={{ left: ratio(p.time()) }} />
        </div>
      </div>
    </section>
  )
}
