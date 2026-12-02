import { inject, shallowRef, type InjectionKey } from 'vue'

export interface AdminConfirmation {
  title: string
  description: string
  accept: string
}
type Confirm = (options: AdminConfirmation) => Promise<boolean>
export const adminConfirmationKey: InjectionKey<Confirm> = Symbol('admin-confirmation')

export function createAdminConfirmation(custom: boolean) {
  const pending = shallowRef<AdminConfirmation>()
  let resolve: ((accepted: boolean) => void) | undefined
  let opener: HTMLElement | null = null
  function answer(accepted: boolean) {
    const current = resolve
    resolve = undefined
    pending.value = undefined
    current?.(accepted)
  }
  const ask: Confirm = (options) => {
    if (!custom) return Promise.resolve(window.confirm(options.description))
    answer(false)
    opener =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    pending.value = options
    return new Promise<boolean>((done) => {
      resolve = done
    })
  }
  const restoreFocus = () => {
    if (opener?.isConnected) opener.focus({ preventScroll: true })
    opener = null
  }
  return { pending, ask, answer, restoreFocus, dispose: () => answer(false) }
}

export const useAdminConfirmation = () =>
  inject(adminConfirmationKey, (options: AdminConfirmation) =>
    Promise.resolve(window.confirm(options.description)),
  )
