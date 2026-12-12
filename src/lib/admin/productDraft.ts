import {
  computed,
  getCurrentScope,
  inject,
  nextTick,
  onScopeDispose,
  provide,
  reactive,
  ref,
  watch,
  type InjectionKey,
} from 'vue'
import { parseProduct } from '@/lib/workbench/api'
import type { ProductPresentation } from '@/lib/workbench/types'
import type { AdminDetail, Edit } from './api'
import { copy, fieldId, validateEditor, type EditorSection, type EditorIssue } from './editor'

const invalidNumber = (raw: string) => !raw.trim() || !Number.isFinite(Number(raw))

export function createProductDraft(detail: AdminDetail, creating: boolean) {
  const item = ref({
    ...copy(detail.item),
    ...(creating ? { slug: '', name: '', listed: false, revision: 0 } : {}),
  })
  const presentation = ref<ProductPresentation>(copy(detail.presentation))
  const section = ref<EditorSection>('info')
  const focusHotspotId = ref('')
  const numbers = reactive<Record<string, string>>({})
  const numberLabels = reactive<Record<string, { section: EditorSection; label: string }>>({})
  const seed = ref(''),
    jsonOverride = ref<string | null>(null),
    advancedSynced = ref(false),
    jsonError = ref('')
  function syncAdvancedJson() {
    seed.value = JSON.stringify(presentation.value, null, 2)
    jsonOverride.value = null
    advancedSynced.value = true
  }
  const advancedDirty = computed(
    () => jsonOverride.value !== null && jsonOverride.value !== seed.value,
  )
  const json = computed({
    get() {
      if (jsonOverride.value !== null) return jsonOverride.value
      return advancedSynced.value ? seed.value : JSON.stringify(presentation.value, null, 2)
    },
    set(value: string) {
      if (!advancedSynced.value) syncAdvancedJson()
      jsonOverride.value = value === seed.value ? null : value
    },
  })
  const serialize = () => JSON.stringify({ item: item.value, presentation: presentation.value })
  const baseline = ref(serialize())
  const dirtyState = ref(false)
  let dirtyTimer: ReturnType<typeof setTimeout> | undefined
  let accepting = false
  function clearDirtyTimer() {
    if (dirtyTimer !== undefined) {
      clearTimeout(dirtyTimer)
      dirtyTimer = undefined
    }
  }
  function evaluateDirty() {
    clearDirtyTimer()
    dirtyState.value = serialize() !== baseline.value
  }
  function scheduleDirtyCheck() {
    if (accepting) return
    dirtyState.value = true
    clearDirtyTimer()
    dirtyTimer = setTimeout(() => {
      dirtyTimer = undefined
      dirtyState.value = serialize() !== baseline.value
    }, 160)
  }
  if (getCurrentScope()) onScopeDispose(clearDirtyTimer)
  // Registering/editing raw number text must not re-parse every model binding.
  const configIssues = computed(() => validateEditor(item.value, presentation.value))
  const issues = computed<EditorIssue[]>(() => [
    ...configIssues.value,
    ...Object.entries(numbers).flatMap(([path, raw]) => {
      const meta = numberLabels[path]
      return meta && invalidNumber(raw)
        ? [
            {
              section: meta.section,
              path,
              message: `请填写有效的${meta.label}，空值不会自动变成零。`,
            },
          ]
        : []
    }),
  ])
  const dirty = computed(() => advancedDirty.value || issues.value.length > 0 || dirtyState.value)
  watch(
    presentation,
    () => {
      if (!advancedDirty.value) {
        if (section.value === 'advanced') syncAdvancedJson()
        else {
          advancedSynced.value = false
          jsonOverride.value = null
        }
      }
    },
    { deep: true, flush: 'sync' },
  )
  watch([item, presentation], scheduleDirtyCheck, { deep: true, flush: 'sync' })
  function forgetNumber(path: string) {
    delete numbers[path]
    delete numberLabels[path]
  }
  function releaseNumber(path: string) {
    const raw = numbers[path]
    if (raw === undefined) return
    // Sections, hotspot filters and pagination unmount fields that still
    // belong to this draft. Keep invalid edits until corrected or removed.
    if (invalidNumber(raw)) {
      const [list, id, field] = path.split('.')
      const p = presentation.value
      if (list === 'hotspots') {
        const part = p.hotspots.find((part) => part.id === id)
        if (part && (field !== 'anchor' || part.anchor)) return
      } else if (list === 'views') {
        if (p.views.some((view) => view.id === id)) return
      } else if (list === 'guide') {
        if (p.guide.some((step) => step.id === id && step.progress)) return
      } else return
    }
    forgetNumber(path)
  }
  function clearBuffers(presentationOnly = false) {
    for (const key of Object.keys(numbers)) {
      if (!presentationOnly || numberLabels[key]?.section !== 'info') forgetNumber(key)
    }
  }
  function discardJson() {
    jsonError.value = ''
    if (section.value === 'advanced') syncAdvancedJson()
    else {
      advancedSynced.value = false
      jsonOverride.value = null
    }
  }
  function choose(value: EditorSection) {
    if (section.value === 'advanced' && advancedDirty.value) {
      if (!window.confirm('高级JSON尚未应用。离开将放弃这部分输入，已编辑的表单仍保留。继续？'))
        return
      discardJson()
    }
    section.value = value
    if (value === 'advanced' && !advancedSynced.value) syncAdvancedJson()
  }
  function applyJson() {
    try {
      const parsed = parseProduct({
        ...detail.item,
        presentation: JSON.parse(json.value) as unknown,
      })
      presentation.value = parsed.presentation
      clearBuffers(true)
      discardJson()
      evaluateDirty()
      return true
    } catch (e) {
      jsonError.value = e instanceof Error ? e.message : 'JSON格式不正确。'
      return false
    }
  }
  function payload(): Edit {
    if (advancedDirty.value) throw new Error('高级JSON尚未应用，请应用到表单或放弃输入。')
    if (issues.value.length) throw new Error('请先修正表单中的配置问题。')
    const parsed = parseProduct({
      ...item.value,
      cover: item.value.cover?.trim() || null,
      presentation: presentation.value,
    })
    return { ...item.value, cover: parsed.cover ?? null, presentation: parsed.presentation }
  }
  function accept(saved: AdminDetail) {
    clearDirtyTimer()
    clearBuffers()
    accepting = true
    try {
      item.value = copy(saved.item)
      presentation.value = copy(saved.presentation)
    } finally {
      accepting = false
    }
    discardJson()
    baseline.value = serialize()
    dirtyState.value = false
  }
  async function locate(issue: EditorIssue) {
    focusHotspotId.value =
      issue.section === 'hotspots' && issue.path.startsWith('hotspots.')
        ? (issue.path.split('.')[1] ?? '')
        : ''
    choose(issue.section)
    await nextTick()
    const element = document.getElementById(fieldId(issue.path))
    const details = element?.closest('details')
    if (details) details.open = true
    element?.scrollIntoView({ block: 'center', behavior: 'instant' })
    element?.focus()
  }
  return {
    item,
    presentation,
    section,
    focusHotspotId,
    numbers,
    numberLabels,
    releaseNumber,
    json,
    jsonError,
    advancedDirty,
    dirty,
    issues,
    choose,
    applyJson,
    discardJson,
    payload,
    accept,
    locate,
  }
}
type ProductDraft = ReturnType<typeof createProductDraft>
const key: InjectionKey<ProductDraft> = Symbol('admin-product-draft')
export function provideProductDraft(draft: ProductDraft) {
  provide(key, draft)
}
export function useProductDraft() {
  const draft = inject(key)
  if (!draft) throw new Error('表单缺少商品编辑草稿')
  return draft
}
