/**
 * 站长共享 API 池 · CloudBase HTTP 云函数入口（端口 9000）
 *
 * ⚠ 状态：代码已写好，但尚未在 CloudBase 上联调部署（2026-12-26：CloudBase 授权未通过，用户选「先写代码、暂不部署」）。
 * 授权后的部署步骤见 ../README.md「二、CloudBase 云函数（待授权）」一节；部署前需把 ../core.mjs 复制到本目录。
 *
 * 形态：CloudBase HTTP 函数（Web 函数）——标准 Node http 服务监听 9000，核心逻辑复用 ../core.mjs。
 * 存储：云数据库文档型集合 pool_state（单文档 _id = 'state'，字段 state 存整份状态）；集合须先手工建好。
 * 凭据：@cloudbase/node-sdk 走显式凭据（环境变量 CLOUDBASE_APIKEY 服务端 API Key，或腾讯云 SecretId/SecretKey）+ TCB_ENV。
 * CORS：经 HTTP 网关访问时由网关按安全域名填 Access-Control-Allow-Origin，本入口传 cors: false 不重复设置；
 *       若直连函数地址（不经网关）再改成 cors: true。
 */

import http from 'node:http';
import tcb from '@cloudbase/node-sdk';
import { createPool } from './core.mjs';

const COLLECTION = 'pool_state';
const DOC_ID = 'state';

const app = tcb.init({
  env: process.env.TCB_ENV,
  accessKey: process.env.CLOUDBASE_APIKEY || undefined,
});
const db = app.database();

const store = {
  async load() {
    const r = await db.collection(COLLECTION).doc(DOC_ID).get();
    const rows = Array.isArray(r && r.data) ? r.data : r && r.data ? [r.data] : [];
    const row = rows[0];
    return row && row.state ? row.state : null;
  },
  async save(state) {
    await db
      .collection(COLLECTION)
      .doc(DOC_ID)
      .set({ state, updatedAt: Date.now() });
  },
};

const pool = createPool({
  store,
  cors: false,
  adminPassword: process.env.POOL_ADMIN_PASSWORD || '',
});
await pool.ready;
if (pool.initialPassword) {
  // 首次初始化且没给 POOL_ADMIN_PASSWORD：随机口令只出现在函数日志里（请立刻改设环境变量或记下它）
  console.log('[pool] 首次初始化，随机管理口令：', pool.initialPassword);
}

const server = http.createServer((req, res) => {
  void pool.handle(req, res);
});

server.listen(9000, '0.0.0.0', () => {
  console.log('[pool] CloudBase HTTP 函数已监听 9000');
});
