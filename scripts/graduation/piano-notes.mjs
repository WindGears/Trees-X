import assert from 'node:assert/strict'
import { loadTS } from './stroke-geometry.mjs'

const steps = [
  [
    '从演奏者的位置看',
    '沿低音一侧的直边看向琴尾，再看高音一侧的弧形琴壳。主琴盖由长撑杆支起，键盘下方是三踏板架。',
    'perspective',
    [-4.05, 3, 5.35],
    [-0.1, 1.07, 0],
  ],
  [
    '从侧面看一次击弦',
    '高音侧壁移开，中央的 C4 键下沉，弦槌向上接近琴弦。选中任一键并试按，可观察顶杆脱进、回落与复位。',
    'piano-section',
    [-4.55, 3.49, 5.4],
    [-0.4, 1.47, -0.25],
  ],
  [
    '从键面找到支点',
    '键盘与机芯一起向演奏者移出。找到前档的两排导钉，再沿黑白键向后看，键杆在平衡中档处转动。',
    'piano-keys',
    [-4.54, 2.33, 1.51],
    [-2.04, 1.14, 0],
  ],
  [
    '从联动器到弦槌',
    '机架离开键框后，可以分别看见顶柱、联动器和弦槌。整排上移用于观察，试按本键可查看单个音的传动。',
    'piano-action',
    [-4.54, 2.3, 1.5],
    [-2.18, 1.495, -0.02],
  ],
  [
    '沿琴弦追到挂弦钉',
    '铁板连同弦列升起。沿低音缠弦观察它如何跨过较低的一层琴弦，比较单弦、双弦和三弦音组。',
    'piano-strings',
    [-1.93, 5.92, 2.42],
    [-0.08, 2.09, 0],
  ],
  [
    '两座弦桥与一块音板',
    '琴弦移到旁边，低音弦桥和长弦桥留在音板上。转到背面看肋木。这里展示振动传递的路径，未计算声场。',
    'piano-soundboard',
    [1.35, 6.38, 2.31],
    [-0.11, 1.545, -0.68],
  ],
  [
    '右踏板如何延音',
    '弦列回位后，右踏板前端下压，顶杆推动延音托架，71 个制音头一同离弦。选中右踏板可单独试踩。最高的 17 个音在本模型中没有制音器。',
    'piano-dampers',
    [-2.53, 0.802, 2.27],
    [-1.05, 0.693, 0],
  ],
  [
    '全部平铺对照',
    '按功能排列 823 个展示单元。平铺时保留长件和小件之间的比例。按音名查找传动件，单独查看可恢复装配方向。',
    'knoll',
    [0, 13.5, 0.01],
    [0, 0, 0],
  ],
]

