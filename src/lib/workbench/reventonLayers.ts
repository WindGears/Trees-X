// Geometry ids here identify exported batches within a single assembly.
// Several batches share a material, so a material by itself is never a part.
export interface AssemblyLayer {
  id: string
  name: string
  matches: RegExp
}

const wheel: AssemblyLayer[] = [
  { id: 'brake', name: '卡钳与支架', matches: /__(15023|18029|17948|19608)$/ },
  { id: 'disc', name: '制动盘', matches: /__(15889|16102)$/ },
  { id: 'tyre', name: '轮胎', matches: /__(15411|15491)$/ },
  { id: 'rim', name: '轮辋与轮辐', matches: /__(15731|15808|rim)$/ },
  { id: 'fins', name: '导流片与紧固件', matches: /__(15651|finbolts)$/ },
  { id: 'hub', name: '轮心盖', matches: /__(22170|16183)$/ },
]
const door: AssemblyLayer[] = [
  {
    id: 'trim',
    name: '内饰板与开关',
    matches: /__(19771|18581|18424|18110|18821|19851|19141|19061|16262|18981)$/,
  },
  {
    id: 'frame',
    name: '门框与连接件',
    matches: /__(15023|15731|door_mount_left|door_mount_right)$/,
  },
  { id: 'window', name: '侧窗玻璃', matches: /__21865$/ },
  { id: 'skin', name: '车门外板', matches: /__20159$/ },
  { id: 'mirror', name: '外后视镜', matches: /__(mirror|22093)$/ },
]
const engineCover: AssemblyLayer[] = [
  { id: 'truss', name: '内侧支架', matches: /__15023$/ },
  { id: 'frame', name: '外框', matches: /__20159$/ },
  { id: 'glass', name: '百叶玻璃', matches: /__19300$/ },
]
const frontLight: AssemblyLayer[] = [
  { id: 'housing', name: '灯壳与底座', matches: /^fixed__(15023|15651)(?:__|$)/ },
  {
    id: 'optics',
    name: '透镜与灯圈',
    matches: /^fixed__(15731|16496|16801|17643|17720|20434)(?:__|$)/,
  },
  { id: 'lens', name: '透明灯罩', matches: /^fixed__19931(?:__|$)/ },
]
const rearLight: AssemblyLayer[] = [
  { id: 'housing', name: '灯壳与底座', matches: /^fixed__(15023|16416)(?:__|$)/ },
  {
    id: 'optics',
    name: '灯泡与反光件',
    matches: /^fixed__(16496|16724|16801|16878|16957|17187|17415)(?:__|$)/,
  },
  { id: 'lens', name: '透明灯罩', matches: /^fixed__21865(?:__|$)/ },
]
const hood: AssemblyLayer[] = [
  { id: 'inner', name: '内衬', matches: /^fixed__15023(?:__|$)/ },
  { id: 'panel', name: '前舱盖外板', matches: /^fixed__(20159|22170|22247)(?:__|$)/ },
]
const seat: AssemblyLayer[] = [
  { id: 'shell', name: '座椅外壳', matches: /^fixed__16416(?:__|$)/ },
  { id: 'cushion', name: '坐垫与靠背', matches: /^fixed__(15023|18581|18661|18981|19691)(?:__|$)/ },
  { id: 'stitch', name: '缝线', matches: /^fixed__18821(?:__|$)/ },
]
const bumper: AssemblyLayer[] = [
  { id: 'panel', name: '包围外板', matches: /^fixed__20159(?:__|$)/ },
  { id: 'grille', name: '格栅与边框', matches: /^fixed__(15731|19528)(?:__|$)/ },
  {
    id: 'trim',
    name: '内侧附件',
    matches: /^fixed__(15023|15651|16262|18029|18190|20664|21384)(?:__|$)/,
  },
]
const none: AssemblyLayer[] = []
export function assemblyLayers(node: string): readonly AssemblyLayer[] {
  if (node.startsWith('Motion__Wheel_')) return wheel
  if (node.startsWith('Motion__Door_')) return door
  if (node === 'Motion__Rear_cover_assembly') return engineCover
  if (node.startsWith('ReventonPart__headlight_')) return frontLight
  if (node.startsWith('ReventonPart__taillight_')) return rearLight
  if (node === 'ReventonPart__front_hood') return hood
  if (node.startsWith('ReventonPart__seat_')) return seat
  if (node === 'ReventonPart__front_bumper' || node === 'ReventonPart__rear_bumper') return bumper
  return none
}

// Windows of relative motion on the structure channel. Replaying one uses
// that same channel and leaves the independent door hinge untouched.
export const assemblyWindows = {
  wheel: [0.35, 0.61],
  door: [0.23, 0.5],
  lamp: [0.27, 0.44],
  cover: [0.27, 0.5],
  hood: [0.21, 0.39],
  bumper: [0.2, 0.38],
  seat: [0.9, 1],
} as const

export function assemblyWindow(node: string): readonly [number, number] | undefined {
  const layers = assemblyLayers(node)
  if (layers === wheel) return assemblyWindows.wheel
  if (layers === door) return assemblyWindows.door
  if (layers === frontLight || layers === rearLight) return assemblyWindows.lamp
  if (layers === engineCover) return assemblyWindows.cover
  if (layers === hood) return assemblyWindows.hood
  if (layers === bumper) return assemblyWindows.bumper
  if (layers === seat) return assemblyWindows.seat
}
