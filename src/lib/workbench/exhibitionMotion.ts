import type { ProgressAction } from './types'

interface ExhibitMotionStep {
  value: number
  label: string
  view?: string
  description?: string
}

export const typewriterMotionSteps: ExhibitMotionStep[] = [
  { value: 0, label: '合拢整机', view: 'perspective' },
  { value: 0.6, label: '分层展开', view: 'structure' },
  { value: 1, label: '平铺部件', view: 'knoll' },
]

export const pianoMotionSteps: ExhibitMotionStep[] = [
  { label: '整机', view: 'perspective', description: '观察外壳、琴盖与键盘组成的完整轮廓。' },
  { label: '剖切', view: 'piano-section', description: '从侧面看键杆、联动器与弦槌的上下关系。' },
  { label: '键盘', view: 'piano-keys', description: '从黑白键面找到键杆和下方的支点。' },
  {
    label: '击弦机构',
    view: 'piano-action',
    description: '对照键杆顶柱、联动器、滚轮与弦槌。',
  },
  {
    label: '弦列与铁板',
    view: 'piano-strings',
    description: '顺着琴弦从调音弦轴看到挂弦位置。',
  },
  {
    label: '音板与弦桥',
    view: 'piano-soundboard',
    description: '比较长弦桥和低音弦桥，转到背面看肋木。',
  },
  {
    label: '制音器与踏板',
    view: 'piano-dampers',
    description: '从右踏板沿顶杆找到延音托架与制音器。',
  },
  {
    label: '全部平铺',
    view: 'knoll',
    description: '按组查看 823 个展示单元，比较同类零件的形态。',
  },
].map((chapter, index) => ({ ...chapter, value: index / 7 }))

export function exhibitMotionSteps(action: ProgressAction): ExhibitMotionStep[] {
  const program = action.motion.program?.type
  if (program === 'piano-sound-path-v1') return pianoMotionSteps
  if (program === 'typewriter-layout-v1') return typewriterMotionSteps
  const view =
    action.id === 'open-doors'
      ? 'car-cabin'
      : action.id === 'explore-parts'
        ? 'car-structure'
        : undefined
  return [
    { value: 0, label: action.motion.closeLabel, view: 'perspective' },
    { value: 1, label: action.motion.openLabel, view },
  ]
}
