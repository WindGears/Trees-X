import { createReadStream } from 'node:fs'
import { mkdir, open, readFile, stat, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { Box3, Matrix4, PropertyBinding, Quaternion, Vector3 } from 'three'
import { format, resolveConfig } from 'prettier'
import { runnerImport } from 'vite'
import { applyCarNotes } from './graduation/reventon-notes.mjs'
import { digest, jsonText, relativeResource } from './asset-package.mjs'

// Reuse the immutable runtime files in place. This tool never exports, copies or rewrites them.
const directory = resolve('public/models/reventon')
const provenance = JSON.parse(await readFile(resolve(directory, 'provenance.json'), 'utf8'))
const motionBytes = await readFile(resolve(directory, 'motion.json'))
const motion = JSON.parse(motionBytes.toString('utf8'))
const source = await open(resolve(directory, 'reventon.glb'), 'r')
let glb
try {
  const header = Buffer.alloc(20)
  if ((await source.read(header, 0, 20, 0)).bytesRead !== 20)
    throw new Error('Truncated GLB header')
  if (
    header.readUInt32LE(0) !== 0x46546c67 ||
    header.readUInt32LE(4) !== 2 ||
    header.readUInt32LE(16) !== 0x4e4f534a
  )
    throw new Error('Expected the existing GLB 2.0 asset')
  const json = Buffer.alloc(header.readUInt32LE(12))
  if ((await source.read(json, 0, json.length, 20)).bytesRead !== json.length)
    throw new Error('Truncated GLB JSON chunk')
  glb = JSON.parse(json.toString('utf8'))
} finally {
  await source.close()
}
if (
  motion.fps !== 24 ||
  motion.frames !== 384 ||
  motion.tracks.length !== 7 ||
  provenance.triangles !== 1_500_363 ||
  glb.meshes.length !== 135 ||
  glb.images.length !== 75
)
  throw new Error('Source profile does not match the verified Reventon runtime asset')

const recorded = new Map([...provenance.files, ...provenance.resources].map((f) => [f.file, f]))
if (
  motionBytes.length !== recorded.get('motion.json')?.bytes ||
  digest(motionBytes) !== recorded.get('motion.json')?.sha256
)
  throw new Error('The authored motion source changed; do not regenerate from unverified data')
async function fileRecord(path, role) {
  relativeResource(path)
  const record = recorded.get(path)
  if (!record) throw new Error('Missing original provenance entry: ' + path)
  const file = resolve(directory, path),
    size = (await stat(file)).size
  if (size !== record.bytes) throw new Error('Original resource size changed: ' + path)
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  if (hash.digest('hex') !== record.sha256) throw new Error('Original resource changed: ' + path)
  return { path, bytes: size, sha256: record.sha256, role }
}
const images = glb.images.map((image) => relativeResource(image.uri))
if (new Set(images).size !== 75) throw new Error('Expected 75 unique external PNG dependencies')
const files = [await fileRecord('reventon.glb', 'model')]
for (const path of images) files.push(await fileRecord(path, 'texture'))
files.push(await fileRecord('studio.exr', 'environment'))
const manifest = {
  schemaVersion: 1,
  id: 'reventon-workbench',
  version: 1,
  entry: 'reventon.glb',
  files,
  budget: { maxBytes: files.reduce((sum, file) => sum + file.bytes, 0), maxTriangles: 1_500_363 },
  provenance: {
    author: 'Original model author not supplied; runtime recovery documented by Trees X',
    source: provenance.source,
    license: 'No redistribution license supplied with the user-provided VPB source',
    redistribution: 'Local academic demonstration; no new redistribution permission is asserted',
  },
  profile: {
    meshes: 135,
    materials: 135,
    triangles: 1_500_363,
    textures: 75,
    sourceObjects: 2998,
    motionGroups: 7,
    behavior: 'Configured rigid assembly observation; not automatic mechanical disassembly',
    motionSource: {
      file: 'motion.json',
      sha256: recorded.get('motion.json').sha256,
      sampledFrames: [0, 80, 263],
      requestedAtRuntime: false,
    },
  },
}
const manifestText = await jsonText(manifest)

const nodeIndices = new Map(glb.nodes.map((node, index) => [node.name, index]))
const rigIndices = new Map(
  glb.nodes.flatMap((node, index) =>
    node.extras?.reventon_motion_id ? [[node.extras.reventon_motion_id, index]] : [],
  ),
)
const rootName = PropertyBinding.sanitizeNodeName(glb.scenes[glb.scene || 0].name)
const localMatrix = (node) =>
  node.matrix
    ? new Matrix4().fromArray(node.matrix)
    : new Matrix4().compose(
        new Vector3().fromArray(node.translation || [0, 0, 0]),
        new Quaternion().fromArray(node.rotation || [0, 0, 0, 1]),
        new Vector3().fromArray(node.scale || [1, 1, 1]),
      )
function localBounds(index, transform = new Matrix4(), result = new Box3()) {
  const node = glb.nodes[index]
  if (node.mesh != null)
    for (const primitive of glb.meshes[node.mesh].primitives) {
      const positions = glb.accessors[primitive.attributes.POSITION]
      if (!positions.min || !positions.max) throw new Error('Missing authored geometry bounds')
      result.union(
        new Box3(
          new Vector3().fromArray(positions.min),
          new Vector3().fromArray(positions.max),
        ).applyMatrix4(transform),
      )
    }
  for (const child of node.children || [])
    localBounds(child, transform.clone().multiply(localMatrix(glb.nodes[child])), result)
  return result
}
const staticAnchor = (name) => {
  const index = nodeIndices.get(name)
  if (index == null) throw new Error('Missing authored static surface: ' + name)
  return localBounds(index)
    .applyMatrix4(localMatrix(glb.nodes[index]))
    .getCenter(new Vector3())
    .toArray()
}
const rigAnchor = (id) => {
  const index = rigIndices.get(id)
  if (index == null) throw new Error('Missing authored motion group: ' + id)
  return localBounds(index).getCenter(new Vector3()).toArray()
}
const rigNode = (id) => PropertyBinding.sanitizeNodeName(glb.nodes[rigIndices.get(id)].name)
const trackById = new Map(motion.tracks.map((track) => [track.id, track]))
function rotateTrack(id) {
  const frames = trackById.get(id).frames
  const rest = new Quaternion().fromArray(frames[0], 3).normalize()
  const target = new Quaternion().fromArray(frames[80], 3).normalize()
  const delta = rest.clone().invert().multiply(target).normalize()
  if (delta.w < 0) delta.set(-delta.x, -delta.y, -delta.z, -delta.w)
  const axis = new Vector3(delta.x, delta.y, delta.z).normalize()
  let angle = 2 * Math.atan2(Math.hypot(delta.x, delta.y, delta.z), delta.w)
  if ([axis.x, axis.y, axis.z].find((value) => Math.abs(value) > 1e-9) < 0) {
    axis.negate()
    angle = -angle
  }
  const rebuilt = rest.clone().multiply(new Quaternion().setFromAxisAngle(axis, angle))
  if (rebuilt.angleTo(target) > 1e-6 || Math.abs(angle) > Math.PI)
    throw new Error('Door rotation did not reproduce the authored open pose')
  return {
    node: rigNode(id),
    range: [0, 1],
    type: 'rotate',
    axis: axis
      .toArray()
      .map((value) => (Math.abs(Math.abs(value) - 1) < 1e-12 ? Math.sign(value) : value)),
    angle,
  }
}
function translateTrack(id) {
  const frames = trackById.get(id).frames
  return {
    node: rigNode(id),
    range: id.startsWith('door') ? [0, 0.26] : id.startsWith('wheel') ? [0.18, 0.4] : [0, 0.33],
    type: 'translate',
    offset: frames[263].slice(0, 3).map((value, index) => value - frames[0][index]),
  }
}
const doorIds = ['door_1', 'door_-1']
const moving = [
  ...doorIds,
  'wheel_1_1',
  'wheel_-1_1',
  'wheel_1_-1',
  'wheel_-1_-1',
  'rear_cover_assembly',
]
// Anchors were measured on the referenced triangles after expanding the
// VPB batches in reventonGeometryMap.ts. A centre of a merged material would
// point at unrelated objects on the opposite side of the car.
const fixed = (id, name, group, anchor, cameraOffset, description, marker = false) => ({
  id,
  node: 'ReventonPart__' + id,
  name,
  anchor,
  cameraOffset,
  description,
  group,
  marker,
})
const articulated = (id, name, group, cameraOffset, description, marker = false) => ({
  id,
  node: rigNode(id),
  name,
  anchor: rigAnchor(id),
  cameraOffset,
  description,
  group,
  marker,
})
const hotspots = [
  {
    id: 'body',
    node: rootName,
    name: '楔形车身',
    anchor: [0, 1.082, -0.37],
    description:
      '车顶与前后翼子板共用一片连续外壳。沿车顶折线看向两侧，能辨认出车门、风挡和后舱盖的开口。',
    cameraOffset: [3.75, 1.65, -4.3],
    group: '车身',
    marker: true,
  },
  fixed(
    'front_hood',
    '前舱盖',
    '车身',
    [0, 0.592, -2.172],
    [1.15, 1.23, -1.33],
    '展示时，前舱盖先从风挡一侧抬起，外板再离开内衬。转到下方可以看到内衬背面的轮廓。',
    true,
  ),
  fixed(
    'front_bay',
    '前舱内衬',
    '车身',
    [0, 0.501, -2.179],
    [0.92, 1.36, -1.05],
    '盖板下方是下凹的前舱。沿内衬的上缘观察四周的固定点和两侧连接件。',
  ),
  fixed(
    'front_bumper',
    '前包围与进气格栅',
    '车身',
    [0, 0.296, -2.343],
    [1.45, 0.82, -2.02],
    '前包围先向前移出，左右格栅再抬离开口。转到背面，可对照网孔和外框的形状。',
  ),
  fixed(
    'rear_bumper',
    '后包围与格栅',
    '车身',
    [0, 0.439, 1.642],
    [-1.3, 0.83, 2.38],
    '后包围向车尾移出，露出左右散热组件。格栅与边框随后向上分离。',
  ),
  fixed(
    'rear_diffuser',
    '后扩散器与排气口',
    '车身',
    [0, 0.294, 1.697],
    [-1.3, 0.62, 2.09],
    '从车尾下方观察中央排气口及两边的纵向导流面。展开后可对照它与后包围的上下关系。',
    true,
  ),
  fixed(
    'windshield',
    '前风挡与雨刷',
    '车窗与灯组',
    [0, 0.895, -1.247],
    [1.12, 1.4, -1.67],
    '前风挡沿车顶前缘倾斜。下沿的雨刷、密封件和玻璃一起移开，露出仪表台。',
    true,
  ),
  articulated(
    'rear_cover_assembly',
    '百叶后舱盖',
    '动力与散热',
    [1.52, 1.31, 1.52],
    '后舱盖按上下关系分成内侧支架、外框和百叶玻璃。观察玻璃的倾角，以及它与支架之间的间隙。',
    true,
  ),
  fixed(
    'v12_intake',
    'V12 进气总成',
    '动力与散热',
    [-0.01, 0.755, 0.717],
    [1.06, 1.03, 1.47],
    '位于发动机上方的进气组件先升起。俯视可见中央盖板和左右成排的连接结构。',
  ),
  fixed(
    'v12_block',
    'V12 发动机主体',
    '动力与散热',
    [-0.01, 0.588, 0.736],
    [-1.24, 0.95, 1.46],
    '进气总成下方是发动机外壳及连接的传动壳体。单独查看并绕到后面，比较两端外壳的形状。',
    true,
  ),
  fixed(
    'v12_plumbing',
    '后舱管路与线束',
    '动力与散热',
    [0, 0.643, 0.717],
    [-1.04, 1.32, 1.18],
    '弯管和线束穿过发动机两侧。单独查看后，从侧面可以追踪每段弯管的走向。',
  ),
  fixed(
    'fuel_cap',
    '加油口盖',
    '车身',
    [0.669, 0.853, 0.403],
    [0.43, 0.2, 0.1],
    '右后肩部的圆盖随进气道移出，再与周围的板件分开。放大可看到盖面和周围的紧固件。',
  ),
  fixed(
    'steering_cluster',
    '方向盘与转向柱',
    '座舱',
    [-0.336, 0.619, -1.078],
    [-0.28, 0.32, 0.92],
    '从驾驶席方向观察方向盘、中央盖板和后方的拨片，再转到侧面查看转向柱。',
  ),
  fixed(
    'cockpit_console',
    '中控台与仪表台',
    '座舱',
    [0.002, 0.548, -0.807],
    [1.27, 1.08, 1.65],
    '仪表台横跨左右两侧，中控台沿座椅之间向后延伸。风挡移开后可以从上方看清两者的交接。',
  ),
]
for (const [side, sign, cn] of [
  ['left', -1, '左'],
  ['right', 1, '右'],
]) {
  const right = sign > 0
  hotspots.push(
    fixed(
      'side_skirt_' + side,
      cn + '侧裙板',
      '车身',
      [right ? 0.894 : -0.896, 0.258, -0.319],
      [sign * 2.5, 0.68, -0.84],
      '沿车门下缘延伸的长条面板连接前后轮拱。展开后可从内侧查看后端的进气开口和衬件。',
    ),
    fixed(
      'headlight_' + side,
      cn + '前大灯总成',
      '车窗与灯组',
      [sign * 0.724, 0.544, -2.203],
      [sign * 0.68, 0.45, -0.92],
      '透明灯罩向车头上方移开，灯圈、透镜和底座分层露出。切换各层可以比较透镜与外罩的形状。',
    ),
    fixed(
      'taillight_' + side,
      cn + '后尾灯总成',
      '车窗与灯组',
      [sign * 0.597, 0.719, 1.727],
      [sign * 0.69, 0.35, 0.9],
      '沿车尾方向依次看灯壳、灯泡与反光件、透明灯罩。透明外罩包住内侧折线形的灯组。',
    ),
    fixed(
      'intake_' + side,
      cn + '后肩进气道',
      '动力与散热',
      [sign * 0.649, 0.859, 0.565],
      [sign * 1.5, 0.93, 1.12],
      '进气道沿车顶后侧延伸，前端贴近三角窗，后端顺着翼子板向下收窄。',
    ),
    fixed(
      'quarter_window_' + side,
      cn + '后三角窗',
      '车窗与灯组',
      [sign * 0.679, 0.891, 0.097],
      [sign * 0.82, 0.43, -0.35],
      '小块固定玻璃位于车门侧窗和后肩进气道之间，随车身拆解向外上方移出。',
    ),
    fixed(
      'engine_shroud_' + side,
      cn + '侧机舱护板',
      '动力与散热',
      right ? [0.443, 0.815, 0.661] : [-0.455, 0.815, 0.642],
      [sign * 1.4, 0.91, 0.92],
      '长条护板沿发动机舱的侧缘布置。展开后，内侧的连接件和进气总成之间留出观察空间。',
    ),
    fixed(
      'radiator_' + side,
      cn + '后散热组件',
      '动力与散热',
      [sign * 0.613, 0.47, 1.645],
      [sign * 0.68, 0.47, 1.05],
      '后包围的网格后面是散热组件。转到内侧可见风扇和周边框架。',
    ),
    articulated(
      'door_' + sign,
      cn + '侧车门',
      '车门',
      [sign * 2.18, 0.85, -1.2],
      '车门沿模型的铰链抬起。展开后可逐层查看内饰、门框、侧窗、外板和外后视镜。',
      right,
    ),
    fixed(
      'seat_' + side,
      right ? '座舱副驾驶座椅' : '座舱驾驶座椅',
      '座舱',
      right ? [0.438, 0.575, -0.466] : [-0.403, 0.575, -0.466],
      [sign * 0.83, 0.56, -1.15],
      '座椅从车门一侧移出，坐垫和靠背离开椅壳。缝线沿着两侧的支撑边缘延伸。',
      !right,
    ),
  )
  for (const [axle, z, which] of [
    ['front', 1, '前'],
    ['rear', -1, '后'],
  ]) {
    const front = z === 1
    hotspots.push(
      articulated(
        'wheel_' + sign + '_' + z,
        cn + which + '轮与制动',
        '车轮与悬架',
        [sign * 1.25, 0.57, front ? -1.65 : 1.6],
        front
          ? '前轮保留原有转向角。沿轮轴从内向外看，依次是卡钳、制动盘、轮胎、轮辋、导流片和轮心盖。'
          : '从侧后方对照轮胎与轮辋的宽度。制动盘靠近悬架，轮心盖和导流片位于轮辐外侧。',
        right && front,
      ),
      fixed(
        'suspension_' + axle + '_' + side,
        cn + which + '悬架',
        '车轮与悬架',
        front ? [sign * 0.512, 0.385, -1.682] : [sign * 0.49, 0.331, 1.09],
        [sign * 0.89, 0.58, front ? -0.89 : 0.89],
        '车轮移开后，轮拱内侧的悬架随之露出。单独查看可以沿支臂从车身一侧看到车轮一侧。',
      ),
    )
  }
}
const camera = {
  position: [3.9, 2.05, -5.65],
  target: [0, 0.72, -0.2],
  minDistance: 0.3,
  maxDistance: 24,
}
const product = {
  slug: 'reventon',
  name: 'Reventón 汽车',
  category: '汽车',
  description:
    '沿车身、轮组、后舱和座舱分段展开 Reventón。旋转视角，单独观察车门、制动盘、悬架和发动机等部件。',
  cover: '/covers/workbench/reventon-real.png',
  displayStatus: 'formal',
  presentation: {
    version: 3,
    source: {
      kind: 'glb',
      adapter: 'reventon-v1',
      bundle: {
        id: manifest.id,
        version: 1,
        manifest: '/models/reventon/workbench-manifest.json',
        sha256: digest(manifestText),
      },
      transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 },
      finishMaterials: [
        'Reventon / fixed / 15023',
        'Reventon / door_1 / 15023',
        'Reventon / door_-1 / 15023',
        'Reventon / rear_cover_assembly / 15023',
        'Reventon / wheel_1_1 / 15023',
        'Reventon / wheel_1_-1 / 15023',
        'Reventon / wheel_-1_1 / 15023',
        'Reventon / wheel_-1_-1 / 15023',
      ],
      explode: [],
    },
    stage: {
      background: '#f7f5ef',
      ground: '#f7f5ef',
      groundY: -0.01,
      exposure: 1,
      environmentIntensity: 1.3,
      environmentFile: 'studio.exr',
      ambient: 0.18,
      key: { position: [-3, 6, 4], color: '#fffaf6', intensity: 0.25 },
      rim: { position: [4, 3, -2], color: '#f4f6ff', intensity: 0.15 },
    },
    camera,
    views: [
      { id: 'perspective', label: '整车全景', position: camera.position, target: camera.target },
      { id: 'front', label: '正面轮廓', position: [0, 1.4, -7.5], target: [0, 0.55, -0.9] },
      { id: 'side', label: '侧面轮廓', position: [7.4, 1.7, -0.2], target: camera.target },
      { id: 'rear', label: '后部轮廓', position: [-4.6, 2.2, 6.5], target: [0, 0.6, 0.6] },
      {
        id: 'car-cabin',
        label: '座舱观察',
        position: [2.6, 1.0, 0.8],
        target: staticAnchor('fixed__18661'),
      },
      {
        id: 'car-engine',
        label: 'V12 引擎舱',
        position: [-2.35, 2.83, 3.74],
        target: [0, 1.46, 0.75],
      },
      {
        id: 'car-wheel',
        label: '轮毂制动特写',
        position: [2.72, 1.25, -4.48],
        target: [2.12, 0.38, -1.96],
      },
      {
        id: 'car-structure',
        label: '结构全景',
        position: [8.2, 6.15, 4.5],
        target: [0, 1.08, -0.22],
      },
    ],
    hotspots,
    finishes: [
      { id: 'original', name: '原始灰银外观', color: '#8b8e88' },
      { id: 'graphite', name: '深墨展示配色', color: '#1f2529' },
      { id: 'ivory', name: '暖白展示配色', color: '#d8d2bf' },
    ],
    actions: [
      {
        id: 'open-doors',
        label: '双门开合',
        kind: 'progress',
        node: rootName,
        motion: {
          duration: 2,
          openLabel: '打开双门',
          closeLabel: '关闭双门',
          tracks: doorIds.map(rotateTrack),
        },
      },
      {
        id: 'explore-parts',
        label: '部件分离',
        kind: 'progress',
        node: rootName,
        motion: {
          duration: 7.2,
          openLabel: '展开整车拆解',
          closeLabel: '合拢整车',
          tracks: moving.map(translateTrack),
        },
      },
    ],
    structure: true,
    structureActionId: 'explore-parts',
    guide: [
      {
        id: 'whole',
        title: '从整车开始',
        description: '恢复完整姿态，自由观察车身、车门和车轮的整体关系。',
        overview: true,
      },
      {
        id: 'silhouette',
        title: '低矮轮廓与折面',
        description: '从正面比较前灯、车身折面与低矮轮廓。',
        view: 'front',
      },
      {
        id: 'doors',
        title: '打开双门',
        description: '双门沿同一进度开启。观察中可以暂停，旋转或选择部件。',
        view: 'perspective',
        progress: { actionId: 'open-doors', value: 1 },
      },
      {
        id: 'cabin',
        title: '靠近座舱',
        description: '沿已打开的车门观察座椅、中控台和方向盘。',
        view: 'car-cabin',
        progress: { actionId: 'open-doors', value: 1 },
      },
      {
        id: 'wheels',
        title: '前轮与制动组件',
        description:
          '右前轮沿转向后的轮轴展开。先找靠车身一侧的卡钳和制动盘，再对照轮胎、轮辋与轮心盖。',
        view: 'car-wheel',
        progress: { actionId: 'explore-parts', value: 0.62 },
      },
      {
        id: 'engine',
        title: '观察 V12 后舱',
        description:
          '上方是分层打开的后舱盖。沿中央向下看，依次可以看到进气总成、发动机主体和两侧管线。',
        view: 'car-engine',
        progress: { actionId: 'explore-parts', value: 0.82 },
      },
      {
        id: 'structure',
        title: '回看整车布局',
        description:
          '对照四角的轮组与悬架、左右移出的座椅和前方抬起的仪表台。需要看内部结构时，可在部件面板中单独查看。',
        view: 'car-structure',
        progress: { actionId: 'explore-parts', value: 1 },
      },
      {
        id: 'return',
        title: '返回整车',
        description: '合拢各个组件，关闭双门。回到全景时保留当前车漆。',
        overview: true,
      },
    ],
  },
}
applyCarNotes(product.presentation)
if (product.presentation.source.finishMaterials.length !== 8)
  throw new Error('Expected the eight original 15023 finish bindings for adapter correction')
