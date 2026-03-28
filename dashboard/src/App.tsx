import { useState, useCallback } from 'react';
import { useWebSocket } from './hooks/useWebSocket';
import { GroupList } from './components/GroupList';
import { EventStream } from './components/EventStream';
import { PromptInput } from './components/PromptInput';

export function App() {
  const { events, groups, connected, clearEvents } = useWebSocket();
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);

  const handleCancel = useCallback(async (jid: string) => {
    try {
      await fetch('/api/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatJid: jid }),
      });
    } catch (err) {
      console.error('Failed to cancel:', err);
    }
  }, []);

  return (
    <div className="app">
      <header className="header">
        <h1>NanoClaw</h1>
        <div className="header-right">
          <button className="clear-btn" onClick={clearEvents}>Clear</button>
          <span className={`status-dot ${connected ? 'connected' : 'disconnected'}`} />
          <span className="status-text">{connected ? 'Connected' : 'Disconnected'}</span>
        </div>
      </header>

      <div className="main">
        <aside className="sidebar">
          <GroupList
            groups={groups}
            selectedGroup={selectedGroup}
            onSelect={setSelectedGroup}
            onCancel={handleCancel}
          />
        </aside>

        <div className="content">
          <EventStream events={events} groupFilter={selectedGroup} />
          <PromptInput groups={groups} selectedGroup={selectedGroup} />
        </div>
      </div>
    </div>
  );
}
