import React, { useState } from 'react';
import {
  X,
  BookOpen,
  Sparkles,
  Shield,
  Zap,
  Crosshair,
  Crown,
  Banknote,
  WifiOff,
  Gamepad2,
} from 'lucide-react';
import { SKINS } from '../shared/skins';
import { SkinPowerId } from '../shared/types';
import { soundEngine } from '../game/audio';

interface HowToPlayModalProps {
  onClose: () => void;
  initialTab?: 'rules' | 'skills';
}

interface SkillGuideEntry {
  id: SkinPowerId;
  tierLabel: string;
  unlockHint: string;
  title: string;
  tagline: string;
  image: string;
  accentColor: string;
  cooldown: string;
  duration: string;
  description: string;
  tacticalTip: string;
}

const SKILL_GUIDES: SkillGuideEntry[] = [
  {
    id: 'turbo_dash',
    tierLabel: 'Tier 1 · Starter',
    unlockHint: 'Free Lv.1 (or 120 Pts)',
    title: 'Turbo Dash',
    tagline: 'Blazing Velocity & Ramming Surge',
    image: '/src/assets/images/skill_turbo_dash.jpg',
    accentColor: '#F59E0B',
    cooldown: '6.0s – 6.5s',
    duration: '1.8s',
    description:
      'Starter skill unlocked right away! Launches your core forward at 1.9x top speed with thruster shockwaves. Any exposed enemy caught outside their border on impact is shattered.',
    tacticalTip:
      'Use when returning from a risky loop or chasing down a rival sneaking near your territory.',
  },
  {
    id: 'phase_shield',
    tierLabel: 'Tier 2 · Tactical',
    unlockHint: '250–340 Pts or Lv.2',
    title: 'Phase Shield',
    tagline: 'Unbreakable Trail Barrier',
    image: '/src/assets/images/skill_phase_shield.jpg',
    accentColor: '#38BDF8',
    cooldown: '8.5s',
    duration: '2.2s',
    description:
      'Projects a glowing energy barrier around both your ship and your vulnerable exposed trail while boosting glide speed to 1.38x.',
    tacticalTip:
      'Pop Phase Shield right before carving deep across the center of the planet so nobody can sever your line.',
  },
  {
    id: 'magnet_claim',
    tierLabel: 'Tier 3 · Rare',
    unlockHint: '500–620 Pts or Lv.3',
    title: 'Magnet Claim',
    tagline: 'Gravitational Wide-Band Capture',
    image: '/src/assets/images/skill_magnet_claim.jpg',
    accentColor: '#10B981',
    cooldown: '7.5s',
    duration: '2.4s',
    description:
      'Generates a gravitational pull field that widens your active trail ribbon and pulls adjacent neutral or enemy cells straight into your loop.',
    tacticalTip:
      'Sweep along long borders to double your captured acreage per excursion without traveling farther.',
  },
  {
    id: 'frost_freeze',
    tierLabel: 'Tier 3 · Rare Control',
    unlockHint: '760–900 Pts or Lv.4',
    title: 'Frost Freeze',
    tagline: 'Cryo Stasis Aura',
    image: '/src/assets/images/skill_frost_freeze.jpg',
    accentColor: '#22D3EE',
    cooldown: '8.0s',
    duration: '2.5s',
    description:
      'Unleashes an expanding sub-zero pulse that slows every rival within range by 45% while accelerating your own ship.',
    tacticalTip:
      'Freeze faster attackers trying to race your trail back home, then loop around to cut their slowed path.',
  },
  {
    id: 'blink_warp',
    tierLabel: 'Tier 4 · Epic',
    unlockHint: '1,150–1,350 Pts or Lv.5',
    title: 'Blink Warp',
    tagline: 'Quantum Forward Teleport',
    image: '/src/assets/images/skill_blink_warp.jpg',
    accentColor: '#A855F7',
    cooldown: '5.5s',
    duration: 'Instant Jump',
    description:
      'Instantly warps your core forward in a continuous unbroken phase line, closing loops in a split second or ambushing distant trails.',
    tacticalTip:
      'Aim straight back at your home edge when threatened—Blink Warp snaps you across the border cleanly.',
  },
  {
    id: 'nova_blast',
    tierLabel: 'Tier 5 · Mythic Apex',
    unlockHint: '1,550–2,000 Pts or Lv.6',
    title: 'Nova Blast',
    tagline: 'Radial Detonation & Instant Claim',
    image: '/src/assets/images/skill_nova_blast.jpg',
    accentColor: '#EC4899',
    cooldown: '7.5s – 8.0s',
    duration: 'Instant Ring',
    description:
      'The strongest Apex skill! Releases a concentrated shockwave around your ship that paints a circular territory zone in your color and eliminates exposed enemies inside the blast radius.',
    tacticalTip:
      'Dive into crowded borders and double-tap or press E to steal turf and clear nearby challengers.',
  },
];

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({
  onClose,
  initialTab = 'rules',
}) => {
  const [tab, setTab] = useState<'rules' | 'skills'>(initialTab);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09041A]/80 p-3 backdrop-blur-xs sm:p-5">
      <div className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-violet-300/25 bg-white shadow-2xl dark:bg-[#170B3D]">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/15 text-blue-500">
              <Gamepad2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-slate-900 sm:text-xl dark:text-white">
                Commander Field Manual
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Arena mechanics, safe-border defense, and all 6 tactical skin skills
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            aria-label="Close instructions"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Section Switch */}
        <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setTab('rules');
            }}
            className={`inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg px-4 text-xs font-bold transition-colors ${
              tab === 'rules'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            How to Play & Rules
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setTab('skills');
            }}
            className={`inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg px-4 text-xs font-bold transition-colors ${
              tab === 'skills'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            6 Special Skills Armory
          </button>
        </div>

        {/* Body */}
        <div className="scroll-touch min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
          {tab === 'rules' ? (
            <div className="space-y-6">
              {/* 4 Core Pillars */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="mb-2 flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
                    <Crosshair className="h-4 w-4 text-blue-500" />
                    1. Draw Loops to Conquer
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Steer outside your colored home zone to trace an energy trail, then curve back into your border to seal and claim everything inside the loop—including unclaimed ground and enemy turf.
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-4 dark:bg-emerald-950/25">
                  <div className="mb-2 flex items-center gap-2 font-display text-sm font-bold text-emerald-800 dark:text-emerald-300">
                    <Shield className="h-4 w-4 text-emerald-500" />
                    2. Home Border Protection
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    While standing safely inside your own colored territory, enemies <span className="font-bold">cannot eliminate you</span>—even with dashes or explosions. You are only vulnerable when stepping outside to draw a trail.
                  </p>
                </div>

                <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 p-4 dark:bg-amber-950/25">
                  <div className="mb-2 flex items-center gap-2 font-display text-sm font-bold text-amber-800 dark:text-amber-300">
                    <Crown className="h-4 w-4 text-amber-500" />
                    3. Smart 100% Victory Sweep
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    No tedious hunting for tiny edge slivers! Reach <span className="font-bold">92%</span> (or <span className="font-bold">88%</span> if all rivals are wiped) and the arena automatically sweeps the remaining negligible corners to <span className="font-bold">100.0%</span> for instant victory.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="mb-2 flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
                    <Zap className="h-4 w-4 text-sky-500" />
                    4. Controls & Combat Pickups
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Move with <span className="font-mono-num font-bold">WASD / Arrows</span>, mouse cursor, touch drag, or controller. Hold <span className="font-mono-num font-bold">Space / Dash</span> to sprint, and press <span className="font-mono-num font-bold">E / Double-Click / 2x Tap</span> to fire your skill. Capture orange Blast Zones to detonate territory!
                  </p>
                </div>
              </div>

              {/* Multiplayer, Wager & Offline Info */}
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                <div className="flex items-start gap-3 p-4">
                  <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                  <div>
                    <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      M-Pesa Wager Arenas & Admin Authorization
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      Host private or wager rooms with a custom KES entry stake. Players pay via STK Push or Till/Paybill reference, and the Room Admin can confirm or revoke anyone’s Paid status in 1 tap from the Lobby or Live Admin Controls.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 p-4">
                  <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-sky-500" />
                  <div>
                    <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Offline Solo AI Mode
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      Solo AI battles run completely locally in your browser—even with zero internet connection. Install ChromaLoop to your home screen to launch Solo AI offline anytime and save your high scores locally.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {SKILL_GUIDES.map((skill) => {
                const matchingSkins = SKINS.filter((s) => s.powerId === skill.id);
                return (
                  <article
                    key={skill.id}
                    className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-900">
                      <img
                        src={skill.image}
                        alt={skill.title}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(8,12,23,0.12) 0%, rgba(8,12,23,0.88) 100%)',
                        }}
                      />
                      <div className="absolute top-2.5 right-3 left-3 flex items-center justify-between gap-2">
                        <span className="rounded-lg bg-slate-950/75 px-2 py-0.5 text-[10px] font-extrabold text-amber-300 backdrop-blur-xs">
                          {skill.tierLabel}
                        </span>
                        <span className="rounded-lg bg-emerald-500/85 px-2 py-0.5 font-mono-num text-[10px] font-extrabold text-slate-950">
                          {skill.unlockHint} · Private Free
                        </span>
                      </div>
                      <div className="absolute right-3 bottom-3 left-3 flex items-end justify-between gap-2">
                        <div>
                          <div className="font-display text-base font-extrabold text-white">
                            {skill.title}
                          </div>
                          <div className="text-[11px] font-medium text-slate-200">
                            {skill.tagline}
                          </div>
                        </div>
                        <div className="shrink-0 text-right font-mono-num text-[11px] font-bold text-slate-200">
                          <div>CD {skill.cooldown}</div>
                          <div style={{ color: skill.accentColor }}>{skill.duration}</div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                      <div className="space-y-2">
                        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                          {skill.description}
                        </p>
                        <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            Pro Tip:{' '}
                          </span>
                          {skill.tacticalTip}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-2.5 text-[11px] dark:border-slate-800">
                        <span className="font-semibold text-slate-500 dark:text-slate-400">
                          Skins:
                        </span>
                        {matchingSkins.map((sk) => (
                          <span
                            key={sk.id}
                            className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200"
                          >
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-xs"
                              style={{ backgroundColor: sk.fill }}
                            />
                            {sk.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
