import type { Sound } from './board.ts'

export function soundPlan(clip: Sound, position: number, length: number) {
  const available = length - clip.trim
  const start = Math.max(position, clip.start)
  const end = clip.loop ? clip.end : Math.min(clip.end, clip.start + available)
  if (end <= start || available <= 0) return
  const elapsed = start - clip.start
  const offset = clip.trim + (clip.loop ? elapsed % available : elapsed)
  const rampUp = clip.start + clip.fadeIn
  const rampDown = clip.end - clip.fadeOut

  function gainAt(t: number) {
    if (t < rampUp) return (clip.volume * (t - clip.start)) / clip.fadeIn
    if (t > rampDown) return (clip.volume * (clip.end - t)) / clip.fadeOut
    return clip.volume
  }
  const envelope = [start, ...[rampUp, rampDown].filter((t) => t > start && t < end), end].map((t) => ({
    time: t - position,
    gain: gainAt(t),
  }))
  return { delay: start - position, duration: end - start, offset, envelope }
}

export type Clips = ReadonlyMap<string, AudioBuffer | null>

// Decoding is independent of playback. A late asset joins at the current position.
export class Mixer {
  private context?: AudioContext
  private decoder?: OfflineAudioContext
  private master?: GainNode
  private sources = new Set<AudioBufferSourceNode>()
  private buffers = new Map<string, AudioBuffer | null>()
  private pending = new Map<string, AbortController>()
  private volume = 1

  load(sounds: Sound[], onReady: (data: Clips, url?: string) => void) {
    const urls = new Set(sounds.flatMap((c) => (c.url ? [c.url] : [])))
    for (const [url, request] of this.pending) {
      if (!urls.has(url)) {
        request.abort()
        this.pending.delete(url)
      }
    }
    for (const url of this.buffers.keys()) if (!urls.has(url)) this.buffers.delete(url)
    onReady(new Map(this.buffers))
    for (const url of urls) {
      if (this.buffers.has(url) || this.pending.has(url)) continue
      const controller = new AbortController()
      this.pending.set(url, controller)
      void this.decode(url, controller.signal).then((buffer) => {
        if (controller.signal.aborted) return
        this.pending.delete(url)
        this.buffers.set(url, buffer)
        onReady(new Map(this.buffers), url)
      })
    }
  }

  private async decode(url: string, signal: AbortSignal) {
    try {
      const res = await fetch(url, { signal })
      if (!res.ok) return null
      this.decoder ??= new OfflineAudioContext(1, 1, 44100)
      return await this.decoder.decodeAudioData(await res.arrayBuffer())
    } catch {
      return null
    }
  }

  async unlock() {
    if (!this.context) {
      this.context = new AudioContext()
      this.master = this.context.createGain()
      this.master.gain.value = this.volume
      this.master.connect(this.context.destination)
    }
    if (this.context.state !== 'running') await this.context.resume()
  }

  schedule(sounds: Sound[], position: number, rate: number, onlyUrl?: string) {
    const now = this.context?.currentTime
    for (const sound of sounds) {
      if (!onlyUrl || onlyUrl === sound.url) this.start(sound, position, rate, now)
    }
  }

  preview(sound: Sound, rate: number) {
    const src = this.start(sound, Math.max(0, sound.start), rate)
    if (!src) return
    return new Promise<void>((resolve) => src.addEventListener('ended', () => resolve(), { once: true }))
  }

  private start(sound: Sound, position: number, rate: number, at?: number) {
    const ctx = this.context
    if (!ctx || !this.master || ctx.state !== 'running' || !sound.url) return
    const now = at ?? ctx.currentTime
    const buffer = this.buffers.get(sound.url)
    if (!buffer) return
    const plan = soundPlan(sound, position, buffer.duration)
    if (!plan) return
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.playbackRate.value = rate
    src.loop = sound.loop
    src.loopStart = sound.trim
    const gain = ctx.createGain()
    src.connect(gain).connect(this.master)
    const [first, ...ramps] = plan.envelope
    gain.gain.setValueAtTime(first.gain, now + first.time / rate)
    for (const point of ramps) gain.gain.linearRampToValueAtTime(point.gain, now + point.time / rate)
    src.onended = () => {
      this.sources.delete(src)
      src.disconnect()
      gain.disconnect()
    }
    this.sources.add(src)
    src.start(now + plan.delay / rate, plan.offset)
    src.stop(now + (plan.delay + plan.duration) / rate)
    return src
  }

  setVolume(level: number) {
    this.volume = level
    if (this.master) this.master.gain.setTargetAtTime(level, this.master.context.currentTime, 0.012)
  }

  stop() {
    for (const node of this.sources) node.stop()
    this.sources.clear()
  }

  dispose() {
    this.stop()
    for (const pending of this.pending.values()) pending.abort()
    this.buffers.clear()
    void this.context?.close()
  }
}

// Downsample the section of the file that is actually used by this cue.
export function peaks(clip: Sound, buffer: AudioBuffer, count: number) {
  const samples = buffer.getChannelData(0)
  const size = buffer.sampleRate
  const first = Math.floor(clip.trim * size)
  const length = samples.length - first
  if (length <= 0) return []
  const from = Math.max(0, -clip.start) * size
  const step = (clip.duration * size - from) / count
  const maxes = Array.from({ length: count }, (_, index) => {
    let max = 0
    for (
      let i = Math.floor(from + index * step);
      i < from + (index + 1) * step;
      i += Math.max(1, Math.floor(step / 256))
    ) {
      if (!clip.loop && i >= length) break
      max = Math.max(max, Math.abs(samples[first + (i % length)]))
    }
    return max
  })
  const peak = Math.max(0.001, ...maxes)
  return maxes.map((x) => Math.sqrt(x / peak))
}
