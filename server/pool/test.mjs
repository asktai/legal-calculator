/**
 * 站长共享 API 池 · 核心自测（零依赖，node server/pool/test.mjs 直接跑）
 *
 * 起一个本地假上游（OpenAI 兼容 /chat/completions）＋一个内存 store 的池服务，
 * 把规则逐条过一遍：登录鉴权、打码保存、Key 轮询/失败切换/冷却、流式转发、
 * 次数（按 IP / 全站）、一键关闭、分时段、省份白名单、配置校验。
 */

import http from 'node:http';
import assert from 'node:assert/strict';
import { createPool, createMemoryStore, timeAllowed, normalizeProvince } from './core.mjs';

const ADMIN_PW = 'test-pw-123456';

/* ── 假上游 ─────────────────────────────────────────────── */

const mockLog = [];
const mock = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const url = req.url || '';
    let body = {};
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    } catch {
      /* ignore */
    }
    const auth = String(req.headers.authorization || '');
    mockLog.push({ url, auth, model: body.model, stream: body.stream });

    if (url.startsWith('/rate/')) {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end('{"error":{"message":"rate limited"}}');
      return;
    }
    if (url.startsWith('/badkey/') && auth !== 'Bearer good-key') {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end('{"error":{"message":"invalid api key"}}');
      return;
    }
    if (!url.endsWith('/chat/completions')) {
      res.writeHead(404, { 'Content-Type': 'text/html' });
      res.end('<html>not found</html>');
      return;
    }
    if (body.stream === false) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '整段回复' } }] }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' });
    res.write('data: {"choices":[{"delta":{"content":"第一段"}}]}\n\n');
    res.write('data: {"choices":[{"delta":{"content":"第二段"}}]}\n\n');
    res.write('data: [DONE]\n\n');
    res.end();
  });
});
await new Promise((r) => mock.listen(0, '127.0.0.1', r));
const mockPort = mock.address().port;
const mockBase = `http://127.0.0.1:${mockPort}`;

/* ── 池服务 ─────────────────────────────────────────────── */

const GEO = { '1.1.1.1': '广东', '2.2.2.2': '北京' };
const store = createMemoryStore();
const pool = createPool({
  store,
  cors: true,
  adminPassword: ADMIN_PW,
  geo: async (ip) => GEO[ip] || '',
});
await pool.ready;
const srv = http.createServer((req, res) => void pool.handle(req, res));
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;

let passed = 0;
function ok(name) {
  passed += 1;
  console.log(`  ✓ ${name}`);
}

async function api(method, p, { body, token, ip, origin } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  if (ip) headers['X-Forwarded-For'] = ip;
  if (origin) headers.Origin = origin;
  const r = await fetch(base + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* SSE / 非 JSON */
  }
  return { status: r.status, json, text, headers: r.headers };
}

