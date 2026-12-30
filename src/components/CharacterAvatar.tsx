import type { CharacterId, CharacterState } from '../shared/actions';

interface CharacterAvatarProps {
  characterId: CharacterId;
  state: CharacterState;
  size?: number;
  className?: string;
}

export function CharacterAvatar({
  characterId,
  state,
  size = 180,
  className = '',
}: CharacterAvatarProps) {
  const bodyAnimClass =
    state === 'listening'
      ? 'anim-listening'
      : state === 'thinking'
      ? 'anim-thinking'
      : state === 'speaking'
      ? 'anim-speaking'
      : 'anim-idle';

  const ringColor =
    characterId === 'cherry' ? '#D12649' : characterId === 'milo' ? '#334155' : '#C2410C';

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
      aria-label={`${characterId} avatar in ${state} state`}
    >
      <svg
        viewBox="0 0 220 220"
        width={size}
        height={size}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="overflow-visible"
      >
        {/* Ground shadow */}
        <ellipse
          cx="110"
          cy="192"
          rx={state === 'idle' ? 46 : 42}
          ry="8"
          fill="#0F172A"
          opacity="0.12"
        />

        {/* Listening concentric rings (only rendered when actively listening) */}
        {state === 'listening' && (
          <g>
            <circle
              cx="110"
              cy="112"
              r="76"
              stroke={ringColor}
              strokeWidth="2"
              className="anim-ring-expand"
            />
            <circle
              cx="110"
              cy="112"
              r="76"
              stroke={ringColor}
              strokeWidth="1.5"
              className="anim-ring-expand-delayed"
            />
          </g>
        )}

        {/* Thinking orbiting nodes */}
        {state === 'thinking' && (
          <g className="anim-orbit">
            <circle cx="110" cy="24" r="5" fill={ringColor} />
            <circle cx="192" cy="112" r="3.5" fill={ringColor} opacity="0.6" />
            <circle cx="28" cy="112" r="3.5" fill={ringColor} opacity="0.4" />
          </g>
        )}

        {/* Animated character rig */}
        <g className={bodyAnimClass}>
          {characterId === 'cherry' && <CherryRig state={state} />}
          {characterId === 'milo' && <MiloRig state={state} />}
          {characterId === 'sora' && <SoraRig state={state} />}
        </g>
      </svg>
    </div>
  );
}

