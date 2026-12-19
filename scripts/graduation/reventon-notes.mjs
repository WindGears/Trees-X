// These descriptions belong to the measured display groups. They also
// run during a fresh VPB → GLB presentation export.
const cockpit = {
  steering_cluster:
    '方向盘后方的转向柱穿过仪表台区域。展开时两者先一起抬起，仪表台再向前移出。这里不联动车轮转向。',
  cockpit_console:
    '仪表台横跨座舱，中控台从两座之间向后延伸。风挡移开后，仪表台先随转向柱抬升，再向车头方向分开。',
}
const guide = {
  doors: '同时开启双门，观察门的前端和后缘。拖动视角时双门继续上抬，按暂停可停在任意角度。',
  cabin: '从门洞看向驾驶席。依次找到方向盘、仪表台和两座之间的中控台。座椅移出属于后续的结构展示。',
  wheels:
    '先在前轮找出制动盘和跨在盘边的卡钳。沿原有轮轴展开的六层用来比较形状，装车时轮胎套在轮辋上。',
  engine:
    '沿抬起的百叶后舱盖向下看，依次找出进气总成、发动机外壳和管线。这里展示后舱布局，不模拟发动机运转。',
  structure:
    '对照四角的悬架、分层的轮组和已移出座舱的座椅。结构动画为观察留出间距，实际拆装还涉及紧固件和管线。',
}
export function carCopy(h) {
  const { id } = h
  const left = id.endsWith('left') || id === 'door_-1'
  let refs = 'C1 C2',
    certainty = '模型位置',
    description = h.description
  if (id.startsWith('door_')) {
    description =
      (left ? '左' : '右') +
      '门绕前缘附近的模型铰点向上转动，后缘升高。展开时，内饰、门框、侧窗、外板和后视镜分成五层，仍随门一起转动。'
    certainty = '模型铰点'
  } else if (id.startsWith('wheel_')) {
    const front = id.endsWith('_1')
    refs = 'C2 C3'
    certainty = '轴向分层'
    description = front
      ? '前轮保留转向角，六层沿原轮轴展开。装车时轮胎套在轮辋上，制动盘随轮转动，卡钳跨在盘缘，制动时两侧的制动片压向盘面。'
      : '轮胎包住轮辋，轮辐外侧可见导流片和轮心盖。制动盘随轮转动，卡钳固定在支承侧。展示时将两者错开，便于查看盘面。'
  } else if (id.startsWith('suspension_')) {
    refs = 'C3 C4'
    certainty = '整组移位'
    description =
      (id.includes('_front_')
        ? '前轮移出后，沿支臂观察车身与轮侧支承的相对位置。'
        : '从车尾侧对照后悬架与制动盘内侧的位置。') +
      '实车的弹簧承载，减振器抑制往复振动。展示时整组侧移，不模拟压缩行程。'
  } else if (id.startsWith('seat_')) {
    certainty = '展示路径'
    description =
      (left ? '驾驶座位于方向盘后方。' : '副驾驶座与中控台相邻。') +
      '为让开门框，座椅先倾斜移出，再回正。坐垫与靠背离开椅壳时，缝线随软垫一起移动。'
  } else if (Object.hasOwn(cockpit, id)) {
    description = cockpit[id]
    certainty = '展示路径'
  }
  return { description, refs, certainty }
}

export function applyCarNotes(presentation) {
  for (const h of presentation.hotspots) h.description = carCopy(h).description
  for (const step of presentation.guide)
    if (Object.hasOwn(guide, step.id)) step.description = guide[step.id]
}
