const unresolved = {
  'Six brackets & action': '击弦机构区轮廓件',
  'Right string field & hardware': '右侧弦列区轮廓件',
  'Soundboard & bridges': '音板与弦桥区轮廓件',
  'Three rows of slim parts': '细长轮廓件',
  'Unassigned fittings': '未归属附件',
  'Lids & rails': '琴盖与横梁区轮廓件',
  'Music desk & case fittings': '谱架与琴壳区轮廓件',
  'Legs, pedals & underside hardware': '琴底与踏板区轮廓件',
}
const region = {
  'Six brackets & action': '击弦机构附近',
  'Right string field & hardware': '右侧弦列附近',
  'Soundboard & bridges': '音板与弦桥周围',
  'Three rows of slim parts': '参考图的三排细长构件中',
  'Unassigned fittings': '参考图未标明用途的附件区',
  'Lids & rails': '琴盖与横梁附近',
  'Music desk & case fittings': '谱架与琴壳附近',
  'Legs, pedals & underside hardware': '琴腿、踏板与底部附件区',
}
const descriptions = {
  'Brass bracket': '这件支架位于击弦机构外缘。沿着横向排列的支架可以找到联动器和弦槌架的相对位置。',
  'Wippen dense row':
    '联动器承接键杆后端的上抬，将动作传向弦槌。这里将一排构件按段展示，未模拟逐键脱进和复奏。',
  'White felt hammer-and-shank dense row':
    '槌柄带动包有毡层的槌头从下方击弦，弦槌随后回落。模型按段展示槌列，整排外移用于观察。',
  'Black-and-red mechanism dense row':
    '这一段位于键杆与弦槌之间。观察相邻杆件的层次，托木、顶杆等小件未逐件确认。',
  'Six brackets & action':
    '击弦机构边缘的轮廓单元。可用它定位机芯与琴壳的接合区域，具体紧固关系待核实。',
  'Damper wire-head assembly':
    '制音头通过金属丝连接下方机构。实琴按下对应琴键时制音毡离弦，松键后可回落止振。最高音区可不设制音器。这里按组展示。',
  'Cast-iron frame & fittings':
    '铁板周边的组合轮廓。对照弦列和横梁观察其位置，紧固点与弦轴未逐件确认。',
  'Right string field & hardware':
    '右侧弦列与附件合并显示。可沿弦线观察它与铁板和弦桥的关系，单根琴弦的音高未标定。',
  'Right coiled strings':
    '沿参考图右侧的弦线轮廓重建。琴弦受击后振动，振动通过弦桥传至音板。线形不代表真实绕弦规格。',
  'Cast-iron frame':
    '铸铁板形成承受琴弦张力的骨架。沿横梁和开孔观察弦列跨越铁板的方向，再与下方木质音板比较。',
  'Soundboard outer edge':
    '音板通过弦桥接收琴弦振动，带动周围空气振动。分层时可观察弦桥在音板上的位置，未计算声场。',
  'Soundboard & bridges':
    '参考轮廓位于音板与弦桥区域，随音板组展开。它的具体支承或加强作用尚未核实。',
  'Long bridge':
    '长弦桥安装在音板上。琴弦经过桥顶，振动经桥身传入音板。切换到音板章节可对照两条弦桥的走向。',
  'Curved bass bridge':
    '低音弦桥支承低音区琴弦，并将振动传入音板。弯曲轮廓可与较长的另一条弦桥比较。',
  'Key wooden lever':
    '长键杆相当于杠杆。按下靠演奏者的一端，另一端抬升并推动击弦机构。此处展示排列关系，没有逐键演奏动作。',
  'White key fronts':
    '白键键面位于键杆前端。沿着键面向琴内观察，可以找到延伸到击弦机构下面的键杆。',
  'Black key fronts': '黑键键面高于相邻白键，前端相对靠里。黑白键都通过键杆带动后方击弦机构。',
  'Five-window key frame':
    '键盘框架支承键杆并维持相邻琴键的排列。键盘向外移出后，可从上方对照框架、毡垫和长键杆。',
  'Keys & key frame': '键盘框架附近的轮廓件。可对照键杆和框架边缘观察原图位置，安装细节尚未核实。',
  'Unassigned fittings': '参考轮廓中的附件。按邻近总成归组，具体名称和连接点尚未核实。',
  'Lids & rails': '盖板或横梁附近的轮廓件。平铺时可比较轮廓与琴壳边线，具体接合方式待核实。',
  'Long curved-rim case':
    '弯曲外壳围合铁板、音板和机芯所在的空间。剖开后可对照弦列方向与琴壳弧线。',
  'Music desk & case fittings':
    '谱架和外壳相接处的轮廓件。平铺时可观察边缘形状，实际配对位置待核实。',
  'Pedal lyre upright':
    '踏板架支承脚下的踏板组件。三角钢琴通常右踏板延音，中踏板选择性延音，左踏板横移机芯改变音色。这里只分层展示。',
  'Long keyboard-cover panel':
    '键盘盖横跨键面上方，合上时遮盖琴键。分层后可比较它与前段琴盖的位置。',
  'Front rectangular lid section':
    '前段盖板靠近键盘一侧。沿着与主琴盖相接的边缘，观察两块盖板的分界。',
  'Main lid': '主琴盖覆盖弦列上方的开口。沿弧边观察它与琴壳的轮廓，剖开后可从上方看到铁板和琴弦。',
  'Openwork music desk': '谱架支承乐谱，位于键盘后方。观察镂空区域与下方横梁的相对位置。',
  'Music desk left cover': '这块盖板位于谱架左侧，分层后可比较它和右侧盖板的外缘。',
  'Music desk right cover': '这块盖板位于谱架右侧，和左侧盖板一起围出谱架所在区域。',
  'Long cross rail under the music desk':
    '长横梁从谱架下方横跨琴体。可在剖开后查看它与琴壳内缘的位置关系。',
  Leg: '琴腿将琴体支承在地面上。分层时可观察上方的接合面，实际固定方式尚未核实。',
  'Legs, pedals & underside hardware':
    '琴底附近的轮廓构件。分层便于观察与琴腿、踏板架的相对位置，具体用途与连接关系待核实。',
}
const titles = {
  'Six brackets & action': '击弦机轮廓件',
  'Cast-iron frame & fittings': '铁板与附件组合',
  'Right string field & hardware': '右侧弦列与附件组',
  'Right coiled strings': '右侧弦线轮廓',
  'Soundboard & bridges': '音板区构件',
  'Unassigned fittings': '邻近附件',
  'Keys & key frame': '键框区构件',
  'Legs, pedals & underside hardware': '琴底附件',
}
const refs = {
  action: 'P1 P2',
  keyboard: 'P1 P2 P4',
  damper: 'P2 P4',
  pedals: 'P1 P4',
  strings: 'P1 P3',
  plate: 'P1 P3',
  bridges: 'P3',
  soundboard: 'P3',
}

