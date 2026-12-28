import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseProduct } from './api'

function loadPresentation(file: string) {
  return parseProduct(
    JSON.parse(readFileSync(`server/src/main/resources/presentations/${file}`, 'utf8')) as unknown,
  )
}

const forbiddenPhrases = [
  '不推断真实尺寸',
  '不是真实维修顺序',
  '不是真实维修拆解顺序',
  '联动演绎',
  '击发演绎',
  '不作为维修装配图',
  '参考标识',
]

function assertCleanCopy(file: string) {
  const product = loadPresentation(file)
  const fields: string[] = []
  for (const hotspot of product.presentation.hotspots) {
    fields.push(hotspot.name, hotspot.description)
  }
  for (const step of product.presentation.guide) {
    fields.push(step.title, step.description)
  }
  for (const text of fields) {
    const cleaned = text.replaceAll('Reventón', '')
    expect(cleaned).not.toMatch(/[A-Za-z]{4,}/)
    for (const phrase of forbiddenPhrases) {
      expect(text).not.toContain(phrase)
    }
  }
  return product
}

describe('exhibit presentation Chinese copy quality', () => {
  it('validates typewriter-kimi-v1.json counts, required bindings, and zero English leakage', () => {
    const product = assertCleanCopy('typewriter-kimi-v1.json')
    const hotspots = product.presentation.hotspots
    expect(hotspots).toHaveLength(572)
    expect(hotspots.some((h) => h.name === '按键 · 24 · A')).toBe(true)
    expect(hotspots.some((h) => h.name === '字杆 · 01')).toBe(true)

    const markers = hotspots.filter((h) => h.marker)
    expect(markers).toHaveLength(8)
    for (const token of ['字杆', '按键', '色带', '滚筒', '机架']) {
      expect(markers.some((h) => h.name.includes(token))).toBe(true)
    }
  })

  it('validates piano-kimi-v1.json counts, marker substrings, and zero English leakage', () => {
    const product = assertCleanCopy('piano-kimi-v1.json')
    const hotspots = product.presentation.hotspots
    expect(hotspots).toHaveLength(823)

    const markers = hotspots.filter((h) => h.marker)
    expect(markers).toHaveLength(8)
    for (const token of [
      '主琴盖',
      '弧形琴壳',
      '键盘框架',
      '击弦机构',
      '铸铁板',
      '弦桥',
      '音板',
      '踏板',
    ]) {
      expect(markers.some((h) => h.name.includes(token))).toBe(true)
    }
  })

  it('validates reventon-workbench-v1.json counts, marker substrings, and zero inline disclaimers', () => {
    const product = assertCleanCopy('reventon-workbench-v1.json')
    const hotspots = product.presentation.hotspots
    expect(hotspots).toHaveLength(40)

    const markers = hotspots.filter((h) => h.marker)
    expect(markers).toHaveLength(9)
    for (const token of [
      '楔形车身',
      '前舱盖',
      '后扩散器',
      '右侧车门',
      '前风挡',
      '后舱盖',
      '前轮',
      'V12',
      '驾驶座椅',
    ]) {
      expect(markers.some((h) => h.name.includes(token))).toBe(true)
    }
  })
})
