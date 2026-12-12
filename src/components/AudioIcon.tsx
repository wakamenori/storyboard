import { dynamic } from '@solidjs/web'
import { AudioLines, Mic, Music2 } from '@lucide/solid'
import type { Kind } from '../board.ts'

const icons = { voice: Mic, se: AudioLines, ambience: AudioLines, bgm: Music2 }

export function AudioIcon(props: { kind: Kind; size?: number }) {
  const Icon = dynamic(() => icons[props.kind])
  return <Icon size={props.size ?? 16} />
}
