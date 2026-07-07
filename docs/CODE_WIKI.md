# OmniLink Code Wiki

> 去中心化 IoT 互联与 AI 管家 · HTX Genesis 创世纪黑客松参赛项目

---

## 目录

1. [项目概述](#1-项目概述)
2. [系统架构](#2-系统架构)
3. [目录结构](#3-目录结构)
4. [核心模块详解](#4-核心模块详解)
   - [4.1 链上信任层 (contracts)](#41-链上信任层-contracts)
   - [4.2 P2P 传输层 (device)](#42-p2p-传输层-device)
   - [4.3 AI 管家层 (ai)](#43-ai-管家层-ai)
   - [4.4 用户前端 (web)](#44-用户前端-web)
5. [关键类与函数说明](#5-关键类与函数说明)
6. [数据流与时序](#6-数据流与时序)
7. [依赖关系](#7-依赖关系)
8. [环境配置](#8-环境配置)
9. [运行与测试](#9-运行与测试)
10. [API 接口契约](#10-api-接口契约)
11. [设计决策与技术权衡](#11-设计决策与技术权衡)

---

## 1. 项目概述

### 1.1 一句话定位

将设备的**身份、所有权与授权**搬到区块链上，让任何支持协议的客户端凭链上授权 **P2P 直连**设备——不再经过厂商中心化云平台。

### 1.2 解决的痛点

| 痛点 | 表现 | 根因 |
|------|------|------|
| 厂商锁定 | 5 个品牌 = 5 个 App，互不互通 | 接入协议封闭 |
| 中心化依赖 | 厂商云停服 → 设备变砖 | 设备控制权不属于用户 |
| 链路冗长 | 数据绕多个云平台，延迟高 | 没有直连通道 |
| AI 被困在生态孤岛 | 小爱只能控小米、Siri 只能控 HomeKit | AI 没有统一设备控制通道 |

### 1.3 核心创新

- **链上统一身份 + P2P 直连** — 设备 DID 上链，WebRTC DataChannel 点对点传输
- **AI Agent 直接管理链上资产** — Function Calling → 链上校验 → 链上签发授权
- **带时间限制的细粒度授权** — 链上 `expiry` 自动失效，无需手动撤销
- **本地规则引擎降级** — 无 OpenAI API Key 时自动切换为关键词匹配引擎

### 1.4 技术栈总览

| 层 | 技术 |
|---|---|
| 区块链 | TRON (Nile Testnet)、Solidity ^0.8.20、TronWeb v6 |
| P2P | WebRTC (simple-peer + @roamhq/wrtc)、WebSocket Signaling |
| AI | OpenAI GPT-4 Function Calling、本地规则引擎降级 |
| 前端 | React 18、Vite、TronLink Wallet Adapter、Lucide Icons |
| 后端 | Node.js 18+ (ESM)、原生 HTTP Server |
| 架构 | npm workspaces monorepo |

---

## 2. 系统架构

```
┌─────────────────────────────────────────────────────────────────────┐
│                    💻 用户端 (packages/web)                           │
│       TronLink 钱包连接 · 设备发现 · AI 对话 · P2P 实时控制             │
└────────────────────────────────┬────────────────────────────────────┘
                                 │ HTTP + WebSocket
┌────────────────────────────────▼────────────────────────────────────┐
│                    🧠 AI 管家层 (packages/ai)                         │
│                                                                      │
│   用户："给保洁阿姨开明天下午2-4点的门锁权限"                             │
│                          ↓                                           │
│   LLM Function Calling → 解析意图 → 多设备路由                         │
│                          ↓                                           │
│   链上授权校验 (checkAccess) → P2P 指令下发 (WebRTC DataChannel)        │
└────────────────────────────────┬────────────────────────────────────┘
                                 │ WebRTC DataChannel (P2P 直连)
┌────────────────────────────────▼────────────────────────────────────┐
│                  📡 P2P 传输层 (packages/device)                      │
│                                                                      │
│   WebSocket Signaling（仅建连时使用）→ ICE/SDP 交换 → WebRTC 点对点      │
└────────────────────────────────┬────────────────────────────────────┘
                                 │ TronWeb RPC
┌────────────────────────────────▼────────────────────────────────────┐
│                ⛓️ 链上信任层 (packages/contracts)                      │
│   DeviceRegistry 合约 — DID 注册 / 所有权绑定 / 带时间限制的授权/撤销     │
└─────────────────────────────────────────────────────────────────────┘
```

### 合约地址

- **DeviceRegistry**: `TBZFyNyCBrKq5R6TXhF9rQCLgd2APQcvNx`
- **区块浏览器**: [https://nile.tronscan.org](https://nile.tronscan.org/#/contract/TBZFyNyCBrKq5R6TXhF9rQCLgd2APQcvNx)

---

## 3. 目录结构

```
omnilink/
├── package.json                     # Workspace 根配置，定义跨包脚本
├── .env.example                     # 环境变量模板
├── .gitignore                       # Git 忽略规则
├── .project-skills.md               # 项目 Skill 配置
├── README.md                        # 项目主文档
├── OmniLink_立项方案.md              # 完整立项设计文档
├── OmniLink_一周冲刺计划.md          # 7 天开发节奏规划
├── OmniLink_任务分配.md              # 团队分工表
│
├── docs/
│   ├── api-contracts.md             # 前后端 API 接口契约
│   ├── backend-api-implementation.md # 后端 API 实现说明
│   ├── demo-script.md               # 3-5 分钟演示视频脚本
│   ├── status.md                    # 项目进度追踪
│   └── CODE_WIKI.md                 # ← 本文档
│
├── tests/
│   └── integration-demo.mjs         # 端到端集成测试
│
├── packages/
│   ├── contracts/                   # ⛓️ 链上信任层
│   │   ├── contracts/
│   │   │   └── DeviceRegistry.sol   # 核心 Solidity 合约
│   │   ├── scripts/
│   │   │   ├── compile.js           # 合约编译脚本
│   │   │   ├── deploy.js            # 部署到 TRON Nile
│   │   │   ├── deploy-local.js      # 本地部署
│   │   │   └── gen-wallet.js        # 生成测试钱包
│   │   ├── build/                   # 编译产物 (ABI + Bytecode)
│   │   ├── deployments/
│   │   │   ├── local.json           # 本地部署记录
│   │   │   └── nile.json            # Nile 测试网部署记录
│   │   ├── test/
│   │   │   └── DeviceRegistry.test.js # 合约单元测试
│   │   ├── package.json
│   │   └── README.md
│   │
│   ├── device/                      # 📡 P2P 传输层
│   │   ├── src/
│   │   │   ├── signaling-server.js  # WebSocket 信令服务器
│   │   │   ├── peer-channel.js      # WebRTC P2P 通道封装
│   │   │   ├── lock.js              # 虚拟智能门锁
│   │   │   ├── virtual-device.js    # 通用虚拟设备基类
│   │   │   ├── p2p-smoke.js         # P2P 冒烟测试脚本
│   │   │   ├── client-example.js    # 设备端客户端示例
│   │   │   └── ws-executor.js       # WebSocket 执行器
│   │   ├── test/
│   │   │   └── p2p.test.js          # P2P 模块测试
│   │   ├── .env.example
│   │   ├── package.json
│   │   └── README.md
│   │
│   ├── ai/                          # 🧠 AI 管家层
│   │   ├── src/
│   │   │   ├── index.js             # 模块入口，导出 Butler / Router
│   │   │   ├── server.js            # HTTP API 服务（6 个端点）
│   │   │   ├── cli.js               # CLI 交互模式
│   │   │   ├── router.js            # DeviceRouter 适配器
│   │   │   ├── tools.js             # Function Calling 工具定义
│   │   │   ├── chain-runtime.js     # 链上运行时（读写 TRON 合约）
│   │   │   ├── mock-runtime.js      # Mock 运行时（开发/降级用）
│   │   │   ├── local-planner.js     # 本地规则引擎（无 LLM 降级）
│   │   │   ├── p2p-persistent.js    # 持久 P2P 连接池
│   │   │   ├── p2p-executor.js      # 一次性 P2P 执行器
│   │   │   ├── ws-executor.js       # WebSocket 模式执行器
│   │   │   ├── api-contract.js      # API 响应格式化
│   │   │   └── env.js               # 环境变量加载
│   │   ├── test/
│   │   │   ├── router.test.js       # Router 单元测试
│   │   │   └── integration-semantics.test.js # 集成语义测试
│   │   ├── package.json
│   │   └── README.md
│   │
│   └── web/                         # 💻 用户前端
│       ├── src/
│       │   ├── main.jsx             # React 应用入口
│       │   ├── App.jsx              # 主组件（页面布局）
│       │   ├── styles.css           # 全局样式
│       │   ├── components/
│       │   │   ├── AgentPanel.jsx   # AI 对话面板
│       │   │   ├── ControlPanel.jsx # 设备控制面板
│       │   │   ├── DeviceList.jsx   # 设备列表
│       │   │   ├── WalletPanel.jsx  # 钱包连接面板
│       │   │   ├── DemoConsole.jsx  # 演示控制台
│       │   │   └── LanguageToggle.jsx # 语言切换
│       │   ├── lib/
│       │   │   ├── aiClient.js      # AI API 客户端
│       │   │   ├── config.js        # 运行时配置
│       │   │   ├── health.js        # 健康检查
│       │   │   ├── http.js          # HTTP 请求封装
│       │   │   ├── i18n.js          # 国际化 (i18n)
│       │   │   ├── peer.js          # 前端 P2P 连接
│       │   │   ├── registry.js      # 设备注册前端接口
│       │   │   └── wallet.js        # TronLink 钱包适配
│       │   └── data/
│       │       └── mockDevices.js   # Mock 设备数据
│       ├── public/
│       │   └── demo.html            # 无构建依赖的 SPA 演示
│       ├── index.html               # Vite HTML 入口
│       ├── vite.config.js           # Vite 构建配置
│       ├── .env.example
│       ├── package.json
│       └── README.md
```

---

## 4. 核心模块详解

### 4.1 链上信任层 (contracts)

**包名**: `@omnilink/contracts`

**职责**: 管理设备 DID 注册、所有权绑定、访问授权的链上签发与撤销。数据传输走 P2P(WebRTC)，本合约只承载"信任"。

#### 核心合约: `DeviceRegistry.sol`

| 方法 | 可见性 | 说明 |
|------|--------|------|
| `registerDevice(deviceId, pubkey, connInfo)` | external | 设备自注册身份(DID)，任何人可注册 |
| `bindOwner(deviceId)` | external | 用户"一键认领"设备所有权 |
| `grantAccess(deviceId, user, expiry)` | external | 所有者授予某用户访问权，expiry 为 Unix 时间戳 |
| `revokeAccess(deviceId, user)` | external | 所有者撤销某用户访问权 |
| `updateConnInfo(deviceId, connInfo)` | external | 更新设备连接信息 |
| `checkAccess(deviceId, user) → bool` | external view | 校验某用户当前是否有权访问（含时间限制自动失效） |
| `getDevice(deviceId)` | external view | 查询设备信息 |
| `deviceCount()` | external view | 已注册设备总数 |
| `deviceKeyAt(index)` | external view | 按索引获取设备 key |

#### 数据结构

```solidity
struct Device {
    string deviceId;     // 设备 DID
    string pubkey;       // 设备公钥 (hex)
    address owner;       // 所有者地址；address(0) 表示未认领
    string connInfo;     // 连接信息（signaling 房间号）
    bool registered;     // 是否已注册
}
```

#### 事件

- `DeviceRegistered(deviceKey, deviceId, registrant)` — 设备注册
- `OwnerBound(deviceKey, owner)` — 所有权绑定
- `AccessGranted(deviceKey, user, expiry)` — 授权签发
- `AccessRevoked(deviceKey, user)` — 授权撤销
- `ConnInfoUpdated(deviceKey, connInfo)` — 连接信息更新

#### 编译与部署脚本

| 脚本 | 职责 |
|------|------|
| `scripts/compile.js` | 使用 solc 编译 Solidity 合约，输出 ABI + Bytecode 到 `build/` |
| `scripts/deploy.js` | 部署到 TRON Nile 测试网，记录地址到 `deployments/nile.json` |
| `scripts/deploy-local.js` | 本地 Ganache 部署 |
| `scripts/gen-wallet.js` | 生成测试用钱包地址 |

---

### 4.2 P2P 传输层 (device)

**包名**: `@omnilink/device`

**职责**: WebRTC P2P 通道的建立、维护与数据传输。signaling 服务器仅用于初始握手，不参与数据传输。

#### 关键文件

**[signaling-server.js](file:///c:/Users/26068/Documents/黑客松/packages/device/src/signaling-server.js)** — WebSocket 信令服务器

- 基于 `ws` 库的轻量 WebSocket 服务器
- 房间机制：`joinRoom(ws, room)` / `leaveRoom(ws)`
- 消息类型：`join`（加入房间）、`signal`（SDP/ICE 交换）、`command`/`result`（指令转发）
- 稳定性特性：
  - 30 秒心跳检测 (ping/pong)
  - 房间容量限制（默认 10 peers/房间）
  - 全函数式消息处理 — 任何坏输入被丢弃，不抛错、不断连
  - 全局异常捕获，防止 uncaught exception 导致崩溃

**[peer-channel.js](file:///c:/Users/26068/Documents/黑客松/packages/device/src/peer-channel.js)** — WebRTC P2P 通道封装

- 基于 `simple-peer` + `@roamhq/wrtc` 的 WebRTC 封装
- 核心函数 `createPeerChannel(opts)` 返回 `{ send, destroy, peer }`
- 特性：
  - 指数退避重连（base×2^(N-1)，上限 30s）
  - 打洞超时（默认 15s），超时后提示 Same-LAN 回退
  - ICE 连接状态监控
  - 完整的 `destroy()` 清理所有 timer 和连接
  - 状态机：`null → connecting → connected → reconnecting → (connected|failed|disconnected)`

**[lock.js](file:///c:/Users/26068/Documents/黑客松/packages/device/src/lock.js)** — 虚拟智能门锁

- 演示主设备，模拟真实门锁的行为
- 生命周期：启动 → 链上注册 DID → 维持 P2P 监听 → 接收指令 → 改变状态 → 回传结果
- 核心纯函数：
  - `applyCommand(state, command)` — 应用指令，返回新状态
  - `handleCommand(state, msg)` — 处理完整消息（含 requestId 往返）
- 支持优雅降级：链上注册超时/失败后继续以本地模式运行
- 指数退避重监听机制

---

### 4.3 AI 管家层 (ai)

**包名**: `@omnilink/ai`

**职责**: 自然语言理解 → 设备控制意图解析 → 链上授权校验 → 指令下发（P2P 或 Mock）。

#### 模块入口 [index.js](file:///c:/Users/26068/Documents/黑客松/packages/ai/src/index.js)

- **`createButler(opts)`** — 创建 AI 管家实例
  - `mode`: `"auto"`（自动检测 API Key）/ `"openai"`（强制使用）/ `"local"`（纯本地规则引擎）
  - `chat(userText, context)` — 简短对话，返回回复文本
  - `chatDetailed(userText, context)` — 完整对话，返回 `{ ok, reply, toolCalls, toolResults, source, model }`

- **OpenAI 模式**:
  - 使用 GPT-4 Function Calling，将用户输入转为 tool call
  - 支持多轮 tool call 循环（LLM → tool → LLM → ...）
  - 本地 Guardrail 兜底：如果 LLM 遗漏控制类调用，本地规则引擎补充执行

- **本地规则引擎模式** (`local-planner.js`):
  - 关键词匹配：锁门/开门/状态/灯光/温度/授权等
  - 中英文双语支持
  - 智能推断：访客地址、授权时长、设备类型匹配

#### [router.js](file:///c:/Users/26068/Documents/黑客松/packages/ai/src/router.js) — DeviceRouter 适配器

```javascript
class DeviceRouter {
  constructor({ executor, listDevices, checkAccess, grantAccess })
  async handleToolCall(name, args, context)
}
```

- 路由三种 tool call：
  - `list_devices` → `listDevices(context)`
  - `control_device` → `checkAccess(deviceId, userAddress)` → `executor(deviceId, command)`
  - `grant_access` → `grantAccess(args, context)`
- 适配器模式：同一 Router 可对接 Mock 运行时或链上运行时

#### [tools.js](file:///c:/Users/26068/Documents/黑客松/packages/ai/src/tools.js) — Function Calling 工具定义

| Tool | 参数 | 说明 |
|------|------|------|
| `control_device` | deviceId, action, value | 发送设备指令 |
| `list_devices` | — | 列出可用设备 |
| `grant_access` | deviceId, userAddress, expiry, durationHours | 授予限时访问权 |

#### [chain-runtime.js](file:///c:/Users/26068/Documents/黑客松/packages/ai/src/chain-runtime.js) — 链上运行时

- 通过 TronWeb 与 TRON Nile 上的 DeviceRegistry 合约交互
- 提供与 `mock-runtime.js` 相同接口：`listDevices`, `checkAccess`, `grantAccess`
- 懒加载 TronWeb，异步初始化

#### [mock-runtime.js](file:///c:/Users/26068/Documents/黑客松/packages/ai/src/mock-runtime.js) — Mock 运行时

- 开发/降级用的内存模拟运行时
- 默认设备：门锁 + 灯 + 音箱
- 授权存储在 `Map` 中，支持过期检查

#### [p2p-persistent.js](file:///c:/Users/26068/Documents/黑客松/packages/ai/src/p2p-persistent.js) — 持久 P2P 连接池

- 为每个设备维护持久 DataChannel 连接
- 连接池特性：
  - 空闲超时自动关闭（默认 5 分钟）
  - 定时清理死连接（每 1 分钟）
  - 连接池大小限制（默认 50）
  - 指数退避重连
- 命令通过 DataChannel 直传，<50ms 送达

#### [server.js](file:///c:/Users/26068/Documents/黑客松/packages/ai/src/server.js) — HTTP API 服务

- 原生 Node.js HTTP Server（无框架依赖）
- CORS 全开支持
- 端点：
  - `GET /health` — 健康检查
  - `GET /devices` — 设备列表
  - `POST /access/check` — 检查访问权限
  - `POST /access/grant` — 授予访问权限
  - `POST /commands` — 发送设备指令
  - `POST /chat` — AI 对话（核心端点）

---

### 4.4 用户前端 (web)

**包名**: `@omnilink/web`

**职责**: 提供用户交互界面 — 钱包连接、设备管理、AI 对话、P2P 实时控制。

#### 技术栈

- React 18 + Vite
- TronLink Wallet 集成
- 国际化 (i18n) 支持
- Lucide Icons 图标库

#### 主组件 [App.jsx](file:///c:/Users/26068/Documents/黑客松/packages/web/src/App.jsx)

页面布局：
```
Topbar (品牌 + 状态 + 语言切换)
├── Hero (引导文案)
├── DemoConsole (钱包 + 演示控制台)
├── Workspace Grid
│   ├── WalletPanel (钱包连接)
│   ├── DeviceList (设备列表)
│   ├── ControlPanel (设备控制)
│   └── AgentPanel (AI 对话)
└── Event Log (集成日志)
```

#### 组件一览

| 组件 | 职责 |
|------|------|
| `WalletPanel` | TronLink 钱包连接、地址显示 |
| `DeviceList` | 设备列表展示、选择 |
| `ControlPanel` | 设备状态查看、手动控制 |
| `AgentPanel` | AI 自然语言对话界面 |
| `DemoConsole` | 演示控制台，整合钱包/设备/事件 |
| `LanguageToggle` | 中英文切换 |

#### lib 工具库

| 模块 | 职责 |
|------|------|
| `aiClient.js` | 调用 AI API (`/chat` 端点) |
| `config.js` | 运行时配置检测 (API/Mock 模式) |
| `health.js` | AI API 健康检查 |
| `http.js` | 通用 HTTP 请求封装 |
| `i18n.js` | 国际化翻译函数 |
| `peer.js` | 前端 P2P 连接封装 |
| `registry.js` | 设备注册前端接口 |
| `wallet.js` | TronLink 钱包适配器 |

---

## 5. 关键类与函数说明

### 5.1 合约层 (Solidity)

| 类/方法 | 所在文件 | 说明 |
|---------|----------|------|
| `DeviceRegistry` | [DeviceRegistry.sol](file:///c:/Users/26068/Documents/黑客松/packages/contracts/contracts/DeviceRegistry.sol) | 核心合约，管理设备 DID、所有权、授权 |
| `_key(deviceId)` | 同上 | `keccak256(abi.encodePacked(deviceId))` — 设备 key 派生 |
| `onlyOwner` modifier | 同上 | 权限校验，仅设备所有者可操作 |

### 5.2 P2P 传输层

| 函数 | 所在文件 | 签名 | 说明 |
|------|----------|------|------|
| `createPeerChannel` | [peer-channel.js](file:///c:/Users/26068/Documents/黑客松/packages/device/src/peer-channel.js) | `(opts) → { send, destroy, peer }` | 创建 WebRTC P2P 通道 |
| `startSignalingServer` | [signaling-server.js](file:///c:/Users/26068/Documents/黑客松/packages/device/src/signaling-server.js) | `(port) → WebSocketServer` | 启动信令服务器 |
| `joinRoom` | 同上 | `(ws, room) → boolean` | 将连接加入房间 |
| `leaveRoom` | 同上 | `(ws) → void` | 将连接移出房间 |
| `handleMessage` | 同上 | `(ws, raw) → void` | 全函数式消息处理 |
| `createInitialState` | [lock.js](file:///c:/Users/26068/Documents/黑客松/packages/device/src/lock.js) | `(deviceId?) → State` | 创建门锁初始状态 |
| `applyCommand` | 同上 | `(state, command) → { state, result }` | 纯函数：应用指令 |
| `handleCommand` | 同上 | `(state, msg) → { state, result }` | 纯函数：处理完整消息 |

### 5.3 AI 管家层

| 函数/类 | 所在文件 | 签名 | 说明 |
|---------|----------|------|------|
| `createButler` | [index.js](file:///c:/Users/26068/Documents/黑客松/packages/ai/src/index.js) | `({ router, apiKey, mode }) → Butler` | 创建 AI 管家 |
| `chat` | 同上 | `(userText, context) → string` | 简短对话 |
| `chatDetailed` | 同上 | `(userText, context) → ChatResult` | 完整对话（含 toolCalls/toolResults） |
| `DeviceRouter` | [router.js](file:///c:/Users/26068/Documents/黑客松/packages/ai/src/router.js) | `class` | Tool call 路由器 |
| `handleToolCall` | 同上 | `(name, args, context) → ToolResult` | 处理单个 tool call |
| `planLocalToolCalls` | [local-planner.js](file:///c:/Users/26068/Documents/黑客松/packages/ai/src/local-planner.js) | `(message, context) → Call[]` | 本地规则引擎意图解析 |
| `createMockRuntime` | [mock-runtime.js](file:///c:/Users/26068/Documents/黑客松/packages/ai/src/mock-runtime.js) | `(opts) → Runtime` | 创建 Mock 运行时 |
| `createChainRuntime` | [chain-runtime.js](file:///c:/Users/26068/Documents/黑客松/packages/ai/src/chain-runtime.js) | `() → Promise<Runtime>` | 创建链上运行时 |
| `createPersistentP2PExecutor` | [p2p-persistent.js](file:///c:/Users/26068/Documents/黑客松/packages/ai/src/p2p-persistent.js) | `(opts) → execute` | 创建持久 P2P 执行器 |
| `execute(deviceId, command)` | 同上 | `→ Promise<Result>` | 通过 P2P 发送指令 |

### 5.4 前端

| 组件/函数 | 所在文件 | 说明 |
|-----------|----------|------|
| `App` | [App.jsx](file:///c:/Users/26068/Documents/黑客松/packages/web/src/App.jsx) | 主组件，页面布局与状态管理 |
| `fetchDevices` | [registry.js](file:///c:/Users/26068/Documents/黑客松/packages/web/src/lib/registry.js) | 获取设备列表 |
| `getRuntimeMode` | [config.js](file:///c:/Users/26068/Documents/黑客松/packages/web/src/lib/config.js) | 检测运行时模式 (API/Mock) |
| `createTranslator` | [i18n.js](file:///c:/Users/26068/Documents/黑客松/packages/web/src/lib/i18n.js) | 创建翻译函数 |

---

## 6. 数据流与时序

### 完整闭环流程

```
1. 设备启动 → 自动在 TRON 链上注册 DID（registerDevice）
2. 用户连接钱包 → 一键认领 → 所有权绑定上链（bindOwner）
3. 用户对 AI 说 "给访客开明天下午的门锁权限"
   → AI 解析意图 → 调用合约 grantAccess（链上签发带 expiry 的授权）
4. 访客 App 凭链上授权 P2P 直连门锁
   → checkAccess 通过 → WebRTC DataChannel 直达 → 门锁解锁
5. 到期后链上授权自动失效 → 再次连接被拒
   → 全程无厂商服务器参与数据传输
```

### AI 对话数据流

```
用户输入 → POST /chat
    ↓
createButler.chatDetailed()
    ↓
┌── OpenAI 模式 ──────────────────┐
│  LLM Function Calling            │
│    ↓                             │
│  tool_call → DeviceRouter        │
│    ↓                             │
│  checkAccess (chain/mock)        │
│    ↓                             │
│  executor (P2P/mock)             │
│    ↓                             │
│  多轮循环 → 最终回复              │
└──────────────────────────────────┘
    ↓ (fallback)
┌── 本地规则引擎 ───────────────────┐
│  planLocalToolCalls (关键词匹配)   │
│    ↓                             │
│  DeviceRouter.handleToolCall     │
│    ↓                             │
│  summarizeLocalReply             │
└──────────────────────────────────┘
```

---

## 7. 依赖关系

### 包间依赖

```
┌──────────┐
│   web    │ ──HTTP──→ ┌──────────┐
└──────────┘           │    ai    │ ──WebRTC──→ ┌──────────┐
                       └──────────┘             │  device  │
                            │                   └──────────┘
                            │ TronWeb RPC            │
                            ↓                        ↓
                       ┌──────────┐          ┌──────────────┐
                       │contracts │          │ signaling-svr│
                       └──────────┘          └──────────────┘
```

### npm workspace 依赖

| 包 | 名称 | 核心依赖 |
|---|------|---------|
| `@omnilink/contracts` | 链上信任层 | solc, TronWeb |
| `@omnilink/device` | P2P 传输层 | ws, simple-peer, @roamhq/wrtc, dotenv, TronWeb |
| `@omnilink/ai` | AI 管家层 | ws, simple-peer, @roamhq/wrtc (通过 peer-channel) |
| `@omnilink/web` | 用户前端 | react, react-dom, vite, lucide-react |

### 共享依赖

- `tronweb` — contracts + device + ai 均使用
- `simple-peer` + `@roamhq/wrtc` — device + ai (通过 peer-channel 共享)

---

## 8. 环境配置

### 根目录 `.env` 变量

| 变量 | 必填 | 说明 | 默认值 |
|------|:---:|------|--------|
| `TRON_PRIVATE_KEY` | ✅ | TRON 账户私钥 | — |
| `DEVICE_REGISTRY_ADDRESS` | ✅ | DeviceRegistry 合约地址 | `TBZFyNyCBrKq5R6TXhF9rQCLgd2APQcvNx` |
| `OPENAI_API_KEY` | ⚠️ | OpenAI API Key | 无则降级为本地规则引擎 |
| `TRON_FULL_NODE` | | TRON 节点 RPC | `https://nile.trongrid.io` |
| `AI_MODE` | | AI 运行模式：`auto`/`openai`/`local` | `auto` |
| `AI_EXECUTOR` | | 指令执行器：`mock`/`p2p` | `mock` |
| `AI_PORT` | | AI API 端口 | `8787` |
| `SIGNALING_PORT` | | Signaling 端口 | `8080` |
| `SIGNALING_URL` | | Signaling WebSocket 地址 | `ws://localhost:8080` |
| `DEVICE_ID` | | 虚拟设备 ID | `omnilink-lock-001` |
| `VITE_OMNILINK_API` | | 前端 API 地址 | `http://127.0.0.1:8787` |
| `STUN_URL` | | STUN 服务器地址 | `stun:stun.l.google.com:19302` |
| `SKIP_STUN` | | 是否跳过 STUN | `false` |

### AI 运行模式说明

| 模式 | 触发条件 | 行为 |
|------|---------|------|
| `auto` | 有有效 API Key | 使用 OpenAI GPT-4，失败时自动降级到本地规则引擎 |
| `auto` | 无 API Key | 直接使用本地规则引擎 |
| `openai` | 强制 | 仅使用 OpenAI，失败时抛出错误 |
| `local` | 强制 | 仅使用本地规则引擎 |

---

## 9. 运行与测试

### 9.1 环境准备

```bash
# 克隆项目
git clone <repo-url>
cd omnilink

# 安装依赖（npm workspaces）
npm install

# 配置环境变量
cp .env.example .env
# 编辑 .env，填入 TRON_PRIVATE_KEY 和 OPENAI_API_KEY
```

### 9.2 启动服务（4 个终端）

```bash
# Terminal 1: WebSocket Signaling Server
npm run signaling
# → ws://localhost:8080

# Terminal 2: 虚拟智能门锁
npm run device
# → 自动上链注册 + P2P 监听

# Terminal 3: AI 管家 API
npm run ai:serve
# → http://localhost:8787

# Terminal 4: 前端
npm run web
# → http://localhost:5173
```

### 9.3 CLI 模式（无需前端）

```bash
npm run ai
# 试试输入：
#   "解锁实验室门锁"
#   "给访客开明天下午2-4点的权限"
#   "查看所有设备状态"
```

### 9.4 测试

```bash
# 合约单测（Ganache 本地链 + Solidity 编译）
cd packages/contracts && npm test

# AI 模块单测（37 用例）
cd packages/ai && node --test

# P2P 冒烟测试（两进程互发消息）
cd packages/device && node src/p2p-smoke.js

# 端到端集成测试
npm run test:integration
```

### 9.5 构建

```bash
# 前端构建
npm run build:web

# 前端预览
npm run preview:web
```

---

## 10. API 接口契约

### AI API 端点 (默认 `http://localhost:8787`)

#### `GET /health`

**响应**:
```json
{
  "ok": true,
  "service": "OmniLink AI API",
  "chain": "tron-nile" | "mock",
  "executor": "p2p" | "mock",
  "mode": "auto" | "openai" | "local",
  "openaiKeyConfigured": true | false
}
```

#### `GET /devices`

**响应**:
```json
{ "ok": true, "devices": [...] }
```

#### `POST /access/check`

**请求**:
```json
{ "deviceId": "omnilink-lock-001", "walletAddress": "T..." }
```

**响应**:
```json
{ "ok": true, "allowed": true | false, "source": "chain" | "mock" }
```

#### `POST /access/grant`

**请求**:
```json
{ "deviceId": "omnilink-lock-001", "walletAddress": "T...", "durationHours": 4 }
```

**响应**:
```json
{ "ok": true, "granted": true, "txId": "...", "expiresAt": "2026-06-11T..." }
```

#### `POST /commands`

**请求**:
```json
{ "deviceId": "omnilink-lock-001", "action": "lock" }
```

**响应**:
```json
{ "ok": true, "requestId": "...", "deviceId": "...", "action": "lock" }
```

#### `POST /chat`（核心端点）

**请求**:
```json
{
  "message": "把门锁上",
  "account": "T...",
  "devices": [...]
}
```

**响应**:
```json
{
  "ok": true,
  "reply": "已为您锁上实验室门锁。",
  "toolCalls": [
    { "name": "list_devices", "args": {} },
    { "name": "control_device", "args": { "deviceId": "...", "action": "lock" } }
  ],
  "toolResults": [
    { "name": "control_device", "args": {...}, "result": { "ok": true, ... } }
  ],
  "source": "openai" | "local-planner" | "openai+local-guard"
}
```

---

## 11. 设计决策与技术权衡

### 11.1 为什么选择 TRON？

- 低 Gas 费用 — 适合高频 IoT 授权操作
- 高 TPS — 满足实时设备控制需求
- EVM 兼容 — Solidity 合约可轻松迁移到其他链

### 11.2 Signaling 中心化 vs P2P 去中心化

- **第 1 周妥协**: Signaling 先走 WebSocket 中转服务器，保证 P2P 能通
- **关键证明**: Kill signaling server 后，已建立的 P2P 连接仍正常工作
- **数据流**: Signaling 仅用于初始 SDP/ICE 交换，所有设备指令走 WebRTC DataChannel

### 11.3 AI 双模式设计

- **OpenAI 模式**: GPT-4 Function Calling，精确意图理解
- **本地规则引擎**: 关键词匹配，无需 API Key，保证离线可用
- **自动降级**: API 调用失败时自动切换到本地模式，不中断用户体验

### 11.4 适配器模式 (DeviceRouter)

- 同一 `DeviceRouter` 可对接 Mock 运行时或链上运行时
- 通过构造函数注入 `executor`、`checkAccess`、`grantAccess`
- 便于开发阶段使用 Mock，生产环境无缝切换到链上

### 11.5 纯函数设计 (lock.js)

- `applyCommand` 和 `handleCommand` 为纯函数，不修改传入的状态
- 便于单元测试和属性测试（Property-based testing）
- 保证 `requestId` 往返一致性

### 11.6 持久连接池

- 首次握手后保持 DataChannel，命令 <50ms 送达
- 空闲超时自动关闭，避免资源泄漏
- 定时清理死连接，连接池大小有限制

---

## 附录

### 团队分工

| 成员 | 职责 |
|------|------|
| hill son | P2P 传输层：WebRTC 通道、Signaling Server、设备连接稳定性 |
| 澄you | 用户端：前端 App、钱包集成、合约前端交互 |
| good person | 链上信任层：合约开发部署、设备上链、AI 链上校验支持 |
| Russssty | AI 管家层：Function Calling、DeviceRouter、LLM 集成 |

### 相关文档

| 文档 | 说明 |
|------|------|
| [README.md](file:///c:/Users/26068/Documents/黑客松/README.md) | 项目主文档 |
| [OmniLink_立项方案.md](file:///c:/Users/26068/Documents/黑客松/OmniLink_立项方案.md) | 完整项目设计 |
| [OmniLink_一周冲刺计划.md](file:///c:/Users/26068/Documents/黑客松/OmniLink_一周冲刺计划.md) | 7 天开发节奏 |
| [OmniLink_任务分配.md](file:///c:/Users/26068/Documents/黑客松/OmniLink_任务分配.md) | 团队分工 |
| [docs/api-contracts.md](file:///c:/Users/26068/Documents/黑客松/docs/api-contracts.md) | API 接口契约 |
| [docs/demo-script.md](file:///c:/Users/26068/Documents/黑客松/docs/demo-script.md) | 演示脚本 |
