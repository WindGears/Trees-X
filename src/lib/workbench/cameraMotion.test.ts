import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { computeSphericalArc, sampleSphericalArc } from './cameraMotion'

describe('cameraMotion spherical arcs', () => {
  it('wraps deltaTheta along the shortest azimuth path across pi/-pi', () => {
    const target = new Vector3(0, 1, 0)
    // theta near +pi - 0.1 vs -pi + 0.1 -> shortest delta is +0.2, not -(2*pi - 0.2)
    const fromTheta = Math.PI - 0.1
    const toTheta = -Math.PI + 0.1
    const fromPos = new Vector3().setFromSphericalCoords(5, 1.1, fromTheta).add(target)
    const toPos = new Vector3().setFromSphericalCoords(5, 1.1, toTheta).add(target)

    const arc = computeSphericalArc(fromPos, target, toPos, target, Math.PI * 0.49)
    expect(arc.deltaTheta).toBeCloseTo(0.2, 6)

    const midPos = new Vector3()
    const midTarget = new Vector3()
    sampleSphericalArc(arc, 0.5, midPos, midTarget)
    expect(midTarget.distanceTo(target)).toBeLessThan(1e-6)
    expect(midPos.distanceTo(target)).toBeCloseTo(5, 5)
    // Halfway across +pi/-pi sits near -z (theta = pi), NOT +z!
    expect(midPos.z).toBeCloseTo(-5 * Math.sin(1.1), 5)
  })

  it('orbits around the target on opposite views without passing through the center', () => {
    const target = new Vector3(0, 0.5, 0)
    const fromPos = new Vector3(0, 1.5, 5)
    const toPos = new Vector3(0, 1.5, -5)

    const arc = computeSphericalArc(fromPos, target, toPos, target, Math.PI * 0.49)
    const outPos = new Vector3()
    const outTarget = new Vector3()
    for (const t of [0.25, 0.5, 0.75]) {
      sampleSphericalArc(arc, t, outPos, outTarget)
      expect(outPos.distanceTo(outTarget)).toBeCloseTo(fromPos.distanceTo(target), 5)
    }
    sampleSphericalArc(arc, 1, outPos, outTarget)
    expect(outPos.distanceTo(toPos)).toBeLessThan(1e-5)
  })

  it('clamps polar angle phi within [0.05, maxPolarAngle]', () => {
    const maxPolar = Math.PI * 0.49
    const arc = computeSphericalArc([0, 5, 0.0001], [0, 0, 0], [0, -2, 5], [0, 0, 0], maxPolar)
    expect(arc.fromPhi).toBeCloseTo(0.05, 6)
    expect(arc.toPhi).toBeCloseTo(maxPolar, 6)
  })

  it('handles zero-radius endpoints cleanly without NaN', () => {
    const outPos = new Vector3()
    const outTarget = new Vector3()

    const bothZero = computeSphericalArc([1, 2, 3], [1, 2, 3], [4, 5, 6], [4, 5, 6], Math.PI * 0.49)
    sampleSphericalArc(bothZero, 0.5, outPos, outTarget)
    expect(outPos.toArray()).toEqual([2.5, 3.5, 4.5])
    expect(outTarget.toArray()).toEqual([2.5, 3.5, 4.5])

    const fromZero = computeSphericalArc([0, 0, 0], [0, 0, 0], [0, 2, 4], [0, 0, 0], Math.PI * 0.49)
    sampleSphericalArc(fromZero, 0.5, outPos, outTarget)
    expect(Number.isFinite(outPos.x)).toBe(true)
    expect(outPos.distanceTo(outTarget)).toBeCloseTo(Math.hypot(2, 4) * 0.5, 5)

    const toZero = computeSphericalArc([3, 4, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1], Math.PI * 0.49)
    sampleSphericalArc(toZero, 1, outPos, outTarget)
    expect(outPos.toArray()).toEqual([1, 1, 1])
  })
})
