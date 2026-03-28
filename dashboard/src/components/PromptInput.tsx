import { useState } from 'react';
import type { GroupStatus } from '../types';

interface Props {
  groups: GroupStatus[];
  selectedGroup: string | null;
}

export function PromptInput({ groups, selectedGroup }: Props) {
  const [text, setText] = useState('');
  const [targetJid, setTargetJid] = useState(selectedGroup || groups[0]?.jid || '');
  const [sending, setSending] = useState(false);

  // Sync target when selected group changes
  const effectiveTarget = selectedGroup || targetJid;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || !effectiveTarget) return;

    setSending(true);
    try {
      await fetch('/api/prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatJid: effectiveTarget, text: text.trim() }),
      });
      setText('');
    } catch (err) {
      console.error('Failed to send prompt:', err);
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="prompt-input" onSubmit={handleSubmit}>
      {!selectedGroup && (
        <select
          className="group-select"
          value={targetJid}
          onChange={(e) => setTargetJid(e.target.value)}
        >
          {groups.map((g) => (
            <option key={g.jid} value={g.jid}>{g.name}</option>
          ))}
        </select>
      )}
      <input
        type="text"
        className="prompt-text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Send a prompt..."
        disabled={sending}
      />
      <button type="submit" className="send-btn" disabled={sending || !text.trim()}>
        Send
      </button>
    </form>
  );
}