function CherryRig({ state }: { state: CharacterState }) {
  return (
    <g>
      {/* Back hair silhouette */}
      <path
        d="M52 104C52 60 76 38 110 38C144 38 168 60 168 104V146C168 156 158 162 146 160L110 156L74 160C62 162 52 156 52 146V104Z"
        fill="#2A1D24"
      />

      {/* Shoulder / studio sweater */}
      <path
        d="M72 178C74 156 88 148 110 148C132 148 146 156 148 178C136 184 84 184 72 178Z"
        fill="#FFFFFF"
        stroke="#E4E7EC"
        strokeWidth="2"
      />
      {/* Collar ribbon */}
      <path d="M98 152L110 162L122 152" stroke="#D12649" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="110" cy="162" r="4" fill="#D12649" />

      {/* Neck */}
      <rect x="101" y="136" width="18" height="16" rx="6" fill="#FCE5DA" />

      {/* Face */}
      <ellipse cx="110" cy="108" rx="44" ry="40" fill="#FFF0E8" stroke="#EBC9BA" strokeWidth="1.5" />

      {/* Side bangs / hair frame */}
      <path
        d="M66 98C66 66 84 48 110 48C136 48 154 66 154 98C144 82 132 76 116 74C106 84 92 88 78 90C72 92 68 95 66 98Z"
        fill="#2A1D24"
      />
      <path d="M62 96C62 114 64 134 72 148C78 134 78 114 75 94Z" fill="#2A1D24" />
      <path d="M158 96C158 114 156 134 148 148C142 134 142 114 145 94Z" fill="#2A1D24" />

      {/* Cherry hairpin on top right */}
      <g className="anim-ear-twitch">
        <path d="M138 56C140 46 146 42 152 44" stroke="#4D7C5D" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M148 58C148 49 151 44 154 44" stroke="#4D7C5D" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="137" cy="59" r="7.5" fill="#D12649" />
        <circle cx="134.5" cy="56.5" r="2" fill="#FFFFFF" opacity="0.55" />
        <circle cx="149" cy="63" r="6.5" fill="#B31D3D" />
        <circle cx="146.8" cy="60.8" r="1.7" fill="#FFFFFF" opacity="0.45" />
      </g>

      {/* Soft blush */}
      <ellipse cx="83" cy="118" rx="7" ry="4" fill="#F29DB0" opacity="0.45" />
      <ellipse cx="137" cy="118" rx="7" ry="4" fill="#F29DB0" opacity="0.45" />

      {/* Eyes */}
      <g className={state === 'thinking' ? '' : 'anim-eye-blink'}>
        {state === 'thinking' ? (
          <>
            <ellipse cx="92" cy="105" rx="6" ry="6.5" fill="#2A1D24" />
            <circle cx="94" cy="102.5" r="2" fill="#FFFFFF" />
            <ellipse cx="128" cy="105" rx="6" ry="6.5" fill="#2A1D24" />
            <circle cx="130" cy="102.5" r="2" fill="#FFFFFF" />
          </>
        ) : state === 'listening' ? (
          <>
            <ellipse cx="92" cy="107" rx="7" ry="8" fill="#2A1D24" />
            <circle cx="94.5" cy="104" r="2.6" fill="#FFFFFF" />
            <circle cx="90" cy="110" r="1.3" fill="#D12649" opacity="0.8" />
            <ellipse cx="128" cy="107" rx="7" ry="8" fill="#2A1D24" />
            <circle cx="130.5" cy="104" r="2.6" fill="#FFFFFF" />
            <circle cx="126" cy="110" r="1.3" fill="#D12649" opacity="0.8" />
          </>
        ) : (
          <>
            <ellipse cx="92" cy="108" rx="6" ry="7.2" fill="#2A1D24" />
            <circle cx="94" cy="105.5" r="2.2" fill="#FFFFFF" />
            <ellipse cx="128" cy="108" rx="6" ry="7.2" fill="#2A1D24" />
            <circle cx="130" cy="105.5" r="2.2" fill="#FFFFFF" />
          </>
        )}
      </g>

      {/* Eyebrows */}
      <path
        d={state === 'listening' ? 'M84 95Q92 91 100 95' : 'M84 97Q92 94 100 97'}
        stroke="#2A1D24"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d={state === 'thinking' ? 'M120 94Q128 96 136 92' : state === 'listening' ? 'M120 95Q128 91 136 95' : 'M120 97Q128 94 136 97'}
        stroke="#2A1D24"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Mouth states */}
      {state === 'speaking' ? (
        <ellipse cx="110" cy="127" rx="7.5" ry="6" fill="#D12649" className="anim-mouth-talk" />
      ) : state === 'listening' ? (
        <circle cx="110" cy="126" r="4" fill="#B31D3D" opacity="0.85" />
      ) : state === 'thinking' ? (
        <path d="M104 127L116 125.5" stroke="#8C4E59" strokeWidth="2.4" strokeLinecap="round" />
      ) : (
        <path d="M102 125Q110 132 118 125" stroke="#8C4E59" strokeWidth="2.4" strokeLinecap="round" />
      )}
    </g>
  );
}

function MiloRig({ state }: { state: CharacterState }) {
  const visorAccent =
    state === 'listening' ? '#D12649' : state === 'thinking' ? '#D97706' : state === 'speaking' ? '#16A34A' : '#38BDF8';

  return (
    <g>
      {/* Antenna */}
      <line x1="110" y1="54" x2="110" y2="34" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
      <circle cx="110" cy="30" r="7" fill={visorAccent} />
      <circle cx="108" cy="28" r="2" fill="#FFFFFF" opacity="0.65" />

      {/* Body base */}
      <rect x="74" y="140" width="72" height="38" rx="18" fill="#E2E8F0" stroke="#CBD5E1" strokeWidth="2" />
      <circle cx="110" cy="159" r="7" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2" />
      <circle cx="110" cy="159" r="3" fill={visorAccent} />

      {/* Head shell */}
      <rect x="52" y="54" width="116" height="88" rx="34" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2.5" />

      {/* Side ear pods */}
      <rect x="40" y="84" width="14" height="28" rx="7" fill="#CBD5E1" />
      <rect x="166" y="84" width="14" height="28" rx="7" fill="#CBD5E1" />
      <circle cx="47" cy="98" r="3" fill={visorAccent} opacity={state === 'idle' ? 0.5 : 1} />
      <circle cx="173" cy="98" r="3" fill={visorAccent} opacity={state === 'idle' ? 0.5 : 1} />

      {/* Visor screen */}
      <rect x="66" y="70" width="88" height="54" rx="20" fill="#0F172A" />
      {/* Subtle glass reflection */}
      <path d="M78 78C92 75 112 75 128 78" stroke="#FFFFFF" strokeWidth="2" opacity="0.16" strokeLinecap="round" />

      {/* LED Eyes */}
      <g className={state === 'thinking' ? '' : 'anim-eye-blink'}>
        {state === 'thinking' ? (
          <>
            <rect x="82" y="92" width="16" height="6" rx="3" fill={visorAccent} />
            <rect x="122" y="92" width="16" height="6" rx="3" fill={visorAccent} />
          </>
        ) : (
          <>
            <rect x="83" y="86" width="14" height="18" rx="7" fill={visorAccent} />
            <rect x="123" y="86" width="14" height="18" rx="7" fill={visorAccent} />
          </>
        )}
      </g>

      {/* Visor mouth / waveform */}
      {state === 'speaking' ? (
        <g>
          <rect x="96" y="109" width="4" height="9" rx="2" fill={visorAccent} className="anim-wave-1" />
          <rect x="104" y="107" width="4" height="13" rx="2" fill={visorAccent} className="anim-wave-2" />
          <rect x="112" y="108" width="4" height="11" rx="2" fill={visorAccent} className="anim-wave-3" />
          <rect x="120" y="110" width="4" height="8" rx="2" fill={visorAccent} className="anim-wave-4" />
        </g>
      ) : state === 'listening' ? (
        <rect x="99" y="111" width="22" height="5" rx="2.5" fill={visorAccent} />
      ) : (
        <path d="M98 111Q110 116 122 111" stroke={visorAccent} strokeWidth="2.5" strokeLinecap="round" />
      )}
    </g>
  );
}

