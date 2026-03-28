export interface GroupStatus {
  jid: string;
  name: string;
  folder: string;
  isMain: boolean;
  active: boolean;
  idleWaiting: boolean;
  containerName: string | null;
  pendingMessages: boolean;
  pendingTasks: number;
}

export interface DashboardEvent {
  kind: 'event';
  type: string; // 'prompt:sent' | 'container:start' | 'container:end' | 'agent:thinking' | 'agent:tool_use' | 'agent:tool_result' | 'agent:text'
  group: string;
  groupName: string;
  chatJid: string;
  timestamp: string;
  data: Record<string, unknown>;
}

export interface SnapshotMessage {
  kind: 'snapshot';
  groups: GroupStatus[];
}

export type WsMessage = DashboardEvent | SnapshotMessage;
