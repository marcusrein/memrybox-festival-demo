import { useState } from 'react';
import { DEMO_MESSAGES, type DemoMessage } from '../demoData';

const AVATAR_COLORS = [
  'bg-violet-500',
  'bg-blue-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-cyan-500',
  'bg-fuchsia-500',
  'bg-orange-500',
];

function avatarColor(index: number): string {
  return AVATAR_COLORS[index % AVATAR_COLORS.length];
}

export default function DemoForumTab() {
  const [messages, setMessages] = useState<DemoMessage[]>(DEMO_MESSAGES);
  const [input, setInput] = useState('');

  const handleSend = () => {
    const trimmed = input.trim();
    if (!trimmed) return;

    const newMsg: DemoMessage = {
      id: `msg-user-${Date.now()}`,
      user: 'You',
      avatar: 'YO',
      text: trimmed,
      time: 'Just now',
    };

    setMessages((prev) => [newMsg, ...prev]);
    setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="mb-4">
        <h2 className="text-xl font-bold text-white">Community Chat</h2>
        <p className="text-white/40 text-xs mt-0.5">
          Only wristband holders can see this
        </p>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto space-y-3 min-h-0 pb-2">
        {messages.map((msg, i) => (
          <div key={msg.id} className="flex items-start gap-3">
            <div
              className={`w-8 h-8 rounded-full ${avatarColor(i)} flex items-center justify-center shrink-0`}
            >
              <span className="text-[10px] font-bold text-white">
                {msg.avatar}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-semibold text-white">
                  {msg.user}
                </span>
                <span className="text-[10px] text-white/25">{msg.time}</span>
              </div>
              <p className="text-sm text-white/60 break-words">
                {msg.text}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Input */}
      <div className="flex gap-2 pt-3 border-t border-white/[0.06]">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Say something..."
          className="flex-1 rounded-full bg-zinc-900 border border-white/[0.06] px-4 py-2.5 text-sm text-white placeholder-white/25 outline-none focus:ring-1 focus:ring-white/20"
        />
        <button
          type="button"
          onClick={handleSend}
          disabled={!input.trim()}
          className="rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-30 transition-opacity"
        >
          Send
        </button>
      </div>
    </div>
  );
}
