// @vitest-environment happy-dom
import { createApp, h, nextTick } from 'vue'
import { readFileSync } from 'node:fs'
import { expect, test, vi } from 'vitest'
import * as editor from './editor'
import AdminNumber from '@/components/admin/AdminNumber.vue'
import { createProductDraft, provideProductDraft } from './productDraft'
import { parseProduct } from '@/lib/workbench/api'
test('the rendered numeric field preserves a cleared input, blocks submission, and releases deleted-field buffers', async () => {
  const samples: unknown[] = JSON.parse(
    readFileSync('server/src/main/resources/samples/products.json', 'utf8'),
  )
  const product = parseProduct(samples[0])
  const draft = createProductDraft(
    {
      item: {
        ...product,
        categoryId: 1,
        cover: null,
        displayStatus: 'prototype',
        revision: 0,
        listed: true,
        sortOrder: 0,
      },
      presentation: product.presentation,
    },
    false,
  )
  const original = draft.presentation.value.camera.minDistance
  draft.choose('camera')
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp({
    setup() {
      provideProductDraft(draft)
      return () =>
        draft.section.value !== 'camera'
          ? null
          : h(AdminNumber, {
              modelValue: draft.presentation.value.camera.minDistance,
              path: 'camera.minDistance',
              label: '最近距离',
              section: 'camera',
              'onUpdate:modelValue': (value: number) => {
                draft.presentation.value.camera.minDistance = value
              },
            })
    },
  })
  const validate = vi.spyOn(editor, 'validateEditor')
  try {
    app.mount(host)
    expect(Object.keys(draft.numbers)).toHaveLength(0)
    expect(Object.keys(draft.numberLabels)).toHaveLength(0)
    const validationCalls = validate.mock.calls.length
    let input = host.querySelector('input')!
    input.value = ''
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    expect(input.value).toBe('')
    expect(draft.presentation.value.camera.minDistance).toBe(original)
    expect(() => draft.payload()).toThrow('修正')
    expect(validate.mock.calls.length).toBe(validationCalls)
    draft.choose('guide')
    await nextTick()
    expect(host.querySelector('input')).toBeNull()
    expect(() => draft.payload()).toThrow('修正')
    expect(draft.issues.value.some((issue) => issue.path === 'camera.minDistance')).toBe(true)
    draft.choose('camera')
    await nextTick()
    input = host.querySelector('input')!
    expect(input.value).toBe('')
    input.value = '2.5'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    expect(draft.payload().presentation.camera.minDistance).toBe(2.5)
  } finally {
    app.unmount()
    host.remove()
    validate.mockRestore()
  }
  expect(draft.numbers['camera.minDistance']).toBeUndefined()
  expect(draft.numberLabels['camera.minDistance']).toBeUndefined()

  const hotspot = draft.presentation.value.hotspots[0]!
  const path = `hotspots.${hotspot.id}.cameraOffset.0`
  draft.numbers[path] = ''
  draft.numberLabels[path] = { label: '聚焦偏移 X', section: 'hotspots' }
  draft.releaseNumber(path)
  expect(draft.numbers[path]).toBe('')
  draft.presentation.value.hotspots.shift()
  draft.releaseNumber(path)
  expect(draft.numbers[path]).toBeUndefined()
  expect(draft.numberLabels[path]).toBeUndefined()
})
