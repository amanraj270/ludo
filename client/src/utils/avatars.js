export const AVATARS = [
  { id: 'crown', label: 'Royal Crown', emoji: '👑', bg: 'from-amber-400 to-orange-500' },
  { id: 'rocket', label: 'Rocket', emoji: '🚀', bg: 'from-sky-400 to-indigo-600' },
  { id: 'dragon', label: 'Dragon', emoji: '🐉', bg: 'from-emerald-400 to-teal-600' },
  { id: 'fox', label: 'Clever Fox', emoji: '🦊', bg: 'from-orange-400 to-rose-500' },
  { id: 'ninja', label: 'Shadow Ninja', emoji: '🥷', bg: 'from-slate-600 to-slate-900' },
  { id: 'wizard', label: 'Wizard', emoji: '🧙', bg: 'from-violet-500 to-purple-700' },
  { id: 'robot', label: 'Cyber Bot', emoji: '🤖', bg: 'from-cyan-400 to-blue-600' },
  { id: 'star', label: 'Superstar', emoji: '🌟', bg: 'from-yellow-300 to-amber-500' },
  { id: 'gem', label: 'Diamond', emoji: '💎', bg: 'from-cyan-300 to-indigo-500' },
  { id: 'fire', label: 'Phoenix', emoji: '🔥', bg: 'from-red-500 to-amber-500' },
  { id: 'lion', label: 'Lionheart', emoji: '🦁', bg: 'from-amber-500 to-red-600' },
  { id: 'alien', label: 'Cosmic', emoji: '👾', bg: 'from-fuchsia-500 to-violet-700' },
];

export function getAvatar(id) {
  return AVATARS.find((a) => a.id === id) || AVATARS[0];
}
