import { fixtures } from './fixtures.ts'
import { test, expect, type Page } from '@playwright/test'
import { cp, mkdir, rm, writeFile, rename } from 'node:fs/promises'
import { resolve } from 'node:path'

const root = resolve('.tmp/tests/boards')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const live = resolve(root, 'live')
const file = resolve(live, 'board.json')
const crop = { id: 'second', title: '点灯', text: '照明がつく', duration: 6, image: 'frame.png' }
const first = { id: 'first', title: '暗転', text: '間を置く', duration: 3 }
const save = async (cuts: object[]) => {
  await writeFile(
    file + '.tmp',
    JSON.stringify({
      title: '作業中',
      cuts,
      audio: [
        {
          id: 'j',
          kind: 'voice',
          start: { cut: 'second', offset: -0.5 },
          duration: 2,
          label: '開始',
          src: 'voice.wav',
        },
      ],
    }),
  )
  await rename(file + '.tmp', file)
}

test.beforeAll(async () => {
  await fixtures(root)
  await rm(live, { recursive: true, force: true })
})

async function measureOutput(page: Page) {
  await page.addInitScript(function exposeOutputLevel() {
    const proto = AudioNode.prototype
    const connect = proto.connect
    proto.connect = function (this: AudioNode, dest: AudioNode, ...rest: number[]) {
      if (dest instanceof AudioDestinationNode) {
        const analyser = this.context.createAnalyser()
        Reflect.apply(connect, this, [analyser])
        Object.assign(window, {
          level() {
            const data = new Float32Array(1024)
            analyser.getFloatTimeDomainData(data)
            return Math.max(...data)
          },
        })
      }
      return Reflect.apply(connect, this, [dest, ...rest])
    } as AudioNode['connect']
  })
  return () => page.evaluate(() => (window as Window & { level?: () => number }).level?.() ?? 0)
}

test('listen and review a work in progress from text through the final image', async ({
  page,
  context,
  browserName,
}) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const failures: string[] = []
  page.on('pageerror', (e) => failures.push(e.message))
  const level = await measureOutput(page)
  await page.goto('/?board=demo')
  await expect(page.locator('.wave')).toHaveCount(5)
  await expect(page.locator('.screen img')).toHaveAttribute('alt', '開演前')
  await button(page, '再生').click()
  await expect.poll(level).toBeGreaterThan(0.001)
  await button(page, 'ミュート').click()
  await expect.poll(level).toBeLessThan(0.0001)
  await button(page, 'ミュート解除').click()
  await expect.poll(level).toBeGreaterThan(0.001)
  await page.keyboard.press('Space')
  await expect(button(page, '再生')).toBeVisible()
  await expect.poll(level).toBe(0)
  await button(page, 'セリフ いよいよ開演です。').click()
  await expect(page.getByTestId('time')).toContainText('00:10.2')
  await expect(page.locator('.intertitle p')).toContainText('ベル')
  await expect(page.locator('.subtitles')).toHaveText('いよいよ開演です。')
  await button(page, '再生').click()
  await expect(page.locator('.screen img')).toHaveAttribute('alt', '幕が上がる')
  await button(page, '一時停止').click()
  await button(page, '位置をコピー').click()
  if (browserName === 'chromium') {
    const ref = await page.evaluate(() => navigator.clipboard.readText())
    expect(ref).toContain('boards/demo/board.json')
    expect(ref).toContain('CUT 04「幕が上がる」[id=curtain]')
  }
  await page.keyboard.press('Space')
  await expect(button(page, '一時停止')).toBeVisible()
  await button(page, 'ボード').click()
  await expect(page.locator('.board-card')).toHaveCount(5)
  await page.locator('.board-card').last().click()
  await expect(page.getByTestId('time')).toContainText('00:16.0')
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowLeft')
  await button(page, '再生速度').click()
  await button(page, '2×').click()
  await button(page, '再生').click()
  await expect(button(page, '最初から再生')).toBeVisible()
  await expect(page.getByTestId('time')).toContainText('00:22.0')
  await button(page, '最初から再生').click()
  await expect(page.locator('.screen img')).toHaveAttribute('alt', '開演前')
  await button(page, '一時停止').click()
  expect(failures).toEqual([])
})