export function pianoCopy(part, h, ordinal) {
  const kind = part.name.split(' · ')[0]
  const number = String(ordinal).padStart(2, '0')
  if (part.layer === 'unknown') {
    const category = unresolved[kind]
    if (!category) throw Error('Unknown source area ' + kind)
    const slim = kind === 'Three rows of slim parts'
    const row = /^F([123])-(\d{2})$/.exec(part.id)
    if (slim && !row) throw Error('Missing outline label ' + part.id)
    const name = slim
      ? category + ' · 第 ' + row[1] + ' 排 ' + row[2] + ' 号'
      : category + ' · ' + number
    const description =
      '取自' + region[kind] + '的独立轮廓。可在整机、剖切和平铺中对照，具体用途与装配关系待核实。'
    return { name, description, certainty: '轮廓待核实', refs: 'P1' }
  }
  const label =
    kind === 'Unassigned fittings'
      ? part.layer === 'keyboard'
        ? '键盘区附件'
        : '琴盖区附件'
      : kind === 'Legs, pedals & underside hardware'
        ? part.layer === 'pedals'
          ? '踏板区附件'
          : '琴腿区附件'
        : titles[kind]
  const name = label ? label + ' · ' + number : undefined
  const uncertainty = part.name.includes('candidate')
  return {
    name,
    description: descriptions[kind] ?? h.description,
    certainty: uncertainty ? '区域归类' : '模型位置',
    refs: refs[part.layer] ?? 'P1',
  }
}
