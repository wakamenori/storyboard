import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

// A one-second mono PCM tone keeps audio assertions independent of sample projects and codecs.
function tone() {
  const rate = 16000
  const wav = Buffer.alloc(44 + 2 * rate)
  wav.write('RIFF')
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(rate, 24)
  wav.writeUInt32LE(rate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(rate * 2, 40)
  for (let i = 0; i < rate; i++)
    wav.writeInt16LE(Math.round(3000 * Math.sin((2 * Math.PI * 440 * i) / rate)), 44 + i * 2)
  return wav
}

export async function fixtures(root: string) {
  const project = join(root, 'demo')
  const draft = join(root, 'demo-draft')
  await mkdir(project, { recursive: true })
  await mkdir(draft, { recursive: true })
  await writeFile(join(project, 'frame.png'), pixel)
  await writeFile(join(project, 'tone.wav'), tone())
  const image = 'frame.png'
  const source = { src: 'tone.wav', loop: true }
  const cuts = [
    { id: 'stage', title: '開演前', duration: 4.5, image },
    { id: 'lights', title: '客席の明かり', duration: 3.5, image },
    { id: 'bell', title: '合図', text: 'ベルが鳴る', duration: 3 },
    { id: 'curtain', title: '幕が上がる', duration: 5, image },
    { id: 'applause', title: '拍手', duration: 6, image },
  ]
  const audio = [
    { id: 'crowd', kind: 'ambience', label: 'ざわめき', start: 0, duration: 22, ...source },
    { id: 'chime', kind: 'se', label: 'チャイム', start: 0, duration: 5.2, ...source },
    { id: 'bell', kind: 'se', label: 'ベル', start: 7.65, duration: 2.2, ...source },
    {
      id: 'curtain',
      kind: 'voice',
      label: 'いよいよ開演です。',
      start: { cut: 'curtain', offset: -0.8 },
      duration: 2.9,
      ...source,
    },
    { id: 'reply', kind: 'voice', label: '始まった。', start: 14.9, duration: 1.7, ...source },
  ]
  await writeFile(join(project, 'board.json'), JSON.stringify({ title: '舞台', cuts, audio }))
  await writeFile(
    join(draft, 'board.json'),
    JSON.stringify({
      title: '舞台の文字コンテ',
      cuts: cuts
        .filter((c) => c.id !== 'bell')
        .map(({ id, title }) => ({
          id,
          title,
          duration: id === 'stage' ? 3 : 1.5,
          text: id === 'stage' ? '客席が埋まる' : title,
        })),
    }),
  )
}
