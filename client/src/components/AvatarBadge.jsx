import React from 'react';
import { getAvatar } from '../utils/avatars';

export default function AvatarBadge({ avatarId, size = 'md', connected = null, className = '' }) {
  const av = getAvatar(avatarId);
  const sizeClasses = {
    xs: 'w-7 h-7 text-sm',
    sm: 'w-9 h-9 text-base',
    md: 'w-11 h-11 text-xl',
    lg: 'w-14 h-14 text-2xl',
    xl: 'w-20 h-20 text-4xl',
  };

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      <div
        className={`${sizeClasses[size] || sizeClasses.md} rounded-2xl bg-gradient-to-br ${av.bg} flex items-center justify-center shadow-md ring-2 ring-white/25 select-none`}
        title={av.label}
      >
        <span>{av.emoji}</span>
      </div>
      {connected !== null && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-slate-900 ${
            connected ? 'bg-emerald-500' : 'bg-rose-500 animate-pulse'
          }`}
          title={connected ? 'Connected' : 'Disconnected'}
        />
      )}
    </div>
  );
}