test('previewing a cue isolates it from the mix and keeps the playhead still', async ({ page }) => {
  const level = await measureOutput(page)
  await page.goto('/?board=demo')
  await expect(page.locator('.wave')).toHaveCount(5)
  await button(page, '効果音 チャイム').click()
  const preview = button(page, 'チャイム を単体再生')
  await expect(preview.locator('.cue-action')).toBeVisible()
  await preview.click()
  await expect(button(page, 'チャイム の単体再生を停止')).toBeVisible()
  await expect.poll(level).toBeGreaterThan(0.01)
  const solo = await level()
  await expect(page.getByTestId('time')).toContainText('00:00.0')

  // At zero the chime and the crowd use the same file, with identical timing and gain.
  await button(page, '再生').click()
  await expect.poll(level).toBeCloseTo(solo * 2, 2)
  await button(page, 'カット 03 合図').click()
  await button(page, '効果音 チャイム').click()
  await expect(button(page, '効果音 チャイム')).toHaveAttribute('aria-pressed', 'true')
  await preview.click()
  await expect(button(page, '再生')).toBeVisible()
  await expect.poll(level).toBeCloseTo(solo, 2)
  await button(page, 'チャイム の単体再生を停止').click()
  await expect.poll(level).toBe(0)

  // The bell starts in the previous cut. Previewing it here must keep this cut on screen.
  await button(page, 'カット 03 合図').click()
  await button(page, 'ざわめき を単体再生').click()
  await button(page, 'ベル を単体再生').click()
  await expect(page.locator('.clip.selected')).toHaveAttribute('data-sound', 'bell')
  await expect(button(page, 'ベル の単体再生を停止')).toBeVisible()
  await expect.poll(level).toBeCloseTo(solo, 2)
  await expect(button(page, 'ベル を単体再生')).toBeVisible()
  await expect.poll(level).toBe(0)
  await expect(page.getByTestId('time')).toContainText('00:08.0')
  await expect(page.locator('h1')).toHaveText('合図')

  await button(page, 'ざわめき を単体再生').click()
  await expect.poll(level).toBeGreaterThan(0.01)
  await page.keyboard.press('Escape')
  await expect.poll(level).toBe(0)
  await expect(page.locator('.clip.selected')).toHaveCount(0)
})

test('a project with no assets plays every card and loops correctly', async ({ page }) => {
  await page.goto('/')
  await button(page, '作品を選ぶ').click()
  await page.getByRole('button', { name: /舞台の文字コンテ/ }).click()
  await expect(page.locator('.screen p')).toContainText('客席')
  await expect(page.locator('.clip')).toHaveCount(0)
  await button(page, '再生速度').click()
  await button(page, '2×').click()
  await button(page, 'リピート').click()
  await page.keyboard.press('Space')
  for (const title of ['客席の明かり', '幕が上がる', '拍手', '開演前']) {
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
  }
  await page.keyboard.press('Space')
  await expect(button(page, '再生')).toBeVisible()
  await page.keyboard.press('Shift+ArrowRight')
  await expect(page.getByTestId('time')).toContainText('00:03.0')
})

