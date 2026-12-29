# 站长共享 API 池（server/pool）

站长（站长本人）把手里多个 OpenAI 兼容 API「多家厂商 × 多把 Key」统一成一个池，在「问AI」里给用户免费使用。
站长可随时：**换 API / 加 Key / 停某家**、**限时段**、**限次数（按 IP 每日／全站每日）**、**限地区（按使用者 IP 归属省）**、**一键关闭全部自己的 API**。

> 本目录属**服务端**，不进技能包与任何交付件（`-src.zip` 白名单只含 dist / examples / skill / src）。
> 网页版 3.8.0 起前端接入层在 `src/core/apiPool.ts`，隐藏管理页在 `src/components/PoolAdmin.tsx`。

## 问AI 的渠道顺序（网页版 3.8.0 起）

1. **用户自己的 API**（本机配置过就用它，不占任何次数）
2. **站长共享池**（配置了 `POOL_API_BASE` 或调试参数 `?pool=` 时才会尝试；成功不占平台免费次数）
3. **平台免费通道**（每日 3 次）

站长池任何原因不可用（关闭／时段外／地区限／次数尽／上游故障）都**静默回退**到平台免费通道，用户不会卡住。

## 目录

| 文件 | 作用 |
| --- | --- |
| `core.mjs` | 核心：规则引擎、Key 轮询与失败切换、SSE 转发、管理接口、IP 归属省解析（零依赖） |
| `server.mjs` | 自托管入口：单进程 HTTP 服务（`node:http`），带 CLI（端口/数据文件/改口令） |
| `test.mjs` | 自测：`node server/pool/test.mjs`（起假上游，把 16 组规则全过一遍） |
| `cloudbase/` | CloudBase HTTP 云函数入口（**代码已写、未联调**；授权后按下面「二」部署） |
| `data/pool.json` | 自托管运行时自动生成的状态文件（配置＋当日用量；不要提交到仓库） |

## 一、自托管（现在就能跑）

```bash
# 首次启动：用环境变量指定管理口令（至少 6 位；不给就随机生成并在控制台打印一次）
POOL_ADMIN_PASSWORD=你的口令 node server/pool/server.mjs --port=8787 --host=127.0.0.1 --data=server/pool/data/pool.json

# 之后改口令（改完立即退出；已登录的管理页会失效）
node server/pool/server.mjs --set-password=新口令

# 自测
node server/pool/test.mjs
```

**打开隐藏管理页**：在网页版地址后加两个参数——
`?pool=<本服务地址>&admin=pool`，例如本地联调：
`http://localhost:5173/?pool=http://127.0.0.1:8787&admin=pool`
线上示例：`https://legal-calculator-suite.app.workbuddy.host/?sharecode=H7T3ASDJM6&pool=https://pool.你的域名&admin=pool`

- `?pool=` 只对本次打开的页面生效（不写入本机存储）；正式接入后把地址写进 `src/core/apiPool.ts` 的 `POOL_API_BASE`，用户就不用带参数。
- **线上必须是 HTTPS**：页面是 https，接口是 http 会被浏览器当混合内容拦掉。用 Caddy/Nginx 反代到本服务并配证书即可（反代要把真实 IP 写进 `X-Forwarded-For`，地区限制按它识别）。
- 页面与接口不同源，靠 CORS：只允许状态里 `corsOrigins` 列的来源（默认主站、下载页、备用站、本地 5173）。
  换域名时改 `data/pool.json` 的 `corsOrigins` 后重启。
- 端口默认 8787、只监听 127.0.0.1；要给外网访问可 `--host=0.0.0.0` 或交给反代。

### 管理页能做什么

- **总开关**：一键**立即关闭全部**自己提供的 API（`POST /pool/admin/kill`，立即生效，用户端自动回退平台通道）。
- **服务商与 Key（多家厂商 × 多把 Key）**：
  - 每家：名称、接口地址（`https://…/v1` 即可，自动补 `/chat/completions`）、模型名、启用开关、上移/下移、删除；
  - 每把 Key：打码显示，单独启用/停用、删除、追加新 Key；
  - **换 API**：改接口地址/模型名、加新服务商、停掉旧服务商、换 Key——保存即生效，不用改代码；
  - 转发按**全局轮询**分散到各家各 Key；某把 Key 失败（401/403/429/5xx/超时）自动切下一把并冷却一段时间；
  - 「测试」按钮：对该服务商现存的 Key 各发一次极小的连通性请求，看哪把 Key 可用、报什么状态码；
  - 状态里只回传打码 Key（`sk-••••abcd`），完整 Key 只在服务端；保存时 Key 留空＝沿用旧的。
