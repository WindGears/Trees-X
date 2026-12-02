import { expect, test } from 'vitest'
import { createAdminConfirmation } from './confirmation'

const question = { title: '离开编辑', description: '将丢弃草稿', accept: '丢弃并离开' }
test('only explicit acceptance permits destructive navigation; replacement cancels the old request', async () => {
  const confirm = createAdminConfirmation(true)
  const old = confirm.ask(question)
  const latest = confirm.ask({ ...question, title: '重新读取' })
  expect(await old).toBe(false)
  expect(confirm.pending.value?.title).toBe('重新读取')
  confirm.answer(true)
  expect(await latest).toBe(true)
  expect(confirm.pending.value).toBeUndefined()
})
test('unmount and session expiration resolve a pending request as cancelled', async () => {
  const confirm = createAdminConfirmation(true)
  const pending = confirm.ask(question)
  confirm.dispose()
  expect(await pending).toBe(false)
  confirm.dispose()
})