test('changing views preserves the cut and captions, switching projects resets the position', async ({
  page,
}) => {
  await page.goto('/?board=demo')
  await button(page, 'セリフ いよいよ開演です。').click()
  await button(page, '字幕').click()
  await page.keyboard.press('f')
  await expect(button(page, '全画面を終了')).toBeVisible()
  await page.waitForFunction(() => !document.fullscreenEnabled || !!document.fullscreenElement)
  await page.keyboard.press('b')
  await expect(button(page, '最初から再生')).toBeVisible()
  await page.waitForFunction(() => !document.fullscreenElement)
  await page.keyboard.press('b')
  await expect(page.getByTestId('time')).toContainText('00:10.2')
  await expect(button(page, '字幕')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.screen')).not.toContainText('いよいよ開演です。')

  await button(page, '作品を選ぶ').click()
  await page.getByRole('button', { name: /舞台の文字コンテ/ }).click()
  await expect(page.getByTestId('time')).toContainText('00:00.0')
  await page.goBack()
  await expect(button(page, '作品を選ぶ')).toHaveText('舞台')
  await expect(button(page, 'カット 01 開演前')).toHaveAttribute('aria-current', 'true')
  await expect(page.getByTestId('time')).toContainText('00:00.0')
})

test('opening the board cancels a pending fullscreen request', async ({ page }) => {
  await page.goto('/?board=demo')
  await expect(button(page, '全画面')).toBeVisible()
  await page.evaluate(() => {
    const root = document.documentElement
    const request = root.requestFullscreen.bind(root)
    root.requestFullscreen = async () => {
      await new Promise((resolve) =>
        document.addEventListener('release-fullscreen', resolve, { once: true }),
      )
      return request()
    }
  })
  await page.keyboard.press('f')
  await expect(button(page, '全画面を終了')).toBeVisible()
  await page.keyboard.press('b')
  await expect(button(page, '最初から再生')).toBeVisible()
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        document.addEventListener('fullscreenchange', () => resolve(), { once: true })
        document.dispatchEvent(new Event('release-fullscreen'))
      }),
  )
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false)
  await expect(button(page, '作品を選ぶ')).toBeVisible()
  await expect(button(page, 'ボード')).toHaveAttribute('aria-pressed', 'true')
})

test('an agent can add, retime and replace files without disrupting the viewer', async ({ page }) => {
  await page.goto('/?board=demo')
  await expect(page.locator('h1')).toHaveText('開演前')
  await mkdir(live, { recursive: true })
  await save([first, crop])
  await button(page, '作品を選ぶ').click()
  await page.getByRole('button', { name: /作業中/ }).click()
  await button(page, 'カット 02 点灯').click()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('time')).toContainText('00:04.0')
  await expect(page.locator('.screen p')).toHaveText(crop.text)
  await expect(page.locator('.clip.silent')).toHaveCount(1)
  await expect(button(page, '開始 を単体再生')).toBeDisabled()
  const refreshed: string[] = []
  page.on('framenavigated', (f) => refreshed.push(f.url()))
  await save([{ ...first, duration: 5 }, crop])
  await expect(page.getByTestId('time')).toContainText('00:06.0')
  await expect(page.locator('h1')).toHaveText(crop.title)
  await button(page, '変更箇所を表示').click()
  await expect(page.locator('.change-list')).toContainText('3秒 → 5秒')
  await button(page, '確認済みにする').click()
  await button(page, '再生').click()
  await writeFile(file, '{"title":')
  await expect(page.getByRole('status')).toContainText('直前のボード')
  await expect(button(page, '一時停止')).toBeVisible()
  await save([
    { ...first, duration: 5 },
    { ...crop, motion: '舞台に寄る。' },
  ])
  await expect(page.locator('.motion')).toContainText('舞台に寄る。')
  await expect(page.getByRole('status')).toHaveCount(0)
  await button(page, '一時停止').click()
  const paused = await page.getByTestId('time').innerText()
  await cp(resolve(root, 'demo/frame.png'), resolve(live, 'frame.png'))
  await cp(resolve(root, 'demo/tone.wav'), resolve(live, 'voice.wav'))
  const image = page.locator('.screen img')
  await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0)
  await expect(page.locator('.wave')).toHaveCount(1)
  await expect(button(page, '開始 を単体再生')).toBeEnabled()
  const url = await image.getAttribute('src')
  await cp(resolve(root, 'demo/frame.png'), resolve(live, 'frame.png'))
  await expect(image).not.toHaveAttribute('src', url!)
  await button(page, '変更箇所を表示').click()
  await expect(page.locator('.change-list')).toContainText('絵を変更、動きを変更')
  await expect(page.locator('.change-list')).toContainText('音を変更')
  await button(page, '確認済みにする').click()
  await expect(button(page, '変更箇所を表示')).toHaveCount(0)
  await expect(page.getByTestId('time')).toHaveText(paused.replace(/\n/g, ''))
  expect(refreshed).toEqual([])
  await rm(live, { recursive: true, force: true })
})

