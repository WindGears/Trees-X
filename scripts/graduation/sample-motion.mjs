/* global window, requestAnimationFrame */
// Runs inside the browser. Keep the indices, local poses and morph weights
// of the mounted model. Never drive a substitute animation or extra renderer.
export async function sampleMotion({ slug, channelId }) {
  const { store, scene, motion } = window.__demo
  const next = () => new Promise((resolve) => requestAnimationFrame(resolve))
  async function seek(value, frames) {
    store.motion('seek', channelId, value)
    for (let i = 0; i < 60; i++) {
      await next()
      const state = motion.states.value[channelId]
      if (state && !state.playing && Math.abs(state.progress - value) < 1e-6) {
        for (let j = 1; j < frames; j++) await next()
        return
      }
    }
    throw Error(slug + '/' + channelId + ' did not settle at ' + value)
  }
  await seek(0, 3)
  const root = scene.scene.value.children.find((n) => n.userData?.workbenchProduct === slug)
  if (!root) throw Error('Missing mounted model ' + slug)
  const nodes = []
  let width = 0
  root.traverse((n) => {
    nodes.push(n)
    width += 11 + (n.morphTargetInfluences?.length ?? 0)
  })
  const nodeCount = nodes.length
  const fitted = root.userData.pianoMechanism === 'grand-action-1'
  const position = root.position.clone(),
    scale = root.scale.clone(),
    rotation = root.quaternion.clone()
  function capture(buffer = new Float64Array(width)) {
    let at = 0,
      index = 0
    root.updateMatrixWorld(true)
    root.traverse((n) => {
      if (nodes[index++] !== n) throw Error('Node order changed in ' + slug)
      // Fitted components write matrices directly. The inactive display
      // plane collapses uniformly to zero and has no defined orientation.
      if (fitted && !n.matrixAutoUpdate) {
        if (
          n.matrix.elements[0] === 0 &&
          n.matrix.elements[5] === 0 &&
          n.matrix.elements[10] === 0 &&
          (n.name === 'piano-fitted-study' || n.name === 'piano-parts-table')
        ) {
          position.setFromMatrixPosition(n.matrix)
          scale.setScalar(0)
          rotation.identity()
        } else n.matrix.decompose(position, rotation, scale)
        position.toArray(buffer, at)
        rotation.toArray(buffer, at + 3)
        scale.toArray(buffer, at + 7)
      } else {
        n.position.toArray(buffer, at)
        n.quaternion.toArray(buffer, at + 3)
        n.scale.toArray(buffer, at + 7)
      }
      buffer[at + 10] = Number(n.visible)
      at += 11
      if (n.morphTargetInfluences) {
        buffer.set(n.morphTargetInfluences, at)
        at += n.morphTargetInfluences.length
      }
    })
    if (at !== width || index !== nodeCount || !buffer.every(Number.isFinite))
      throw Error('Invalid model state in ' + slug)
    return buffer
  }
  const totals = () => ({ position: 0, rotation: 0, auxiliary: 0, worstStep: 0 })
  function compare(a, b, diffs, step) {
    let at = 0
    for (const n of nodes) {
      const delta = Math.hypot(a[at] - b[at], a[at + 1] - b[at + 1], a[at + 2] - b[at + 2])
      at += 3
      let dot = 0,
        aa = 0,
        bb = 0,
        same = true
      for (let j = 0; j < 4; j++) {
        const x = a[at],
          y = b[at++]
        dot += x * y
        aa += x * x
        bb += y * y
        if (x !== y) same = false
      }
      if (aa < 1e-12 || bb < 1e-12) throw Error('Invalid quaternion ' + n.name)
      const angle = same ? 0 : 1 - Math.min(1, Math.abs(dot) / Math.sqrt(aa * bb))
      const count = 4 + (n.morphTargetInfluences?.length ?? 0)
      let other = 0
      for (let j = 0; j < count; j++) {
        other = Math.max(other, Math.abs(a[at] - b[at]))
        at++
      }
      if (delta > diffs.position || angle > diffs.rotation || other > diffs.auxiliary)
        diffs.worstStep = step
      diffs.position = Math.max(diffs.position, delta)
      diffs.rotation = Math.max(diffs.rotation, angle)
      diffs.auxiliary = Math.max(diffs.auxiliary, other)
    }
  }
  const forward = [capture()]
  for (let i = 1; i <= 100; i++) {
    await seek(i / 100, 3)
    forward.push(capture())
  }
  const sweep = totals(),
    cycles = totals()
  const scratch = new Float64Array(width)
  for (let i = 100; i >= 0; i--) {
    await seek(i / 100, 3)
    compare(forward[i], capture(scratch), sweep, i)
  }
  const initial = forward[0],
    end = forward[100]
  forward.length = 0
  for (let i = 1; i <= 50; i++) {
    await seek(1, 2)
    compare(end, capture(scratch), cycles, i)
    await seek(0, 2)
    compare(initial, capture(scratch), cycles, i)
  }
  return {
    check1: {
      channelId,
      nodeCount,
      samples: 101,
      maxPosDelta: sweep.position,
      maxQuatDelta: sweep.rotation,
      maxExtraDelta: sweep.auxiliary,
      worstStep: sweep.worstStep,
    },
    check2: {
      channelId,
      nodeCount,
      cycles: 50,
      comparedEnds: 100,
      maxPosDrift: cycles.position,
      maxQuatDrift: cycles.rotation,
      maxExtraDrift: cycles.auxiliary,
      worstCycle: cycles.worstStep,
    },
  }
}