export async function configurePiano(p, parts) {
  const { register } = await loadTS('pianoMechanism/register')
  const { course } = await loadTS('pianoMechanism/scale')
  const { used, rest, notes } = register(parts)
  assert.equal(used.size, 758)
  assert.deepEqual(new Set(rest), new Set(fixed.keys()))
  const view = (id, label, position, target) => {
    const preset = p.views.find((v) => v.id === id)
    if (preset) Object.assign(preset, { position, target, label: label || preset.label })
    else p.views.push({ id, label, position, target })
  }
  for (const [i, [title, description, id, position, target]] of steps.entries()) {
    const step = p.guide[i]
    assert.equal(step.id, 'chapter-' + i)
    assert.equal(step.view, id)
    assert.equal(step.progress.actionId, 'sound-path')
    assert.ok(Math.abs(step.progress.value - i / 7) < 1e-9)
    Object.assign(step, { title, description })
    view(id, '', position, target)
  }
  Object.assign(p.camera, { position: steps[0][3], target: steps[0][4], minDistance: 0.135 })
  view('piano-key-action', '琴键侧面（剖切时可见机芯）', [-1.65, 1.29, 1.89], [-1.16, 1.21, 0.675])
  // The two actionable landmarks open the note/pedal that actually moves
  // in the main demonstration. Keep the other six chapter landmarks.
  const landmarks = new Set([notes[39].slot.wippen, 18, 102, 103, 422, 435, 684, 814])
  for (const [i, hotspot] of p.hotspots.entries()) hotspot.marker = landmarks.has(i)
  return (i) => {
    const address = used.get(i)
    if (!address) return fixed.get(i)
    const { field, note } = address
    const { slot, pitch, i: k, accidental } = note
    const { bass, count } = course(k)
    const damped = slot.damper !== undefined
    const bridge = bass ? 157 : 103
    const bridgeName = bass ? '低音弦桥' : '长弦桥'
    const wires = ['', '单弦', '双弦', '三弦'][count]
    const type = accidental ? '黑' : '白'
    const entries = {
      key: [
        '木键杆',
        '键盘',
        2,
        'P1 P2 P5 P9',
        [421, 651, 423],
        '键面下沉，木杆绕平衡中档转动，后部的顶柱从下方推起联动器。' +
          (damped ? '键尾随后抬起制音杠杆。' : '这个高音键没有制音杠杆。'),
      ],
      front: [
        type + '键键面',
        '键盘',
        2,
        'P1 P2',
        [651, 421],
        '这是从左起第 ' +
          (k + 1) +
          ' 键。' +
          (accidental
            ? '短而凸起的黑键位于相邻白键之间，前导钉的位置较靠后。'
            : '白键前端宽，后部顺着相邻键的位置收窄。') +
          '键面随木键杆一起转动。',
      ],
      check: [
        '托木与托木杆',
        '击弦机构',
        3,
        'P2 P5 P9',
        [421],
        '带衬垫的托木装在键杆后部。按键后随键尾升起，在弦槌反弹时接住槌尾，松键时降低让槌柄回落。',
      ],
      wippen: [
        '击弦机构 · 联动器',
        '击弦机构',
        3,
        'P2 P5 P9',
        [7, 67],
        '键杆顶柱推起底座，顶杆顶住槌柄下的滚轮。接近弦面时顶杆转开，复奏杠杆在回程托起滚轮。三件各绕自己的轴运动。',
      ],
      hammer: [
        '弦槌与槌柄',
        '击弦机构',
        3,
        'P2 P3 P5',
        [3, 90],
        '从轴架沿槌柄找到毡槌。滚轮受推后，槌头从下方击向' +
          wires +
          '音组，脱进后短暂自由上行，再回落至托木附近。',
      ],
      strings: [
        wires + '音组',
        '弦列',
        4,
        'P1 P3 P6 P7',
        [17, 18, bridge],
        '此音用 ' +
          count +
          ' 根' +
          (bass ? '低音缠弦，跨过中音弦列' : '钢弦') +
          '，经过前弦枕与' +
          bridgeName +
          '，末端固定在挂弦钉上。' +
          (damped ? '上方配有本音的制音头。' : '本方案在这个音区不设制音头。'),
      ],
      tuning: [
        '调音弦轴组',
        '弦列',
        4,
        'P1 P6',
        [436, 18, 17],
        '沿' +
          wires +
          '音组向键盘方向看，能找到 ' +
          count +
          ' 枚方头弦轴。弦轴由弦轴板握持，转动可调整弦张力。这里仅显示露出部分和绕弦位置。',
      ],
      damper: [
        '制音头与导丝',
        '制音机构',
        6,
        'P2 P4',
        [34, 717],
        '毡块沿' +
          wires +
          '音组排列。按下此键或踩右踏板时，细导丝把制音头向上抬离琴弦。松开后毡块回到弦面附近。',
      ],
      under: [
        '制音杠杆',
        '制音机构',
        6,
        'P1 P4',
        [118, 717, 34],
        '键尾抵住杠杆底部的毡垫，杠杆绕后方轴销抬起导丝。踩下右踏板时，横跨各音的托架从下方一同推动这些杠杆。',
      ],
    }
    const [name, category, chapter, refs, extra, description] = entries[field]
    return {
      name: name + ' · ' + pitch,
      category,
      chapter,
      refs,
      description,
      related: [...Object.values(slot), ...extra].filter((v) => v !== undefined && v !== i),
      certainty: '按结构原理重建，保留原地址。音位、弦制和几何间隙为本方案设定。',
      pitch,
    }
  }
}
const fixed = new Map()
function add(id, name, category, chapter, refs, related, description, retained = false) {
  assert(!fixed.has(id))
  fixed.set(id, {
    name,
    category,
    chapter,
    refs,
    related,
    description,
    certainty: retained
      ? '沿用原件轮廓，按装配方向和间隙修整。未按实琴测绘。'
      : '按结构关系重建。尺寸及连接件为展示设计，未按实琴测绘。',
  })
}
const action = (id, name, related, desc) =>
  add(id, name, '击弦机构', 3, 'P1 P2 P5 P9', related, desc)
