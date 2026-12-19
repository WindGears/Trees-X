// The shipped Chinese names remain stable for saved views and search.
// Only the verified structural prompts are changed.
const controls = {
  56: '退格键用于让滑架反向移动一个字距。',
  68: '制表键用于让滑架移到下一个预设位置。',
  69: '上档锁定键用于保持上档状态，不必持续按住上档键。',
  81: '边限释放键用于临时越过预先设定的行边界。',
  82: '左上档键与右上档键提供相同的换档操作，便于另一只手输入字符。',
  93: '右上档键方便右手换档，让左手继续输入字符。',
  114: '空格键两端有平衡连杆。实机敲下后由擒纵机构释放一个字距，不击打字杆。',
}
const labels = {
  69: '按键 · 上档锁定键',
  94: '机架 · 扇形字杆槽架',
  97: '外壳 · 主壳罩',
  98: '外壳 · 键盘边框',
  103: '滚筒与滑架 · 侧支架与导轨',
  104: '滚筒与滑架 · 压纸滚筒',
  113: '色带 · 升带叉',
}
const notes = {
  94: '沿弧形支承件排列的 44 个槽位与字杆根部相对。试打时，各字杆以对应槽位上沿为近似支点抬起。',
  95: '后挡板位于字杆与滚筒区域后方。分层时可对照挡板边缘与滑架的间隙。',
  96: '这条窄护盖横跨色带经过的区域。分层后可从上方沿两个带盘之间查看带路。',
  97: '主壳罩跨过字杆区，弧形肩线向两侧收拢。抬起壳罩可观察内翻边怎样让开字杆和下方杆件。',
  98: '键盘边框围住键帽开口。前缘在空格键外侧形成浅弧，后沿向内收起，为字杆留出空间。',
  103: '两端支架支承滚筒，导轨沿行方向布置。实机由擒纵机构控制滑架逐格移动。这里可分层查看，试打时滑架保持原位。',
  104: '橡胶套为纸张提供有弹性的背衬，转动滚筒可送纸。试打保留字模与滚筒之间的间隙，不模拟压纸印字。',
  105: '左旋钮与压纸滚筒同轴，实机可用它微调纸张上下位置。分层时旋钮与滚筒分开显示。',
  106: '从右侧能看到旋钮、端部支承与滚筒同轴布置。实机可手动转动旋钮调整纸张位置。',
  107: '压纸杆上的两个小滚轮贴近滚筒，帮助纸面沿滚筒弧面走纸。分层时对照两条平行轴线。',
  108: '刻度沿滑架横向布置。边限止挡用于标记一行的起止位置，刻度仅表示模型中的相对位置。',
  109: '实机操作回车拨杆可使滑架回到行首并带动滚筒换行。这里保留杆件外形，未模拟整套回车传动。',
  110: '左盘在本图示方向上供带。沿色带看向中央升带叉，再看右侧收带盘。试打时两个卷盘保持原位。',
  111: '右盘在本图示方向上收带。实机需要逐次送带，让字模接触新的油墨区段。模型未驱动卷盘或换向机构。',
  112: '黑红两色带面跨在左右带盘之间。实机印字时色带位于字模和纸张之间。模型将整条带面作为一个单元展开。',
  113: '升带叉位于打印点前方，实机击字时将色带抬到字模与纸面之间，随后回落。这里显示安装位置，试打不驱动带叉。',
}
const other = {
  'spool-cap': '端盖位于卷轴端部，可与卷盘的中心孔和挡边对照。模型没有单独模拟锁止和拆卸动作。',
  'ring-seat': '这件环形附件随色带组展开。可对照卷轴端部的接合面，具体压紧方向待核实。',
  'flat-spring': '涡卷弹簧能通过卷紧和放松储存与释放能量。模型未确认它与滑架之间的传动路线。',
  'rubber-pad': '底部的方形脚垫形成支承面。转到下方可以比较四个脚垫的位置。',
  'folded-bracket': '冲压件的折边形成相互成角的支承面。具体配对的紧固点待核实。',
  'pull-wire': '细连杆属于传动区。可从侧面查看它与成排杆件的位置关系，未分配独立试打动作。',
  'wire-hook': '弯钩末端适合与环孔挂接。平铺后可看清弯折方向，对应安装孔尚未核实。',
  'u-clip': '两侧折边形成夹口。平铺后可观察夹口宽度和弯折方向，实际夹持对象待核实。',
  'short-shaft': '短轴件可以作为转动或定位支承。模型保留其独立外形，未确认具体配合孔。',
  'frame-fastener': '这件小五金随机架附近的连接件展开。具体孔位与紧固顺序未核实。',
  小型五金: '根据原参考轮廓保留的小型连接件。可查看外形及相对位置，装配用途尚未核实。',
  条形连接件: '长条件跨在机架区域。平铺可观察端部轮廓，具体连接对象待核实。',
  异形支架: '折弯轮廓围出支承面。它在机架中的确切连接点尚未核实。',
}