function SoraRig({ state }: { state: CharacterState }) {
  return (
    <g>
      {/* Tail peeking on the side */}
      <path
        d="M148 164C172 158 180 132 168 118C164 134 152 142 138 148Z"
        fill="#EA580C"
      />
      <path d="M168 118C171 124 170 131 164 134C161 129 162 123 168 118Z" fill="#FFF7ED" />

      {/* Left & right fox ears */}
      <g className="anim-ear-twitch">
        <path d="M68 82L54 34L98 62Z" fill="#C2410C" />
        <path d="M69 73L62 46L87 64Z" fill="#FFEDD5" />
      </g>
      <path d="M152 82L166 34L122 62Z" fill="#C2410C" />
      <path d="M151 73L158 46L133 64Z" fill="#FFEDD5" />

      {/* Cloak / scarf body */}
      <path
        d="M72 178C76 154 90 144 110 144C130 144 144 154 148 178Z"
        fill="#1E293B"
      />
      <path d="M84 146C98 156 122 156 136 146L140 158C122 168 98 168 80 158Z" fill="#D12649" />
      <path d="M126 160L132 178L120 179L118 162Z" fill="#B31D3D" />

      {/* Head shape */}
      <ellipse cx="110" cy="106" rx="48" ry="42" fill="#EA580C" />
      {/* Cream cheeks */}
      <path
        d="M64 110C78 106 94 110 110 124C126 110 142 106 156 110C152 134 134 148 110 148C86 148 68 134 64 110Z"
        fill="#FFF7ED"
      />

      {/* Minimalist forehead mark */}
      <path d="M110 74L115 84L110 89L105 84Z" fill="#FFF7ED" opacity="0.85" />

      {/* Eyes */}
      <g className={state === 'thinking' ? '' : 'anim-eye-blink'}>
        {state === 'thinking' ? (
          <>
            <path d="M85 103L97 100" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
            <circle cx="129" cy="103" r="5" fill="#1E293B" />
            <circle cx="131" cy="101" r="1.6" fill="#FFFFFF" />
          </>
        ) : (
          <>
            <ellipse cx="91" cy="104" rx="5.5" ry="6.5" fill="#1E293B" />
            <circle cx="93" cy="101.8" r="2" fill="#FFFFFF" />
            <ellipse cx="129" cy="104" rx="5.5" ry="6.5" fill="#1E293B" />
            <circle cx="131" cy="101.8" r="2" fill="#FFFFFF" />
          </>
        )}
      </g>

      {/* Nose */}
      <path d="M105 117L115 117L110 122Z" fill="#1E293B" />

      {/* Mouth */}
      {state === 'speaking' ? (
        <ellipse cx="110" cy="130" rx="6.5" ry="5.5" fill="#C2410C" className="anim-mouth-talk" />
      ) : state === 'listening' ? (
        <circle cx="110" cy="129" r="3.5" fill="#1E293B" />
      ) : (
        <path
          d="M101 127Q106 132 110 126Q114 132 119 127"
          stroke="#1E293B"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      )}
    </g>
  );
}
