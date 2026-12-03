import { onScopeDispose, watch } from 'vue'
import type { useWorkbenchStore } from '@/stores/workbench'

type Store = ReturnType<typeof useWorkbenchStore>
type Exploration = { productSlug: string; type: 'view' | 'part' | 'structure'; referenceId: string }

/** Anonymous, bounded best-effort counters for actual public interaction intents. */
export function useExplorationTelemetry(store: Store) {
  const pending = new Map<string, ReturnType<typeof setTimeout>>()
  const requests = new Map<AbortController, ReturnType<typeof setTimeout>>()
  let viewed = false
  let disposed = false
  function cancel() {
    pending.forEach(clearTimeout)
    pending.clear()
    for (const [controller, timer] of requests) {
      clearTimeout(timer)
      controller.abort()
    }
    requests.clear()
  }
  function post(event: Exploration) {
    if (disposed || !store.available || requests.size >= 4) return
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8000)
    requests.set(controller, timeout)
    void (async () => {
      try {
        await fetch('/api/v1/explorations', {
          method: 'POST',
          mode: 'same-origin',
          credentials: 'omit',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify(event),
        })
      } catch {
        // Recording never blocks the exhibit and is not retried.
      } finally {
        clearTimeout(timeout)
        requests.delete(controller)
      }
    })()
  }
  function structure(id: string) {
    if (!store.available || store.guideStep >= 0) return
    if (!store.presentation?.actions.some((action) => action.id === id)) return
    const previous = pending.get(id)
    if (previous !== undefined) clearTimeout(previous)
    else if (pending.size >= 16) return
    const slug = store.slug
    const revision = store.revision
    pending.set(
      id,
      setTimeout(() => {
        pending.delete(id)
        if (store.slug === slug && store.revision === revision)
          post({ productSlug: slug, type: 'structure', referenceId: id })
      }, 600),
    )
  }
  watch(
    () => [store.slug, store.revision],
    () => {
      cancel()
      viewed = false
    },
    { flush: 'sync' },
  )
  watch(
    () => [store.available, store.slug, store.revision],
    () => {
      if (!store.available || viewed) return
      const views = store.presentation?.views
      const view = views?.find((entry) => entry.id === 'perspective') ?? views?.[0]
      if (!view) return
      viewed = true
      post({ productSlug: store.slug, type: 'view', referenceId: view.id })
    },
    { immediate: true },
  )
  watch(
    () => store.selectedPart,
    (id) => {
      if (!store.available || store.guideStep >= 0) return
      if (store.presentation?.hotspots.some((part) => part.id === id))
        post({ productSlug: store.slug, type: 'part', referenceId: id })
    },
  )
  watch(
    () => store.motionCommand,
    (command) => {
      if (command.operation !== 'pause') structure(command.id)
    },
  )
  watch(
    () => store.actions,
    (actions, previous) => {
      for (const action of store.presentation?.actions ?? []) {
        if (
          action.kind === 'toggle' &&
          action.id in actions &&
          actions[action.id] !== previous[action.id]
        )
          structure(action.id)
      }
    },
  )
  watch(
    () => store.pulse,
    (pulse) => structure(pulse.id),
  )
  onScopeDispose(() => {
    disposed = true
    cancel()
  })
}