export function typewriterCopy(part, links, parts) {
  const { id, group, index, family } = part
  let name = labels[id],
    description = notes[id],
    refs = 'T1',
    certainty = '模型位置'
  const link = links.find((r) => [r.key, r.bar.id, r.lever.id].includes(id))
  if (link) {
    const symbol = parts[link.bar.id].name.split(' · ').at(-1)
    const key = '「' + symbol + '」'
    const rod = parts[link.lever.id]
    const number = String(link.index + 1).padStart(2, '0')
    refs = 'T2 T3'
    certainty = '展示联动'
    if (group === 'keys')
      description =
        key +
        '键帽下沉时，下方的' +
        rod.family +
        '与第 ' +
        number +
        ' 根字杆一起摆动。试打显示运动方向，行程按模型间隙缩短。'
    if (group === 'typebars')
      description =
        '第 ' +
        number +
        ' 根字杆对应' +
        key +
        '键。试打时，末端字模绕扇形槽架向上抬起，在接触色带和纸面前停下。'
    if (group === 'levers') {
      const inferred = rod.index < 0
      description =
        '按下' +
        key +
        '键时，可见这根' +
        family +
        '与第 ' +
        number +
        ' 根字杆同步摆动。两端装配关系按展示位置近似。'
      if (inferred) certainty = '配对待核实'
      if (inferred)
        description =
          '这根' +
          family +
          '与' +
          key +
          '键位置相近，试打时代表中间传动环节。它与第 ' +
          number +
          ' 根字杆的实物配对尚未核实。'
    }
  } else if (controls[id]) {
    refs = 'T3 T5'
    certainty = '仅按键下沉'
    description = controls[id] + '展示时仅有按键下沉和复位。'
  } else if (group === 'levers') {
    refs = 'T2 T3'
    certainty = '用途待核实'
    description =
      other[family] ??
      '这根' +
        family +
        '与其他杆件一起布置在键盘下方。具体对应的键位与接头未核实，分层时可单独观察。'
  } else if (group === 'shell') {
    description ??= '侧耳护板沿外壳边缘布置。展开时可观察板面、开孔与相邻外壳的关系。'
  } else if (group === 'carriage') {
    refs = 'T1 T3 T5'
    description ??= '横向长条构件位于滑架区域，分层后可与滚筒轴向对照。具体导向或支承作用尚未核实。'
    if (id >= 495) certainty = '用途待核实'
  } else if (group === 'ribbon') {
    refs = 'T4'
    certainty = id < 519 ? '静态带路' : '轮廓归类'
    description ??= other[family]
  } else if (group === 'frame' || group === 'hardware') {
    refs = id === 94 ? 'T2 T3' : 'T1'
    certainty = id === 94 ? '近似支点' : '轮廓归类'
    description ??= other[family]
    if (part.name.startsWith('Slotted screw'))
      description = '螺钉头部留有一字槽，属于紧固件。它随连接件组分层，试打时保持静止。'
    if (part.name.startsWith('Shoulder pin'))
      description = '阶梯销的轴肩形成定位面。可从侧面观察截面变化，具体配对的轴孔待核实。'
  }
  if (!description) throw Error('Missing typewriter note ' + part.node + ' ' + index)
  return { name, description, refs, certainty }
}
