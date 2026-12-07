import { createReadStream } from 'node:fs'
import { mkdir, open, readFile, stat, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { Box3, Matrix4, PropertyBinding, Quaternion, Vector3 } from 'three'
import { format, resolveConfig } from 'prettier'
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
    range: id.startsWith('door') ? [0, 0.45] : id.startsWith('wheel') ? [0.2, 0.75] : [0.45, 1],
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
const hotspots = [
  {
    id: 'body',
    node: rootName,
    name: '楔形车身',
    anchor: staticAnchor('fixed__15023'),
    description: '碳纤维单体壳与一体车顶骨架构成整车基准壳体，沿低矮楔形折线呈现多面体切面光影。',
    cameraOffset: [3.2, 1.6, -3.8],
    group: '外观壳体',
    marker: true,
  },
  {
    id: 'front_hood',
    node: 'ReventonPart__front_hood',
    name: '前舱盖',
    anchor: [0.000004, 0.596332, -2.171911],
    description: '前舱盖包含外覆盖件、内衬隔板与前端徽标，整车拆解时向前上方掀开以展示前备舱空间。',
    cameraOffset: [1.8, 1.1, -2.2],
    group: '外观壳体',
    marker: true,
  },
  {
    id: 'front_bumper',
    node: 'ReventonPart__front_bumper',
    name: '前包围与扰流唇',
    anchor: [0, 0.295939, -2.343142],
    description:
      '锐角双进气前包围联动底部碳纤维前唇与风道格栅，展开时整体向前滑移让出前灯与前仓接口。',
    cameraOffset: [2.1, 0.9, -2.5],
    group: '外观壳体',
    marker: false,
  },
  {
    id: 'rear_bumper',
    node: 'ReventonPart__rear_bumper',
    name: '后包围总成',
    anchor: [0, 0.478049, 1.641883],
    description: '大面积后部散热格栅面板与后角反光组件向后平移，完整露出后纵梁与排气管路出口。',
    cameraOffset: [-2.2, 1, 2.6],
    group: '外观壳体',
    marker: false,
  },
  {
    id: 'side_skirt_left',
    node: 'ReventonPart__side_skirt_left',
    name: '左侧裙板',
    anchor: [-0.895703, 0.258202, -0.318959],
    description: '贴合车身下沿的左侧空气动力学侧裙与碳纤维下导流板，拆解时沿车身横轴向左外侧滑移。',
    cameraOffset: [-2.4, 0.65, -0.4],
    group: '外观壳体',
    marker: false,
  },
  {
    id: 'side_skirt_right',
    node: 'ReventonPart__side_skirt_right',
    name: '右侧裙板',
    anchor: [0.894433, 0.258454, -0.318953],
    description: '贴合车身下沿的右侧空气动力学侧裙与碳纤维门槛饰条，拆解时沿车身横轴向右外侧滑移。',
    cameraOffset: [2.4, 0.65, -0.4],
    group: '外观壳体',
    marker: false,
  },
  {
    id: 'headlights',
    node: 'ReventonPart__headlights',
    name: '前大灯组',
    anchor: [0, 0.547897, -2.202758],
    description:
      '双侧多边形前大灯总成含投射透镜玻璃、反光灯碗、LED 示宽灯带及碳纤维灯框，向前上方分离呈现。',
    cameraOffset: [1.5, 0.65, -2],
    group: '灯组与空力',
    marker: false,
  },
  {
    id: 'taillights',
    node: 'ReventonPart__taillights',
    name: '尾灯组',
    anchor: [0, 0.719537, 1.745328],
    description:
      '标志性箭羽矩阵尾灯组、晶格灯罩与碳纤维后灯框沿车尾方向向上后方移出，保持高位刹车灯于车顶基准。',
    cameraOffset: [-1.7, 0.8, 2.2],
    group: '灯组与空力',
    marker: false,
  },
  {
    id: 'intake_left',
    node: 'ReventonPart__intake_left',
    name: '左后进气口',
    anchor: [-0.649214, 0.854142, 0.698097],
    description: '肩部左侧高耸进气道外罩与碳纤维导流边条，向外上方独立抬升以展现中置引擎进气路径。',
    cameraOffset: [-1.9, 1, 1.2],
    group: '灯组与空力',
    marker: false,
  },
  {
    id: 'intake_right',
    node: 'ReventonPart__intake_right',
    name: '右后进气口',
    anchor: [0.649355, 0.854648, 0.698128],
    description: '肩部右侧高耸进气道外罩与碳纤维导流边条，向外上方独立抬升以展现中置引擎进气路径。',
    cameraOffset: [1.9, 1, 1.2],
    group: '灯组与空力',
    marker: false,
  },
  {
    id: 'rear_diffuser',
    node: 'ReventonPart__rear_diffuser',
    name: '后扩散器与排气',
    anchor: [0, 0.294069, 1.696821],
    description:
      '多通道碳纤维底部文丘里扩散器与中置一体式尾喉向车尾后方滑出，呈现车底气流导出口结构。',
    cameraOffset: [-2, 0.85, 2.7],
    group: '灯组与空力',
    marker: true,
  },
  {
    id: 'door_1',
    node: rigNode('door_1'),
    anchor: rigAnchor('door_1'),
    name: '右侧车门',
    description: '右侧剪刀门绕前铰链轴向上旋转开启，整车拆解时向侧上方移出并保留当前开合角度。',
    cameraOffset: [1.8, 1, -1.2],
    group: '车门与玻璃',
    marker: true,
  },
  {
    id: 'door_-1',
    node: rigNode('door_-1'),
    anchor: rigAnchor('door_-1'),
    name: '左侧车门',
    description: '左侧剪刀门绕前铰链轴向上旋转开启，整车拆解时向侧上方移出并保留当前开合角度。',
    cameraOffset: [-1.8, 1, -1.2],
    group: '车门与玻璃',
    marker: false,
  },
  {
    id: 'windshield',
    node: 'ReventonPart__windshield',
    name: '前风挡与侧窗',
    anchor: [-0.000012, 0.903849, -0.828133],
    description: '大倾角前风挡及侧后三角窗透明玻璃向上前移，打开座舱俯视视野。',
    cameraOffset: [2, 1.35, -1.6],
    group: '车门与玻璃',
    marker: true,
  },
  {
    id: 'rear_cover_assembly',
    node: rigNode('rear_cover_assembly'),
    anchor: rigAnchor('rear_cover_assembly'),
    name: '后舱盖',
    description: '百叶式引擎后舱盖先于 V12 引擎大幅抬升避让，玻璃百叶透视板同步向上分层展开。',
    cameraOffset: [2.2, 1.8, 2.4],
    group: '车门与玻璃',
    marker: true,
  },
  {
    id: 'wheel_1_1',
    node: rigNode('wheel_1_1'),
    anchor: rigAnchor('wheel_1_1'),
    name: '右前轮组件',
    description:
      '右前轮沿转向轮轴分为轮胎、碳纤维风刃与徽标、五辐合金轮毂、陶瓷制动盘及卡钳五层轴向炸开。',
    cameraOffset: [1.8, 0.65, -0.8],
    group: '车轮与制动',
    marker: true,
  },
  {
    id: 'wheel_-1_1',
    node: rigNode('wheel_-1_1'),
    anchor: rigAnchor('wheel_-1_1'),
    name: '左前轮组件',
    description:
      '左前轮沿转向轮轴分为轮胎、碳纤维风刃与徽标、五辐合金轮毂、陶瓷制动盘及卡钳五层轴向炸开。',
    cameraOffset: [-1.8, 0.65, -0.8],
    group: '车轮与制动',
    marker: false,
  },
  {
    id: 'wheel_1_-1',
    node: rigNode('wheel_1_-1'),
    anchor: rigAnchor('wheel_1_-1'),
    name: '右后轮组件',
    description:
      '右后宽幅轮组沿后轴分为轮胎、碳纤维风刃与徽标、合金轮毂、大尺寸制动盘及卡钳五层轴向炸开。',
    cameraOffset: [1.8, 0.65, 0.6],
    group: '车轮与制动',
    marker: false,
  },
  {
    id: 'wheel_-1_-1',
    node: rigNode('wheel_-1_-1'),
    anchor: rigAnchor('wheel_-1_-1'),
    name: '左后轮组件',
    description:
      '左后宽幅轮组沿后轴分为轮胎、碳纤维风刃与徽标、合金轮毂、大尺寸制动盘及卡钳五层轴向炸开。',
    cameraOffset: [-1.8, 0.65, 0.6],
    group: '车轮与制动',
    marker: false,
  },
  {
    id: 'v12_intake',
    node: 'ReventonPart__v12_intake',
    name: 'V12 进气系统',
    anchor: [-0.000348, 0.725389, 0.710976],
    description:
      'V12 引擎顶层碳纤维进气歧管、风箱护板与波纹进气软管位于最上层，向下依次露出缸体与管路。',
    cameraOffset: [-1.8, 1.3, 1.5],
    group: 'V12 引擎舱',
    marker: false,
  },
  {
    id: 'v12_block',
    node: 'ReventonPart__v12_block',
    name: 'V12 引擎本体',
    anchor: [-0.052037, 0.614244, 0.713395],
    description:
      '中置自然吸气 V12 发动机缸盖、金属铭牌及抛光传动结构位于引擎爆炸中间层，清晰呈现气缸布局。',
    cameraOffset: [-1.7, 1.1, 1.4],
    group: 'V12 引擎舱',
    marker: true,
  },
  {
    id: 'v12_plumbing',
    node: 'ReventonPart__v12_plumbing',
    name: '冷却管路与线束',
    anchor: [0.000873, 0.520395, 0.898176],
    description: '铜质热交换管件、哑光橡胶冷却管路与红色高压点火线束构成引擎舱底层支撑与供油管网。',
    cameraOffset: [-1.7, 0.9, 1.5],
    group: 'V12 引擎舱',
    marker: false,
  },
  {
    id: 'seat_left',
    node: 'ReventonPart__seat_left',
    name: '座舱左侧桶椅',
    anchor: [-0.387371, 0.574699, -0.46538],
    description:
      '主驾运动桶形座椅整合皮革外框、绒面靠垫与碳纤维椅背，拆解时向外上方抬升展现座椅三层包覆。',
    cameraOffset: [-1.7, 1, -0.6],
    group: '座舱内饰',
    marker: true,
  },
  {
    id: 'seat_right',
    node: 'ReventonPart__seat_right',
    name: '座舱右侧桶椅',
    anchor: [0.437681, 0.574542, -0.465352],
    description:
      '副驾运动桶形座椅整合皮革外框、绒面靠垫与碳纤维椅背，拆解时向右侧上方抬升以利座舱透视。',
    cameraOffset: [1.7, 1, -0.6],
    group: '座舱内饰',
    marker: false,
  },
  {
    id: 'cockpit_console',
    node: 'ReventonPart__cockpit_console',
    name: '中控仪表与方向盘',
    anchor: [0.000414, 0.525568, -0.748542],
    description:
      '整合运动方向盘、换挡拨片、战斗机风格仪表台与碳纤维中控通道，向上前移呈现驾驶舱人机布局。',
    cameraOffset: [1.8, 1, -0.9],
    group: '座舱内饰',
    marker: false,
  },
]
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
    '从碳纤维楔形壳体到双门开合、四轮五层轴向分解、V12 引擎舱与座舱内饰的整车多层拆解交互。',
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
      finishMaterials: glb.materials
        .filter((material) => /\/ 20159$/.test(material.name))
        .map((material) => material.name),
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
        position: [-2.35, 2.25, 2.55],
        target: [0, 0.82, 0.68],
      },
      {
        id: 'car-wheel',
        label: '轮毂制动特写',
        position: [2.55, 0.68, -2.05],
        target: [0.95, 0.34, -1.65],
      },
      {
        id: 'car-structure',
        label: '结构全景',
        position: [6.0, 4.0, -7.2],
        target: [0, 0.95, -0.15],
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
          duration: 4.2,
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
        description: '沿已打开的车门观察座椅、中控和碳纤维区域。',
        view: 'car-cabin',
        progress: { actionId: 'open-doors', value: 1 },
      },
      {
        id: 'wheels',
        title: '轮毂与五层制动',
        description:
          '拉近观察前轮轮胎、碳纤维风刃、五辐轮毂、陶瓷制动盘与卡钳在半展开状态下的轴向分层。',
        view: 'car-wheel',
        progress: { actionId: 'explore-parts', value: 0.65 },
      },
      {
        id: 'engine',
        title: 'V12 引擎舱分层',
        description:
          '后舱盖与玻璃百叶大幅抬升让出通道，自上而下展开进气风箱、V12 缸体与冷却管路三层结构。',
        view: 'car-engine',
        progress: { actionId: 'explore-parts', value: 0.9 },
      },
      {
        id: 'structure',
        title: '整车多层拆解全景',
        description:
          '外观壳体、四轮五层、V12 引擎与座舱内饰全面展开，三维引线标记九大核心结构节点。',
        view: 'car-structure',
        progress: { actionId: 'explore-parts', value: 1 },
      },
      {
        id: 'return',
        title: '返回整车',
        description: '关闭双门、合拢整车各拆解组件并恢复全景视角，当前选中的车漆外观继续保留。',
        overview: true,
      },
    ],
  },
}
if (product.presentation.source.finishMaterials.length !== 4)
  throw new Error('Expected exactly the four original 20159 paint bindings')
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
