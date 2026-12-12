import { For, Show } from 'solid-js'
import {
  Check,
  ChevronDown,
  Columns3,
  Copy,
  History,
  Keyboard,
  LayoutGrid,
  RectangleHorizontal,
  X,
} from '@lucide/solid'
import type { Library } from '../library.ts'
import { clock } from '../board.ts'

export type Menu = 'projects' | 'speed' | 'changes'
export function Header(props: {
  library: Library
  overview: boolean
  changeView: (view: 'player' | 'board') => void
  copy: () => void
  copyLabel: string
  copied: boolean
  shortcuts: () => void
  menu?: Menu
  toggle: (menu?: Menu) => void
  goTo: (time: number) => void
}) {
  const library = props.library
  const status = () =>
    ({ online: '自動更新', connecting: '接続中', offline: '再接続中' })[library.status()]
  return (
    <header class="toolbar">
      <div class="brand-group">
        <span class="brand">
          <img width="31" height="28" alt="" src="/mark.svg" />
          <span>Storyboard</span>
        </span>
        <span class="slash">/</span>
        <div class="popup-owner">
          <button
            class="project"
            onClick={() => props.toggle('projects')}
            aria-expanded={props.menu === 'projects' ? 'true' : 'false'}
            aria-label="作品を選ぶ"
          >
            <span>{library.show()?.title ?? library.selected() ?? '作品を選ぶ'}</span>
            <ChevronDown size={15} />
            <Show when={library.added()}>
              <i class="new-dot" />
            </Show>
          </button>
          <Show when={props.menu === 'projects'}>
            <div class="popover projects">
              <div class="menu-title">
                <Columns3 size={15} />
                ローカルの作品
              </div>
              <For each={library.entries()} fallback={<p>ボードがありません</p>}>
                {(entry) => (
                  <button
                    class={{ selected: entry.key === library.selected() }}
                    onClick={() => {
                      library.select(entry.key)
                      props.changeView('player')
                    }}
                  >
                    <span>
                      {'board' in entry ? entry.board.title : entry.key}
                      <small>
                        {'board' in entry
                          ? `${entry.board.cuts.length} カット · boards/${entry.key}`
                          : '読み込みエラー'}
                      </small>
                    </span>
                    <Show when={entry.key === library.added()}>
                      <span class="updated">新着</span>
                    </Show>
                    <Show when={entry.key === library.selected()}>
                      <Check size={16} />
                    </Show>
                  </button>
                )}
              </For>
            </div>
          </Show>
        </div>
      </div>
      <nav class="view-switch" aria-label="表示モード">
        <button
          aria-pressed={!props.overview ? 'true' : 'false'}
          onClick={() => props.changeView('player')}
        >
          <RectangleHorizontal size={16} />
          プレイヤー
        </button>
        <button
          aria-pressed={props.overview ? 'true' : 'false'}
          onClick={() => props.changeView('board')}
        >
          <LayoutGrid size={15} />
          ボード
        </button>
      </nav>
      <div class="tools">
        <Show
          when={library.changes().length}
          fallback={
            <div
              class={['connection', library.status()]}
              title="ローカルファイルの変更を自動で反映します"
            >
              <i />
              <span>{status()}</span>
            </div>
          }
        >
          <div class="popup-owner">
            <button
              class="updates"
              onClick={() => props.toggle('changes')}
              aria-label="変更箇所を表示"
              aria-expanded={props.menu === 'changes' ? 'true' : 'false'}
            >
              <History size={16} />
              <span>変更</span>
              {library.changes().length}
            </button>
            <Show when={props.menu === 'changes'}>
              <div class="popover change-list">
                <div class="menu-title">
                  未確認の変更
                  <button
                    class="clear"
                    onClick={() => {
                      library.dismiss()
                      props.toggle()
                    }}
                  >
                    確認済みにする
                  </button>
                </div>
                <For each={library.changes()}>
                  {(item) => (
                    <button onClick={() => props.goTo(item.time)}>
                      <span>
                        {item.label}
                        <small>{item.detail}</small>
                      </span>
                      <span class="timestamp">{clock(item.time)}</span>
                    </button>
                  )}
                </For>
              </div>
            </Show>
          </div>
        </Show>
        <button
          class="icon keys"
          aria-label="キーボードショートカット"
          title="キーボードショートカット (?)"
          onClick={props.shortcuts}
        >
          <Keyboard size={19} />
        </button>
        <button
          class="copy"
          aria-label={props.copyLabel}
          title="チャットに貼れる参照をコピー (C)"
          disabled={!library.show()}
          onClick={() => props.copy()}
        >
          <Show
            when={!props.copied}
            fallback={
              <>
                <Check size={16} />
                <span>コピー済み</span>
              </>
            }
          >
            <Copy size={15} />
            <span>{props.copyLabel}</span>
          </Show>
        </button>
      </div>
    </header>
  )
}

export function Shortcuts(props: { save: (el: HTMLDialogElement) => void }) {
  const items = [
    ['再生・一時停止', 'Space'],
    ['1秒戻る・進む', '←　→'],
    ['前・次のカット', 'Shift + ←　→'],
    ['先頭・末尾', 'Home　End'],
    ['音声のオン・オフ', 'M'],
    ['リピート', 'L'],
    ['全画面', 'F'],
    ['現在の位置をコピー', 'C'],
    ['プレイヤー・ボードの切り替え', 'B'],
    ['ショートカット', '?'],
  ]
  return (
    <dialog
      class="shortcuts"
      ref={props.save}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close()
      }}
    >
      <div>
        <div class="dialog-head">
          <h2>キーボードショートカット</h2>
          <button
            class="icon"
            aria-label="閉じる"
            onClick={(e) => e.currentTarget.closest('dialog')?.close()}
          >
            <X size={18} />
          </button>
        </div>
        <For each={items}>
          {(item) => (
            <div class="shortcut">
              {item[0]}
              <kbd>{item[1]}</kbd>
            </div>
          )}
        </For>
      </div>
    </dialog>
  )
}
