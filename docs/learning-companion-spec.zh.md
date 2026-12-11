---
description: "伴学数字人舞台、角色切换、情境学习引导及分级语音口型同步规格。"
---

# 伴学数字人引导学习规格

[English](learning-companion-spec.md) | 中文

## 摘要

本规格定义右侧学习工作台顶部的伴学数字人（Study Companion）。数字人采用可插拔渲染接口，内置卡通小老师与成长探险册动物／星际伙伴（海獭、小狐狸、宇航员）共四套分层动态 SVG 形象，根据当前会话、听读、练习与探险册状态切换情绪并给出单步行动引导；语音播报支持本机离线语音、外部 OpenAI 兼容语音接口（配实时音轨口型同步）及浏览器语音自动兜底。

## 目录

- [舞台与角色体系](#personas)
- [情境引导与状态机](#guidance)
- [分级语音与口型同步](#tts-lipsync)
- [设置与隐私边界](#settings-privacy)
- [验收](#acceptance)
- [延伸阅读](#further-exploration)
- [开发备注](#dev-note)

<a id="personas"></a>
## 舞台与角色体系

伴学数字人默认以悬浮方式停靠在屏幕右下角（`shell.overlay`），无论当前浏览对话、知识库还是收起右侧边栏均可随时陪伴；支持通过顶栏位置按钮一键在「右下角 → 左下角 → 工作台（右侧工作台内嵌）」之间切换，悬浮模式下支持按住顶栏拖动到屏幕安全范围内的任意位置，也可一键收起为紧凑头像胶囊。同一时刻全屏仅渲染一个数字人实例，进入正式考试作答时悬浮数字人自动静默隐藏，不干扰作答。所有偏好（当前角色、3D／2D 模式、停靠位置、拖动偏移、收起状态、语速、自动朗读开关）保存在本机浏览器存储中。

默认提供四套可自由切换的伴学角色：卡通小老师、海洋小海獭、森林小狐狸与星际宇航员。舞台默认以自包含的 Three.js 3D 立体小人形式展示（支持柔和光照、鼠标视线轻度跟随、眨眼、实时音轨口型张合与六种情绪动作及 3D 道具），并可一键在 3D 与 2D 绘本形象之间切换；在不支持 WebGL 或上下文丢失时自动平滑回退为分层动态 SVG。首次使用未手工选择角色时，自动联动成长探险册当前主题，否则默认展示卡通小老师。形象渲染通过独立 `AvatarRenderer` 接口与上层状态机和播报器解耦，后续也可扩展 Rive、Live2D 或 VRM 模型。

<a id="guidance"></a>
## 情境引导与状态机

数字人依据现有真实学习信号切换六种状态，不调用额外模型，也不生成无依据的掌握度或打卡提示：

1. 助手正在思考或生成教具时切入「思考」态；
2. 学生在听读卡片中录音时切入「倾听」态；
3. 正在播报引导语或老师回复时切入「口播」态并驱动口型开合；
4. 提交真实作答或领取成长探险册印记时触发短暂「鼓励」或「庆祝」态；
5. 待机态按优先级展示一条真实引导语与最多一个快捷直达按钮：待领取成长小目标、冷启动导入课本、续接上次听读、推荐针对练习、已就绪互动课程或去知识库选学。

对话轮次完成后，工作台同步该轮助手的纯文字回复。开启「自动朗读回复」后，数字人自动朗读每轮最新回复的清洗后口播正文；默认关闭自动朗读，避免打扰，可随时点击「朗读引导 / 停止朗读」手动触发。

<a id="tts-lipsync"></a>
## 分级语音与口型同步

语音合成沿用 Study 的本地优先与显式外部授权原则，提供四种模式：

- `auto`（默认）：优先尝试 Host 本机离线合成，不可用时无缝回退浏览器 `speechSynthesis`；
- `browser`：仅使用浏览器内置语音；
- `local`：仅使用 Host 本机离线合成（macOS 使用系统 `say` + `afconvert` / `ffmpeg` 输出 WAV 字节并立即清理临时文件）；
- `external`：显式配置 HTTPS 或本机回环地址的外部语音接口，自动适配标准 OpenAI `/audio/speech` 二进制音频流与小米 MiMo `mimo-v2.5-tts`（`/chat/completions` `assistant` 消息与 `audio.data` base64 WAV），使用 DSH 凭据（默认 `STUDY_TTS_API_KEY`）或设置页隐藏密钥。

Host 侧对口播文本剥离代码块、HTML 与 Markdown 标记，限长 600 字符，并维护有界 LRU 内存缓存（最多 48 条），重听直接复用缓存。客户端收到 Host 音频字节时，通过浏览器 `AudioContext` 与 `AnalyserNode` 实时采样音频 RMS 振幅驱动平滑口型开合；使用浏览器语音兜底时通过词边界与节拍驱动口型。所有动画均尊重 `prefers-reduced-motion`。

<a id="settings-privacy"></a>
## 设置与隐私边界

「插件 → 内置插件配置 → Study → 伴学数字人语音（TTS）」提供模式切换、默认音色，以及外部模式下的接口地址、模型与写只读 API Key。所有可编辑语音配置项均声明为热生效字段（`volatile`），保存后立即生效无需重启服务。密钥不回显到界面或对话。非 `external` 模式下文本绝不上传外部语音服务。Host Remote `student.synthesizeSpeech` 校验主会话权限并支持请求取消。

<a id="acceptance"></a>
## 验收

验收覆盖：四套角色切换与偏好持久化；收起／展开与语音停止清理；思考、倾听、口播、鼓励与庆祝状态流转及快捷按钮直达；Host TTS 缓存、外部 HTTPS 校验、非 macOS `auto` 降级与浏览器 `speechSynthesis` 兜底；Study 设置页中伴学语音配置的编辑与保存。运行 `typecheck`、`build`、`vitest`、仓库 `hygiene` 与 `doc-sync`，并在真实 DSH 独立 profile 中验证视觉呈现与交互。

<a id="further-exploration"></a>
## 延伸阅读

- [学习流引导、模式分层与轻量化听读规格](learning-flow-spec.zh.md)——冷启动起步引导、模式分层与轻量化听读。
- [学习工作台与个人档案规格](learning-profile-spec.zh.md)——右侧工作台布局与真实证据规则。
- [学习奖励规格](learning-rewards-spec.zh.md)——成长探险册主题角色与印记领取。
- [听读与英语学习规格](english-learning-spec.zh.md)——本地语音配置与逐句听读。

<a id="dev-note"></a>
## 开发备注

Host 侧实现位于 `src/student/tts/`，Client 侧实现位于 `src/student/client/companion/` 与 `src/student/client/tts-settings.tsx`；交付状态以对应源码、单测和真机验证为准。
