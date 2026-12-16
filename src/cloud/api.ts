/**
 * 云服务报告读写层 —— WorkBuddy 账号登录后，报告按账号隔离保存。
 *
 * 安全边界在数据库 RLS（owner_id = auth.uid()，服务端强制），
 * 前端只负责：登录门禁、发请求、把错误变成人话。
 * 绝不伪造 owner_id、不用 localStorage 假身份、不手写 /.cloud/** 的 fetch。
 */
import { cloud } from './client';
import type { ReportItem } from '../core/report';

/** 未登录时抛出的标识，供 UI 区分「要登录」和「真出错」 */
export class SignInRequired extends Error {
  constructor() {
    super('请先使用 WorkBuddy 登录，才能保存报告到云端');
    this.name = 'SignInRequired';
  }
}

/** 当前是否已登录（后端会话为准） */
export async function hasSession(): Promise<boolean> {
  const { data: session, error } = await cloud.auth.getSession();
  return !error && !!session;
}

/** 已登录用户的显示名（WorkBuddy 可能不返回昵称，降级为「用户」） */
export async function displayName(): Promise<string> {
  const { data: session } = await cloud.auth.getSession();
  return session?.user?.name || '用户';
}

/**
 * 拉取当前账号的云端报告。
 * 未登录 → 抛 SignInRequired；表缺失等错误 → 抛原始错误供上层转成提示。
 * RLS 保证只能读到自己的那一行，前端不传 owner_id。
 */
export async function loadReport(): Promise<ReportItem[]> {
  const { data: session, error: sessErr } = await cloud.auth.getSession();
  if (sessErr || !session) throw new SignInRequired();

  const { data, error } = await cloud.database
    .from('reports')
    .select('items')
    .maybeSingle();
  if (error) throw error;
  if (!data || !Array.isArray((data as { items: unknown }).items)) return [];
  return (data as { items: ReportItem[] }).items;
}

/**
 * 保存当前账号的云端报告（每个账号一份文档）。
 * owner_id 由数据库 DEFAULT auth.uid() 填充，冲突时按 owner_id 更新——
 * 客户端始终不发送 owner_id。
 */
export async function saveReport(items: ReportItem[]): Promise<void> {
  const { data: session, error: sessErr } = await cloud.auth.getSession();
  if (sessErr || !session) throw new SignInRequired();

  const { error } = await cloud.database
    .from('reports')
    .upsert(
      {
        items,
        title: '法务测算报告',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'owner_id' },
    );
  if (error) throw error;
}

/** 发起 WorkBuddy 账号登录：同页跳转、回调回站点根路径、保留业务查询参数 */
export async function startSignIn(): Promise<void> {
  const back = new URL(location.href);
  back.pathname = '/';
  for (const key of ['code', 'state', 'provider']) back.searchParams.delete(key);
  const { data, error } = await cloud.auth.signInWithOAuth({
    provider: 'workbuddy',
    redirectTo: back.toString(),
  });
  if (error) throw error;
  if (data?.url) location.assign(data.url);
}

/** 退出登录 */
export async function endSession(): Promise<void> {
  const { error } = await cloud.auth.signOut();
  if (error) throw error;
}

/**
 * 启动时的回调分发：只在确实带 code/error 且 provider=workbuddy 时处理回调，
 * 普通访问一律走 getSession 恢复会话。必须在任何路由守卫之前调用。
 * 成功后清掉 code/state/provider，但保留 sharecode 等业务参数。
 */
export async function restoreAuth(): Promise<{ signedIn: boolean; name: string; error?: string }> {
  const url = new URL(location.href);
  const hasCallback = url.searchParams.has('code') || url.searchParams.has('error');

  if (hasCallback) {
    const provider = url.searchParams.get('provider');
    if (provider !== 'workbuddy') {
      return { signedIn: false, name: '', error: '授权回调缺少有效的登录方式，请重新登录' };
    }
    if (typeof cloud.auth.handleWorkBuddyCallback !== 'function') {
      return { signedIn: false, name: '', error: '暂时无法完成登录，请稍后再试' };
    }
    const { data: session, error } = await cloud.auth.handleWorkBuddyCallback();
    if (error) return { signedIn: false, name: '', error: error.message };

    for (const key of ['code', 'state', 'provider']) url.searchParams.delete(key);
    history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    return { signedIn: !!session, name: session?.user?.name || '用户' };
  }

  const { data: session, error } = await cloud.auth.getSession();
  return {
    signedIn: !error && !!session,
    name: session?.user?.name || '用户',
  };
}
