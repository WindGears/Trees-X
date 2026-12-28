// One description per selectable assembly. Stable ids preserve the existing
// markers, camera presets and saved progress even where the label was wrong.
const guide = {
  doors: '开启双门，观察后缘抬高时怎样让开锁扣和门框。转动视角不会中断播放。',
  cabin: '从左门洞看向驾驶席。转向柱移出后，看看仪表罩、中央通道和踏板各留在哪里。',
  wheels:
    '先看前轮回正。轮心盖和五根螺栓依次退出，轮胎连同轮辋移开。卡钳先离开盘缘，制动盘随后向外退出。',
  engine: '百叶盖下方有两列进气腔。观察它们如何与侧面的软管分开，再单独查看下方的机体与排气件。',
  structure:
    '从车侧比较前后的弹簧布置，再沿门洞查看移出的座椅。展开距离用于观察装配关系，实际拆装还需断开紧固件和管路。',
}
const assemblies = {
  body: [
    '楔形车身',
    '车顶、立柱与翼子板围出门洞和前后舱口。沿轮拱内侧看，支臂和半轴从内衬开口通向车轮。',
    'C1 C5',
    '车身参照',
  ],
  front_hood: [
    '前舱盖',
    '外板覆盖带加强筋的内板。展开时盖板抬起并前移，随后两层分开。转动只用于展示盖板背面。',
    'C5',
    '分层展示',
  ],
  front_bay: [
    '前行李舱内衬',
    '开口内是可容纳行李的下凹内衬。内衬和侧面格栅向上退出，舱盖锁座和支撑件留在车身上。',
    'C5',
    '开口拟合',
  ],
  front_bumper: [
    '前包围与进气格栅',
    '沿前包围的两个开口向后看，可以看到导风口内衬。包围前移后，格栅向车头方向退出。',
    'C5',
    '外饰分层',
  ],
  rear_bumper: [
    '后包围与格栅',
    '左右格栅位于散热组件后方。后包围移开时，饰框随外板移动，中央尾管和牌照灯留在车身侧。',
    'C5',
    '外饰分层',
  ],
  rear_diffuser: [
    '后扩散器',
    '车尾下部的导流面向后延伸，中央开口绕过尾管。展开时扩散器先退出，尾管和外侧饰框可分别对照。',
    'C5',
    '外观与开口',
  ],
  windshield: [
    '前风挡与雨刷',
    '单独查看时用浅蓝标出风挡。沿下缘观察雨刷，再从车内看后视镜。玻璃和邻近附件合并展示，雨刷转轴实际安装在车身侧。',
    'C5',
    '相邻件合展',
  ],
  rear_cover_assembly: [
    '百叶后舱盖',
    '三片玻璃靠夹座安装在框架上。展开时后舱盖整体抬升，玻璃与夹座向上分开，内支架向下分开。',
    'C5',
    '支架形状拟合',
  ],
  v12_intake: [
    'V12 进气腔与节气门',
    '两侧波纹管连接进气口。展开时双列进气腔、四个接口和中央盖板一起移出，侧面的软管留在舱内。',
    'C5 C8',
    '进气连接示意',
  ],
  v12_block: [
    'V12 机体与附件',
    '沿两列进气腔向下看，机体和相邻附件保留在后舱内。单独查看可以观察外形，内部的活塞和配气机构没有建模。',
    'C5 C8',
    '保留安装位置',
    true,
  ],
  v12_plumbing: [
    '排气歧管、集管与尾管',
    '发动机两侧的分支汇入集管，接管绕过半轴，接入横置消声器，再经双管通到中央出口。管路和消声器外壳按舱内空间拟合，未复原内部隔板和尾气处理装置。',
    'C5 C8 C11',
    '分支与后段排气拟合',
    true,
  ],
  fuel_cap: [
    '加油口盖',
    '右后侧的握柄和圆盖沿加油口向外移开。六个固定点和油口座仍在开孔周围，省略了锁止步骤。',
    'C5',
    '盖面与安装座拟合',
  ],
  steering_cluster: [
    '方向盘与转向柱',
    '方向盘、拨片和转向柱先沿柱向退向驾驶席，再从左门洞移出。仪表罩留在台面上，未模拟方向盘与车轮的转向传动。',
    'C2 C5',
    '退出路径拟合',
  ],
  cockpit_console: [
    '仪表台与中控台',
    '仪表台横跨两根前立柱之间，中央通道伸入两座之间。仪表罩和操纵件留在座舱内，移开风挡后可从上方看清布局。',
    'C2 C5',
    '保留安装位置',
    true,
  ],
}
function paired(id, left) {
  const side = left ? '左' : '右'
  if (id.startsWith('door_'))
    return [
      side + '侧车门',
      '开门时后缘先抬起并向外摆，避开门锁和侧裙。展开时先抬起门后缘，脱开铰链后再移出并分开内饰、门内板、侧窗、外板和后视镜。',
      'C2 C5',
      '销轴与轨迹拟合',
    ]
  if (id.startsWith('seat_'))
    return [
      left ? '驾驶座椅' : '副驾驶座椅',
      '座壳下方有两条滑轨。展开时座椅先离开地板，侧倾穿过' +
        side +
        '门洞，回正后中央软垫与侧翼从座壳分开。',
      'C5',
      '座椅与轨迹拟合',
    ]
  if (id.startsWith('wheel_')) {
    const front = id.endsWith('_1')
    return [
      side + (front ? '前' : '后') + '轮与制动',
      front
        ? '前轮回正后，盖和五根螺栓沿轴线退出。轮胎、轮辋和导流片一起离开轮毂，主卡钳从盘缘让开后再移出制动盘。'
        : '轮胎和轮辋一起移出，主卡钳和副卡钳各自离开盘缘，盘帽随后沿轴线退出。支承架留在轮侧，副卡钳的具体用途待核实。',
      'C2 C3 C6',
      '装配界面拟合',
    ]
  }
  if (id.startsWith('suspension_')) {
    const front = id.includes('_front_')
    return [
      side + (front ? '前' : '后') + '悬架',
      front
        ? '横置弹簧旁可见摇臂和推杆。深色的中空件是制动冷却导管。制动件移开后，悬架与轮毂支承一起侧移，未模拟压缩行程。'
        : '半轴在上、下支臂之间穿过。每侧两支弹簧减振器按安装空间补建，弹簧承载，减振器抑制振动。结构展示只做整组侧移。',
      front ? 'C4 C5 C10' : 'C4 C5 C7',
      front ? '原有悬架与支座拟合' : '双弹簧减振器拟合',
    ]
  }
  const other = {
    side_skirt: [
      '侧裙板',
      '门槛下方的侧裙连接前后轮拱，后端折入侧进气口。展开时向车外侧让开，露出内侧衬面。',
      'C5',
      '外观分组',
    ],
    headlight: [
      '前大灯总成',
      '前灯从翼子板开口退出。透明罩、带投射透镜的内托和后壳依次分开，可从侧面比较三者的深度。',
      'C5 C9',
      '灯壳与内托拟合',
    ],
    taillight: [
      '尾灯总成',
      '尾灯先沿车尾方向退出，再向侧上方移开。折线形灯板和下沿发光单元一起离开后壳。',
      'C5 C9',
      '光学单元合展',
    ],
    intake: [
      '后肩进气口',
      left
        ? '上方折板盖住侧面进气通道。展开时整组向外上方移开，不演示实车进气口调节。'
        : '从折板下方看进气通道，再找侧板上的加油口。口座随侧板移动，圆盖单独退出。',
      'C5',
      '板件与进气口合展',
    ],
    quarter_window: [
      '后三角窗',
      '三角形侧窗位于门框后方，单独查看时用浅蓝标出。展开时它从车身侧面移开，开门时仍留在车身上。',
      'C5',
      '侧窗安装位置',
    ],
    engine_shroud: [
      '侧机舱护板与软管',
      '沿护板内侧可见连接进气口的波纹管。进气腔移开时，护板和软管留在车身侧，未模拟软管弯曲。',
      'C5 C8',
      '保留安装位置',
      true,
    ],
    radiator: [
      '后散热组件',
      '后格栅移开后能看到风扇、框架和导风罩。整组向车尾移出，未复原内部液路和风扇驱动。',
      'C5',
      '散热组件外形',
    ],
  }
  const row = other[id.replace(/_(?:left|right)$/, '')]
  if (!row) throw new Error('尚未核对的汽车入口 ' + id)
  return [side + row[0], ...row.slice(1)]
}
export function carCopy({ id }) {
  const left = id.endsWith('_left') || id.startsWith('wheel_-1_') || id === 'door_-1'
  const [name, description, refs, certainty, fixed = false] = assemblies[id] ?? paired(id, left)
  return { name, description, refs, certainty, fixed }
}
export function applyCarNotes(presentation) {
  for (const h of presentation.hotspots) {
    const { name, description } = carCopy(h)
    Object.assign(h, { name, description })
  }
  for (const step of presentation.guide)
    if (Object.hasOwn(guide, step.id)) step.description = guide[step.id]
}