for (const [i, id] of [0, 37, 87, 106, 132, 142].entries())
  action(
    id,
    '机架支座 · ' + (i + 1),
    [3, 7, 67, 90, 422],
    [
      '靠近最低音键，支承机架左端。',
      '位于低音区与次一组机芯之间，给跨层弦列下方留出间隔。',
      '在第二、三组机芯之间支承横梁。',
      '在中音上方分隔第三、四组机芯。',
      '位于有制音器的音区与最高音组之间。',
      '靠近最高音键，支承机架右端。',
    ][i] + '随整副机芯从键框上方移出。',
  )
action(
  3,
  '弦槌轴架横梁',
  [0, 37, 87, 106, 132, 142, 90],
  '两侧夹片托住每个槌柄的轴销。试按时槌柄围绕销轴转动，横梁留在支座上。',
)
action(
  7,
  '联动器轴架横梁',
  [0, 37, 87, 106, 132, 142, 67],
  '横梁位于联动器后方。每个底座通过短销和两片轴架支承，另一端随键杆顶柱抬起。',
)
action(
  67,
  '脱进调节钮排',
  [3, 7],
  '沿横梁分布的调节钮面向顶杆短臂。按键接近行程末端时，短臂到达限位，顶杆让开滚轮。此处未模拟螺纹调节。',
)
action(
  90,
  '槌柄休止档与毡垫',
  [3, 7],
  '在一排毡槌下方找到这条窄横档。休止时它通过软垫承托槌柄，击弦时槌柄离开。',
)
add(
  118,
  '制音杠杆轴架',
  '制音机构',
  6,
  'P1 P4',
  [34, 717],
  '托住后排制音杠杆的固定轴端。键尾和延音托架从下方施力，杠杆绕各自的轴销转动。',
)
add(
  34,
  '制音导丝孔板',
  '制音机构',
  6,
  'P1 P4',
  [118, 18],
  '一排开孔约束导丝的横向位置。孔位随琴弦走向错开，制音头沿导丝方向升降。',
)

add(
  17,
  '前弦枕与分弦支点',
  '弦列',
  4,
  'P1 P6',
  [18, 436, 103, 157],
  '在调音弦轴和槌头之间限定有效弦长的前端。两段支点高度不同，为上方的低音弦和下方的中高音弦留出层差。',
)
add(
  18,
  '铸铁板',
  '弦列',
  4,
  'P1 P6',
  [17, 436, 34, 684],
  '弦张力由铁板等承力结构承担。透过开窗看琴弦如何穿过加强筋下方，末端的挂弦钉落在铁板上。升起整组用于观察。',
)
add(
  436,
  '弦轴板',
  '弦列',
  4,
  'P1 P6',
  [18, 17, 684],
  '位于调音弦轴下方的厚木板，靠木材对轴身的握持维持弦张力。这里画出两段高度，埋入部分与孔内摩擦作了简化。',
)
const acoustic = (id, name, related, desc) =>
  add(id, name, '音板与弦桥', 5, 'P1 P3 P7', related, desc)
