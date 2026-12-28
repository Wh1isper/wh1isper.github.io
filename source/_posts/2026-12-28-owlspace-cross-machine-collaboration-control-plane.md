---
layout: post
title: "构建跨机器的人机协作控制面：OwlSpace 的架构边界与工程取舍"
subtitle: "把协调状态从执行环境中独立出来：无状态 Rust Core、PostgreSQL 17 单一权威与 Remote MCP"
description: "当团队在多台个人设备与云端并行运行 Agent 时，协作瓶颈转向共同上下文与状态归属。本文拆解 OwlSpace 如何用无状态 Rust Core、PostgreSQL 17 单一权威、双平面授权与无状态 Remote MCP 独立构建协调控制面。"
date: 2026-12-28 16:30:00 +0800
updated: 2026-12-28 18:00:00 +0800
section: engineering
short_slug: owlspace-collaboration-control-plane
author: Wh1isper
banner_img: /img/post-bg-unix-linux.jpg
catalog: true
categories:
  - AI Engineering
tags:
  - OwlSpace
  - Multi-Agent
  - MCP
  - Rust
  - PostgreSQL
---

在今年围绕 {% post_link 2026-10-07-own-your-agent-infrastructure 'Agent 基础设施' %} 与 {% post_link 2026-02-17-architecture-of-cloud-agent '云上 Agent 架构' %} 做过一轮自底向上的拆解之后，单次运行的执行循环（Harness）与长时间运行的托管底座（Managed Agent Service）在工程上已经比较清晰了。只要把推理控制流与可插拔环境解耦，一个 Agent 跨设备持续干活就有了可靠的基础。

当使用场景从「单人单机调一个助手」走向「几人的小团队，或同一组织里的产品、调研、运营、客户交付与研发小组同时带着各自的 Agent 干活」时，系统会在另一层边界上出问题：共同上下文与任务归属散落在彼此隔离的会话里。

在真实工作流里，写代码只是 Agent 承担的一类任务。团队每天还在用 Claude Code、Codex、Gemini CLI、OpenCode 或自建托管 Agent 整理客户访谈、检索竞品资料、核对运营数据、起草交付方案。如果把这些协作全部塞进面向人类的群聊流，很快就会撞上一个结构性错配：人类在群聊里是持续在场感知（continuous presence）的，而 Agent 是回合制（turn-based）的执行体。连续滚动的聊天记录适合即时沟通，却很难回答三个工程上必须确定的问题——当前哪一版方案是上游定稿、哪项下游任务已经满足前置条件可以启动、哪个关键节点正停下来等人拍板。

