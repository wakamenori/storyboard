import { createEffect, createSignal, onCleanup, type Accessor } from 'solid-js'
import { Mixer, type Clips } from './audio.ts'
import { afterUpdate, cutAt, type Sound, type Timeline } from './board.ts'

export function createPlayer(show: Accessor<Timeline | undefined>) {
  const mixer = new Mixer()
  let lastVolume = 0.85
  const [time, setTime] = createSignal(0)
  const [playing, setPlaying] = createSignal(false)
  const [rate, setRate] = createSignal(1)
  const [volume, setVolume] = createSignal(lastVolume)
  const [repeat, setRepeat] = createSignal(false)
  const [buffers, setBuffers] = createSignal<Clips>(new Map())
  const [audioBlocked, setAudioBlocked] = createSignal(false)
  let offset = 0
  let started: number | undefined
  let speed = 1
  let frame = 0
  let ready = false
  mixer.setVolume(lastVolume)

  function bufferFor(sound: Sound) {
    return sound.url ? buffers().get(sound.url) : null
  }

  function isSilent(sound: Sound) {
    const buffer = bufferFor(sound)
    return buffer === null || (buffer !== undefined && sound.trim >= buffer.duration)
  }

  function position() {
    return started === undefined ? offset : offset + ((performance.now() - started) * speed) / 1000
  }

  function schedule(current: Timeline | undefined, url?: string) {
    if (current && started !== undefined && ready) mixer.schedule(current.sounds, position(), speed, url)
  }

  function move(current: Timeline | undefined, to: number, run: boolean) {
    cancelAnimationFrame(frame)
    mixer.stop()
    const duration = current?.duration ?? 0
    offset = Math.min(Math.max(to, 0), duration)
    const active = run && offset < duration
    started = active ? performance.now() : undefined
    setTime(offset)
    setPlaying(active)
    if (active) {
      schedule(current)
      frame = requestAnimationFrame(tick)
    }
  }

  function tick() {
    const current = show()
    if (!current || started === undefined) return
    const now = position()
    if (now >= current.duration) {
      if (repeat()) move(current, now % current.duration, true)
      else move(current, current.duration, false)
    } else {
      setTime(now)
      frame = requestAnimationFrame(tick)
    }
  }

  createEffect(show, (next, previous) => {
    const sameProject = !!previous && !!next && previous.key === next.key
    const from = position()
    const to = sameProject ? afterUpdate(previous, next, from) : 0
    const resume = sameProject && started !== undefined
    const keepAudio =
      resume && from === to && JSON.stringify(previous.sounds) === JSON.stringify(next.sounds)
    if (keepAudio) return

    mixer.load(next?.sounds ?? [], (data, url) => {
      setBuffers(data)
      if (url) schedule(show(), url)
    })
    move(next, to, resume)
  })

  function play(from?: number) {
    const current = show()
    if (!current) return
    ready = false
    void mixer
      .unlock()
      .then(() => {
        if (ready) return
        ready = true
        setAudioBlocked(false)
        schedule(show())
      })
      .catch(() => setAudioBlocked(true))
    move(current, from ?? (offset >= current.duration ? 0 : position()), true)
  }

  const pause = () => move(show(), position(), false)
  const seek = (to: number) => move(show(), to, started !== undefined)
  const toggle = () => (started === undefined ? play() : pause())

  function jump(direction: -1 | 1) {
    const current = show()
    if (!current) return
    const { index } = cutAt(current, position())
    seek(current.cuts[index + direction]?.start ?? (direction === -1 ? 0 : current.duration))
  }

  function changeRate(value: number) {
    const time = position()
    speed = value
    setRate(value)
    seek(time)
  }

  function changeVolume(value: number) {
    if (value) lastVolume = value
    mixer.setVolume(value)
    setVolume(value)
  }
  const mute = () => changeVolume(volume() ? 0 : lastVolume)

  onCleanup(() => {
    cancelAnimationFrame(frame)
    started = undefined
    mixer.dispose()
  })

  return {
    time,
    playing,
    rate,
    volume,
    repeat,
    bufferFor,
    isSilent,
    audioBlocked,
    play,
    pause,
    seek,
    toggle,
    jump,
    changeRate,
    changeVolume,
    mute,
    setRepeat,
  }
}

export type Player = ReturnType<typeof createPlayer>