acoustic(
  102,
  '音板',
  [103, 157, 105, 240],
  '两座弦桥将琴弦振动传到这块薄木板，音板振动再带动周围空气。翻至背面，可见横向分布的肋木。',
)
acoustic(
  105,
  '音板肋木组',
  [102, 240],
  '肋木分布在音板背面，作用是加强薄板并影响振动。这里随音板一起移出，未计算拱度与受力变形。',
)
acoustic(
  240,
  '音板衬圈',
  [102, 105, 684],
  '沿琴壳内侧形成承托音板边缘的台阶。音板抬起后，留在原位的衬圈可用于对照两者的轮廓。',
)
acoustic(
  103,
  '长弦桥',
  [102, 157, 17],
  '沿中高音弦末端弯曲延伸，承接从弦列传来的振动。注意桥面如何逐渐靠近高音一侧的击弦位置。',
)
acoustic(
  157,
  '低音弦桥',
  [102, 103, 17],
  '承接跨过中音弦列的低音缠弦，桥面比长弦桥高。沿弦向琴尾看，越过短桥后还有一段通往挂弦钉的弦。',
)
const keys = (id, name, related, desc) => add(id, name, '键盘', 2, 'P1 P2 P5 P9', related, desc)
keys(
  421,
  '平衡中档与中档钉',
  [422, 651, 423],
  '两端落在键框上，沿中档布置键钉与毡圈。键杆在这里取得支承，前端下沉时后端抬起。',
)
keys(
  422,
  '键盘框架',
  [421, 423, 651, 684],
  '键框支承前档、中档、后档和上方机芯。移出时键杆与机芯先保持对位，再把机架向上分开。',
)
keys(
  423,
  '后档与休止毡',
  [422, 421],
  '横跨键杆后部。松键时后段回落到长条毡垫上，按下时逐渐离开，软毡缓冲回落。',
)
keys(
  651,
  '前档导钉与限位毡',
  [421, 422],
  '两排导钉对应黑键与白键前端不同的长度。导钉限制左右晃动，下面的毡圈限定下沉行程。',
)
const shell = (id, name, related, desc, retain) =>
  add(id, name, '琴壳与琴盖', 1, 'P1 P8', related, desc, retain)
shell(
  425,
  '键盘前挡条',
  [428, 422, 684],
  '长条贴近白键前缘，遮住键框前档。展示时向前让开，再下降，为键框向外移动留出通道。',
)
shell(
  428,
  '前挡镶边',
  [425, 651],
  '位于前挡条上沿，沿键盘宽度延伸，靠近键面的细条是装饰线，随前挡一起移开。',
)
shell(
  431,
  '键盘盖',
  [432, 433, 709],
  '演奏位置时竖起在黑键后方，两端由短轴支承。剖切时和谱架一起提起移开，方便沿键杆看到顶柱。',
  true,
)
shell(
  432,
  '键盘盖下缘毡条',
  [431, 421],
  '沿键盘盖下沿布置的红色毡条，位于黑键后方。移动盖板后，可看到键面与后方木键杆的分界。',
)
shell(
  433,
  '键盘盖上沿挡条',
  [431, 709],
  '沿翻起的键盘盖顶端延伸，在谱架下方形成平直的承托边。随键盘盖移动，和前挡条分开。',
)
shell(
  434,
  '前折盖',
  [435, 462, 533, 584],
  '主盖靠近谱架的一段折盖，由三处分段铰链连接。此处保持相对角度，随主盖移出。',
  true,
)
shell(
  435,
  '主琴盖',
  [434, 465, 534, 684],
  '低音侧沿直边设铰链，另一侧由长撑杆支起。分解时将盖板整体提走，实际开合应绕铰链转动。',
  true,
)
for (const [i, id] of [462, 533, 584].entries())
  shell(
    id,
    '折盖铰链 · ' + ['低音侧', '中段', '高音侧'][i],
    [434, 435],
    '连接前折盖与主琴盖。三段铰链沿同一条倾斜接缝布置，可从端部看到长销与分节轴套。',
  )
shell(
  534,
  '主盖铰链组',
  [435, 684],
  '三组短轴沿琴壳低音侧的直边排成一线。这是主盖的开合轴线，展示时轴套随琴盖移出。',
)
shell(
  465,
  '琴盖长撑杆',
  [435, 466, 684],
  '长杆从弧形侧壁斜向上支到主盖下方，维持较高的开盖位置。盖板升起后，撑杆随侧壁移开。',
)
shell(
  466,
  '琴盖短撑杆',
  [435, 465, 684],
  '短撑杆收在长撑杆底部附近。它用于较低的开盖位置，当前保持收起。',
)
shell(
  684,
  '弧形琴壳',
  [240, 465, 534, 422, 726, 723, 725],
  '面对键盘，左侧低音边较直，右侧高音边内收。剖切时移开近侧围板，保留其余承托结构，便于看清机芯。',
  true,
)
const rack = (id, name, related, desc, retain) =>
  add(id, name, '谱架', 1, 'P1', related, desc, retain)