test('timeline dragging and small-screen controls', async ({ page }) => {
  await page.goto('/?board=demo')
  await expect(page.locator('.tile')).toHaveCount(5)
  await expect(button(page, '先頭に戻る')).toBeDisabled()
  await expect(button(page, '末尾へ進む')).toBeEnabled()
  const ruler = (await page.locator('.ruler').boundingBox())!
  await page.mouse.move(Math.ceil(ruler.x + ruler.width / 2), ruler.y + 5)
  await expect(page.locator('.time-guide')).toHaveText('00:11.0')
  await page.mouse.move(ruler.x + 5, ruler.y + 5)
  await page.mouse.down()
  await page.mouse.move(ruler.x + ruler.width * 0.51, ruler.y + 5, { steps: 8 })
  await page.mouse.up()
  await expect(page.locator('h1')).toHaveText('幕が上がる')
  await expect(button(page, '先頭に戻る')).toBeEnabled()
  const film = (await page.locator('.film').boundingBox())!
  await page.mouse.move(film.x + film.width * 0.23, film.y + 12)
  await page.mouse.down()
  await page.mouse.move(film.x + film.width * 0.81, film.y + 12, { steps: 5 })
  await page.mouse.up()
  await expect(page.getByTestId('time')).toContainText('00:17.8')
  await button(page, '前のカット').click()
  await page.setViewportSize({ width: 375, height: 720 })
  await expect(button(page, '再生')).toBeVisible()
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(375)
  await button(page, '次のカット').click()
  await expect(page.locator('h1')).toHaveText('拍手')
  await button(page, '末尾へ進む').click()
  await expect(page.getByTestId('time')).toContainText('00:22.0')
  await expect(button(page, '末尾へ進む')).toBeDisabled()
  await expect(button(page, '先頭に戻る')).toBeEnabled()
  await button(page, '先頭に戻る').click()
  await expect(page.getByTestId('time')).toContainText('00:00.0')
  await expect(button(page, '先頭に戻る')).toBeDisabled()
  await expect(button(page, '末尾へ進む')).toBeEnabled()
  await button(page, '全画面').click()
  await expect(button(page, '全画面を終了')).toBeVisible()
  await button(page, '全画面を終了').click()
  await expect(page.locator('.details')).toBeVisible()
})

