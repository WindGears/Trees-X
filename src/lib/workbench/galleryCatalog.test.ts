import { expect, test } from 'vitest'
import { filterGallery, galleryCover, galleryItems } from './galleryCatalog'
import type { ProductSummary } from './types'

const item: ProductSummary = {
  slug: 'new-clock',
  name: '机械时钟',
  description: '观察齿轮',
  category: '机械',
  displayStatus: 'formal',
  cover: '/covers/clock.webp',
}
test('new formal exhibits enter the gallery without adding their slug to a whitelist', () => {
  expect(galleryItems([item])).toEqual([item])
  expect(
    galleryItems([
      { ...item, displayStatus: 'prototype' },
      { ...item, slug: 'gamepad' },
    ]),
  ).toEqual([])
})
test('curated covers do not override an administrator replacement on an existing exhibit', () => {
  expect(galleryItems([{ ...item, slug: 'typewriter-study' }])[0]?.cover).toBe(item.cover)
  expect(
    galleryItems([
      { ...item, slug: 'typewriter-study', cover: '/covers/workbench/typewriter-study-real.png' },
    ])[0]?.cover,
  ).toBe('/covers/museum/typewriter-whole.webp')
})
test('the original V4 sample covers use the real poster only for the matching exhibit', () => {
  for (const slug of ['reventon', 'typewriter-study']) {
    const sample = `/covers/workbench/${slug}.png`
    const poster = galleryCover({ slug, cover: sample })
    expect(poster).toBe(galleryCover({ slug, cover: `/covers/workbench/${slug}-real.png` }))
    expect(poster).not.toBe(sample)
    expect(galleryCover({ slug, cover: item.cover })).toBe(item.cover)
    expect(galleryCover({ slug: 'new-clock', cover: sample })).toBe(sample)
  }
})
test('search and category intersect and preserve API ordering without changing source data', () => {
  const items = galleryItems([
    item,
    { ...item, slug: 'new-piano', name: '钢琴', description: '琴弦', category: '乐器' },
  ])
  expect(filterGallery(items, '齿轮', '机械')).toEqual([items[0]])
  expect(filterGallery(items, '齿轮', '乐器')).toEqual([])
  expect(filterGallery(items, ' ', '')).toEqual(items)
  expect(items).toHaveLength(2)
})