// Derive the server check from the actual index partitions. A node name
// alone cannot prove that a replacement mesh still supports those ranges.
const { module: geometry } = await runnerImport(
  resolve('src/lib/workbench/reventonGeometryMap.ts'),
  {
    configFile: false,
    envDir: false,
  },
)
const inventory = geometry.reventonBindingInventory()
for (const [name, triangles] of Object.entries(inventory.triangles)) {
  const node = glb.nodes[nodeIndices.get(name)]
  const primitives = glb.meshes[node?.mesh]?.primitives
  const primitive = primitives?.[0]
  const accessor = glb.accessors[primitive?.indices]
  if (
    primitives?.length !== 1 ||
    (primitive.mode ?? 4) !== 4 ||
    accessor?.type !== 'SCALAR' ||
    accessor.count !== triangles * 3
  )
    throw new Error('The Reventón mesh no longer matches its partition: ' + name)
}
for (const { node } of hotspots)
  if (node.startsWith('ReventonPart__') && !inventory.parts[node]?.length)
    throw new Error('No Reventón source geometry for ' + node)
const inventoryPath = 'server/src/main/resources/asset-health/reventon-sources.json'
await mkdir('server/src/main/resources/asset-health', { recursive: true })
await writeFile(
  inventoryPath,
  await format(JSON.stringify(inventory), {
    ...(await resolveConfig(inventoryPath)),
    parser: 'json',
  }),
)
await mkdir('server/src/main/resources/presentations', { recursive: true })
if (process.argv.includes('--write-manifest')) {
  await writeFile(resolve(directory, 'workbench-manifest.json'), manifestText)
}
const configPath = 'server/src/main/resources/presentations/reventon-workbench-v1.json'
await writeFile(
  configPath,
  await format(JSON.stringify(product), {
    ...(await resolveConfig(configPath)),
    parser: 'json',
  }),
)
console.log(
  JSON.stringify({
    slug: product.slug,
    adapter: product.presentation.source.adapter,
    files: files.length,
    bytes: manifest.budget.maxBytes,
    triangles: manifest.budget.maxTriangles,
    hotspots: hotspots.length,
    motionGroups: moving.length,
    root: rootName,
    manifestSha256: product.presentation.source.bundle.sha256,
    doorAngles: product.presentation.actions[0].motion.tracks.map((track) => track.angle),
  }),
)
