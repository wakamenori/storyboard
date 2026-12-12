import { createEffect, createMemo, createSignal, onSettled, Show } from 'solid-js'
import { AlertCircle, Check, FolderOpen, X } from '@lucide/solid'
import { activeAt, cutAt, reference, type Timeline as Sequence } from './board.ts'
import { createLibrary } from './library.ts'
import type { Change } from './changes.ts'
import { createPlayer, type Player } from './player.ts'
import { Frame } from './components/Frame.tsx'
import { Header, type Menu, Shortcuts } from './components/Header.tsx'
import { Details } from './components/Details.tsx'
import { Overview } from './components/Overview.tsx'
import { Controls } from './components/Controls.tsx'
import { Timeline } from './components/Timeline.tsx'

type View = 'player' | 'board' | 'fullscreen'

function exitNativeFullscreen() {
  if (document.fullscreenElement === document.documentElement) {
    void document.exitFullscreen().catch(() => {})
  }
}

export function App() {
  const library = createLibrary()
  const player = createPlayer(library.show)
  const [view, setView] = createSignal<View>('player')
  const [menu, setMenu] = createSignal<Menu>()
  const [copied, setCopied] = createSignal(false)
  const [paste, setPaste] = createSignal('')
  let timer: number
  let help!: HTMLDialogElement
  let navigatingByTab = false
  let enteringFullscreen = false
  const toggle = (id?: Menu) => setMenu((active) => (id === active ? undefined : id))

  function changeView(next: 'player' | 'board') {
    setMenu(undefined)
    if (next === 'board') player.pause()
    if (view() === 'fullscreen') exitNativeFullscreen()
    setView(next)
  }

  function goTo(time: number, play = false) {
    changeView('player')
    if (play) player.play(time)
    else player.seek(time)
  }

  function toggleFullscreen() {
    if (view() === 'fullscreen') {
      setView('player')
      exitNativeFullscreen()
      return
    }
    setMenu(undefined)
    setView('fullscreen')
    if (enteringFullscreen || !document.documentElement.requestFullscreen) return
    enteringFullscreen = true
    void document.documentElement
      .requestFullscreen()
      .catch(() => {})
      .finally(() => {
        enteringFullscreen = false
      })
  }

  async function copy() {
    const show = library.show()
    if (!show) return
    const value = reference(show, player.time())
    try {
      await navigator.clipboard.writeText(value)
      window.clearTimeout(timer)
      setCopied(true)
      timer = window.setTimeout(() => setCopied(false), 1900)
    } catch {
      setPaste(value)
    }
  }

  function key(e: KeyboardEvent) {
    if (e.key === 'Tab') navigatingByTab = true
    if (help.open || e.metaKey || e.altKey || e.ctrlKey || e.isComposing) return
    if (e.key === 'Escape') {
      if (menu()) setMenu(undefined)
      else if (paste()) setPaste('')
      else if (view() === 'fullscreen') changeView('player')
      return
    }
    if (e.target instanceof HTMLInputElement && e.key !== ' ') return
    if (e.key === '?') {
      help.showModal()
      return
    }
    const show = library.show()
    if (!show) return
    if (e.repeat && !e.key.startsWith('Arrow')) return
    if (e.key === ' ' && (menu() || (navigatingByTab && e.target instanceof HTMLButtonElement))) return
    switch (e.key.toLowerCase()) {
      case 'b':
        changeView(view() === 'board' ? 'player' : 'board')
        break
      case 'c':
        void copy()
        break
      case 'm':
        player.mute()
        break
      case 'l':
        player.setRepeat((v) => !v)
        break
      case 'f':
        toggleFullscreen()
        break
      case ' ':
        if (view() === 'board') changeView('player')
        player.toggle()
        break
      case 'arrowleft':
      case 'arrowright': {
        const by = e.key === 'ArrowLeft' ? -1 : 1
        if (e.shiftKey) player.jump(by)
        else player.seek(player.time() + by)
        break
      }
      case 'home':
        player.seek(0)
        break
      case 'end':
        player.seek(show.duration)
        break
      default:
        return
    }
    e.preventDefault()
  }

  onSettled(() => {
    const outside = (e: Event) => {
      navigatingByTab = false
      if (!(e.target as Element).closest('.popup-owner')) setMenu(undefined)
    }
    const onFullscreenChange = () => {
      if (document.fullscreenElement) {
        if (view() !== 'fullscreen') exitNativeFullscreen()
      } else if (view() === 'fullscreen' && !enteringFullscreen) {
        setView('player')
      }
    }
    window.addEventListener('keydown', key)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', key)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('fullscreenchange', onFullscreenChange)
    }
  })
  return (
    <div class={['app', { full: view() === 'fullscreen' }]}>
      <Header
        library={library}
        overview={view() === 'board'}
        changeView={changeView}
        menu={menu()}
        toggle={toggle}
        goTo={goTo}
        copy={copy}
        copied={copied()}
        shortcuts={() => help.showModal()}
      />
      <Show
        when={library.show()}
        fallback={
          <main class="empty">
            <FolderOpen size={38} />
            <h1>
              {library.status() === 'connecting'
                ? 'ボードを読み込んでいます'
                : library.status() === 'offline'
                  ? '接続を待っています'
                  : 'ボードを表示できません'}
            </h1>
            <p>{library.error()}</p>
          </main>
        }
      >
        {(show) => (
          <Viewer
            show={show()}
            player={player}
            changes={library.changes()}
            view={view()}
            fullscreen={toggleFullscreen}
            menu={menu()}
            toggle={toggle}
            goTo={goTo}
          />
        )}
      </Show>
      <Show when={library.show() && (library.error() || player.audioBlocked())}>
        <div role="status" class="notice">
          <AlertCircle size={17} />
          {library.error()
            ? `${library.error()} 直前のボードを表示中です。`
            : '音声を再生できません。絵と字幕を再生しています。'}
        </div>
      </Show>
      <Show when={copied()}>
        <div class="notice success" role="status">
          <Check size={16} />
          カットと再生位置をコピーしました
        </div>
      </Show>
      <Show when={paste()}>
        <div class="notice paste">
          <input
            aria-label="手動でコピー"
            readonly
            value={paste()}
            ref={(node) => onSettled(() => node.select())}
          />
          <button class="icon" aria-label="閉じる" onClick={() => setPaste('')}>
            <X size={16} />
          </button>
        </div>
      </Show>
      <Shortcuts
        save={(el) => {
          help = el
        }}
      />
    </div>
  )
}

