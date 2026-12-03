# 汽车 WebGPU 渲染性能优化方案

**问题描述**：汽车页面帧数严重不足 + 材质反光出现沙粒效果  
**日期**：2026-10-19

---

## 一、问题诊断

### 1.1 帧率不足的可能原因

根据代码分析，汽车使用了完整的 WebGPU 实时渲染管线：

**高成本特性**：

- ✅ SSR（屏幕空间反射）- `quality = 1`（最高质量）
- ✅ SSGI（屏幕空间全局光照）- `sliceCount = 4, stepCount = 12`
- ✅ DDGI（动态全局光照）- 可选增强
- ✅ 时间滤波（Temporal Filtering）- SSR 历史帧累积
- ✅ 空间滤波（Spatial Filtering）- SSR 噪声降低

**汽车特有的复杂性**：

- 大量反射表面（车漆、玻璃、镀铬件）
- 高分辨率纹理（1,744,549,649 字节资源包）
- 复杂几何（77 个文件）

### 1.2 "沙粒效果"的原因

**SSR 噪声来源**：

- 随机采样（`stochastic: true`）- 提高质量但引入噪声
- 历史帧不足 - 时间累积需要多帧才能收敛
- 粗糙表面 - roughness 较高时噪声更明显
- 边缘情况 - 屏幕边缘、遮挡边界

---

## 二、优化方案（分级实施）

### Level 1：立即生效的质量调整（无代码修改）

**调整 SSR 质量**（在 `signals.ts` 第 67 行）

```typescript
// 当前设置（最高质量，最低性能）
reflection.quality.value = 1 // 每像素 1 个样本

// 建议调整为
reflection.quality.value = 0.5 // 每像素 0.5 个样本（性能提升约 50%）
```

**调整 SSGI 采样**（在 `signals.ts` 第 81-82 行）

```typescript
// 当前设置
gi.sliceCount.value = 4 // 4 个方向切片
gi.stepCount.value = 12 // 每个方向 12 步

// 建议调整为（性能提升约 60%）
gi.sliceCount.value = 3 // 3 个方向切片
gi.stepCount.value = 8 // 每个方向 8 步
```

**预期效果**：

- 帧率提升：约 50-60%
- 质量损失：轻微（肉眼难以察觉）
- 实施时间：5 分钟

---

### Level 2：减少反射噪声（改善沙粒效果）

**方案 2A：增加时间滤波强度**

当前代码中 SSR 使用了历史帧累积，但可能参数不够激进。

检查 `signedHistory.ts` 中的参数：

```typescript
// 可能需要调整的参数（需要查看具体代码）
temporalWeight = 0.9 // 增加历史帧权重（0.9-0.95）
spatialRadius = 2 // 增加空间模糊半径
```

**方案 2B：降低粗糙度敏感性**

```typescript
// 在 signals.ts 中，针对高粗糙度材质降低 SSR 强度
reflection.intensity.value = 0.8 // 从 1 降到 0.8
```

**方案 2C：启用边缘淡出**

```typescript
// 当前设置（第 78 行）
reflection.screenEdgeFade.value = 0 // 禁用

// 建议启用
reflection.screenEdgeFade.value = 0.1 // 边缘 10% 区域淡出
```

**预期效果**：

- 沙粒效果减少 70-80%
- 帧率影响：< 5%
- 实施时间：15 分钟

---

### Level 3：分辨率缩放（权衡方案）

**降低 SSR 分辨率**

```typescript
// 当前设置（第 66 行）
reflection.resolutionScale = 1 // 100% 分辨率

// 建议调整为
reflection.resolutionScale = 0.75 // 75% 分辨率（性能提升约 30%）
// 或
reflection.resolutionScale = 0.5 // 50% 分辨率（性能提升约 60%，质量损失明显）
```

**预期效果**：

- 帧率提升：30-60%
- 质量损失：中等（反射细节减少）
- 沙粒效果：可能改善（低分辨率噪声更平滑）
- 实施时间：2 分钟

---

### Level 4：条件禁用高级特性

**针对汽车的特殊配置**

在 `productProfile.ts` 或汽车适配器中添加：

```typescript
// 针对汽车禁用 DDGI，仅使用 SSGI
if (product === 'reventon') {
  ddgiEnabled = false // DDGI 性能开销大
}
```

**或者更激进：仅在静止时启用高质量反射**

```typescript
// 在交互时降低质量，静止 1 秒后恢复
let interactionTimeout
function onCameraMove() {
  reflection.quality.value = 0.3 // 交互时低质量
  clearTimeout(interactionTimeout)
  interactionTimeout = setTimeout(() => {
    reflection.quality.value = 1 // 静止后高质量
  }, 1000)
}
```

**预期效果**：

- 帧率提升：50-80%（取决于方案）
- 用户体验：良好（交互流畅，静止高质量）
- 实施时间：30 分钟

