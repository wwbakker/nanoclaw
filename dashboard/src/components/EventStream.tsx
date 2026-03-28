import { useEffect, useRef, useState } from 'react';
import type { DashboardEvent } from '../types';

interface Props {
  events: DashboardEvent[];
  groupFilter: string | null;
}

function eventIcon(type: string): string {
  switch (type) {
    case 'prompt:sent': return '\u{1F4E4}';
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
  if (type === 'prompt:sent') return 'prompt';
  return type.replace('agent:', '').replace('container:', '');
}

/** Format a tool input value for display. */
function formatInputValue(value: unknown): string {
  if (typeof value === 'string') {
    // Truncate long strings
    return value.length > 120 ? value.slice(0, 120) + '\u2026' : value;
  }
  if (typeof value === 'boolean' || typeof value === 'number') {
    return String(value);
  }
  const s = JSON.stringify(value);
  return s.length > 120 ? s.slice(0, 120) + '\u2026' : s;
}

/** Render tool_use input as structured key-value pairs. */
function ToolUseContent({ name, input }: { name: string; input: Record<string, unknown> }) {
  // Filter out the nested "type" key that mirrors the tool name
  const entries = Object.entries(input).filter(
    ([k, v]) => k !== 'type' && v !== undefined && v !== null && v !== '',
  );

  return (
    <span className="tool-use-content">
      <span className="tool-name">{name}</span>
      {entries.length > 0 && (
        <div className="tool-params">
          {entries.map(([key, value]) => (
            <span key={key} className="tool-param">
              <span className="tool-param-key">{key}</span>
              <span className="tool-param-value">{formatInputValue(value)}</span>
            </span>
          ))}
        </div>
      )}
    </span>
  );
}

function EventContent({ event }: { event: DashboardEvent }) {
  const d = event.data;

  switch (event.type) {
    case 'prompt:sent':
      return <span className="event-content prompt-text-content">{(d.text as string) || ''}</span>;
    case 'agent:thinking':
      return <span className="event-content">{(d.text as string) || ''}</span>;
    case 'agent:tool_use':
      return (
        <span className="event-content">
          <ToolUseContent name={d.name as string} input={(d.input as Record<string, unknown>) ?? {}} />
        </span>
      );
    case 'agent:tool_result': {
      const output = (d.output as string) || '';
      return (
        <span className="event-content">
          <span className="tool-name">{d.name as string}</span>
          {output && <span className="tool-result-output">{output.slice(0, 300)}</span>}
        </span>
      );
    }
    case 'agent:text':
      return <span className="event-content">{(d.text as string) || ''}</span>;
    case 'container:start':
      return <span className="event-content">Started {(d.containerName as string) || ''}</span>;
    case 'container:end':
      return (
        <span className="event-content">
          Exited (code {d.exitCode as number}, {Math.round((d.duration as number) / 1000)}s)
        </span>
      );
    default:
      return <span className="event-content">{JSON.stringify(d).slice(0, 200)}</span>;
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
          <EventContent event={event} />
        </div>
      ))}
      <div ref={endRef} />
    </div>
  );
}
