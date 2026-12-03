import { expect, test } from 'vitest'
import { appSurface } from './appSurface'

test('default entry and any future product use the same gallery without a whitelist', () => {
  for (const path of [
    '/',
    '/?product=new-clock',
    '/?product=piano-cfx',
    '/?gallery=next',
    '/?renderPipeline=webgl&product=new-clock',
  ])
    expect(appSurface('http://localhost' + path)).toBe('gallery')
  expect(appSurface('http://localhost/admin')).toBe('admin')
})
test('explicit research and historical assets retain intentional entries', () => {
  expect(appSurface('http://localhost/?product=gamepad')).toBe('legacy')
  expect(appSurface('http://localhost/?legacy=1&product=reventon')).toBe('legacy')
  expect(appSurface('http://localhost/?renderPipeline=realtime')).toBe('workbench')
  expect(appSurface('http://localhost/?view=workbench')).toBe('workbench')
})