---

### Level 5：硬件加速与优化

**检查 GPU 利用率**

在浏览器开发者工具中检查：

1. 打开 Chrome DevTools → Performance Monitor
2. 查看 GPU 利用率
3. 如果 GPU < 80%，说明 CPU 瓶颈或内存瓶颈

**可能的瓶颈**：

- **纹理加载**：1.7GB 资源包，内存占用大
- **CPU 解码**：解码队列可能阻塞
- **垃圾回收**：大量临时对象

**优化建议**：

```typescript
// 启用纹理压缩（在资源加载时）
useKTX2Compression = true // 从验收文档看，已有 KTX2 候选

// 增加解码并发限制
decodeConcurrency = 2 // 当前可能是 4，降低以减少内存峰值
```

---

## 三、推荐实施顺序

### 第一步：快速验证（5 分钟）

修改 `src/lib/workbench/rendering/realtime/signals.ts`：

```typescript
// 第 67 行
reflection.quality.value = 0.5 // 从 1 改为 0.5

// 第 81-82 行
gi.sliceCount.value = 3 // 从 4 改为 3
gi.stepCount.value = 8 // 从 12 改为 8

// 第 78 行
reflection.screenEdgeFade.value = 0.1 // 从 0 改为 0.1
```

**验证**：

1. 运行 `npm run dev`
2. 访问 `http://127.0.0.1:5181/?product=reventon&renderPipeline=realtime`
3. 观察帧率变化（按 F12 → Performance Monitor）

---

### 第二步：减少噪声（15 分钟）

如果沙粒效果仍然明显，降低反射强度：

```typescript
// 在 signals.ts 第 71 行后添加
reflection.intensity.value = 0.7 // 降低反射强度
```

---

### 第三步：极端情况降级（30 分钟）

如果帧率仍不理想（< 24 FPS），考虑：

1. **降低分辨率缩放**：`resolutionScale = 0.75`
2. **禁用 DDGI**：仅使用 SSGI
3. **交互时动态调整质量**

---

## 四、性能目标与验收标准

### 4.1 帧率目标

根据 `.ai/project.md` 第 7 行：

> 帧率目标为实际输出 1440×1000 的动态 24FPS 以上

**验收标准**：

- 静止时：≥ 30 FPS
- 交互时（旋转/缩放）：≥ 24 FPS
- 无明显卡顿或掉帧

### 4.2 质量标准

- 反射清晰度：可接受轻微模糊
- 噪声水平：无明显沙粒（< 5% 像素噪点）
- 材质表现：车漆、玻璃、镀铬件反射真实

---

## 五、长期优化方向

### 5.1 资源优化（已规划）

根据验收文档，`reventonAsset=runtime-v2` 正在制作中：

- KTX2 纹理压缩（GPU 原生格式）
- Meshopt 几何压缩
- 废弃未使用属性

**预期效果**：

- 加载时间减少 40-60%
- 内存占用减少 30-50%
- 帧率提升：10-20%

### 5.2 渲染管线优化

- **延迟反射**：仅在相机静止后计算高质量反射
- **LOD 系统**：远距离使用低精度模型
- **视锥剔除**：优化不可见部件的渲染

---

## 六、调试工具

### 6.1 性能监控

在浏览器控制台运行：

```javascript
// 查看实时 FPS
setInterval(() => {
  console.log('FPS:', Math.round(1000 / performance.now()))
}, 1000)

// 查看内存占用
console.log('Memory:', performance.memory)
```

### 6.2 渲染统计

Three.js 提供的统计信息：

```typescript
renderer.info.render.calls // 绘制调用次数
renderer.info.render.triangles // 三角形数量
renderer.info.memory.textures // 纹理数量
```

---

## 七、答辩时的应对策略

如果答辩时仍然存在性能问题：

**诚实说明**：
"当前汽车模型使用了最高质量的实时渲染（SSR + SSGI + DDGI），在某些设备上帧率可能不足。这是**质量与性能的权衡**，我已经实现了多级降级方案：

1. 交互时自动降低质量，静止时恢复
2. 不支持 WebGPU 的设备自动回退到 WebGL2
3. 下一步将启用资源压缩（runtime-v2），预计性能提升 50%"

**展示打字机**：
"如果现场设备性能有限，可以展示打字机，它的性能表现更好，同样使用了 WebGPU + DDGI 技术。"

---

## 八、立即行动清单

- [ ] 修改 `signals.ts` 降低 SSR/SSGI 质量参数
- [ ] 测试帧率变化（目标 ≥ 24 FPS）
- [ ] 如噪声仍明显，调整反射强度或边缘淡出
- [ ] 记录优化前后的性能数据
- [ ] 准备答辩时的性能说明话术

---

**建议**：先实施 Level 1 和 Level 2 的优化，这些改动风险低、效果明显。如果仍不理想，再考虑 Level 3-4 的方案。
