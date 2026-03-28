import { useEffect, useRef, useState } from 'react';
import type { DashboardEvent } from '../types';

interface Props {
  events: DashboardEvent[];
  groupFilter: string | null;
}

function eventIcon(type: string): string {
  switch (type) {
    case 'agent:thinking': return '\u{1F4AD}';
    case 'agent:tool_use': return '\u{1F527}';
    case 'agent:tool_result': return '\u2705';
    case 'agent:text': return '\u{1F4AC}';
    case 'container:start': return '\u25B6';
    case 'container:end': return '\u23F9';
    default: return '\u2022';
  }
}

function eventLabel(type: string): string {
  return type.replace('agent:', '').replace('container:', '');
}

function eventContent(event: DashboardEvent): string {
  const d = event.data;
  switch (event.type) {
    case 'agent:thinking':
      return (d.text as string) || '';
    case 'agent:tool_use':
      return `${d.name}${d.input ? ` ${JSON.stringify(d.input).slice(0, 200)}` : ''}`;
    case 'agent:tool_result': {
      const output = (d.output as string) || '';
      return `${d.name}${output ? `: ${output.slice(0, 200)}` : ''}`;
    }
    case 'agent:text':
      return (d.text as string) || '';
    case 'container:start':
      return `Started ${d.containerName || ''}`;
    case 'container:end':
      return `Exited (code ${d.exitCode}, ${Math.round((d.duration as number) / 1000)}s)`;
    default:
      return JSON.stringify(d).slice(0, 200);
  }
}

function formatTime(ts: string): string {
  try {
    return new Date(ts).toLocaleTimeString();
  } catch {
    return ts;
  }
}

export function EventStream({ events, groupFilter }: Props) {
  const endRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);

  const filtered = groupFilter
    ? events.filter((e) => e.chatJid === groupFilter || e.group === groupFilter)
    : events;

  useEffect(() => {
    if (autoScroll) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [filtered.length, autoScroll]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 50;
    setAutoScroll(atBottom);
  };

  if (filtered.length === 0) {
    return (
      <div className="event-stream empty">
        <p>No events yet. Send a prompt or wait for activity.</p>
      </div>
    );
  }

  return (
    <div className="event-stream" ref={containerRef} onScroll={handleScroll}>
      {filtered.map((event, i) => (
        <div key={i} className={`event-row event-${event.type.replace(':', '-')}`}>
          <span className="event-time">{formatTime(event.timestamp)}</span>
          <span className="event-group">{event.groupName}</span>
          <span className="event-icon">{eventIcon(event.type)}</span>
          <span className="event-label">{eventLabel(event.type)}</span>
          <span className="event-content">{eventContent(event)}</span>
        </div>
      ))}
      <div ref={endRef} />
    </div>
  );
}
