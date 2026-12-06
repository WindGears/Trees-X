import { Spherical, Vector3 } from 'three'
import type { Vec3 } from './types'

export type PositionLike = Vector3 | Vec3

export interface SphericalArc {
  fromTarget: Vec3
  toTarget: Vec3
  fromRadius: number
  toRadius: number
  fromPhi: number
  toPhi: number
  fromTheta: number
  deltaTheta: number
}

const TWO_PI = Math.PI * 2
const MIN_POLAR_ANGLE = 0.05
const ZERO_RADIUS_EPS = 1e-6

const scratchFromPos = new Vector3()
const scratchFromTarget = new Vector3()
const scratchToPos = new Vector3()
const scratchToTarget = new Vector3()
const scratchOffset = new Vector3()
const scratchSpherical = new Spherical()

function readPosition(value: PositionLike, out: Vector3): Vector3 {
  return Array.isArray(value) ? out.set(value[0], value[1], value[2]) : out.copy(value)
}

function clampPhi(phi: number, maxPolarAngle: number): number {
  const maxPhi = Math.max(MIN_POLAR_ANGLE, maxPolarAngle)
  return Math.max(MIN_POLAR_ANGLE, Math.min(maxPhi, phi))
}

function shortestAngleDelta(fromTheta: number, toTheta: number): number {
  return ((((toTheta - fromTheta + Math.PI) % TWO_PI) + TWO_PI) % TWO_PI) - Math.PI
}

/** Precomputes a shortest-azimuth spherical arc between two camera poses. */
export function computeSphericalArc(
  fromPos: PositionLike,
  fromTarget: PositionLike,
  toPos: PositionLike,
  toTarget: PositionLike,
  maxPolarAngle = Math.PI * 0.49,
): SphericalArc {
  const fPos = readPosition(fromPos, scratchFromPos)
  const fTarget = readPosition(fromTarget, scratchFromTarget)
  const tPos = readPosition(toPos, scratchToPos)
  const tTarget = readPosition(toTarget, scratchToTarget)

  scratchOffset.subVectors(fPos, fTarget)
  const fromRadiusRaw = scratchOffset.length()
  const zeroFrom = fromRadiusRaw <= ZERO_RADIUS_EPS
  scratchSpherical.setFromVector3(scratchOffset)
  const rawFromPhi = scratchSpherical.phi
  const rawFromTheta = scratchSpherical.theta

  scratchOffset.subVectors(tPos, tTarget)
  const toRadiusRaw = scratchOffset.length()
  const zeroTo = toRadiusRaw <= ZERO_RADIUS_EPS
  scratchSpherical.setFromVector3(scratchOffset)
  const rawToPhi = scratchSpherical.phi
  const rawToTheta = scratchSpherical.theta

  let fromPhi: number
  let toPhi: number
  let fromTheta: number
  let deltaTheta: number

  if (zeroFrom && zeroTo) {
    fromPhi = clampPhi(Math.PI * 0.25, maxPolarAngle)
    toPhi = fromPhi
    fromTheta = 0
    deltaTheta = 0
  } else if (zeroFrom) {
    toPhi = clampPhi(rawToPhi, maxPolarAngle)
    fromPhi = toPhi
    fromTheta = rawToTheta
    deltaTheta = 0
  } else if (zeroTo) {
    fromPhi = clampPhi(rawFromPhi, maxPolarAngle)
    toPhi = fromPhi
    fromTheta = rawFromTheta
    deltaTheta = 0
  } else {
    fromPhi = clampPhi(rawFromPhi, maxPolarAngle)
    toPhi = clampPhi(rawToPhi, maxPolarAngle)
    fromTheta = rawFromTheta
    deltaTheta = shortestAngleDelta(fromTheta, rawToTheta)
  }

  return {
    fromTarget: [fTarget.x, fTarget.y, fTarget.z],
    toTarget: [tTarget.x, tTarget.y, tTarget.z],
    fromRadius: zeroFrom ? 0 : fromRadiusRaw,
    toRadius: zeroTo ? 0 : toRadiusRaw,
    fromPhi,
    toPhi,
    fromTheta,
    deltaTheta,
  }
}

/** Samples a precomputed spherical arc into caller-owned vectors with zero allocations. */
export function sampleSphericalArc(
  arc: SphericalArc,
  t: number,
  outPos: Vector3,
  outTarget: Vector3,
): void {
  const u = Math.max(0, Math.min(1, t))
  outTarget.set(
    arc.fromTarget[0] + (arc.toTarget[0] - arc.fromTarget[0]) * u,
    arc.fromTarget[1] + (arc.toTarget[1] - arc.fromTarget[1]) * u,
    arc.fromTarget[2] + (arc.toTarget[2] - arc.fromTarget[2]) * u,
  )
  const radius = arc.fromRadius + (arc.toRadius - arc.fromRadius) * u
  if (radius <= ZERO_RADIUS_EPS) {
    outPos.copy(outTarget)
    return
  }
  const phi = arc.fromPhi + (arc.toPhi - arc.fromPhi) * u
  const theta = arc.fromTheta + arc.deltaTheta * u
  outPos.setFromSphericalCoords(radius, phi, theta).add(outTarget)
}