for (const [i, label] of ['右', '左'].entries()) {
  const side = i === 0 ? 675 : 680,
    runner = i === 0 ? 673 : 683
  rack(
    side,
    label + '侧谱架盖板',
    [runner, 709, 678],
    label + '侧盖板遮住谱架座旁的开口，和中央镂空谱架共同构成键盘上方的置谱区域。',
    true,
  )
  rack(
    runner,
    label + '侧谱架滑轨',
    [side, 709, 710],
    label + '轨沿琴体前后方向布置，用于定位谱架。当前将谱架和导轨一同移出。',
  )
}
rack(
  678,
  '镂空谱架',
  [679, 709, 710],
  '略向后倾的托板支承乐谱，底边靠在座板上。下方另有挡唇托住纸页。',
  true,
)
rack(679, '谱页托唇', [678, 709], '谱架前方略高的挡边托住谱页下缘，槽底的软衬和托板一同移动。')
rack(
  709,
  '谱架下横梁',
  [673, 683, 710],
  '位于谱架下方，横向联系两侧支承。随盖板与谱架整体移出，露出下方机芯。',
  true,
)
rack(
  710,
  '谱架座板',
  [673, 683, 678, 709],
  '在两侧轨道之间承托镂空谱架底边。贴近座板观察，可区分向前凸出的谱页托唇。',
)
const stand = (id, name, related, desc, retain) =>
  add(id, name, '琴腿与脚轮', 0, 'P1', related, desc, retain)
for (const [name, leg, plate, wheel] of [
  ['右前', 719, 726, 817],
  ['左前', 721, 723, 818],
  ['尾部', 724, 725, 820],
]) {
  stand(
    leg,
    name + '琴腿',
    [plate, wheel, 684],
    name + '琴腿把琴体载荷传到脚轮。上端通过接板连接琴底，下端与脚轮座相接。',
    true,
  )
  stand(
    plate,
    name + '琴腿接板',
    [leg, 684],
    '位于' + name + '琴腿上端与琴底之间，四角标出紧固位置。埋入木材的紧固结构作了简化。',
  )
  stand(
    wheel,
    name + '脚轮与轮座',
    [leg],
    '安装在' +
      name +
      '琴腿下方。对照上部轮座、支架和轮缘，观察琴腿到地面的支承关系。脚轮保持静止。',
    true,
  )
}
const pedals = (id, name, related, desc) => add(id, name, '踏板', 6, 'P1 P4', related, desc)
pedals(
  717,
  '延音托架',
  [118, 718, 758, 814],
  '右踏板顶杆从下方推起横托，横托绕两端支点上摆，带动各音的制音杠杆。最高音区没有相应的制音器。',
)
pedals(
  718,
  '踏板架',
  [809, 811, 814, 759, 760],
  '固定在琴体下方，承托三只踏板和轴销。两侧有斜撑，中央为顶杆留出竖直通道。',
)
pedals(
  756,
  '左踏板顶杆',
  [809, 718],
  '对应左侧弱音踏板。实琴由后续机构横移机芯，这里只保留顶杆及前端连接位置。',
)
pedals(757, '中踏板顶杆', [811, 718], '对应中间的选择延音踏板。选择机构未展开，顶杆保持静止。')
pedals(
  758,
  '右踏板顶杆',
  [814, 717, 718],
  '位于右踏板后臂和延音托架之间。踏板前端下压时后臂上抬，顶杆随之上行，推动托架。',
)
for (const [i, id] of [759, 760].entries())
  pedals(
    id,
    ['左', '右'][i] + '侧踏板架斜撑',
    [684, 718],
    '从踏板架下部斜向琴底延伸，和另一侧支撑一起稳定踏板架。踩踏时斜撑保持固定。',
  )
pedals(
  809,
  '左踏板 · 弱音',
  [718, 756],
  '实琴踩下后可使机芯横移，改变槌毡击弦位置。这里只显示踏板和顶杆，未模拟机芯横移。',
)
pedals(
  811,
  '中踏板 · 选择延音',
  [718, 757],
  '用于保持已经抬起的制音器，便于选择性延音。此处仅展示踏板和顶杆，未模拟保持机构。',
)
pedals(
  814,
  '右踏板 · 延音',
  [718, 758, 717],
  '前端受压后绕销轴转动，后臂把顶杆向上推，带动托架抬起有制音器的各音。松开后一起复位。',
)
