import type { ProductSummary } from './types'
import { exhibitionPoster } from './exhibition'

export const legacyExhibitSlugs = new Set([
  'gamepad',
  'gaming-console',
  'oak-side-table',
  'potted-plant',
  'home-furniture-set',
  'toy-racer',
])

export interface GalleryItem extends ProductSummary {
  cover: string
}

/** Curated replacements apply only to the original cover, never an administrator's edit. */
export function galleryCover(item: Pick<ProductSummary, 'slug' | 'cover'>): string {
  const cover = item.cover?.trim() ?? ''
  const sample =
    (item.slug === 'typewriter-study' || item.slug === 'reventon') &&
    cover === `/covers/workbench/${item.slug}.png`
  if (cover && !sample && cover !== `/covers/workbench/${item.slug}-real.png`) return cover
  return item.slug === 'typewriter-study'
    ? '/covers/museum/typewriter-whole.webp'
    : (exhibitionPoster(item.slug)?.cover ?? cover)
}

/** Public API controls availability; curated artwork never limits membership. */
export function galleryItems(products: readonly ProductSummary[]): GalleryItem[] {
  return products
    .filter((item) => item.displayStatus === 'formal' && !legacyExhibitSlugs.has(item.slug))
    .map((item) => ({
      ...item,
      cover: galleryCover(item),
    }))
}

export function filterGallery(items: readonly GalleryItem[], query: string, category: string) {
  const term = query.trim().toLocaleLowerCase()
  return items.filter(
    (item) =>
      (!category || item.category === category) &&
      (!term || `${item.name} ${item.description}`.toLocaleLowerCase().includes(term)),
  )
}
