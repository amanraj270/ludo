import React, { useEffect, useRef, useState } from 'react';
import { Send, MessageCircle } from 'lucide-react';
import { COLOR_META } from '@shared/ludoEngine';
import { soundManager } from '../utils/soundManager';

const QUICK_EMOJIS = ['👏', '🔥', '😂', '😱', '🎲', '👑', '😎', '💔'];

export default function ChatPanel({ messages = [], onSendChat, onSendEmoji, title = 'Room Chat' }) {
  const [text, setText] = useState('');
  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    soundManager.playClick();
    onSendChat?.(clean);
    setText('');
  };

  return (
    <div className="flex flex-col rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 shadow-lg overflow-hidden h-full min-h-[280px] max-h-[420px]">
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2 font-display font-bold text-sm text-slate-800 dark:text-slate-100">
          <MessageCircle className="w-4 h-4 text-amber-500" />
          <span>{title}</span>
        </div>
        <span className="text-[11px] font-medium text-slate-400">Live</span>
      </div>

      {/* Quick Emojis */}
      <div className="px-3 py-2 border-b border-slate-200/70 dark:border-slate-800/70 flex items-center gap-1.5 overflow-x-auto">
        {QUICK_EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => {
              soundManager.playEmoji();
              onSendEmoji?.(emoji);
            }}
            className="shrink-0 w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-amber-500/20 hover:scale-110 transition flex items-center justify-center text-base cursor-pointer"
            title={`Send ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>

      {/* Message List */}
      <div ref={listRef} className="flex-1 overflow-y-auto p-3 space-y-2 text-sm">
        {messages.length === 0 && (
          <p className="text-center text-xs text-slate-400 py-6">No messages yet. Say hello!</p>
        )}
        {messages.map((m) =>
          m.system ? (
            <div key={m.id} className="text-center text-[11px] font-medium text-slate-400 py-0.5">
              {m.text}
            </div>
          ) : (
            <div key={m.id} className="flex items-start gap-2">
              <span
                className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                style={{ backgroundColor: COLOR_META[m.color]?.hex || '#94a3b8' }}
              />
              <div className="min-w-0">
                <span
                  className="font-bold text-xs mr-1.5"
                  style={{ color: COLOR_META[m.color]?.hex || '#f59e0b' }}
                >
                  {m.playerName}:
                </span>
                <span className="text-slate-700 dark:text-slate-200 text-xs break-words">{m.text}</span>
              </div>
            </div>
          )
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={handleSubmit}
        className="p-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
      >
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a message..."
          maxLength={200}
          className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
        />
        <button
          type="submit"
          className="p-2 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 transition cursor-pointer"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
