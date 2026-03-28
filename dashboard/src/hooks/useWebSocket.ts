import { useCallback, useEffect, useRef, useState } from 'react';
import type { DashboardEvent, GroupStatus, WsMessage } from '../types';

const MAX_EVENTS = 500;
const RECONNECT_DELAY = 2000;

export function useWebSocket(authToken?: string) {
  const [events, setEvents] = useState<DashboardEvent[]>([]);
  const [groups, setGroups] = useState<GroupStatus[]>([]);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout>;

    function connect() {
      if (closed) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const tokenParam = authToken ? `?token=${authToken}` : '';
      const ws = new WebSocket(`${protocol}//${window.location.host}${tokenParam}`);
      wsRef.current = ws;

      ws.onopen = () => setConnected(true);

      ws.onmessage = (e) => {
        try {
          const msg: WsMessage = JSON.parse(e.data);
          if (msg.kind === 'snapshot') {
            setGroups(msg.groups);
          } else if (msg.kind === 'event') {
            setEvents((prev) => {
              const next = [...prev, msg];
              return next.length > MAX_EVENTS ? next.slice(-MAX_EVENTS) : next;
            });
            // Update group active status from container events
            if (msg.type === 'container:start' || msg.type === 'container:end') {
              setGroups((prev) =>
                prev.map((g) =>
                  g.jid === msg.chatJid
                    ? { ...g, active: msg.type === 'container:start' }
                    : g,
                ),
              );
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        setConnected(false);
        wsRef.current = null;
        if (!closed) {
          reconnectTimer = setTimeout(connect, RECONNECT_DELAY);
        }
      };

      ws.onerror = () => ws.close();
    }

    connect();

    return () => {
      closed = true;
      clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [authToken]);

  const subscribe = useCallback((group?: string) => {
    wsRef.current?.send(JSON.stringify({ type: 'subscribe', group }));
  }, []);

  const clearEvents = useCallback(() => setEvents([]), []);

  return { events, groups, connected, subscribe, clearEvents };
}
