import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  PhoneCall,
  PhoneOff,
  MessageSquare,
} from 'lucide-react';
import { getCountryByCode } from '../shared/countries';
import { ChatMessage, VoicePeerState } from '../shared/types';
import { SkinAvatarSvg } from '../game/SkinAvatarSvg';
import { soundEngine } from '../game/audio';

export interface VoiceControlState {
  joined: boolean;
  muted: boolean;
  deafened: boolean;
  listenOnly?: boolean;
  playbackBlocked?: boolean;
  error: string | null;
  peers: VoicePeerState[];
  speakingIds: Set<string>;
}

interface CommsWidgetProps {
  localPlayerId: string;
  messages: ChatMessage[];
  voice: VoiceControlState;
  onSendMessage: (text: string) => void;
  onJoinVoice: () => void;
  onLeaveVoice: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onRetryPlayback?: () => void;
  compact?: boolean;
  isDark?: boolean;
}

const QUICK_PHRASES = ['GG!', 'Nice cut!', 'Team up?', 'Watch out!'];

export const CommsWidget: React.FC<CommsWidgetProps> = ({
  localPlayerId,
  messages,
  voice,
  onSendMessage,
  onJoinVoice,
  onLeaveVoice,
  onToggleMute,
  onToggleDeafen,
  onRetryPlayback,
  compact = false,
  isDark = false,
}) => {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    soundEngine.playUiClick();
    onRetryPlayback?.();
    onSendMessage(cleaned);
    setDraft('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Voice Chat Section */}
      <div
        className={`shrink-0 rounded-xl border p-3 ${
          isDark
            ? 'border-slate-700/80 bg-slate-950/60 text-slate-100'
            : 'border-slate-200 bg-slate-50 text-slate-900'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mic className={`h-4 w-4 ${voice.joined ? 'text-emerald-500' : 'text-slate-400'}`} />
            <span className="text-xs font-bold">
              Voice Channel ({voice.peers.length})
            </span>
            {voice.joined && voice.listenOnly && (
              <span className="text-[10px] font-semibold text-amber-500">
                · Listen-Only
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {voice.joined ? (
              <>
                {!voice.listenOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onRetryPlayback?.();
                      onToggleMute();
                    }}
                    aria-label={voice.muted ? 'Unmute microphone' : 'Mute microphone'}
                    className={`inline-flex h-9 min-w-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                      voice.muted
                        ? 'bg-red-600 text-white'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    {voice.muted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    <span>{voice.muted ? 'Muted' : 'Mic On'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onRetryPlayback?.();
                    onToggleDeafen();
                  }}
                  aria-label={voice.deafened ? 'Unmute speaker audio' : 'Deafen audio'}
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                    voice.deafened
                      ? 'border-amber-500 bg-amber-500/20 text-amber-500'
                      : isDark
                      ? 'border-slate-700 bg-slate-800 text-slate-200'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {voice.deafened ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onLeaveVoice();
                  }}
                  aria-label="Leave voice chat"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-200 text-slate-700 transition-colors hover:bg-red-100 hover:text-red-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-red-950/60 dark:hover:text-red-400"
                >
                  <PhoneOff className="h-4 w-4" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onJoinVoice();
                }}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                <span>Join Voice</span>
              </button>
            )}
          </div>
        </div>

        {voice.playbackBlocked && voice.joined && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onRetryPlayback?.();
            }}
            className="mt-2 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-slate-950 transition-colors hover:bg-amber-400"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Tap to Enable Speaker Audio</span>
          </button>
        )}

        {voice.error && (
          <p className="mt-2 text-[11px] font-medium text-amber-600 dark:text-amber-300">
            {voice.error}
          </p>
        )}

        {voice.peers.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {voice.peers.map((peer) => {
              const speaking = voice.speakingIds.has(peer.playerId) && !peer.muted;
              return (
                <div
                  key={peer.playerId}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                    speaking
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : isDark
                      ? 'border-slate-700 bg-slate-800/80 text-slate-200'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  <SkinAvatarSvg skinId={peer.skinId} size={16} />
                  <span className="max-w-[90px] truncate">
                    {peer.name}
                    {peer.playerId === localPlayerId ? ' (You)' : ''}
                  </span>
                  {peer.muted ? (
                    <MicOff className="h-3 w-3 text-red-500" />
                  ) : (
                    <Mic className={`h-3 w-3 ${speaking ? 'text-emerald-500' : 'text-slate-400'}`} />
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            Tap Join Voice to talk or listen live with players in this room.
          </p>
        )}
      </div>

      {/* Text Chat Section */}
      <div
        className={`flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border ${
          isDark
            ? 'border-slate-700/80 bg-slate-950/60 text-slate-100'
            : 'border-slate-200 bg-slate-50 text-slate-900'
        }`}
      >
        <div
          className={`flex shrink-0 items-center justify-between border-b px-3 py-2 ${
            isDark ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <MessageSquare className="h-3.5 w-3.5 text-blue-500" />
            <span>Room Chat</span>
          </div>
          <span className="text-[11px] text-slate-400">
            {messages.length} {messages.length === 1 ? 'message' : 'messages'}
          </span>
        </div>

        <div
          ref={listRef}
          className={`scroll-touch min-h-0 flex-1 space-y-2 overflow-y-auto p-3 ${
            compact ? 'max-h-40 sm:max-h-48' : 'min-h-[140px] max-h-60'
          }`}
        >
          {messages.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              No messages yet. Say hello to players in the room.
            </div>
          ) : (
            messages.map((msg) => {
              const flag = msg.senderCountry ? getCountryByCode(msg.senderCountry).flag : '';
              const isSelf = msg.senderId === localPlayerId;
              return (
                <div key={msg.id} className="flex items-start gap-2 text-xs">
                  <SkinAvatarSvg skinId={msg.senderSkinId} size={20} className="mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5">
                      {flag && <span className="text-xs leading-none">{flag}</span>}
                      <span
                        className={`truncate font-bold ${
                          isSelf ? 'text-blue-600 dark:text-blue-400' : ''
                        }`}
                      >
                        {msg.senderName}
                      </span>
                      <span className="shrink-0 font-mono-num text-[10px] text-slate-400">
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="mt-0.5 break-words text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                      {msg.text}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Quick Chat Row */}
        <div
          className={`flex shrink-0 items-center gap-1.5 overflow-x-auto border-t px-2.5 py-1.5 ${
            isDark ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          {QUICK_PHRASES.map((phrase) => (
            <button
              key={phrase}
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onSendMessage(phrase);
              }}
              className={`shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                isDark
                  ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'bg-white text-slate-600 hover:bg-slate-200'
              }`}
            >
              {phrase}
            </button>
          ))}
        </div>

        {/* Message Input */}
        <form
          onSubmit={handleSubmit}
          className={`flex shrink-0 items-center gap-2 border-t p-2 ${
            isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
          }`}
        >
          <input
            type="text"
            maxLength={160}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
            placeholder="Message room..."
            className={`h-10 min-w-0 flex-1 rounded-lg border px-3 text-xs outline-none focus:border-blue-600 ${
              isDark
                ? 'border-slate-700 bg-slate-800 text-white placeholder:text-slate-400'
                : 'border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400'
            }`}
          />
          <button
            type="submit"
            aria-label="Send chat message"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white transition-colors hover:bg-blue-700"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
