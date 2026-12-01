import React from 'react';
import { Sun, Moon, Volume2, Music, Zap, Sparkles } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { soundManager } from '../utils/soundManager';

export default function SettingsScreen() {
  const { settings, updateSettings } = useSettings();

  const ToggleRow = ({ icon: Icon, title, desc, checked, onChange }) => (
    <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5" />
        </div>
        <div>
          <div className="font-display font-bold text-sm text-slate-900 dark:text-white">{title}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">{desc}</div>
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          soundManager.playClick();
          onChange(!checked);
        }}
        className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
          checked ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
        }`}
        aria-pressed={checked}
      >
        <div
          className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
      <div>
        <h1 className="font-display text-3xl font-black text-slate-900 dark:text-white">
          Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Customize audio, background music, theme, and gameplay conveniences.
        </p>
      </div>

      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-5 sm:p-7 space-y-5">
        {/* Theme Selector */}
        <div className="space-y-2.5">
          <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Appearance Theme
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                soundManager.playClick();
                updateSettings({ theme: 'dark' });
              }}
              className={`flex items-center justify-center gap-2 py-3.5 rounded-2xl border-2 font-bold text-sm transition cursor-pointer ${
                settings.theme === 'dark'
                  ? 'border-amber-500 bg-slate-900 text-white'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              <Moon className="w-4 h-4 text-amber-400" /> Dark Theme
            </button>
            <button
              type="button"
              onClick={() => {
                soundManager.playClick();
                updateSettings({ theme: 'light' });
              }}
              className={`flex items-center justify-center gap-2 py-3.5 rounded-2xl border-2 font-bold text-sm transition cursor-pointer ${
                settings.theme === 'light'
                  ? 'border-amber-500 bg-amber-50 text-slate-900'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              <Sun className="w-4 h-4 text-amber-500" /> Light Theme
            </button>
          </div>
        </div>

        {/* Sound & Music */}
        <div className="space-y-3">
          <ToggleRow
            icon={Volume2}
            title="Sound Effects"
            desc="Dice rolls, token hops, captures, and win fanfare"
            checked={settings.soundEnabled}
            onChange={(val) => updateSettings({ soundEnabled: val })}
          />
          {settings.soundEnabled && (
            <div className="px-4 flex items-center gap-3">
              <span className="text-xs font-bold text-slate-500 w-24">SFX Volume</span>
              <input
                type="range"
                min="0.1"
                max="1"
                step="0.05"
                value={settings.sfxVolume}
                onChange={(e) => updateSettings({ sfxVolume: Number(e.target.value) })}
                className="flex-1 accent-amber-500"
              />
            </div>
          )}

          <ToggleRow
            icon={Music}
            title="Background Music"
            desc="Relaxing ambient synth melody while playing"
            checked={settings.musicEnabled}
            onChange={(val) => updateSettings({ musicEnabled: val })}
          />
          {settings.musicEnabled && (
            <div className="px-4 flex items-center gap-3">
              <span className="text-xs font-bold text-slate-500 w-24">Music Volume</span>
              <input
                type="range"
                min="0.05"
                max="0.8"
                step="0.05"
                value={settings.musicVolume}
                onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) })}
                className="flex-1 accent-amber-500"
              />
            </div>
          )}
        </div>

        {/* Gameplay Preferences */}
        <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <ToggleRow
            icon={Sparkles}
            title="Auto-Move Single Option"
            desc="Automatically move when only one legal token move exists"
            checked={settings.autoMoveSingle}
            onChange={(val) => updateSettings({ autoMoveSingle: val })}
          />
          <ToggleRow
            icon={Zap}
            title="Fast Token Animations"
            desc="Speed up dice roll and token hop transitions"
            checked={settings.fastAnimations}
            onChange={(val) => updateSettings({ fastAnimations: val })}
          />
        </div>
      </div>
    </div>
  );
}
