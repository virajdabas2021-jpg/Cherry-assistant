import { useEffect, useRef } from 'react';
import { Mic, MicOff, Volume2 } from 'lucide-react';
import { CharacterAvatar } from './CharacterAvatar';
import type { CharacterId, CharacterState } from '../shared/actions';
import type { MicStatus } from '../lib/wakeWordEngine';

interface FloatingCompanionProps {
  characterId: CharacterId;
  characterName: string;
  characterState: CharacterState;
  micStatus: MicStatus;
  audioLevel: number;
  bubbleText: string | null;
  interimText: string;
  position: { x: number; y: number };
  onPositionChange: (pos: { x: number; y: number }) => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
  compact?: boolean;
  onReplayLast?: () => void;
  canReplay?: boolean;
}

function getStateLabel(state: CharacterState): string {
  if (state === 'listening') return 'Listening';
  if (state === 'thinking') return 'Thinking';
  if (state === 'speaking') return 'Speaking';
  return 'Idle';
}

export function FloatingCompanion({
  characterId,
  characterName,
  characterState,
  micStatus,
  audioLevel,
  bubbleText,
  interimText,
  position,
  onPositionChange,
  containerRef,
  compact = false,
  onReplayLast,
  canReplay = false,
}: FloatingCompanionProps) {
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const avatarWidth = compact ? 116 : 210;

  const isMicLive = micStatus === 'wake-armed' || micStatus === 'capturing-command';
  const isMuted = micStatus === 'muted';

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      if (!dragRef.current || dragRef.current.pointerId !== e.pointerId) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;

      const bounds = containerRef.current?.getBoundingClientRect();
      const maxX = bounds ? Math.max(0, bounds.width - avatarWidth - 12) : window.innerWidth - avatarWidth - 16;
      const maxY = bounds ? Math.max(0, bounds.height - avatarWidth - 12) : window.innerHeight - avatarWidth - 16;

      const nextX = Math.max(8, Math.min(maxX, dragRef.current.originX + dx));
      const nextY = Math.max(8, Math.min(maxY, dragRef.current.originY + dy));
      onPositionChange({ x: nextX, y: nextY });
    };

    const handleUp = (e: PointerEvent) => {
      if (dragRef.current && dragRef.current.pointerId === e.pointerId) {
        dragRef.current = null;
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [avatarWidth, containerRef, onPositionChange]);

  const activeSpeech = interimText || bubbleText;

  return (
    <div
      className={`${compact ? 'fixed bottom-5 right-5 z-30' : 'absolute z-20'} select-none touch-none`}
      style={
        compact
          ? undefined
          : {
              left: 0,
              top: 0,
              transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
            }
      }
    >
      {/* Speech bubble when speaking, listening, or displaying latest reply */}
      {!compact && activeSpeech && (
        <div
          className="mb-2 max-w-[260px] mx-auto px-4 py-2.5 rounded-2xl bg-white/95 backdrop-blur-md border border-[#E2E6ED] shadow-[0_12px_32px_-12px_rgba(15,23,42,0.18)] text-xs leading-relaxed text-[#111827]"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-start justify-between gap-2">
            <span className={interimText ? 'text-[#B31D3D] font-medium' : 'text-[#111827]'}>
              {activeSpeech}
            </span>
            {canReplay && !interimText && onReplayLast && (
              <button
                type="button"
                onClick={onReplayLast}
                className="p-1 -mr-1 -mt-0.5 rounded text-[#64748B] hover:text-[#D12649] transition-colors shrink-0"
                aria-label="Replay voice reply"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Draggable avatar container */}
      <div
        onPointerDown={(e) => {
          if (compact) return;
          if ((e.target as HTMLElement).closest('button')) return;
          dragRef.current = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            originX: position.x,
            originY: position.y,
          };
        }}
        className={`flex flex-col items-center ${compact ? 'bg-white/92 backdrop-blur-md border border-[#E2E6ED] rounded-2xl p-2 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.2)]' : 'cursor-grab active:cursor-grabbing'}`}
      >
        <CharacterAvatar
          characterId={characterId}
          state={characterState}
          size={compact ? 84 : 196}
        />

        {/* Quiet unboxed character caption + real live microphone indicator */}
        <div
          className={`flex items-center gap-2 text-xs text-[#334155] ${
            compact
              ? 'mt-1 px-2 py-0.5'
              : 'mt-1 px-3 py-1 rounded-full bg-white/85 backdrop-blur-md border border-[#E2E6ED]/90 shadow-sm'
          }`}
        >
          {isMicLive ? (
            <span className="inline-flex items-center gap-1 text-[#B31D3D]" title="Microphone actively listening locally">
              <Mic className="w-3 h-3" />
              <span
                className="inline-block w-1.5 h-1.5 rounded-full bg-[#D12649] transition-transform duration-75"
                style={{ transform: `scale(${1 + audioLevel * 0.85})` }}
              />
            </span>
          ) : isMuted ? (
            <MicOff className="w-3 h-3 text-[#94A3B8]" />
          ) : null}

          <span className="font-medium text-[#111827]">{characterName}</span>
          <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
          <span className="text-[#64748B]">{getStateLabel(characterState)}</span>
        </div>
      </div>
    </div>
  );
}