try {
  /* 1. 未登录不可读管理状态；错口令 401 */
  assert.equal((await api('GET', '/pool/admin/state')).status, 401);
  assert.equal((await api('POST', '/pool/admin/login', { body: { password: 'wrong' } })).status, 401);
  const login = await api('POST', '/pool/admin/login', { body: { password: ADMIN_PW } });
  assert.equal(login.status, 200);
  assert.ok(login.json.token);
  const token = login.json.token;
  ok('管理登录：错口令 401，对口令发令牌；无令牌读状态 401');

  /* 2. 初始状态：空池不可用 */
  let st = (await api('GET', '/pool/status', { ip: '9.9.9.9' })).json;
  assert.equal(st.available, false);
  assert.equal(st.reason, 'empty');
  ok('空池：status 报 reason=empty（未配置 API 不可用）');

  /* 3. 离线 Key 打码、写入配置后不回传完整 Key */
  const put1 = await api('PUT', '/pool/admin/config', {
    token,
    body: {
      providers: [{ name: '假厂商A', baseUrl: `${mockBase}/ok`, model: 'm-test', enabled: true, keys: [{ key: 'sk-good-123456' }] }],
    },
  });
  assert.equal(put1.status, 200);
  assert.ok(!put1.text.includes('sk-good-123456'), '管理端返回不能含完整 Key');
  assert.ok(put1.json.config.providers[0].keys[0].hint.includes('••'));
  const pidA = put1.json.config.providers[0].id;
  const keyA = put1.json.config.providers[0].keys[0].id;
  ok('保存配置：完整 Key 不回传（只给打码 hint）');

  /* 4. 池可用 + 流式转发 */
  st = (await api('GET', '/pool/status', { ip: '9.9.9.9' })).json;
  assert.equal(st.available, true);
  assert.equal(st.reason, null);
  assert.equal(st.perIp.limit, 20);
  assert.equal(st.perIp.left, 20);

  mockLog.length = 0;
  const chat = await api('POST', '/pool/chat', {
    ip: '9.9.9.9',
    body: { messages: [{ role: 'user', content: '你好' }], model: '客户端乱填的模型', stream: true },
  });
  assert.equal(chat.status, 200);
  assert.ok(chat.headers.get('content-type').includes('text/event-stream'));
  assert.ok(chat.text.includes('第一段') && chat.text.includes('第二段'));
  assert.equal(mockLog.length, 1);
  assert.equal(mockLog[0].model, 'm-test', '服务端强制用池里配的模型');
  assert.equal(mockLog[0].auth, 'Bearer sk-good-123456');
  st = (await api('GET', '/pool/status', { ip: '9.9.9.9' })).json;
  assert.equal(st.perIp.used, 1);
  assert.equal(st.perIp.left, 19);
  assert.equal(st.total.used, 1);
  ok('流式转发：SSE 原样透传、服务端强制模型、记 1 次用量');

  /* 5. 按 IP 每日次数 */
  await api('PUT', '/pool/admin/config', { token, body: { quota: { perIpDaily: 1, totalDaily: 0 } } });
  st = (await api('GET', '/pool/status', { ip: '9.9.9.9' })).json;
  assert.equal(st.available, false);
  assert.equal(st.reason, 'quota_ip');
  const blocked = await api('POST', '/pool/chat', { ip: '9.9.9.9', body: { messages: [{ role: 'user', content: '再来' }] } });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.json.error.code, 'pool_quota_ip');
  const otherIp = await api('POST', '/pool/chat', { ip: '8.8.4.4', body: { messages: [{ role: 'user', content: '换个 IP' }] } });
  assert.equal(otherIp.status, 200);
  ok('按 IP 限次：该 IP 第 2 次 429 pool_quota_ip，换 IP 放行');

  /* 6. 全站每日总次数 */
  const usedTotal = (await api('GET', '/pool/status', { ip: '7.7.7.7' })).json.total.used;
  assert.equal(usedTotal, 2);
  await api('PUT', '/pool/admin/config', { token, body: { quota: { perIpDaily: 0, totalDaily: usedTotal } } });
  st = (await api('GET', '/pool/status', { ip: '7.7.7.7' })).json;
  assert.equal(st.reason, 'quota_total');
  const blocked2 = await api('POST', '/pool/chat', { ip: '7.7.7.7', body: { messages: [{ role: 'user', content: '总次数尽' }] } });
  assert.equal(blocked2.status, 429);
  assert.equal(blocked2.json.error.code, 'pool_quota_total');
  ok('全站总次数：达上限后 429 pool_quota_total');

  /* 7. 一键关闭全部 + 恢复 */
  const kill = await api('POST', '/pool/admin/kill', { token });
  assert.equal(kill.json.enabled, false);
  st = (await api('GET', '/pool/status', { ip: '7.7.7.7' })).json;
  assert.equal(st.available, false);
  assert.equal(st.reason, 'disabled');
  const off = await api('POST', '/pool/chat', { ip: '7.7.7.7', body: { messages: [{ role: 'user', content: '关了' }] } });
  assert.equal(off.status, 403);
  assert.equal(off.json.error.code, 'pool_disabled');
  await api('PUT', '/pool/admin/config', { token, body: { enabled: true, quota: { perIpDaily: 0, totalDaily: 0 } } });
  st = (await api('GET', '/pool/status', { ip: '7.7.7.7' })).json;
  assert.equal(st.available, true);
  ok('一键关闭全部：立即 403 pool_disabled；重新开启后恢复');

  /* 8. 分时段 */
  const nowD = new Date(Date.now() + 8 * 3600_000);
  const dow = nowD.getUTCDay();
  const other = (dow + 1) % 7;
  await api('PUT', '/pool/admin/config', { token, body: { time: { enabled: true, windows: [{ days: [other], start: '00:00', end: '23:59' }] } } });
  st = (await api('GET', '/pool/status', { ip: '7.7.7.7' })).json;
  assert.equal(st.reason, 'time');
  const offTime = await api('POST', '/pool/chat', { ip: '7.7.7.7', body: { messages: [{ role: 'user', content: '时段外' }] } });
  assert.equal(offTime.status, 403);
  assert.equal(offTime.json.error.code, 'pool_time');
  await api('PUT', '/pool/admin/config', { token, body: { time: { enabled: true, windows: [{ days: [dow], start: '00:00', end: '23:59' }] } } });
  st = (await api('GET', '/pool/status', { ip: '7.7.7.7' })).json;
  assert.equal(st.available, true);
  // 单元口径：跨午夜 / 全天 / 关闭
  const tAt = (iso) => Date.parse(iso);
  assert.equal(timeAllowed({ enabled: false, windows: [] }, 0), true);
  assert.equal(timeAllowed({ enabled: true, windows: [] }, 0), false);
  assert.equal(timeAllowed({ enabled: true, windows: [{ days: [5], start: '22:00', end: '02:00' }] }, tAt('2026-12-25T15:00:00Z')), true, '周五 23:00 北京时间');
  assert.equal(timeAllowed({ enabled: true, windows: [{ days: [5], start: '22:00', end: '02:00' }] }, tAt('2026-12-25T17:30:00Z')), true, '周六 01:30 北京时间仍属周五跨午夜');
  assert.equal(timeAllowed({ enabled: true, windows: [{ days: [5], start: '22:00', end: '02:00' }] }, tAt('2026-12-25T19:00:00Z')), false, '周六 03:00 结束');
  assert.equal(timeAllowed({ enabled: true, windows: [{ days: [0], start: '09:00', end: '09:00' }] }, tAt('2026-12-27T05:00:00Z')), true, '起止相同视为全天');
  ok('分时段：时段外 403 pool_time；跨午夜 / 全天口径正确');

  /* 9. 地区（省份白名单，按 IP） */
  await api('PUT', '/pool/admin/config', { token, body: { time: { enabled: false, windows: [] }, region: { mode: 'whitelist', provinces: ['广东'], allowUnknown: false } } });
  assert.equal((await api('GET', '/pool/status', { ip: '1.1.1.1' })).json.available, true);
  assert.equal((await api('GET', '/pool/status', { ip: '2.2.2.2' })).json.reason, 'region');
  assert.equal((await api('GET', '/pool/status', { ip: '3.3.3.3' })).json.reason, 'region');
  const regBlock = await api('POST', '/pool/chat', { ip: '2.2.2.2', body: { messages: [{ role: 'user', content: '北京' }] } });
  assert.equal(regBlock.status, 403);
  assert.equal(regBlock.json.error.code, 'pool_region');
  const gdChat = await api('POST', '/pool/chat', { ip: '1.1.1.1', body: { messages: [{ role: 'user', content: '广东' }] } });
  assert.equal(gdChat.status, 200);
  await api('PUT', '/pool/admin/config', { token, body: { region: { mode: 'whitelist', provinces: ['广东'], allowUnknown: true } } });
  assert.equal((await api('GET', '/pool/status', { ip: '3.3.3.3' })).json.available, true);
  const stateNow = (await api('GET', '/pool/admin/state', { token })).json;
  assert.equal(stateNow.usage.byProvince['广东'], 1, '广东 IP 的用量记入省份统计');
  ok('省份白名单：广东放行、北京 403；未知省份默认拒、可勾选放行；用量按省统计');

  /* 10. 前缀归一化 */
  assert.equal(normalizeProvince('广东省'), '广东');
  assert.equal(normalizeProvince('内蒙古自治区'), '内蒙古');
  assert.equal(normalizeProvince('广西壮族自治区'), '广西');
  assert.equal(normalizeProvince('新疆维吾尔自治区'), '新疆');
  assert.equal(normalizeProvince('香港特别行政区'), '香港');
  assert.equal(normalizeProvince('北京'), '北京');
  assert.equal(normalizeProvince('California'), '');
  ok('省份名归一化：全称 / 短名都归到 34 个省级短名');

  /* 11. 留空/打码 = 沿用旧 Key；改 Key 才替换；打码不泄漏 */
  const stBefore = (await api('GET', '/pool/admin/state', { token })).json;
  const providersEcho = stBefore.config.providers.map((p) => ({ ...p, keys: p.keys.map((k) => ({ id: k.id, key: '', enabled: k.enabled })) }));
  const putKeep = await api('PUT', '/pool/admin/config', { token, body: { providers: providersEcho } });
  assert.equal(putKeep.status, 200);
  const chatKeep = await api('POST', '/pool/chat', { ip: '1.1.1.1', body: { messages: [{ role: 'user', content: '沿用旧 Key' }] } });
  assert.equal(chatKeep.status, 200);
  ok('编辑其他配置时不重填 Key：留空沿用旧 Key，池照常可用');

  /* 12. Key 失败切换 + 冷却 */
  const putFail = await api('PUT', '/pool/admin/config', {
    token,
    body: {
      region: { mode: 'all', provinces: [], allowUnknown: false },
      providers: [
        {
          name: '坏Key厂商',
          baseUrl: `${mockBase}/badkey`,
          model: 'm-bad',
          enabled: true,
          keys: [{ key: 'bad-key-1' }, { key: 'good-key' }],
        },
      ],
    },
  });
  assert.equal(putFail.status, 200);
  mockLog.length = 0;
  const failChat = await api('POST', '/pool/chat', { ip: '6.6.6.6', body: { messages: [{ role: 'user', content: '试切换' }] } });
  assert.equal(failChat.status, 200);
  assert.ok(failChat.text.includes('第一段'), '换到好 Key 后流式成功');
  assert.equal(mockLog.length, 2, '先试第一把失败(401)，再切第二把成功');
  const stAfterFail = (await api('GET', '/pool/admin/state', { token })).json;
  assert.equal(Object.keys(stAfterFail.keyErrors).length, 1);
  assert.equal(Object.values(stAfterFail.keyErrors)[0].status, 401);
  // 下一次请求应优先用没进冷却的好 Key
  mockLog.length = 0;
  const failChat2 = await api('POST', '/pool/chat', { ip: '6.6.6.6', body: { messages: [{ role: 'user', content: '冷却后优先好 Key' }] } });
  assert.equal(failChat2.status, 200);
  assert.equal(mockLog.length, 1);
  assert.equal(mockLog[0].auth, 'Bearer good-key');
  ok('Key 失败自动切下一把；失败 Key 进冷却，下次优先健康 Key');

  /* 13. 多 Key 轮询 + 多厂商 + 连通性测试 */
  const putRot = await api('PUT', '/pool/admin/config', {
    token,
    body: {
      providers: [
        { name: '轮询A', baseUrl: `${mockBase}/ok`, model: 'mA', enabled: true, keys: [{ key: 'rot-key-1' }, { key: 'rot-key-2' }] },
        { name: '轮询B', baseUrl: `${mockBase}/ok`, model: 'mB', enabled: true, keys: [{ key: 'rot-key-3' }] },
      ],
    },
  });
  const rotIds = putRot.json.config.providers.map((p) => p.id);
  mockLog.length = 0;
  for (let i = 0; i < 3; i++) {
    const r = await api('POST', '/pool/chat', { ip: '5.5.5.5', body: { messages: [{ role: 'user', content: `轮询${i}` }] } });
    assert.equal(r.status, 200);
  }
  const auths = mockLog.map((m) => m.auth);
  assert.equal(new Set(auths).size, 3, `三把 Key 应被轮流用到：${auths.join(', ')}`);
  const testRes = await api('POST', '/pool/admin/test', { token, body: { providerId: rotIds[0] } });
  assert.equal(testRes.status, 200);
  assert.equal(testRes.json.ok, true);
  assert.equal(testRes.json.results.length, 2);
  ok('多家厂商 × 多把 Key 全局轮询；管理台可测连通性');

  /* 14. 非流式也透传 */
  const nonStream = await api('POST', '/pool/chat', { ip: '5.5.5.5', body: { messages: [{ role: 'user', content: '非流式' }], stream: false } });
  assert.equal(nonStream.status, 200);
  assert.ok(nonStream.text.includes('整段回复'));
  ok('非流式请求原样透传整段 JSON');

  /* 15. 配置校验与坏请求 */
  const badCfg = await api('PUT', '/pool/admin/config', { token, body: { providers: [{ name: 'x', baseUrl: 'ftp://nope', model: 'm', keys: [{ key: 'abcd' }] }] } });
  assert.equal(badCfg.status, 400);
  assert.equal(badCfg.json.error.code, 'bad_config');
  const badChat = await api('POST', '/pool/chat', { ip: '5.5.5.5', body: { messages: [] } });
  assert.equal(badChat.status, 400);
  const badMsg = await api('POST', '/pool/chat', { ip: '5.5.5.5', body: { messages: [{ role: 'hacker', content: 'x' }] } });
  assert.equal(badMsg.status, 400);
  ok('配置校验（非法地址 400 bad_config）与坏消息（400 bad_request）被拦');

  /* 16. CORS 只给白名单来源 */
  const pre = await api('OPTIONS', '/pool/chat', { origin: 'https://legal-calculator-suite.app.workbuddy.host' });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), 'https://legal-calculator-suite.app.workbuddy.host');
  const preBad = await api('OPTIONS', '/pool/chat', { origin: 'https://evil.example.com' });
  assert.equal(preBad.headers.get('access-control-allow-origin'), null);
  ok('CORS：只回显白名单来源，陌生来源不给跨域头');

  console.log(`\n全部通过：${passed} 组`);
} catch (e) {
  console.error('\n✗ 自测失败：', e && e.stack ? e.stack : e);
  process.exitCode = 1;
} finally {
  srv.close();
  mock.close();
  // 等一拍让挂起的异步保存跑完
  await new Promise((r) => setTimeout(r, 60));
}
