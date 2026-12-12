import { createEffect, createMemo, For, Show } from 'solid-js'
import { AudioLines, Camera, Clock3, Copy, Play, Square, VolumeX } from '@lucide/solid'
import {
  activeAt,
  clock,
  numberOf,
  seconds,
  soundsIn,
  type Cut,
  type Selection,
  type Timeline,
} from '../board.ts'
import type { Player } from '../player.ts'
import { AudioIcon } from './AudioIcon.tsx'

export function Details(props: {
  show: Timeline
  cut: Cut
  player: Player
  selection?: Selection
  select: (next?: Selection) => void
  copy: (target?: Selection) => void
}) {
  const cues = createMemo(() => soundsIn(props.show, props.cut))
  let panel!: HTMLElement
  createEffect(
    () => ({ cutId: props.cut.id, selection: props.selection }),
    ({ cutId, selection }, previous) => {
      if (cutId !== previous?.cutId) panel.scrollTop = 0
      if (selection?.kind === 'sound' && panel.scrollHeight > panel.clientHeight) {
        panel.querySelector('.cue-row.selected')?.scrollIntoView({ block: 'nearest' })
      }
    },
  )

  return (
    <aside
      class="details"
      ref={(el) => {
        panel = el
      }}
      aria-label="カット詳細"
    >
      <div class="cut-line">
        <b>CUT {numberOf(props.cut)}</b>
        <span class="out-of">/　{String(props.show.cuts.length).padStart(2, '0')}</span>
        <span class="length">
          <Clock3 size={14} />
          {seconds(props.cut.duration)}
        </span>
      </div>
      <h1>{props.cut.title}</h1>
      <Show when={props.cut.text && props.cut.text !== props.cut.title}>
        <p>{props.cut.text}</p>
      </Show>
      <Show when={props.cut.motion}>
        <section class="motion">
          <h2>
            <Camera size={17} />
            カメラ・動き
          </h2>
          <div
            class={[
              'motion-box',
              {
                selected:
                  props.selection?.kind === 'motion' && props.selection.cutId === props.cut.id,
              },
            ]}
          >
            <button
              type="button"
              class="motion-select"
              aria-pressed={
                props.selection?.kind === 'motion' && props.selection.cutId === props.cut.id
                  ? 'true'
                  : 'false'
              }
              title="カメラ・動きを選択"
              onClick={() => props.select({ kind: 'motion', cutId: props.cut.id })}
            >
              <p>{props.cut.motion}</p>
            </button>
            <button
              type="button"
              class="item-copy"
              aria-label="カメラ・動きをコピー"
              title="AIチャット用にコピー"
              onClick={() => props.copy({ kind: 'motion', cutId: props.cut.id })}
            >
              <Copy size={14} />
            </button>
          </div>
        </section>
      </Show>
      <Show when={cues().length}>
        <section class="sound-list">
          <h2>
            <AudioLines size={17} />
            サウンド
          </h2>
          <For each={cues()}>
            {(sound) => {
              const selected = () => props.selection?.kind === 'sound' && props.selection.id === sound.id
              const previewing = () => props.player.preview()?.id === sound.id
              return (
                <div
                  class={[
                    'cue-row',
                    sound.kind,
                    { active: activeAt(sound, props.player.time()), selected: selected() },
                  ]}
                >
                  <button
                    type="button"
                    class={['cue-icon', { previewing: previewing() }]}
                    aria-label={sound.label + (previewing() ? ' の単体再生を停止' : ' を単体再生')}
                    title={previewing() ? '単体再生を停止' : 'この音だけを再生'}
                    disabled={!props.player.bufferFor(sound)}
                    onClick={() => {
                      props.select({ kind: 'sound', id: sound.id })
                      void props.player.togglePreview(sound)
                    }}
                  >
                    <AudioIcon kind={sound.kind} />
                    <span class="cue-action">
                      <Show when={previewing()} fallback={<Play size={14} fill="currentColor" />}>
                        <Square size={12} fill="currentColor" />
                      </Show>
                    </span>
                  </button>
                  <button
                    type="button"
                    class="cue"
                    aria-pressed={selected() ? 'true' : 'false'}
                    title={sound.label + ' の先頭へ'}
                    onClick={() => {
                      props.select({ kind: 'sound', id: sound.id })
                      props.player.seek(sound.start)
                    }}
                  >
                    <span>{sound.kind === 'voice' ? '「' + sound.label + '」' : sound.label}</span>
                    <Show
                      when={props.player.isSilent(sound)}
                      fallback={<span class="cue-time">{clock(sound.start)}</span>}
                    >
                      <span class="muted">
                        <VolumeX size={13} />
                        {sound.src ? '読込不可' : '仮置き'}
                      </span>
                    </Show>
                  </button>
                  <button
                    type="button"
                    class="cue-copy"
                    aria-label={`${sound.label} をコピー`}
                    title="AIチャット用にコピー"
                    onClick={() => props.copy({ kind: 'sound', id: sound.id })}
                  >
                    <Copy size={14} />
                  </button>
                </div>
              )
            }}
          </For>
        </section>
      </Show>
    </aside>
  )
}