- **分时段**：开启后仅在指定时段开放；每条选周几（可多选）＋起止时间，按**北京时间**；支持跨午夜（如 22:00–02:00），起止相同视为全天。
- **使用次数**：每 IP 每日上限、全站每日上限（0 = 不限）；按北京时间自然日切。
- **地区（按使用者 IP 归属省）**：不限地区／仅限白名单省份（34 个省级行政区可勾）；白名单下无法识别省份的 IP 默认拒绝，可勾选「识别不到也放行」。
  归属地解析：先用 pconline（国内准，GBK），再试 ip-api（境外/兜底），结果缓存（命中 12 小时，未知 30 分钟）。
- **今日用量**：总次数、独立 IP 数、各省计数、Top IP。

### 接口清单

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/pool/status` | 公开：当前对本 IP 是否可用、不可用原因、次数余量 |
| POST | `/pool/chat` | 公开：`{messages, stream?, temperature?}` → 转发上游（SSE 原样透传）；模型/Key 由服务端定 |
| POST | `/pool/admin/login` | `{password}` → `{token, exp}`（12 小时；连错 5 次锁 60 秒） |
| GET | `/pool/admin/state` | 打码配置 + 今日用量 + Key 错误状态（需 `Authorization: Bearer <token>`） |
| PUT | `/pool/admin/config` | 保存配置（同上鉴权；Key 留空/打码＝沿用旧值） |
| POST | `/pool/admin/kill` | 一键关闭全部 |
| POST | `/pool/admin/test` | `{providerId}` 测该服务商 Key 连通性 |

错误返回统一 `{ ok:false, error:{ code, message } }`：
`pool_disabled`(403)／`pool_time`(403)／`pool_region`(403)／`pool_quota_ip`(429)／`pool_quota_total`(429)／`pool_empty`(503)／`pool_upstream`(502)／`bad_request`(400)／`bad_config`(400)。

## 二、CloudBase 云函数（待授权后部署）

2026-12-26 写入代码时 CloudBase 授权未通过（用户选「先写代码、暂不部署」），所以 `cloudbase/` 只写完入口，**没在云端联调过**。授权后按下面做：

1. 建文档型数据库集合 `pool_state`（集合不会自动创建）。
2. 复制核心：`cp server/pool/core.mjs server/pool/cloudbase/core.mjs`（`index.js` 里 `import { createPool } from './core.mjs'`）。
3. 以 `server/pool/cloudbase` 为函数目录部署 **HTTP 云函数**（Web 函数，Node 18，监听 9000，`scf_bootstrap` 已备好；依赖 `@cloudbase/node-sdk` 随包安装）。
4. 函数环境变量：`TCB_ENV`（环境 ID）、`CLOUDBASE_APIKEY`（服务端 API Key，用 `manageAppAuth(createApiKey)` 发）、首次初始化时加 `POOL_ADMIN_PASSWORD`。
5. 网关加路由（匿名可访问 `auth:false`）；CORS 由网关按安全域名回显，入口已传 `cors:false`，**不要**在函数里再设 `Access-Control-Allow-Origin`。
   把主站域名加进环境安全域名，否则浏览器跨域会被拦。
6. 部署后用 `/pool/status`、`/pool/admin/login` 各核一次；把最终地址填入 `src/core/apiPool.ts` 的 `POOL_API_BASE` 再升版。

> 注：函数包内入口、集合读写写法以当时 CloudBase 控制台/文档为准；若 SDK 版本行为有差异，只需调 `cloudbase/index.js` 里 `store.load/save` 约 20 行，`core.mjs` 不用动。

## 三、口径备忘

- 次数日切、时段判断统一按 **UTC+8（北京时间）**，不依赖服务器时区。
- 客户端传的 `model`、接口地址、Key 一律忽略；服务端只用自己的配置。
- 请求体上限 512 KB、消息最多 20 条、文本总量 ≤ 20 万字符；带图沿用 `image_url`（`http(s):` 或 `data:image/`）。
- 管理口令只存 scrypt 哈希；令牌是 HMAC-SHA256 签名（12 小时）；改口令会轮换签名密钥，旧令牌全部失效。
- 日志与响应不回传完整 Key；管理接口只返回打码配置、今日用量与 `keyErrors`（仅 Key ID、状态码、时间）。
- 地区限制依赖 `X-Forwarded-For`／`X-Real-IP`／socket 地址；直连公网时客户端可伪造这些头，**务必放在你自己的反代之后**并让反代覆写这两个头。
