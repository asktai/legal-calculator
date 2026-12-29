#!/usr/bin/env node
/**
 * 站长共享 API 池 · 自托管入口（单进程，零第三方依赖）
 *
 * 用法：
 *   node server/pool/server.mjs                          # 启动，默认 127.0.0.1:8787，数据存 server/pool/data/pool.json
 *   node server/pool/server.mjs --port=9000 --host=0.0.0.0
 *   node server/pool/server.mjs --data=D:/pool/pool.json
 *   node server/pool/server.mjs --set-password=新口令     # 改管理口令（改完退出）
 *   POOL_ADMIN_PASSWORD=xxx node server/pool/server.mjs  # 首次初始化时指定管理口令
 *
 * 说明：
 * - 首次启动没设口令时，会随机生成一个管理口令并只在控制台打印一次（服务端只存哈希）。
 * - 口令是「在网页端隐藏管理页里登录」用的：页面地址 = 网页版地址 + `?pool=<本服务地址>&admin=pool`。
 * - 部署到公网须放在 HTTPS 反向代理之后（页面是 https，接口是 http 会被浏览器当混合内容拦掉）。
 */

import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPool, createFileStore, setAdminPasswordInState } from './core.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function arg(name, fallback = '') {
  const hit = process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  if (hit === `--${name}`) return '1';
  return hit.slice(`--${name}=`.length);
}

const PORT = Number(arg('port', process.env.PORT || 8787)) || 8787;
const HOST = arg('host', process.env.HOST || '127.0.0.1');
const DATA_FILE = path.resolve(arg('data', process.env.POOL_DATA || path.join(HERE, 'data', 'pool.json')));

if (arg('help') || process.argv.includes('-h')) {
  console.log('用法：node server/pool/server.mjs [--port=8787] [--host=127.0.0.1] [--data=数据文件] [--set-password=新口令]');
  process.exit(0);
}

const store = createFileStore(DATA_FILE);

// 改管理口令：改完即退出
const newPwd = arg('set-password', '');
if (newPwd) {
  if (newPwd === '1' || newPwd.length < 6) {
    console.error('新口令至少 6 位：node server/pool/server.mjs --set-password=你的新口令');
    process.exit(1);
  }
  const st = (await store.load()) || { config: {}, usage: { day: '', total: 0, byIp: {}, byProvince: {} } };
  setAdminPasswordInState(st, newPwd);
  await store.save(st);
  console.log(`已更新管理口令（${DATA_FILE}）；之前登录的管理页会自动失效，请重新登录。`);
  process.exit(0);
}

const pool = createPool({
  store,
  cors: true,
  adminPassword: process.env.POOL_ADMIN_PASSWORD || '',
});
await pool.ready;

const server = http.createServer((req, res) => {
  void pool.handle(req, res);
});

server.on('error', (e) => {
  if (e && e.code === 'EADDRINUSE') {
    console.error(`端口 ${PORT} 已被占用：换一个 --port，或先停掉占用它的进程。`);
  } else {
    console.error('服务启动失败：', e && e.message ? e.message : e);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log('站长共享 API 池 已启动');
  console.log(`  本机地址：http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}`);
  console.log(`  数据文件：${DATA_FILE}`);
  if (pool.initialPassword) {
    console.log(`  管理口令（只显示这一次，请记好）：${pool.initialPassword}`);
  } else {
    console.log('  管理口令：已设置过（忘了就用 --set-password 重设）');
  }
  console.log('  打开管理页：网页版地址后加 ?pool=本服务地址&admin=pool');
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 800).unref();
  });
}
