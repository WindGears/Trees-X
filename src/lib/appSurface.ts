import { legacyExhibitSlugs } from './workbench/galleryCatalog'

/** Public products share one application; research and legacy entries are explicit. */
export function appSurface(href: string) {
  const url = new URL(href)
  if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return 'admin'
  if (url.searchParams.get('galleryPrototype') === '1') return 'prototype'
  if (
    url.searchParams.get('legacy') === '1' ||
    legacyExhibitSlugs.has(url.searchParams.get('product') ?? '')
  )
    return 'legacy'
  if (url.searchParams.get('view') === 'workbench') return 'workbench'
  const pipeline = url.searchParams.get('renderPipeline')
  if (pipeline && !['showcase', 'webgl'].includes(pipeline)) return 'workbench'
  return 'gallery'
}
