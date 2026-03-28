/**
 * Dashboard Event Bus
 * In-process pub/sub for container and agent observability events.
 * Fire-and-forget — if no subscribers, events are silently discarded.
 */
import { EventEmitter } from 'events';

export interface DashboardEvent {
  type: string; // 'container:start' | 'container:end' | 'agent:thinking' | 'agent:tool_use' | 'agent:tool_result' | 'agent:text' | 'container:output'
  group: string; // group folder name
  groupName: string; // human-readable group name
  chatJid: string;
  timestamp: string; // ISO 8601
  data: Record<string, unknown>;
}

export const dashboardBus = new EventEmitter();
dashboardBus.setMaxListeners(50);

export function emitDashboardEvent(event: DashboardEvent): void {
  dashboardBus.emit('event', event);
}
