import { createMemo, createSignal, onSettled } from 'solid-js'
import { timeline, type Entry, type Timeline } from './board.ts'
import { changesBetween } from './changes.ts'

const boardFromUrl = () => new URL(location.href).searchParams.get('board')

export function createLibrary() {
  const [entries, setEntries] = createSignal<Entry[]>([])
  const [show, setShow] = createSignal<Timeline>()
  const [status, setStatus] = createSignal<'connecting' | 'online' | 'offline'>('connecting')
  const [error, setError] = createSignal('')
  const [added, setAdded] = createSignal<string>()
  const [selected, setSelected] = createSignal(boardFromUrl())
  const [reviewed, setReviewed] = createSignal<Timeline>()
  let applied: string | undefined

  const changes = createMemo(() => {
    const before = reviewed()
    const current = show()
    return before && current && before !== current ? changesBetween(before, current) : []
  })
  const dismiss = () => setReviewed(show())

  function apply(list: Entry[], target: string | null) {
    const entry = target
      ? list.find((item) => item.key === target)
      : (list.find((item) => 'board' in item) ?? list[0])
    if (!entry || 'error' in entry) {
      setSelected(target)
      setError(
        entry?.error ??
          (target
            ? '指定されたボードが見つかりません。'
            : 'boards フォルダにボードを追加してください。'),
      )
      if (show()?.key !== target) {
        setShow(undefined)
        setReviewed(undefined)
        applied = undefined
      }
      return
    }
    setSelected(entry.key)
    setError('')
    const revision = JSON.stringify(entry)
    if (revision === applied) return
    const next = timeline(entry)
    if (show()?.key !== next.key) setReviewed(next)
    applied = revision
    setShow(next)
    document.title = next.title + ' · Storyboard'
  }

  function select(key: string) {
    const url = new URL(location.href)
    url.searchParams.set('board', key)
    history.pushState(null, '', url)
    setAdded(undefined)
    apply(entries(), key)
  }

  onSettled(() => {
    const connection = new EventSource('/_boards')
    connection.onmessage = (event) => {
      const list: Entry[] = JSON.parse(event.data)
      setStatus('online')
      if (show()) {
        const known = new Set(
          entries()
            .filter((e) => 'board' in e)
            .map((e) => e.key),
        )
        const incoming = list.find((e) => 'board' in e && !known.has(e.key))
        if (incoming && selected() !== incoming.key) setAdded(incoming.key)
      }
      setEntries(list)
      apply(list, selected())
    }
    connection.onerror = () => setStatus('offline')
    const pop = () => apply(entries(), boardFromUrl())
    window.addEventListener('popstate', pop)
    return () => {
      connection.close()
      window.removeEventListener('popstate', pop)
    }
  })

  return { show, entries, changes, added, status, error, select, selected, dismiss }
}
export type Library = ReturnType<typeof createLibrary>
