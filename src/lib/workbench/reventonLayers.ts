// Geometry ids here identify exported batches within a single assembly.
// Several batches share a material, so a material by itself is never a part.
export interface AssemblyLayer {
  id: string
  name: string
  description: string
  matches: RegExp
}

const wheel: AssemblyLayer[] = [
  {
    id: 'tyre',
    name: '轮胎',
    description: '胎圈压在轮辋两侧的胎圈座上。退出时轮胎仍包着轮辋，胎面沟槽和胎侧随整轮移动。',
    matches: /__(15411|15491)$/,
  },
  {
    id: 'rim',
    name: '轮辋与轮辐',
    description: '沿轮辐看向中心，五个通孔对准盘帽和轮毂法兰。装车时轮辋两侧挡边托住胎圈。',
    matches: /__(15731|15808|rim|backing|wheelSeat)$/,
  },
  {
    id: 'fins',
    name: '轮辐导流片与固定件',
    description: '五片导流片各自装在轮辐外侧。小紧固件随导流片保留，与中心的五根车轮螺栓分开。',
    matches: /__(15651|finbolts)$/,
  },
  {
    id: 'hub',
    name: '轮心装饰盖',
    description: '圆盖遮住轮毂中心。展开时先沿轴线取下，露出定位孔和周围的螺栓。盖面已去除标识。',
    matches: /__(22170|16183)$/,
  },
  {
    id: 'bolts',
    name: '五根车轮螺栓',
    description: '螺杆穿过轮心安装面和盘帽，连接后方的法兰。这里沿孔轴拔出，省略螺纹和旋松过程。',
    matches: /__bolts$/,
  },
  {
    id: 'brake',
    name: '主制动卡钳',
    description:
      '两片衬片隔着盘缘相对。卡钳先径向退出盘缘，再向外移开。夹紧、液压和衬片磨损未模拟。',
    matches: /__(15023|18029|19608|lining)$/,
  },
  {
    id: 'disc',
    name: '制动盘与盘帽',
    description:
      '盘帽位于制动盘中心，连接轮毂。卡钳先让开，盘和盘帽再沿轮轴退出，盘面连接件随盘保留。',
    matches: /__(15889|16102|17948|bell|discFixings|discSeat)$/,
  },
  {
    id: 'support',
    name: '卡钳支承架',
    description:
      '环形开口避开轴颈，两臂朝向卡钳。支架按安装空间补建，随轮侧支承移动，未复原实际铸件细节。',
    matches: /__support$/,
  },
  {
    id: 'carrier',
    name: '轮毂法兰与轴颈',
    description: '中心凸台负责定位，法兰上的五个孔与车轮相对。这里按孔位补建外形，未展开内部轴承。',
    matches: /__carrier$/,
  },
]
const rearWheel: AssemblyLayer[] = [
  ...wheel,
  {
    id: 'auxiliary',
    name: '后轮副卡钳',
    description: '位于主卡钳对侧，跨在同一制动盘边缘。可以单独看夹持槽，具体执行机构和管线未核实。',
    matches: /__auxiliary$/,
  },
]
const door: AssemblyLayer[] = [
  {
    id: 'trim',
    name: '内饰板与开关',
    description: '拉手和开关在座舱一侧。内饰板先向内让开，露出内板的检修孔。',
    matches: /__(19771|18581|18424|18110|18821|19851|19141|19061|16262|18981|trimFittings)$/,
  },
  {
    id: 'frame',
    name: '门内板与门锁',
    description:
      '沿内板从后缘锁件看到前端铰链。内板、销轴和导向支承按门洞拟合，固定导板留在车身上。',
    matches: /__(15023|hinge|innerPanel|door_mount_left|door_mount_right)$/,
  },
  {
    id: 'window',
    name: '侧窗与密封条',
    description: '玻璃上沿贴合窗框，拆解时与内侧密封条一起让开。浅蓝标出玻璃，未模拟升降器。',
    matches: /__(21865|seal)$/,
  },
  {
    id: 'skin',
    name: '车门外板与窗框',
    description: '车门外侧的折面与上方窗框一起移出。外把手区域随外板保留，可与内板的开口对照。',
    matches: /__(20159|15731|outerButton)$/,
  },
  {
    id: 'mirror',
    name: '外后视镜',
    description: '镜壳、镜面和支座在侧窗前下方连接。支座随门抬起，分层时先从车门外侧退出。',
    matches: /__(mirror|22093)$/,
  },
]
const engineCover: AssemblyLayer[] = [
  {
    id: 'truss',
    name: '内侧支架与挂钩',
    description: '沿玻璃下方的两根纵向支架看向前端挂钩。挂钩按车顶开口改形，支架向下分开。',
    matches: /__(15023|leaf)$/,
  },
  {
    id: 'frame',
    name: '后舱盖外框',
    description: '外框限定百叶玻璃的开口，分层时留在玻璃和内侧支架之间。',
    matches: /__20159$/,
  },
  {
    id: 'glass',
    name: '百叶玻璃与夹座',
    description: '浅蓝标出三片倾斜玻璃，每片各有两处夹座。夹座随玻璃抬起，保留三片的前后搭接关系。',
    matches: /__(19300|clips)$/,
  },
]
const frontLight: AssemblyLayer[] = [
  {
    id: 'housing',
    name: '前灯后壳与边封',
    description: '后壳在翼子板开口内承托光学模组。沿轮廓查看边封与透明罩的对合位置。',
    matches: /__bucket$/,
  },
  {
    id: 'optics',
    name: '投射透镜与灯组',
    description: '主透镜、环形件和点状灯组装在同一反射内托上。这里展示相对位置，未模拟配光。',
    matches: /^fixed__(15023|15651|15731|16496|16801|17643|17720)(?!.*__bucket$)(?:__|$)/,
  },
  {
    id: 'lens',
    name: '前灯透明罩',
    description: '浅蓝标出覆盖光学模组的透明罩。沿灯体斜面向外移开，观察边缘与后壳的接合。',
    matches: /^fixed__19931(?:__|$)/,
  },
]
const rearLight: AssemblyLayer[] = [
  {
    id: 'housing',
    name: '尾灯后壳与边封',
    description: '后壳贴合车尾开口。拆解先向车尾退出，再向侧上方移开，给内部灯板留出空间。',
    matches: /__bucket$/,
  },
  {
    id: 'optics',
    name: '尾灯灯板与反光件',
    description: '分支形灯组和下沿的圆形发光单元随内托移动。电路和照明时序未复原。',
    matches:
      /^fixed__(15023|16416|16496|16724|16801|16878|16957|17187|17415)(?!.*__bucket$)(?:__|$)/,
  },
  {
    id: 'lens',
    name: '尾灯透明罩',
    description: '外罩沿车尾的折线覆盖灯板。单独查看时用浅蓝标出罩面，可对照后壳的轮廓。',
    matches: /^fixed__21865(?:__|$)/,
  },
]
const hood: AssemblyLayer[] = [
  {
    id: 'inner',
    name: '前舱盖内板',
    description: '沿内板的凹凸筋观察刚度加强位置。展开时内板与外板分离，前舱锁座留在车身上。',
    matches: /^fixed__15023(?:__|$)/,
  },
  {
    id: 'panel',
    name: '前舱盖外板',
    description: '外板沿车头折线收窄。原标识凹位已用连续曲面补齐，外板向上移开后可以对照内板。',
    matches: /^fixed__(20159|22170|22247)(?:__|$)/,
  },
]
const seat: AssemblyLayer[] = [
  {
    id: 'shell',
    name: '座壳与滑轨',
    description: '座壳背面有两处开孔，底部两条滑轨与地板相对。滑轨按座底空间补建，未模拟调节行程。',
    matches: /^fixed__16416(?:__|$)|__seatRails$/,
  },
  {
    id: 'cushion',
    name: '中央坐垫与靠垫',
    description: '座面和靠背中央的软垫随座椅移出门洞，再离开座壳。中央缝线随软垫移动。',
    matches: /^fixed__(18821|18981|19691)(?!.*__bolster$)(?:__|$)/,
  },
  {
    id: 'bolster',
    name: '侧翼包覆与衬口',
    description: '两侧隆起的包覆件贴着座壳边缘。分层时保留侧缝和孔边衬口，便于对照中央软垫。',
    matches: /^fixed__(15023|18661)(?:__|$)|__bolster$/,
  },
]
const frontBumper: AssemblyLayer[] = [
  {
    id: 'panel',
    name: '前包围外板与下唇',
    description: '两处进气开口分列中央折面两侧。下唇随外板前移，可从下方查看前缘。',
    matches: /^fixed__(20159|15331|15651|19528)(?:__|$)|__(panel|back)$/,
  },
  {
    id: 'grille',
    name: '前进气格栅与固定件',
    description: '两块网格从开口向车头方向退出。观察边框与导风口的定位关系。',
    matches: /^fixed__(15731|18029)(?:__|$)|__grille$/,
  },
  {
    id: 'trim',
    name: '前导风口内衬',
    description: '这对内衬位于格栅背后，随前包围一起前移。未模拟气流和散热效率。',
    matches: /^fixed__(15023|16262|16339|18190|20664)(?!.*__(grille|panel|back)$)(?:__|$)/,
  },
]
const rearBumper: AssemblyLayer[] = [
  {
    id: 'panel',
    name: '后包围外板与内衬',
    description: '外板中部保留排气口开口，左右两侧让出散热气流通道。内衬跟随外板向车尾退出。',
    matches: /^fixed__20159(?:__|$)|__(panel|back)$/,
  },
  {
    id: 'grille',
    name: '后格栅与边框',
    description: '左右网格位于散热风扇后方。格栅向车尾斜上方移出，风扇与其导风罩留在车上。',
    matches: /^fixed__15731(?:__|$)/,
  },
  {
    id: 'trim',
    name: '排气口饰框',
    description: '饰框围住尾管出口，固定在后包围中央。后包围移开时，内侧尾管留在车身上。',
    matches: /^fixed__16339(?:__|$)/,
  },
]
const none: AssemblyLayer[] = []
export function assemblyLayers(node: string): readonly AssemblyLayer[] {
  if (node.startsWith('Motion__Wheel_')) return node.endsWith('_-1') ? rearWheel : wheel
  if (node.startsWith('Motion__Door_')) return door
  if (node === 'Motion__Rear_cover_assembly') return engineCover
  if (node.startsWith('ReventonPart__headlight_')) return frontLight
  if (node.startsWith('ReventonPart__taillight_')) return rearLight
  if (node === 'ReventonPart__front_hood') return hood
  if (node.startsWith('ReventonPart__seat_')) return seat
  if (node === 'ReventonPart__front_bumper') return frontBumper
  if (node === 'ReventonPart__rear_bumper') return rearBumper
  return none
}

// Windows of relative motion on the structure channel. Replaying one uses
// that same channel and leaves the independent door hinge untouched.
export const assemblyWindows = {
  wheel: [0.055, 0.77],
  door: [0.2, 0.5],
  lamp: [0.27, 0.44],
  cover: [0.27, 0.5],
  hood: [0.21, 0.39],
  bumper: [0.2, 0.38],
  seat: [0.9, 1],
} as const

export function assemblyWindow(node: string): readonly [number, number] | undefined {
  const layers = assemblyLayers(node)
  if (layers === wheel || layers === rearWheel) return assemblyWindows.wheel
  if (layers === door) return assemblyWindows.door
  if (layers === frontLight || layers === rearLight) return assemblyWindows.lamp
  if (layers === engineCover) return assemblyWindows.cover
  if (layers === hood) return assemblyWindows.hood
  if (layers === frontBumper || layers === rearBumper) return assemblyWindows.bumper
  if (layers === seat) return assemblyWindows.seat
}
