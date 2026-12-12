import { For, Show } from 'solid-js'
import {
  ArrowLeftToLine,
  ArrowRightToLine,
  Captions,
  Maximize,
  Minimize,
  Pause,
  Play,
  Repeat2,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from '@lucide/solid'
import { clock } from '../board.ts'
import type { Player } from '../player.ts'

export function Controls(props: {
  player: Player
  duration: number
  seekTo: (time: number) => void
  full: boolean
  fullscreen: () => void
  captions: boolean
  voice: boolean
  captionToggle: () => void
  speedOpen: boolean
  toggleSpeed: () => void
}) {
  const p = props.player
  const ended = () => p.time() >= props.duration
  const action = () => (p.playing() ? '一時停止' : ended() ? '最初から再生' : '再生')
  return (
    <div class="controls" role="group" aria-label="再生コントロール">
      <div class="control-left">
        <div class="timer" data-testid="time">
          <span>{clock(p.time())}</span>
          <span class="separator">/</span>
          <span>{clock(props.duration)}</span>
        </div>
        <div class="volume">
          <button
            class="icon"
            aria-label={p.volume() ? 'ミュート' : 'ミュート解除'}
            title="音声の切り替え (M)"
            onClick={p.mute}
          >
            <Show when={p.volume()} fallback={<VolumeX size={19} />}>
              <Show when={p.volume() > 0.5} fallback={<Volume1 size={19} />}>
                <Volume2 size={19} />
              </Show>
            </Show>
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={p.volume()}
            aria-label="音量"
            style={{ '--fill': p.volume() * 100 + '%' }}
            onInput={(event) => p.changeVolume(event.currentTarget.valueAsNumber)}
          />
        </div>
      </div>
      <div class="transport">
        <button
          class="icon"
          aria-label="先頭に戻る"
          title="先頭に戻る (Home)"
          disabled={p.time() <= 0}
          onClick={() => props.seekTo(0)}
        >
          <ArrowLeftToLine size={18} />
        </button>
        <button
          class="icon"
          aria-label="前のカット"
          title="前のカット (Shift + ←)"
          onClick={() => p.jump(-1)}
        >
          <SkipBack size={20} fill="currentColor" strokeWidth={1.6} />
        </button>
        <button class="play" aria-label={action()} title={action() + ' (Space)'} onClick={p.toggle}>
          <Show when={!p.playing()} fallback={<Pause fill="currentColor" size={19} strokeWidth={2.5} />}>
            <Show when={!ended()} fallback={<RotateCcw size={21} />}>
              <Play size={20} fill="currentColor" strokeWidth={1.5} style={{ 'margin-left': '2px' }} />
            </Show>
          </Show>
        </button>
        <button
          class="icon"
          aria-label="次のカット"
          title="次のカット (Shift + →)"
          onClick={() => p.jump(1)}
        >
          <SkipForward size={20} fill="currentColor" strokeWidth={1.6} />
        </button>
        <button
          class="icon"
          aria-label="末尾へ進む"
          title="末尾へ進む (End)"
          disabled={ended()}
          onClick={() => props.seekTo(props.duration)}
        >
          <ArrowRightToLine size={18} />
        </button>
      </div>
      <div class="settings">
        <button
          class="icon"
          aria-label="リピート"
          aria-pressed={p.repeat() ? 'true' : 'false'}
          title="リピート (L)"
          onClick={() => p.setRepeat((v) => !v)}
        >
          <Repeat2 size={19} />
        </button>
        <Show when={props.voice}>
          <button
            class="icon"
            aria-label="字幕"
            title="字幕の切り替え"
            aria-pressed={props.captions ? 'true' : 'false'}
            onClick={props.captionToggle}
          >
            <Captions size={20} />
          </button>
        </Show>
        <div class="popup-owner">
          <button
            class="icon rate"
            title="再生速度"
            aria-label="再生速度"
            aria-expanded={props.speedOpen ? 'true' : 'false'}
            onClick={props.toggleSpeed}
          >
            {p.rate()}×
          </button>
          <Show when={props.speedOpen}>
            <div class="popover speed-options">
              <For each={[0.5, 0.75, 1, 1.25, 1.5, 2]}>
                {(speed) => (
                  <button
                    class={{ selected: p.rate() === speed }}
                    onClick={() => {
                      p.changeRate(speed)
                      props.toggleSpeed()
                    }}
                  >
                    {speed}×
                  </button>
                )}
              </For>
            </div>
          </Show>
        </div>
        <button
          class="icon"
          aria-label={props.full ? '全画面を終了' : '全画面'}
          title="全画面 (F)"
          onClick={props.fullscreen}
        >
          <Show when={!props.full} fallback={<Minimize size={19} />}>
            <Maximize size={19} />
          </Show>
        </button>
      </div>
    </div>
  )
}