test('damaged media in a portrait board falls back to timed text and silent captions', async ({
  page,
}) => {
  const dir = resolve(root, 'portrait')
  await mkdir(dir, { recursive: true })
  try {
    await writeFile(resolve(dir, 'image.png'), 'incomplete')
    await writeFile(resolve(dir, 'sound.wav'), 'incomplete')
    await writeFile(
      resolve(dir, 'board.json'),
      JSON.stringify({
        title: '縦のコンテ',
        aspect: '9:16',
        cuts: [
          { id: 'start', image: 'image.png', text: 'まだ絵がない。', duration: 1.3 },
          { id: 'next', text: 'そのまま先に進む。' },
        ],
        audio: [
          { id: 'voice', kind: 'voice', label: 'もうすぐ。', start: 0, duration: 1, src: 'sound.wav' },
        ],
      }),
    )
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/?board=portrait')
    await expect(page.locator('.screen .missing')).toBeVisible()
    await expect(page.locator('.screen p')).toHaveText('まだ絵がない。')
    await expect(page.locator('.cue .muted')).toContainText('読込不可')
    await expect(button(page, 'もうすぐ。 を単体再生')).toBeDisabled()
    const screen = (await page.locator('.screen').boundingBox())!
    expect(screen.height).toBeGreaterThan(360)
    expect(screen.width / screen.height).toBeCloseTo(9 / 16)
    await button(page, '再生').click()
    await expect(page.locator('.subtitles')).toHaveText('もうすぐ。')
    await expect(page.locator('.screen p')).toHaveText('そのまま先に進む。')
    await expect(page.locator('.subtitles')).toHaveCount(0)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('selecting and copying sound cues and camera motion references', async ({
  page,
  context,
  browserName,
}) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const dir = resolve(root, 'copy-ref')
  await mkdir(dir, { recursive: true })
  try {
    await writeFile(
      resolve(dir, 'board.json'),
      JSON.stringify({
        title: '参照テスト',
        cuts: [
          { id: 'intro', title: '導入', text: '静かな部屋。', motion: 'ゆっくり寄る。', duration: 4 },
          { id: 'next', title: '続き', text: '扉が開く。', duration: 4 },
        ],
        audio: [
          { id: 'bell', kind: 'se', label: 'チャイム', start: 0.5, duration: 2 },
          { id: 'line', kind: 'voice', label: 'こんにちは。', start: 2, duration: 2 },
        ],
      }),
    )
    await page.goto('/?board=copy-ref')
    await expect(page.locator('h1')).toHaveText('導入')
    await expect(button(page, '位置をコピー')).toBeVisible()

    // 1. Clicking a sound in Details selects it in both Details and Timeline, updates Header button, and C copies it
    await page.locator('.cue-row').filter({ hasText: 'チャイム' }).locator('.cue').click()
    await expect(page.locator('.cue-row.selected')).toContainText('チャイム')
    await expect(page.locator('.clip.selected')).toContainText('チャイム')
    await expect(button(page, 'チャイム を単体再生')).toBeDisabled()
    await expect(page.getByTestId('time')).toContainText('00:00.5')
    await expect(button(page, '効果音をコピー')).toBeVisible()
    await page.keyboard.press('c')
    await expect(page.locator('.notice.success')).toContainText('効果音をコピーしました')
    if (browserName === 'chromium') {
      const ref = await page.evaluate(() => navigator.clipboard.readText())
      expect(ref).toBe(
        '「参照テスト」(boards/copy-ref/board.json) 効果音「チャイム」[audio=bell]（00:00.500〜00:02.500 / CUT 01[id=intro]）',
      )
    }

    // 2. Clicking the inline copy button copies that sound directly without moving the playhead
    await button(page, 'こんにちは。 をコピー').click()
    await expect(page.getByTestId('time')).toContainText('00:00.5')
    await expect(page.locator('.notice.success')).toContainText('セリフをコピーしました')
    if (browserName === 'chromium') {
      const ref = await page.evaluate(() => navigator.clipboard.readText())
      expect(ref).toBe(
        '「参照テスト」(boards/copy-ref/board.json) セリフ「こんにちは。」[audio=line]（00:02.000〜00:04.000 / CUT 01[id=intro]）',
      )
    }

    // 3. Clicking a timeline clip selects it and Esc clears selection back to 位置をコピー
    await button(page, 'セリフ こんにちは。').click()
    await expect(page.locator('.clip.selected')).toContainText('こんにちは。')
    await expect(page.locator('.cue-row.selected')).toContainText('こんにちは。')
    await expect(button(page, 'セリフをコピー')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.clip.selected')).toHaveCount(0)
    await expect(page.locator('.cue-row.selected')).toHaveCount(0)
    await expect(button(page, '位置をコピー')).toBeVisible()

    // 4. Selecting and copying カメラ・動き works
    await page.locator('.motion-select').click()
    await expect(page.locator('.motion-box.selected')).toBeVisible()
    await expect(button(page, '動きをコピー')).toBeVisible()
    await page.keyboard.press('c')
    await expect(page.locator('.notice.success')).toContainText('カメラ・動きをコピーしました')
    if (browserName === 'chromium') {
      const ref = await page.evaluate(() => navigator.clipboard.readText())
      expect(ref).toBe('「参照テスト」(boards/copy-ref/board.json) CUT 01「導入」[id=intro] のカメラ・動き')
    }
    await button(page, 'カメラ・動きをコピー').click()
    if (browserName === 'chromium') {
      const ref = await page.evaluate(() => navigator.clipboard.readText())
      expect(ref).toBe('「参照テスト」(boards/copy-ref/board.json) CUT 01「導入」[id=intro] のカメラ・動き')
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
