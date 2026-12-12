import { createMemo, createSignal, For, Show } from 'solid-js'
import { ImageOff, Type } from '@lucide/solid'
import { numberOf, type Cut, type Sound } from '../board.ts'

export function Frame(props: { cut: Cut; compact?: boolean; voices?: Sound[] }) {
  const [failed, setFailed] = createSignal<string>()
  const [loaded, setLoaded] = createSignal<string>()
  const image = createMemo(() => (props.cut.url !== failed() ? props.cut.url : undefined))

  return (
    <div class="frame">
      <Show when={!image() || image() !== loaded()}>
        <div class="intertitle">
          <Show when={!props.compact} fallback={<Type size={23} />}>
            <span>CUT {numberOf(props.cut)}</span>
            <p>{props.cut.text || props.cut.title}</p>
          </Show>
        </div>
      </Show>
      <Show when={image()} keyed>
        {(url) => (
          <img
            src={url}
            alt={props.cut.title}
            loading={props.compact ? 'lazy' : 'eager'}
            draggable="false"
            onLoad={() => setLoaded(url)}
            onError={() => setFailed(url)}
          />
        )}
      </Show>
      <Show when={props.cut.image && !image() && !props.compact}>
        <span class="missing" title={props.cut.image}>
          <ImageOff size={14} />
          画像を読み込めません
        </span>
      </Show>
      <Show when={props.voices?.length}>
        <div class="subtitles">
          <For each={props.voices}>{(voice) => <span>{voice.label}</span>}</For>
        </div>
      </Show>
    </div>
  )
}
