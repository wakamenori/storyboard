import { createEffect, createMemo, For, Show } from 'solid-js'
import { AudioLines, Camera, Clock3, VolumeX } from '@lucide/solid'
import { activeAt, clock, numberOf, seconds, soundsIn, type Cut, type Timeline } from '../board.ts'
import type { Player } from '../player.ts'
import { AudioIcon } from './AudioIcon.tsx'

export function Details(props: { show: Timeline; cut: Cut; player: Player }) {
  const cues = createMemo(() => soundsIn(props.show, props.cut))
  let panel!: HTMLElement
  createEffect(
    () => props.cut.id,
    () => {
      panel.scrollTop = 0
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
          <p>{props.cut.motion}</p>
        </section>
      </Show>
      <Show when={cues().length}>
        <section class="sound-list">
          <h2>
            <AudioLines size={17} />
            サウンド
          </h2>
          <For each={cues()}>
            {(sound) => (
              <button
                type="button"
                class={['cue', sound.kind, { active: activeAt(sound, props.player.time()) }]}
                title={sound.label + ' の先頭へ'}
                onClick={() => props.player.seek(sound.start)}
              >
                <span class="cue-icon">
                  <AudioIcon kind={sound.kind} />
                </span>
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
            )}
          </For>
        </section>
      </Show>
    </aside>
  )
}