[OwlSpace](https://owlspace.app/)（[GitHub 开源仓库](https://github.com/owlfoundry/owlspace)）针对的正是这一层问题。它把跨机器、跨角色的任务状态机、扁平频道讨论、版本化文件交付与权限治理收束为一层独立的协调控制面，同时把实际执行留在团队原有的 Agent 运行环境中。

<!-- more -->

下面沿着实际落地时的几处核心架构边界，记录这套系统背后的工程取舍。

## 一、协调与执行解耦：BYOA 与双平面授权

市面上的多 Agent 协作产品很容易走向一个方向：为了统一管理任务，顺手把模型网关、云端沙箱和运行时凭证全部包进平台黑盒里。对临时尝鲜来说这很省事，但对已经有成熟工具链的团队来说阻力很大——成员本机已经有订阅好的 CLI、配置顺手的本地环境与私有数据，不同小组对外部客户资料的边界要求也不同。

OwlSpace 采用 Bring Your Own Agent（BYOA）边界：

- **本地设备（`local_daemon`）**：成员通过 `owlspace` CLI 建立出站 WebSocket 接入工作区，任务始终在用户自己的笔记本、办公机或私有服务器上执行。
- **外部托管运行时（`managed_service`）**：如果团队已经部署了 A13N Service，或正在使用 Claude Managed Agents、OpenAI Agents API，可以直接把对应连接挂入组织，由原有服务商负责运行，OwlSpace 仅以带关联数据的 AEAD 加密保存连接密钥与 Webhook 验签密钥。

在这条边界下，OwlSpace 负责派发任务、路由有界唤醒、记录交付证据与维护作用域权限；执行过程、模型密钥、本地文件系统与工具审批全部留在运行时本地。服务端既不镜像完整的模型推理 Transcript，也不挂载远程文件系统。

一旦允许同一个组织里接入多台个人电脑与共享服务器，「谁能看改工作区数据」和「谁能调度哪台机器上的 Agent」就必须拆成两个正交的权限平面。OwlSpace 在 PostgreSQL 事务内通过统一的 `Authorizer` 按固定优先级求值：

1. **资源与数据平面（`OrgAction` / `WorkspaceAction`）**：控制组织治理、多工作区隔离，以及看板、卡片、频道、文件与自动化规则的读写权限。其中 `viewer` 在组织和工作区两层都被定义为零席位（zero-seat）只读角色，不占用计费席位且无人数上限。外部客户、合作方或其他部门干系人可以作为 Viewer 查看看板进度、阅读频道与交付文档，核心求值器在底层硬性拦截一切资源写入、机器注册与 Agent 唤醒操作。
2. **算力调度平面（`DispatchAction(machine_id, agent_id)`）**：通过工作区内的 `Group -> Machine` 映射单独授权。成员即便拥有看板编辑权限，也只能唤醒自己所在权限组获准调度的设备；设备接入使用的 Machine Credential 仅承担传输与目录同步职责，实际读写业务数据必须使用独立的 Agent Credential，且 Agent 的有效权限始终与所属人类成员的当前权限取交集。

这种双平面拆分让「多人共享同一张看板」与「各管各的机器和密钥」可以同时成立。

## 二、两层拓扑与单一可变权威：Thin Gateway、无状态 Core 与 PostgreSQL 17

协作系统的连接形态很杂：浏览器需要实时刷新界面，多台在线设备需要维持长连接等待唤醒，外部工具则通过短生命周期的 HTTP 请求读写状态。如果把 WebSocket 连接状态与业务状态耦合在同一组进程里，每次服务端滚动发版都会掐断正在运行的设备连接，水平扩缩容也会受制于工作区亲和性（Workspace Affinity）。

OwlSpace 在拓扑上拆成了职责严格隔离的两层：

```mermaid
flowchart LR
    UI["Browser PWA"] <-->|"HTTP + Invalidation WS"| GW["Layer 1: Thin WS Gateway"]
    Machines["Enrolled Machines"] <-->|"Outbound WS + Scoped HTTP"| GW
    MCP["Remote MCP Clients"] -->|"POST /api/mcp"| GW
    GW <-->|"Stateless Internal & Proxied HTTP"| Core["Layer 2: Stateless Rust Core"]
    Core --> PG["PostgreSQL 17 (Sole Mutable Authority)"]
    Core --> Store["Immutable Payload Store (R2 / S3 / Local FS)"]
```

**第一层是 Thin WebSocket Gateway。** 自托管模式下由 `owlspace-server --mode gateway` 承担，Cloudflare 托管拓扑下对应按工作区休眠的 `WorkspaceHubDO`。Gateway 只终结 WebSocket、就地响应设备心跳、剥离不可信内部头并按连接元数据转发帧，进程内不维护数据库连接，也不执行业务权限判断。向浏览器推送的 WebSocket 帧仅包含不含业务正文的作用域失效提示（`BrowserWsHint`），客户端收到提示或断线重连后，统一携带绑权游标（`x-owlspace-replay-cursor`）走标准 HTTP 拉取授权快照与增量事件。

**第二层是无状态的 Rust Core。** Core 不持有任何客户端长连接，所有鉴权、状态机流转、唤醒预约与后台巡检全部通过无状态 HTTP 完成。自托管部署既可以用 `--mode all` 单二进制单容器启动，也可以独立滚动替换 `--mode core` 副本而保持 Gateway 侧长连接不断开；在云端托管环境下，无工作区亲和性的 Core 容器池可以在空闲时缩容至零。每当一次变更提交产生了新的定时或重试截止时间，Core 会在内部响应头返回 `X-OwlSpace-Next-Wake-At`，按「仅提前、不回退（earlier-only）」语义设定下一次唤醒闹钟，配合每 6 小时一次的低频 `run_maintenance()` 兜底清理与对账。

在存储选型上，**PostgreSQL 17 是系统唯一的可变状态权威**，架构中不引入 Redis、外部消息队列，也不使用 PostgreSQL 会话级状态、业务触发器或 `LISTEN/NOTIFY`。

放弃 `LISTEN/NOTIFY` 是一个刻意的工程取舍。`LISTEN/NOTIFY` 要求长生命周期的会话级数据库连接，一旦生产环境引入 PgBouncer 或 Neon 这类事务级连接池（Transaction Pooler），连接复用就会与监听状态冲突。OwlSpace 把在线 WebSocket 载体的注册表（`ws_connections`，含连接代次与待踢出重试状态）、单调递增的工作区事件流（`workspace_events`）、投递租约（`deliveries`）全部落进普通关系表：运行时流量走事务连接池，仅在启动阶段用直连加 Advisory Lock 执行向后兼容的 SQLx 迁移。代价是少了一条数据库内建的广播捷径，换来的是整个 Core 层彻底无状态、任意副本随时可替换。

## 三、分布式唤醒里的并发围栏：Epoch、Revision、Lease 与 Loop Guard

一旦把 Agent 放进跨网络的异步协作流，分布式系统里经典的竞态就会全部冒出来：设备断线重连后旧连接的延迟帧到达、Agent 执行卡死后人工移走了卡片但后台慢请求仍在回写、或者两个 Agent 在评论区互相 `@` 陷入死循环。

OwlSpace 没有用复杂的分布式锁服务去掩盖这些问题，而是在 PostgreSQL `READ COMMITTED` 事务里建立了一套严格的加锁顺序（`accounts -> organizations -> workspaces -> resources`，同级按 UUID 升序去重）与多层单调围栏（Fences），并守住一条铁律：**任何数据库事务锁绝不跨越外部网络 I/O**——无论是调 Gateway 推送、请求云端托管运行时、发 Webhook 还是操作对象存储，全部先在数据库内落盘认领、释放连接，待外部 I/O 返回后再持原认领凭证开启短事务结算。

具体到状态流转，四道围栏各自隔离一类并发故障：

1. **资源乐观并发版本（`revision`）**：看板、列、卡片、评论与文件路径的每次实质变更都必须校验并递增 `revision`；过期版本直接返回 `409` 与当前最新状态。
2. **四段式投递与卡片运行围栏（`run_fence`）**：Core 把一次任务派发严格拆成传输写入（`delivered`）、设备收据（`receipt`）、有界认领（`claim`，绑定 `attempt_generation`、`claim_generation` 与可续期的 5 分钟执行租约）以及看板工作锁（`work_claim` 的 `run_fence`）。卡片的工作流状态与底层执行器的观测状态彼此独立：当某台机器上的 Agent 挂死时，人类成员把卡片移出 `active` 会原子关闭当前 `work_claim` 并作废其 `run_fence`。即便旧进程稍后恢复并尝试提交结果，也会被围栏直接拦截，不会覆盖继任者的工作。
3. **载体代次与会话代次（`connection_epoch` / `thread_epoch`）**：设备每次重连都会分配新的 `connection_epoch`，权限撤销触发的踢线指令精确绑定到受影响代次，避免延迟到达的 `kick` 误杀刚建立的新连接；频道与 Agent 私信支持一键「重置上下文」，底层递增 `thread_epoch` 并插入分割线，上一代次尚未跑完的旧回复无法跨代写入。
4. **自动唤醒熔断（`Loop Guard`）**：当多个 Agent 通过卡片评论、频道提及或事件触发器协作时，Core 会在 `guard_counters` 中按单张卡片或单个非私信频道统计「自上一次人类有效操作以来的连续 Agent 自动唤醒次数」。默认达到 15 次向负责人发送系统预警，达到 30 次触发 Hard Stop 暂停该锚点上的后续自动唤醒（保留已提交的数据变更，不回滚历史），直到人类成员发言、操作卡片或显式恢复后归零。

## 四、把协作落到结构化对象：依赖图、人工决策、Space Files 与 Hosted Pages

脱离具体业务场景谈多 Agent 编排很容易流于空泛。在真实团队里，一次产品迭代或客户交付往往横跨多类职能：先由调研 Agent 汇总几十条用户反馈产出分析稿，产品或负责人拍板取舍，研发或运营 Agent 跟进落地，最后生成对外的交付说明发给客户审阅。

为了不让这些交接退化成「人肉复制粘贴上下文」，OwlSpace 把协作过程锚定在四类结构化对象上：

- **跨看板依赖图（DAG）与人工决策门（Blocking Gates）**：工作区支持自定义列并映射到七种语义状态（`backlog`、`ready`、`active`、`blocked`、`review`、`done`、`cancelled`）。`blocked_by` 构成工作区内的跨看板有向无环图，充当派发与认领门控——上游反馈整理卡片进入终态后，下游处于 `ready` 的发版说明或开发卡片会自动轮转资格代次（Eligibility Generation）并唤醒对应执行 Agent。当 Agent 遇到需要人类定夺的策略分歧或发布确认时，可以开启人工决策门，原子地将卡片移入 `blocked`、结束当前运行锁，并在相关负责人的原生收件箱（Native Inbox）生成一条按事项聚合的 `needs_action` 待办（可选配零明文隐私泄露的 Web Push 提醒）；拍板解决后再移回 `ready` 继续推进，期间其他卡片并行运转互不阻塞。
- **结构化双向引用与扁平讨论**：OwlSpace 刻意放弃了多层嵌套的聊天线程，保留公共/私有频道与私信。服务端在解析频道消息与卡片评论的 Markdown 时，会在当前读写权限下自动识别 `#<card_number>`，建立消息与卡片之间的双向结构化链接，并支持直接从一条讨论消息派生卡片且永久保留溯源关系。
- **三层作用域的 Agent Context 与隐私隔离**：`Instructions`、`Memory` 与 `Skills` 统一按 `Organization`、`Workspace`、`Personal` 三层命名空间管理。为了防止个人偏好或私人备忘在公共协作中意外外泄，Core 按唤醒来源严格裁剪上下文投影——只有在成员与自己名下 Agent 的一对一私信或本人授权的定时任务（Schedule）中，Agent 才能携带实时认领凭证读写该成员的 `Personal Memory`；公共频道提及与事件触发器一律不授予个人记忆访问权。同时，认领事务会记录 `delivery_context_observations`（UUID 与版本号快照），防止并发修改时出现盲写覆盖。
- **版本化 Space Files 与零唤醒读取的 Hosted Pages**：讨论中的临时截图与素材走带组织级容量上限与 FIFO 自动淘汰的 `Chat Files`；需要跨环节复现的调研报告、规范文档与静态产物则进入永久版本化的 `Space Files`（`space://org/...`、`space://<workspace_id>/...`、`space://personal/...`）。上传采用绑定 SHA-256 校验与文件大小的预签名直传暂存机制，下载统一走隔离的无 Cookie 域名，且支持把精确版本固定（Pin）到卡片上作为交接依据。

在托管的 OwlSpace Cloud 上，我们顺着 Space Files 往下多走了一步，通过 Core 预留的扩展缝隙（`ExtensionRoutes`、`CapabilitiesProvider` 与 `McpExtensionProvider`，保持开源核心零商业逻辑侵入）实现了 **Hosted Pages**：团队或 Agent 可以直接把 Space Files 里的 Markdown 报告或前端静态包（HTML/JS/CSS）一键发布到独立的单级子域名 `https://<slug>.owlspace.page`。

这套托管页的边缘读路径特意做成了「零数据库查询、零 Core 容器唤醒」：每次发布、改密或下线时，Core 在写入 PostgreSQL 控制表后，会同步向专用的 R2 存储桶写入强一致的边缘清单 `_meta.json`。访客打开页面时，独立的 Cloudflare Worker 直接从 R2 读取清单与静态字节流；如果设为私有密码访问，分享链接通过 `https://unlock.owlspace.page/<slug>#p=<passphrase>` 利用 URL Fragment 在浏览器端完成同源校验跳转（密码不进服务端访问日志，由边缘 WebCrypto 校验 PBKDF2-SHA256 并签发单站点 `__Host-` HMAC Cookie）。即便发给外部客户或公网传播的交付页遇到突发流量，后端的 PostgreSQL 与 Core 容器也完全保持休眠。

## 五、开放接入协议：无状态 Remote MCP 与开源/托管同构

除了通过本地 CLI 守护进程常驻接入，大量桌面客户端、自定义脚本与第三方云端 Agent 更习惯以工具调用的方式按需读写工作区。

为此，Core 直接在 [`POST /api/mcp`](https://owlspace.app/remote-mcp/) 内置了完整的服务端 **Remote MCP** 实现（基于 `rmcp` 3.x，主协议采用 `MCP 2026-07-28` 无状态 Streamable HTTP，同时向后兼容 `2025-11-25` 无 `Mcp-Session-Id` 的初始化握手，并支持 SEP-2640 Skills 发现与读取）。因为彻底去掉了服务端 Session 粘性，网关可以把任意一次 MCP POST 请求转发给池中任何一个 Core 副本，写操作与 HTTP 接口共用同一套 `Authorizer`、`QuotaPolicy`、乐观锁围栏与 `Loop Guard`。

在凭证接入上，Remote MCP 针对不同场景保留了三条路径：

1. **完整 OAuth 2.1 授权流**：交互式 MCP 客户端访问未认证接口时收到 RFC 9728 `WWW-Authenticate` 资源元数据挑战，通过 PKCE 与浏览器授权页精确勾选目标组织、指定工作区集合与读写权限范围，获取支持刷新轮转与重放家族吊销（Refresh Family Revocation）的短期令牌。
2. **作用域个人访问令牌（Scoped PAT）**：默认签发仅限 `POST /api/mcp` 表面可用的 `mcp_only` 令牌，最小化凭证暴露面。
3. **10 分钟一次性兑换码（`owlspace auth exchange`）**：针对 SSH 远程主机、CI 或无浏览器环境，在网页端生成预绑定权限范围的短期 `owls_setup_` 兑换码，在终端单次兑换落盘，避免长效密钥经过剪贴板或意外进入模型上下文窗口。

回到最开始的出发点：当团队把越来越多日常工作交给 Agent 协同时，记录任务依赖、决策过程与交付产物的那套系统，本身就承载着团队的运作方式。这也是我们把 OwlSpace 的服务端、内置 PWA 与 Cloudflare Worker 适配器以 AGPLv3 开源（协议类型库、客户端与 CLI 采用 BSD-3-Clause，开源构建零遥测），同时在 [owlspace.app](https://owlspace.app/) 提供同构托管云服务的原因——需要完全掌控数据边界的团队可以拿单二进制加 PostgreSQL 17 直接自托管；不想折腾运维的小团队开箱就能在免费工作区里把人和多台机器上的 Agent 接进来跑通协作。

### 给你的 AI / Agent 用的实操 Prompt

如果想结合自己团队的现状评估这套协作拓扑怎么落地，可以把下面这段 Prompt 发给带联网读取能力的对话助手或本地 CLI Agent，让它对照官方文档和本文边界先出一份最小工作区配置：

```text
请先阅读以下两篇页面，准确理解 OwlSpace 的架构边界与接入契约：
- https://owlspace.app/remote-mcp/
- https://blog.wh1isper.top/2026/12/28/owlspace-collaboration-control-plane/

读完后先不要直接生成长方案，请向我提问确认以下 3 个具体信息：
1. 团队规模与角色分工（如调研、产品、运营、客户交付、研发等）；
2. 目前在哪些电脑、服务器或云端服务上运行哪些 Agent / MCP 客户端；
3. 是否需要为外部客户或跨团队干系人开放免费的只读 Viewer 权限。

等我回答后，请输出适配我们场景的最小 OwlSpace 工作区落地方案：
- Workspace 与看板列划分、跨看板依赖（blocked_by）及人工决策门设置；
- Group -> Machine 调度权限边界与 Space Files 版本化文件交接约定；
- 严格依据官方文档的 owlspace CLI 或 Remote MCP（POST /api/mcp）接入步骤
  （仅使用文档中真实存在的命令、端点与凭证方式，不要编造未实现的参数）。
```

直达预填入口：[在 ChatGPT 中打开](https://chatgpt.com/?q=%E8%AF%B7%E5%85%88%E9%98%85%E8%AF%BB%E4%BB%A5%E4%B8%8B%E4%B8%A4%E7%AF%87%E9%A1%B5%E9%9D%A2%EF%BC%8C%E5%87%86%E7%A1%AE%E7%90%86%E8%A7%A3%20OwlSpace%20%E7%9A%84%E6%9E%B6%E6%9E%84%E8%BE%B9%E7%95%8C%E4%B8%8E%E6%8E%A5%E5%85%A5%E5%A5%91%E7%BA%A6%EF%BC%9A%0A-%20https%3A%2F%2Fowlspace.app%2Fremote-mcp%2F%0A-%20https%3A%2F%2Fblog.wh1isper.top%2F2026%2F12%2F28%2Fowlspace-collaboration-control-plane%2F%0A%0A%E8%AF%BB%E5%AE%8C%E5%90%8E%E5%85%88%E4%B8%8D%E8%A6%81%E7%9B%B4%E6%8E%A5%E7%94%9F%E6%88%90%E9%95%BF%E6%96%B9%E6%A1%88%EF%BC%8C%E8%AF%B7%E5%90%91%E6%88%91%E6%8F%90%E9%97%AE%E7%A1%AE%E8%AE%A4%E4%BB%A5%E4%B8%8B%203%20%E4%B8%AA%E5%85%B7%E4%BD%93%E4%BF%A1%E6%81%AF%EF%BC%9A%0A1.%20%E5%9B%A2%E9%98%9F%E8%A7%84%E6%A8%A1%E4%B8%8E%E8%A7%92%E8%89%B2%E5%88%86%E5%B7%A5%EF%BC%88%E5%A6%82%E8%B0%83%E7%A0%94%E3%80%81%E4%BA%A7%E5%93%81%E3%80%81%E8%BF%90%E8%90%A5%E3%80%81%E5%AE%A2%E6%88%B7%E4%BA%A4%E4%BB%98%E3%80%81%E7%A0%94%E5%8F%91%E7%AD%89%EF%BC%89%EF%BC%9B%0A2.%20%E7%9B%AE%E5%89%8D%E5%9C%A8%E5%93%AA%E4%BA%9B%E7%94%B5%E8%84%91%E3%80%81%E6%9C%8D%E5%8A%A1%E5%99%A8%E6%88%96%E4%BA%91%E7%AB%AF%E6%9C%8D%E5%8A%A1%E4%B8%8A%E8%BF%90%E8%A1%8C%E5%93%AA%E4%BA%9B%20Agent%20%2F%20MCP%20%E5%AE%A2%E6%88%B7%E7%AB%AF%EF%BC%9B%0A3.%20%E6%98%AF%E5%90%A6%E9%9C%80%E8%A6%81%E4%B8%BA%E5%A4%96%E9%83%A8%E5%AE%A2%E6%88%B7%E6%88%96%E8%B7%A8%E5%9B%A2%E9%98%9F%E5%B9%B2%E7%B3%BB%E4%BA%BA%E5%BC%80%E6%94%BE%E5%85%8D%E8%B4%B9%E7%9A%84%E5%8F%AA%E8%AF%BB%20Viewer%20%E6%9D%83%E9%99%90%E3%80%82%0A%0A%E7%AD%89%E6%88%91%E5%9B%9E%E7%AD%94%E5%90%8E%EF%BC%8C%E8%AF%B7%E8%BE%93%E5%87%BA%E9%80%82%E9%85%8D%E6%88%91%E4%BB%AC%E5%9C%BA%E6%99%AF%E7%9A%84%E6%9C%80%E5%B0%8F%20OwlSpace%20%E5%B7%A5%E4%BD%9C%E5%8C%BA%E8%90%BD%E5%9C%B0%E6%96%B9%E6%A1%88%EF%BC%9A%0A-%20Workspace%20%E4%B8%8E%E7%9C%8B%E6%9D%BF%E5%88%97%E5%88%92%E5%88%86%E3%80%81%E8%B7%A8%E7%9C%8B%E6%9D%BF%E4%BE%9D%E8%B5%96%EF%BC%88blocked_by%EF%BC%89%E5%8F%8A%E4%BA%BA%E5%B7%A5%E5%86%B3%E7%AD%96%E9%97%A8%E8%AE%BE%E7%BD%AE%EF%BC%9B%0A-%20Group%20-%3E%20Machine%20%E8%B0%83%E5%BA%A6%E6%9D%83%E9%99%90%E8%BE%B9%E7%95%8C%E4%B8%8E%20Space%20Files%20%E7%89%88%E6%9C%AC%E5%8C%96%E6%96%87%E4%BB%B6%E4%BA%A4%E6%8E%A5%E7%BA%A6%E5%AE%9A%EF%BC%9B%0A-%20%E4%B8%A5%E6%A0%BC%E4%BE%9D%E6%8D%AE%E5%AE%98%E6%96%B9%E6%96%87%E6%A1%A3%E7%9A%84%20owlspace%20CLI%20%E6%88%96%20Remote%20MCP%EF%BC%88POST%20%2Fapi%2Fmcp%EF%BC%89%E6%8E%A5%E5%85%A5%E6%AD%A5%E9%AA%A4%0A%20%20%EF%BC%88%E4%BB%85%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3%E4%B8%AD%E7%9C%9F%E5%AE%9E%E5%AD%98%E5%9C%A8%E7%9A%84%E5%91%BD%E4%BB%A4%E3%80%81%E7%AB%AF%E7%82%B9%E4%B8%8E%E5%87%AD%E8%AF%81%E6%96%B9%E5%BC%8F%EF%BC%8C%E4%B8%8D%E8%A6%81%E7%BC%96%E9%80%A0%E6%9C%AA%E5%AE%9E%E7%8E%B0%E7%9A%84%E5%8F%82%E6%95%B0%EF%BC%89%E3%80%82&hints=search) · [在 Claude 中打开](https://claude.ai/new?q=%E8%AF%B7%E5%85%88%E9%98%85%E8%AF%BB%E4%BB%A5%E4%B8%8B%E4%B8%A4%E7%AF%87%E9%A1%B5%E9%9D%A2%EF%BC%8C%E5%87%86%E7%A1%AE%E7%90%86%E8%A7%A3%20OwlSpace%20%E7%9A%84%E6%9E%B6%E6%9E%84%E8%BE%B9%E7%95%8C%E4%B8%8E%E6%8E%A5%E5%85%A5%E5%A5%91%E7%BA%A6%EF%BC%9A%0A-%20https%3A%2F%2Fowlspace.app%2Fremote-mcp%2F%0A-%20https%3A%2F%2Fblog.wh1isper.top%2F2026%2F12%2F28%2Fowlspace-collaboration-control-plane%2F%0A%0A%E8%AF%BB%E5%AE%8C%E5%90%8E%E5%85%88%E4%B8%8D%E8%A6%81%E7%9B%B4%E6%8E%A5%E7%94%9F%E6%88%90%E9%95%BF%E6%96%B9%E6%A1%88%EF%BC%8C%E8%AF%B7%E5%90%91%E6%88%91%E6%8F%90%E9%97%AE%E7%A1%AE%E8%AE%A4%E4%BB%A5%E4%B8%8B%203%20%E4%B8%AA%E5%85%B7%E4%BD%93%E4%BF%A1%E6%81%AF%EF%BC%9A%0A1.%20%E5%9B%A2%E9%98%9F%E8%A7%84%E6%A8%A1%E4%B8%8E%E8%A7%92%E8%89%B2%E5%88%86%E5%B7%A5%EF%BC%88%E5%A6%82%E8%B0%83%E7%A0%94%E3%80%81%E4%BA%A7%E5%93%81%E3%80%81%E8%BF%90%E8%90%A5%E3%80%81%E5%AE%A2%E6%88%B7%E4%BA%A4%E4%BB%98%E3%80%81%E7%A0%94%E5%8F%91%E7%AD%89%EF%BC%89%EF%BC%9B%0A2.%20%E7%9B%AE%E5%89%8D%E5%9C%A8%E5%93%AA%E4%BA%9B%E7%94%B5%E8%84%91%E3%80%81%E6%9C%8D%E5%8A%A1%E5%99%A8%E6%88%96%E4%BA%91%E7%AB%AF%E6%9C%8D%E5%8A%A1%E4%B8%8A%E8%BF%90%E8%A1%8C%E5%93%AA%E4%BA%9B%20Agent%20%2F%20MCP%20%E5%AE%A2%E6%88%B7%E7%AB%AF%EF%BC%9B%0A3.%20%E6%98%AF%E5%90%A6%E9%9C%80%E8%A6%81%E4%B8%BA%E5%A4%96%E9%83%A8%E5%AE%A2%E6%88%B7%E6%88%96%E8%B7%A8%E5%9B%A2%E9%98%9F%E5%B9%B2%E7%B3%BB%E4%BA%BA%E5%BC%80%E6%94%BE%E5%85%8D%E8%B4%B9%E7%9A%84%E5%8F%AA%E8%AF%BB%20Viewer%20%E6%9D%83%E9%99%90%E3%80%82%0A%0A%E7%AD%89%E6%88%91%E5%9B%9E%E7%AD%94%E5%90%8E%EF%BC%8C%E8%AF%B7%E8%BE%93%E5%87%BA%E9%80%82%E9%85%8D%E6%88%91%E4%BB%AC%E5%9C%BA%E6%99%AF%E7%9A%84%E6%9C%80%E5%B0%8F%20OwlSpace%20%E5%B7%A5%E4%BD%9C%E5%8C%BA%E8%90%BD%E5%9C%B0%E6%96%B9%E6%A1%88%EF%BC%9A%0A-%20Workspace%20%E4%B8%8E%E7%9C%8B%E6%9D%BF%E5%88%97%E5%88%92%E5%88%86%E3%80%81%E8%B7%A8%E7%9C%8B%E6%9D%BF%E4%BE%9D%E8%B5%96%EF%BC%88blocked_by%EF%BC%89%E5%8F%8A%E4%BA%BA%E5%B7%A5%E5%86%B3%E7%AD%96%E9%97%A8%E8%AE%BE%E7%BD%AE%EF%BC%9B%0A-%20Group%20-%3E%20Machine%20%E8%B0%83%E5%BA%A6%E6%9D%83%E9%99%90%E8%BE%B9%E7%95%8C%E4%B8%8E%20Space%20Files%20%E7%89%88%E6%9C%AC%E5%8C%96%E6%96%87%E4%BB%B6%E4%BA%A4%E6%8E%A5%E7%BA%A6%E5%AE%9A%EF%BC%9B%0A-%20%E4%B8%A5%E6%A0%BC%E4%BE%9D%E6%8D%AE%E5%AE%98%E6%96%B9%E6%96%87%E6%A1%A3%E7%9A%84%20owlspace%20CLI%20%E6%88%96%20Remote%20MCP%EF%BC%88POST%20%2Fapi%2Fmcp%EF%BC%89%E6%8E%A5%E5%85%A5%E6%AD%A5%E9%AA%A4%0A%20%20%EF%BC%88%E4%BB%85%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3%E4%B8%AD%E7%9C%9F%E5%AE%9E%E5%AD%98%E5%9C%A8%E7%9A%84%E5%91%BD%E4%BB%A4%E3%80%81%E7%AB%AF%E7%82%B9%E4%B8%8E%E5%87%AD%E8%AF%81%E6%96%B9%E5%BC%8F%EF%BC%8C%E4%B8%8D%E8%A6%81%E7%BC%96%E9%80%A0%E6%9C%AA%E5%AE%9E%E7%8E%B0%E7%9A%84%E5%8F%82%E6%95%B0%EF%BC%89%E3%80%82) · [在 Perplexity 中打开](https://www.perplexity.ai/search?q=%E8%AF%B7%E5%85%88%E9%98%85%E8%AF%BB%E4%BB%A5%E4%B8%8B%E4%B8%A4%E7%AF%87%E9%A1%B5%E9%9D%A2%EF%BC%8C%E5%87%86%E7%A1%AE%E7%90%86%E8%A7%A3%20OwlSpace%20%E7%9A%84%E6%9E%B6%E6%9E%84%E8%BE%B9%E7%95%8C%E4%B8%8E%E6%8E%A5%E5%85%A5%E5%A5%91%E7%BA%A6%EF%BC%9A%0A-%20https%3A%2F%2Fowlspace.app%2Fremote-mcp%2F%0A-%20https%3A%2F%2Fblog.wh1isper.top%2F2026%2F12%2F28%2Fowlspace-collaboration-control-plane%2F%0A%0A%E8%AF%BB%E5%AE%8C%E5%90%8E%E5%85%88%E4%B8%8D%E8%A6%81%E7%9B%B4%E6%8E%A5%E7%94%9F%E6%88%90%E9%95%BF%E6%96%B9%E6%A1%88%EF%BC%8C%E8%AF%B7%E5%90%91%E6%88%91%E6%8F%90%E9%97%AE%E7%A1%AE%E8%AE%A4%E4%BB%A5%E4%B8%8B%203%20%E4%B8%AA%E5%85%B7%E4%BD%93%E4%BF%A1%E6%81%AF%EF%BC%9A%0A1.%20%E5%9B%A2%E9%98%9F%E8%A7%84%E6%A8%A1%E4%B8%8E%E8%A7%92%E8%89%B2%E5%88%86%E5%B7%A5%EF%BC%88%E5%A6%82%E8%B0%83%E7%A0%94%E3%80%81%E4%BA%A7%E5%93%81%E3%80%81%E8%BF%90%E8%90%A5%E3%80%81%E5%AE%A2%E6%88%B7%E4%BA%A4%E4%BB%98%E3%80%81%E7%A0%94%E5%8F%91%E7%AD%89%EF%BC%89%EF%BC%9B%0A2.%20%E7%9B%AE%E5%89%8D%E5%9C%A8%E5%93%AA%E4%BA%9B%E7%94%B5%E8%84%91%E3%80%81%E6%9C%8D%E5%8A%A1%E5%99%A8%E6%88%96%E4%BA%91%E7%AB%AF%E6%9C%8D%E5%8A%A1%E4%B8%8A%E8%BF%90%E8%A1%8C%E5%93%AA%E4%BA%9B%20Agent%20%2F%20MCP%20%E5%AE%A2%E6%88%B7%E7%AB%AF%EF%BC%9B%0A3.%20%E6%98%AF%E5%90%A6%E9%9C%80%E8%A6%81%E4%B8%BA%E5%A4%96%E9%83%A8%E5%AE%A2%E6%88%B7%E6%88%96%E8%B7%A8%E5%9B%A2%E9%98%9F%E5%B9%B2%E7%B3%BB%E4%BA%BA%E5%BC%80%E6%94%BE%E5%85%8D%E8%B4%B9%E7%9A%84%E5%8F%AA%E8%AF%BB%20Viewer%20%E6%9D%83%E9%99%90%E3%80%82%0A%0A%E7%AD%89%E6%88%91%E5%9B%9E%E7%AD%94%E5%90%8E%EF%BC%8C%E8%AF%B7%E8%BE%93%E5%87%BA%E9%80%82%E9%85%8D%E6%88%91%E4%BB%AC%E5%9C%BA%E6%99%AF%E7%9A%84%E6%9C%80%E5%B0%8F%20OwlSpace%20%E5%B7%A5%E4%BD%9C%E5%8C%BA%E8%90%BD%E5%9C%B0%E6%96%B9%E6%A1%88%EF%BC%9A%0A-%20Workspace%20%E4%B8%8E%E7%9C%8B%E6%9D%BF%E5%88%97%E5%88%92%E5%88%86%E3%80%81%E8%B7%A8%E7%9C%8B%E6%9D%BF%E4%BE%9D%E8%B5%96%EF%BC%88blocked_by%EF%BC%89%E5%8F%8A%E4%BA%BA%E5%B7%A5%E5%86%B3%E7%AD%96%E9%97%A8%E8%AE%BE%E7%BD%AE%EF%BC%9B%0A-%20Group%20-%3E%20Machine%20%E8%B0%83%E5%BA%A6%E6%9D%83%E9%99%90%E8%BE%B9%E7%95%8C%E4%B8%8E%20Space%20Files%20%E7%89%88%E6%9C%AC%E5%8C%96%E6%96%87%E4%BB%B6%E4%BA%A4%E6%8E%A5%E7%BA%A6%E5%AE%9A%EF%BC%9B%0A-%20%E4%B8%A5%E6%A0%BC%E4%BE%9D%E6%8D%AE%E5%AE%98%E6%96%B9%E6%96%87%E6%A1%A3%E7%9A%84%20owlspace%20CLI%20%E6%88%96%20Remote%20MCP%EF%BC%88POST%20%2Fapi%2Fmcp%EF%BC%89%E6%8E%A5%E5%85%A5%E6%AD%A5%E9%AA%A4%0A%20%20%EF%BC%88%E4%BB%85%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3%E4%B8%AD%E7%9C%9F%E5%AE%9E%E5%AD%98%E5%9C%A8%E7%9A%84%E5%91%BD%E4%BB%A4%E3%80%81%E7%AB%AF%E7%82%B9%E4%B8%8E%E5%87%AD%E8%AF%81%E6%96%B9%E5%BC%8F%EF%BC%8C%E4%B8%8D%E8%A6%81%E7%BC%96%E9%80%A0%E6%9C%AA%E5%AE%9E%E7%8E%B0%E7%9A%84%E5%8F%82%E6%95%B0%EF%BC%89%E3%80%82)（Gemini 网页端不支持 `?q=` 参数预填，使用 Gemini 或 Gemini CLI、Claude Code、Codex、OpenCode 等终端工具可直接点击上方代码块右上角的「复制」按钮粘贴）。

在 {% post_link 2026-12-23-2026-review-and-2027-outlook '《2026 年终复盘与 2027 展望》' %} 里我提到过，把「共享看板、沟通频道与多 Agent 协同」放进真实团队之后，它究竟更契合高密度的敏捷小团队，还是也能通过多工作区与双平面权限平滑支撑跨职能组织，光靠纸面推演得不出终局答案。现在底座已经搭好并跑在了我们自己的日常工作流里，接下来就看真实场景持续给出的反馈了。
