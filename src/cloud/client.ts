/**
 * 云服务客户端单例 —— 全应用只初始化一次，Auth / Database 共用同一实例。
 * SDK 只走 npm 包（本项目有 Vite 构建步骤），不手写 /.cloud/** 的 fetch。
 */
import { createWorkBuddyCloud } from '@tencent-ai/workbuddy-cloud-sdk';
import { CLOUD_CONFIG } from './config';
import type { ReportItem } from '../core/report';

/**
 * 最小 schema 类型：只声明本项目用到的 reports 表。
 * 传泛型后 database.from('reports') 的增删改查都有正确行类型，
 * 避免无 schema 时推断成 never[] 而不得不写类型断言。
 */
export interface AppDatabase {
  public: {
    Tables: {
      reports: {
        Row: {
          id: number;
          owner_id: string;
          title: string;
          items: ReportItem[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          owner_id?: string;
          title?: string;
          items: ReportItem[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          items?: ReportItem[];
          updated_at?: string;
        };
      };
    };
  };
}

export const cloud = createWorkBuddyCloud<AppDatabase>({
  endpoint: CLOUD_CONFIG.endpoint,
  oauthRelayBaseUrl: CLOUD_CONFIG.oauthRelayBaseUrl,
  publishableKey: CLOUD_CONFIG.publishableKey,
});