function Viewer(props: {
  show: Sequence
  player: Player
  changes: Change[]
  view: View
  fullscreen: () => void
  menu?: Menu
  toggle: (menu?: Menu) => void
  goTo: (time: number, play?: boolean) => void
}) {
  const p = props.player
  const [captions, setCaptions] = createSignal(true)
  const cut = createMemo(() => cutAt(props.show, p.time()))
  const voices = createMemo(() => props.show.sounds.filter((s) => s.kind === 'voice'))
  const dialogue = createMemo(() => voices().filter((sound) => activeAt(sound, p.time())), {
    equals: (a, b) => a.length === b.length && a.every((clip, i) => clip === b[i]),
  })
  const aspect = () => {
    const [w, h] = props.show.aspect.split(':').map(Number)
    return w / h
  }
  createEffect(
    () => props.show.cuts[cut().index + 1]?.url,
    (url) => {
      if (url) {
        const image = new Image()
        image.src = url
      }
    },
  )

  return (
    <Show
      when={props.view !== 'board'}
      fallback={<Overview show={props.show} cut={cut()} changes={props.changes} open={props.goTo} />}
    >
      <main class="workspace">
        <section class="player" aria-label="プレイヤー" style={{ '--ratio': String(aspect()) }}>
          <div class="canvas">
            <button
              class="screen"
              aria-label={p.playing() ? '画面で一時停止' : '画面で再生'}
              onClick={p.toggle}
            >
              <Frame cut={cut()} voices={captions() ? dialogue() : undefined} />
            </button>
          </div>
          <Show when={props.view === 'fullscreen'}>
            <input
              aria-label="再生位置"
              class="progress"
              type="range"
              value={p.time()}
              min={0}
              max={props.show.duration}
              step={0.01}
              onInput={(e) => p.seek(e.currentTarget.valueAsNumber)}
              style={{ '--fill': (p.time() / props.show.duration) * 100 + '%' }}
            />
          </Show>
          <Controls
            player={p}
            duration={props.show.duration}
            full={props.view === 'fullscreen'}
            fullscreen={props.fullscreen}
            captions={captions()}
            captionToggle={() => setCaptions((c) => !c)}
            voice={voices().length > 0}
            speedOpen={props.menu === 'speed'}
            toggleSpeed={() => props.toggle('speed')}
          />
        </section>
        <Details show={props.show} cut={cut()} player={p} />
      </main>
      <Timeline show={props.show} cut={cut()} player={p} changes={props.changes} />
    </Show>
  )
}
