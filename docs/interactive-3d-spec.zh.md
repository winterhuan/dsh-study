---
description: "确定性 3D 学科教具、双通道 WebGL 槽位预算、微探险与玩法皮肤、3D 成长生态箱与周报联动规格。"
---

# 3D 互动教具与成长生态箱规格

[English](interactive-3d-spec.md) | 中文

## 摘要

学习者可在对话中使用五类确定性 3D 教具动手折展正方体、按三视图搭积木、调平物理天平、探索体积与圆锥倒水，或在英语情境盒中听音寻宝、在语文山水情境盒中按诗句线索点亮意象；在本地练习中使用 5 分钟微探险载具装配以及可选的自然拼读音节轨与偏旁木块拼装工坊；并在右侧 3D 成长生态箱中摆放收藏、直达三科地标与查看亲子约定旗帜，真实生态箱定格同步融入每周回顾短片。所有判题、防泄底与收藏解锁均由 Host 确定性核验，WebGL 不可用或丢失时完整回退至可操作的 2D 视图。

## 目录

- [边界与教育护栏](#guardrails)
- [WebGL 槽位预算与共享底座](#webgl-budget)
- [3D 互动教具工具与判题](#lab3d)
- [微探险、学科玩法皮肤与 3D 生态箱联动](#diorama)
- [验收](#acceptance)
- [延伸阅读](#further-exploration)
- [开发备注](#dev-note)

<a id="guardrails"></a>
## 边界与教育护栏

所有 3D 教具、微探险载具与生态箱均采用程序化低多边形积木风格，无需下载外部模型或贴图资产，离线可用。模型只输出结构化 JSON 参数，不在客户端执行任意生成代码。

判题与解锁保持单一事实源：3D 挑战题提交只携带来源身份与规范化操作，由 Host 从会话结果及对应调用参数重建完整题面并确定性核验，写入 `practice_attempts` 并入学习档案与成长探险册；生态箱已解锁物件严格由奖励收据推导，客户端不能解锁或伪造印记。

不引入速度比拼、倒计时、排行榜、抽奖或断签扣分。本地练习中的自然拼读音节轨与偏旁木块拼装默认折叠，主动展开使用时如实记为 `usedHint: true`（`assisted`），不伪造独立盲写掌握。正式考试静默期间自动隐藏生态箱 3D 舞台、微探险与玩法皮肤并停止朗读；点读与科普语音严格服从现有音频优先级，不打断录音、示范原音和听写；所有动画遵守 `prefers-reduced-motion`。

<a id="webgl-budget"></a>
## WebGL 槽位预算与共享底座

全页活跃 WebGL 上下文受双通道槽位管理器严格限制，同时不超过两个：

- `companion` 通道（至多一个）：伴学 3D 角色与成长生态箱互斥共享；打开生态箱时伴学头像暂退为 2D 绘本，离开或隐藏生态箱后自动恢复。
- `aid` 通道（至多一个）：对话流中的全部 `study_3d_lab` 卡片与本地练习的微探险载具舞台共享唯一活跃槽位；`study_3d_lab` 卡片默认以休眠平面交互态呈现，点击「开启 3D 交互」再申请槽位，旧持有者被抢占时先捕获静帧 PNG 并释放渲染器。

共享 3D 底座通过懒加载分包引入 Three.js，不增大客户端主入口包体积。轻轨道控制器支持 360° 水平旋转、受限俯仰角与 6 像素点击/拖拽分离，并保留页面纵向滚动。3D 容器固定高度并与 2D 分支独立挂载；检测到无 WebGL 或发生 `webglcontextlost` 时，立即回退为同功能 2D 交互且保留当前作答。

<a id="lab3d"></a>
## 3D 互动教具工具与判题

OpenMAIC 工具集新增 `study_3d_lab`，支持 `demo`（引导演示）与 `challenge`（动手作答）两种模式，内置五类确定性引擎：

- **`cube-net`（立体展开与折叠）**：以 `baseCellId` 为固定底面，沿四连通树验证 5 或 6 面展开图无重叠；支持 `opposite-face`（找相对面）与 `complete-net`（5 面补第 6 面封口）。未提交且未开提示前默认锁定折叠滑块，打开提示可半折 45° 观察并标记 `usedHint: true`，答对后自动播放折合验证动画；2D 降级态提供等价平面网格按钮。
- **`voxel-views`（三视图与搭积木）**：支持 2×2×2 至 5×5×5 网格，包含 `build-from-views`（按前/左/上目标三视图搭积木，支持任意合法多解、块数限制与重力支撑校验）与 `draw-projection`（观察积木并在 2D 网格涂出指定方向轮廓，提交前锁定该方向正交视角）。Host 在 `build-from-views` 公开元数据中预计算 `targetViews` 并剥离参考 `voxels` 防止泄底；2D 降级态提供按层编辑网格。
- **`balance-scale`（3D 物理天平）**：支持 `balance-weights`（从多重集砝码池选择砝码放至目标托盘使两边平衡，支持 `exactCount`/`maxCount` 且 Host 预先检验存在合法解）与 `solve-unknown`（求简易方程未知数，Host 剥离参考 `unknown.value` 并在判题时按方程直接代入核验）。横梁随左右重量差真实倾斜，平衡时支点亮绿光；2D 降级态提供倾斜杠杆 SVG、砝码按钮与数值输入。
- **`volume-container`（体积铺块与圆锥倒水）**：包含 `fill-box`（1..5 维长方体、总块数 ≤ 60，支持逐块/逐排/逐层铺满演示以及 `box-total-volume`、`box-remaining-blocks` 挑战）与 `cone-cylinder`（等底等高圆锥向圆柱 1/3→2/3→3/3 三次倒满演示以及 `cone-pours-to-fill`、`cone-volume` 挑战）；2D 降级态提供分层网格与三等分刻度图。
- **`scene-diorama`（英语/语文 3D 微缩情境盒）**：内置 `room`、`park`、`shop`、`poem-landscape` 四种场景底盒与 20 种程序化小物件。`demo` 模式支持点击物件点读（遵守音频优先级）；`find-item` 挑战支持听线索寻宝，`light-imagery` 挑战支持按诗句/课文线索顺序点亮意象（支持撤销与重选）；Host 公开元数据严格剥离 `targetPropId` 与 `targetOrder`，判题时从会话 `tool/call` 重建完整规格；2D 降级态提供等价物件卡片网格。

挑战提交复用 `student.practice` 的 `source: { kind: 'lab3d', callId }`，Host 调用纯 TypeScript 内核 `src/lab3d-math.ts` 完成判题与幂等记录；答错时可一键携带当前题目、作答摘要与反馈通过 `source.kind = 'aid'` 转交主对话由老师继续讲解。

<a id="diorama"></a>
## 微探险、学科玩法皮肤与 3D 生态箱联动

本地确定性练习器 `PracticeRunner` 在 `adventure` 模式下提供两层轻量化体验（正式考试静默自动隐藏）：

- **5 分钟微探险载具舞台**：懒加载接入，跟随成长探险册主题呈现海洋潜水艇声呐板、森林过溪木板桥或星际火箭翼板装配舞台（走 `aid` 3D 槽位并带 2D SVG 兜底）；每提交一题（答错也鼓励尝试）即装配一块零件，整组完成后呈现防沉迷收尾条，引导休息或查看生态箱。
- **英语与语文轻量玩法皮肤**（零 Three.js 依赖，默认折叠、展开即如实记为 `usedHint: true`）：英语拼写支持 `PhonicsTrackBuilder`（自然拼读音节积木 + 温和干扰块滑入拼词与片段轻读）；语文字词支持 `ChineseRadicalWorkshop`（内置小学高频合体字偏旁木块拼装、字义线索与形近干扰偏旁）。

右侧工作台 `LearningRewards` 的探险册视图内嵌可旋转的 3D 成长生态箱，延续海洋、森林与星际三套主题、12 件收藏品与 4 位伴学角色：已解锁收藏品自动落位并支持点击朗读科普与 8 槽位整理摆放（`rewardSettingsSchema` 向后兼容可选 `diorama` 字段与 `revision` 乐观锁）；岛屿外缘提供三座可点击学科地标（天文台 · 数学、小书屋 · 语文、小电台 · 英语）及亲子约定纪念旗帜；存在「隔天记得」收据时点亮星光。

生态箱渲染与保存摆放后会捕获有界 PNG 快照保存在本机 `localStorage`（`diorama-snapshot.ts`）；生成每周回顾小电影（`weekly-review-explainer.ts`）时，若学习者已启用生态箱，自动在概览与进步之间插入一幕零虚构的「本周成长生态箱」定格场景，仅展示真实印记数、已解锁收藏名、亲子约定进度与本地快照（无快照时回退主题摘要卡片），完整兼容动画预览与本地 MP4 导出。

<a id="acceptance"></a>
## 验收

- 运行 `pnpm run typecheck`、`pnpm run build`、`pnpm test`（覆盖五类 3D 引擎校验与防泄底、Host 确定性判题、生态箱摆放权限与乐观锁、三科地标与亲子约定旗帜、微探险与学科玩法皮肤诚实标记、周报生态箱定格场景、双通道槽位管理、客户端包体预算与全套客户端交互测试），并在父仓库运行 `pnpm run doc-sync` 与 `pnpm run hygiene`。
- 在独立真实 DSH profile 与 Ego 浏览器中验证桌面与窄栏下的五类 3D 教具交互、微探险与玩法皮肤、生态箱旋转摆放持久化、地标/旗帜跳转、生态箱快照写入与周报联动、多卡片槽位抢占静帧、WebGL 丢失回退及考试静默护栏。

<a id="further-exploration"></a>
## 延伸阅读

- [学习奖励规格](learning-rewards-spec.zh.md)——成长探险册计奖规则、真实作答证据与亲子约定。
- [伴学数字人引导学习规格](learning-companion-spec.zh.md)——伴学角色体系、音频优先级与考试静默规则。
- [极速响应学习链路规格](responsive-learning-spec.zh.md)——本地确定性练习器与 `practice_attempts` 证据直写。

<a id="dev-note"></a>
## 开发备注

内核与工具实现位于 `src/lab3d-math.ts`、`src/lab3d-meta.ts`、`src/lab3d.ts`；共享 3D 渲染底座与模型位于 `src/student/client/scene3d/`；客户端界面位于 `src/client/Lab3dCard.tsx`、`src/student/client/lab3d/`、`src/student/client/micro-adventure.tsx`、`src/student/client/practice-play-skins.tsx`、`src/student/client/reward-diorama.tsx`、`src/student/client/diorama-snapshot.ts` 与 `src/student/client/weekly-review-explainer.ts`。实际真机浏览器证据在验收时补充记录。
