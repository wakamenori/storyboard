import { z } from 'zod'

const name = z.string().trim().min(1)
const seconds = z.number().nonnegative()
const id = name.regex(/^[^\s/\\#?]+$/, 'ID に空白や / \\ # ? は使えません')
const file = name.refine(
  (value) => value.split('/').every((part) => part && !part.startsWith('.') && !/[\\:?#\0]/.test(part)),
  'ボード内のファイルを相対パスで指定してください',
)
const cut = z.strictObject({
  id,
  title: name.optional(),
  text: z.string().optional(),
  duration: z.number().positive().default(3),
  image: file.optional(),
  motion: z.string().optional(),
})

const sound = z.strictObject({
  id,
  kind: z.enum(['voice', 'se', 'ambience', 'bgm']),
  label: name,
  src: file.optional(),
  start: z.union([seconds, z.strictObject({ cut: id, offset: z.number().default(0) })]),
  duration: z.number().positive(),
  trim: seconds.default(0),
  volume: seconds.max(1).default(1),
  fadeIn: seconds.default(0),
  fadeOut: seconds.default(0),
  loop: z.boolean().default(false),
})

export const boardSchema = z
  .strictObject({
    title: name,
    aspect: z.enum(['16:9', '9:16', '4:3', '1:1', '2.39:1']).default('16:9'),
    cuts: z.array(cut).default([]),
    audio: z.array(sound).default([]),
  })
  .superRefine((board, ctx) => {
    for (const key of ['cuts', 'audio'] as const) {
      const ids = new Set<string>()
      board[key].forEach(({ id }, index) => {
        if (ids.has(id)) {
          ctx.addIssue({
            code: 'custom',
            path: [key, index, 'id'],
            message: `ID「${id}」が重複しています`,
          })
        }
        ids.add(id)
      })
    }
    const ids = new Set(board.cuts.map((item) => item.id))
    board.audio.forEach((item, index) => {
      if (typeof item.start === 'object' && !ids.has(item.start.cut)) {
        ctx.addIssue({
          code: 'custom',
          path: ['audio', index, 'start'],
          message: `カット「${item.start.cut}」が見つかりません`,
        })
      }
      if (item.fadeIn + item.fadeOut > item.duration + 1e-8) {
        ctx.addIssue({
          code: 'custom',
          path: ['audio', index],
          message: 'フェードの合計が音の長さを超えています',
        })
      }
    })
  })

export type Board = z.infer<typeof boardSchema>
