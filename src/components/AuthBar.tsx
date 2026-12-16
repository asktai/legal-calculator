/**
 * 登录条 —— WorkBuddy 账号登录入口 + 云同步状态提示。
 * 未登录时计算器照常使用，报告只在本机会话内；登录后报告自动保存到账号下。
 */
import { useState } from 'react';
import { endSession, startSignIn } from '../cloud/api';

export type SyncStatus = 'local' | 'cloud' | 'saving' | 'error';

interface Props {
  /** App 启动时 restoreAuth 的结果：回调已换取会话、URL 已清理 */
  initialSignedIn: boolean;
  initialName: string;
  authError?: string;
  /** 登录状态变化告知上层（用于报告读写分支） */
  onSignedInChange: (signedIn: boolean) => void;
  syncStatus: SyncStatus;
  syncMessage?: string;
}

export function AuthBar({
  initialSignedIn,
  initialName,
  authError,
  onSignedInChange,
  syncStatus,
  syncMessage,
}: Props) {
  const [signedIn, setSignedIn] = useState(initialSignedIn);
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(authError ?? '');

  const handleSignIn = async () => {
    setBusy(true);
    setErr('');
    try {
      await startSignIn(); // 成功时会同页跳转，下面的状态不会执行到
    } catch (e) {
      setErr(e instanceof Error ? e.message : '登录未成功，请重试');
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    setErr('');
    try {
      await endSession();
      setSignedIn(false);
      setName('');
      onSignedInChange(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : '退出未成功，请重试');
    } finally {
      setBusy(false);
    }
  };

  const syncText =
    syncStatus === 'cloud'
      ? '报告已自动保存到云端'
      : syncStatus === 'saving'
        ? '正在保存…'
        : syncStatus === 'error'
          ? `云同步失败：${syncMessage ?? '未知原因'}`
          : '登录后报告自动上云，换设备也能恢复';

  return (
    <div className="auth-bar">
      <div className="auth-line">
        {signedIn ? (
          <>
            <span className="auth-user" title="已使用 WorkBuddy 登录">
              <span className="auth-dot" /> {name}
            </span>
            <button className="auth-btn" onClick={handleSignOut} disabled={busy}>
              退出
            </button>
          </>
        ) : (
          <button className="auth-btn auth-btn-primary" onClick={handleSignIn} disabled={busy}>
            使用 WorkBuddy 登录
          </button>
        )}
      </div>
      <div className={`auth-sync${syncStatus === 'error' ? ' auth-sync-error' : ''}`}>{syncText}</div>
      {err && <div className="auth-sync auth-sync-error">{err}</div>}
    </div>
  );
}
