export interface ProductFacts {
  slug: string
  revision: number
  independentParts: number | null
  independentPartsEvidence: string
  hotspotCount: number | null
  guideStepCount: number | null
  viewCount: number | null
  actionCount: number | null
  capabilities: string[]
  resourceBytes: number | null
}
export interface AssetHealth {
  slug: string
  revision: number
  scope: 'saved'
  checks: { id: string; status: string; message: string; details: string[] }[]
  facts: ProductFacts
}
export interface AdminOverview {
  publishedProducts: number
  categories: number
  totals: { views: number; parts: number; structures: number }
  popularExhibits: {
    productSlug: string
    name: string
    views: number
    parts: number
    structures: number
  }[]
  popularParts: {
    productSlug: string
    productName: string
    referenceId: string
    name: string
    group?: string
    count: number
  }[]
}
