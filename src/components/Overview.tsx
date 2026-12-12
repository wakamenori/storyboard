import { For, Show } from 'solid-js'
import { Camera, Play } from '@lucide/solid'
import { clock, numberOf, seconds, soundsIn, type Cut, type Timeline } from '../board.ts'
import { Frame } from './Frame.tsx'
import { AudioIcon } from './AudioIcon.tsx'
import type { Change } from '../changes.ts'

export function Overview(props: {
  show: Timeline
  cut: Cut
  changes: Change[]
  open: (time: number, play?: boolean) => void
}) {
  return (
    <main class="overview">
      <div class="overview-head">
        <div>
          <h1>{props.show.title}</h1>
          <span>
            {props.show.cuts.length} カット　·　{clock(props.show.duration)}　·　
            {props.show.aspect}
          </span>
        </div>
        <button class="solid-button" onClick={() => props.open(0, true)}>
          <Play size={15} fill="currentColor" />
          最初から再生
        </button>
      </div>
      <div class="cards">
        <For each={props.show.cuts}>
          {(cut) => (
            <button
              class={['board-card', { selected: cut.id === props.cut.id }]}
              onClick={() => props.open(cut.start)}
            >
              <div class="preview">
                <Frame cut={cut} />
                <span class="card-play">
                  <Play size={24} fill="currentColor" />
                </span>
              </div>
              <div class="card-body">
                <div class="cut-line">
                  <b>CUT {numberOf(cut)}</b>
                  <Show when={props.changes.some((c) => c.cut === cut.id)}>
                    <span class="updated">変更</span>
                  </Show>
                  <span class="length">
                    {clock(cut.start)}　·　{seconds(cut.duration)}
                  </span>
                </div>
                <h2>{cut.title}</h2>
                <Show when={cut.text && cut.title !== cut.text}>
                  <p>{cut.text}</p>
                </Show>
                <Show when={cut.motion}>
                  <span class="card-note">
                    <Camera size={15} />
                    {cut.motion}
                  </span>
                </Show>
                <For each={soundsIn(props.show, cut)}>
                  {(sound) => (
                    <span class={['card-note', sound.kind]}>
                      <AudioIcon kind={sound.kind} size={15} />
                      {sound.label}
                    </span>
                  )}
                </For>
              </div>
            </button>
          )}
        </For>
      </div>
    </main>
  )
}
