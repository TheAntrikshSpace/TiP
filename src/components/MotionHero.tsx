import React, { useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import { ArrowRight, MapPin, Star } from 'lucide-react';
import type { PetSpecies } from '../types.ts';

interface MotionHeroProps {
  selectedPet: PetSpecies;
  onSelectPet: (pet: PetSpecies) => void;
  onCheckAvailability: () => void;
}

interface InteractiveBubble {
  id: number;
  x: number;
  y: number;
  size: number;
  color: 'blue' | 'pink';
}

const BLUE = '#0095D9';
const PINK = '#EC2E8A';
const INK = '#273F4B';

const ARTWORK = {
  scruffy: '/assets/framer/scruffy.png',
  bath: '/assets/framer/bath.png',
  fluff: '/assets/framer/fluff.png',
  clean: '/assets/framer/clean.png',
};

function Paw({ color = BLUE }: { color?: string }) {
  return (
    <svg viewBox="0 0 32 32" width="24" height="24" fill={color} aria-hidden="true">
      <ellipse cx="16" cy="22" rx="9" ry="7" />
      <ellipse cx="6" cy="12" rx="3.4" ry="4.5" transform="rotate(-25 6 12)" />
      <ellipse cx="13" cy="7" rx="3.4" ry="4.5" />
      <ellipse cx="22" cy="8" rx="3.4" ry="4.5" transform="rotate(18 22 8)" />
      <ellipse cx="28" cy="15" rx="3" ry="4" transform="rotate(30 28 15)" />
    </svg>
  );
}

/**
 * Static, bottom-anchored studio pet illustrations rendered as separate GPU-composited
 * <img> layers (`willChange: opacity` + `translateZ(0)`) for silky-smooth 60-120 FPS cross-fades
 * without CPU SVG re-rasterization or head/ear clipping.
 */
function StaticPetArtwork({
  accessory,
  progress,
}: {
  accessory: MotionValue<number>;
  progress: MotionValue<number>;
}) {
  const bathOpacity = useTransform(progress, [0, 0.22, 0.28, 0.54, 1], [0, 0, 1, 1, 1]);
  const freshOpacity = useTransform(progress, [0, 0.54, 0.78, 1], [0, 0, 1, 1]);

  return (
    <div className="relative w-full max-w-[740px] aspect-[3/2] max-h-full mx-auto pointer-events-none select-none">
      <img
        src={ARTWORK.scruffy}
        alt="Golden Cavapoo puppy and orange tabby kitten transforming from scruffy to pampered"
        draggable={false}
        loading="eager"
        decoding="sync"
        className="block w-full h-full object-contain object-bottom pointer-events-none select-none"
        style={{ transform: 'translate3d(0,0,0)' }}
      />
      <motion.img
        src={ARTWORK.bath}
        alt=""
        aria-hidden="true"
        draggable={false}
        loading="eager"
        decoding="async"
        className="absolute inset-0 w-full h-full object-contain object-bottom pointer-events-none select-none"
        style={{ opacity: bathOpacity, willChange: 'opacity', transform: 'translate3d(0,0,0)' }}
      />
      <motion.img
        src={ARTWORK.fluff}
        alt=""
        aria-hidden="true"
        draggable={false}
        loading="eager"
        decoding="async"
        className="absolute inset-0 w-full h-full object-contain object-bottom pointer-events-none select-none"
        style={{ opacity: freshOpacity, willChange: 'opacity', transform: 'translate3d(0,0,0)' }}
      />
      <motion.img
        src={ARTWORK.clean}
        alt=""
        aria-hidden="true"
        draggable={false}
        loading="eager"
        decoding="async"
        className="absolute inset-0 w-full h-full object-contain object-bottom pointer-events-none select-none"
        style={{ opacity: accessory, willChange: 'opacity', transform: 'translate3d(0,0,0)' }}
      />
    </div>
  );
}

const BUBBLE_SPECS = [
  { left: '4%', top: '76%', size: 52, drift: 16, speed: 240, layer: 'fg' },
  { left: '89%', top: '72%', size: 48, drift: -16, speed: 225, layer: 'fg' },
  { left: '9%', top: '46%', size: 36, drift: 12, speed: 175, layer: 'mid' },
  { left: '84%', top: '42%', size: 38, drift: -12, speed: 185, layer: 'mid' },
  { left: '15%', top: '84%', size: 42, drift: 14, speed: 210, layer: 'fg' },
  { left: '79%', top: '82%', size: 44, drift: -14, speed: 215, layer: 'fg' },
  { left: '6%', top: '28%', size: 24, drift: 8, speed: 130, layer: 'bg' },
  { left: '91%', top: '26%', size: 26, drift: -8, speed: 135, layer: 'bg' },
  { left: '19%', top: '64%', size: 28, drift: 10, speed: 160, layer: 'mid' },
  { left: '75%', top: '62%', size: 30, drift: -10, speed: 165, layer: 'mid' },
  { left: '2%', top: '58%', size: 32, drift: 9, speed: 180, layer: 'mid' },
  { left: '93%', top: '56%', size: 34, drift: -9, speed: 185, layer: 'mid' },
] as const;

function ShinyBubble({
  spec,
  index,
  p,
}: {
  spec: (typeof BUBBLE_SPECS)[number];
  index: number;
  p: MotionValue<number>;
}) {
  const y = useTransform(p, [0, 1], [28 + index * 4, -spec.speed]);
  const x = useTransform(p, [0, 0.35, 0.7, 1], [0, spec.drift, -spec.drift * 0.65, spec.drift * 0.35]);
  const scale = useTransform(p, [0, 0.32, 0.65, 1], [0.8, 1.18, 0.92, 0.78]);
  const opacity = useTransform(p, [0, 0.18, 0.38, 0.65, 0.88, 1], [0.42, 0.92, 1, 0.9, 0.55, 0.32]);

  return (
    <motion.div
      style={{
        position: 'absolute',
        left: spec.left,
        top: spec.top,
        width: spec.size,
        height: spec.size,
        borderRadius: '50%',
        zIndex: spec.layer === 'fg' ? 6 : 2,
        y,
        x,
        scale,
        opacity,
        willChange: 'transform, opacity',
        pointerEvents: 'none',
        border: '1px solid rgba(255, 255, 255, 0.92)',
        background:
          'radial-gradient(circle at 28% 24%, rgba(255,255,255,0.96) 0%, rgba(255,255,255,0.22) 22%, rgba(255,255,255,0.04) 50%, rgba(188,224,242,0.3) 74%, rgba(236,46,138,0.24) 92%, rgba(0,149,217,0.32) 100%)',
        boxShadow:
          'inset 2px 3px 8px rgba(255, 255, 255, 0.96), inset -3px -4px 9px rgba(236, 46, 138, 0.2)',
      }}
    >
      <span
        style={{
          position: 'absolute',
          left: '18%',
          top: '13%',
          width: '34%',
          height: '18%',
          borderRadius: '50%',
          background: 'linear-gradient(135deg, rgba(255,255,255,1) 0%, rgba(255,255,255,0.25) 100%)',
          transform: 'rotate(-34deg)',
        }}
      />
      <span
        style={{
          position: 'absolute',
          left: '31%',
          top: '29%',
          width: '10%',
          height: '10%',
          borderRadius: '50%',
          background: 'rgba(255,255,255,0.96)',
        }}
      />
    </motion.div>
  );
}

export const MotionHero: React.FC<MotionHeroProps> = ({
  selectedPet,
  onSelectPet,
  onCheckAvailability,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const stageAreaRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState(0);
  const [scrubBubbles, setScrubBubbles] = useState<InteractiveBubble[]>([]);
  const lastSpawnRef = useRef(0);
  const reduced = Boolean(useReducedMotion());

  const { scrollYProgress: progress } = useScroll({
    target: ref,
    offset: ['start start', 'end end'],
  });

  useMotionValueEvent(progress, 'change', (v) => {
    setStage(v < 0.24 ? 0 : v < 0.52 ? 1 : v < 0.78 ? 2 : 3);
  });

  const accessory = useTransform(progress, [0, 0.76, 0.82, 1], [0, 0, 1, 1]);
  const bath = useTransform(progress, [0, 0.22, 0.27, 0.5, 0.55, 1], [0, 0, 1, 1, 0, 0]);
  const dry = useTransform(progress, [0, 0.5, 0.55, 0.75, 0.8, 1], [0, 0, 1, 1, 0, 0]);
  const dryerX = useTransform(progress, [0, 0.5, 0.57, 0.75, 0.81, 1], [95, 95, 0, 0, 110, 110]);
  const ctaY = useTransform(progress, [0, 0.76, 0.86, 1], [6, 4, 0, 0]);
  const ctaOpacity = useTransform(progress, [0, 0.76, 0.86, 1], [0.92, 0.95, 1, 1]);

  function go(index: number) {
    if (!ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const distance = Math.max(1, ref.current.offsetHeight - window.innerHeight);
    window.scrollTo({
      top: window.scrollY + r.top + distance * [0.08, 0.38, 0.66, 0.96][index],
      behavior: reduced ? 'auto' : 'smooth',
    });
  }

  const spawnBubble = (clientX: number, clientY: number) => {
    const now = Date.now();
    if (now - lastSpawnRef.current < 65) return;
    lastSpawnRef.current = now;
    const rect = stageAreaRef.current?.getBoundingClientRect();
    if (!rect) return;
    const id = now + Math.random();
    setScrubBubbles((prev) => [
      ...prev.slice(-14),
      {
        id,
        x: clientX - rect.left,
        y: clientY - rect.top,
        size: 18 + Math.round(Math.random() * 24),
        color: Math.random() > 0.45 ? 'blue' : 'pink',
      },
    ]);
    window.setTimeout(() => {
      setScrubBubbles((prev) => prev.filter((b) => b.id !== id));
    }, 900);
  };

  const labels = [
    'Scruffy & Playful',
    'Bath & Bubbles',
    'Blow-Dry Magic',
    'Fresh & Fabulous',
  ];

  const pastelMistBg =
    selectedPet === 'cat'
      ? 'radial-gradient(ellipse at 18% 45%, rgba(188,224,242,0.34), transparent 52%), radial-gradient(ellipse at 82% 45%, rgba(230,196,216,0.48), transparent 54%), linear-gradient(180deg, #F7FAFC 0%, #EDF5FB 100%)'
      : 'radial-gradient(ellipse at 18% 45%, rgba(188,224,242,0.42), transparent 52%), radial-gradient(ellipse at 85% 48%, rgba(230,196,216,0.34), transparent 52%), linear-gradient(180deg, #F7FAFC 0%, #EDF5FB 100%)';

  return (
    <section
      ref={ref}
      className="relative w-full h-[340svh] m-0 p-0 text-[#273F4B]"
      style={{ backgroundColor: '#F7FAFC' }}
      aria-label="The Tidy Paws Experience"
    >
      {/* Full-bleed edge-to-edge sticky stage anchored flush beneath Navbar, zero outer card wrappers */}
      <div
        ref={stageAreaRef}
        onMouseMove={(e) => spawnBubble(e.clientX, e.clientY)}
        onTouchMove={(e) => {
          if (e.touches[0]) spawnBubble(e.touches[0].clientX, e.touches[0].clientY);
        }}
        style={{ backgroundImage: pastelMistBg }}
        className="sticky top-16 md:top-20 w-screen h-[calc(100dvh-4rem)] md:h-[calc(100dvh-5rem)] min-h-[580px] sm:min-h-[640px] m-0 p-0 overflow-x-clip flex flex-col items-center justify-between pt-3 sm:pt-5 lg:pt-6 pb-3 sm:pb-5 select-none"
      >
        {/* Top-Corner Floating Pills in Clean Upper-Side Negative Space (Zero overlap with puppy head) */}
        <div className="hidden md:flex items-center justify-between w-full max-w-6xl px-6 pointer-events-none mb-1">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/85 backdrop-blur-md border border-[#D8EAF2] px-3.5 py-1.5 text-xs font-semibold text-[#548197] shadow-xs">
            <MapPin className="w-3.5 h-3.5 text-[#0095D9]" />
            <span>Mira Road East, Mumbai</span>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full bg-white/85 backdrop-blur-md border border-[#D8EAF2] px-3.5 py-1.5 text-xs font-semibold text-[#273F4B] shadow-xs">
            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
            <span>4.9 (1,200+ Pets Pampered)</span>
          </div>
        </div>

        {/* Hero Headline Block (Exact Framer Copy + Clean Compact Mobile Social Proof) */}
        <header className="relative z-10 text-center px-4 max-w-3xl mx-auto shrink-0">
          <div className="inline-flex items-center gap-2 border border-[#D8EAF2] bg-white/75 backdrop-blur-sm px-3.5 py-1.5 rounded-full text-[10px] font-extrabold tracking-[1.8px] text-[#548197] uppercase">
            <span className="w-1.5 h-1.5 rounded-full bg-[#0095D9]" />
            <span>THE TIDY PAWS EXPERIENCE</span>
          </div>

          <h1
            className="font-display text-balance font-black tracking-[-1.6px] mt-2.5 mb-1.5 text-[#273F4B]"
            style={{ fontSize: 'clamp(28px, 4.1vw, 54px)', lineHeight: 1.07 }}
          >
            Watch them go from <span style={{ color: BLUE }}>scruffy</span> to{' '}
            <span style={{ color: PINK }}>fluffy!</span>
          </h1>

          <p className="text-sm text-[#7B8C96] leading-relaxed">
            A splash of love, a little fluff, and a whole lot of tail wags.
          </p>

          {/* Compact Social Proof Line on Mobile/Small Screens */}
          <div className="flex md:hidden items-center justify-center gap-3 mt-1.5 text-[11px] font-semibold text-[#548197]">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3 h-3 text-[#0095D9]" />
              Mira Road East
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-[#273F4B]">
              <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
              4.9 (1,200+ Pets)
            </span>
          </div>
        </header>

        {/* Generous Static Unclipped Pet Stage — Tall Ceiling Room, Bottom-Center Anchor */}
        <div className="relative w-full max-w-5xl flex-1 min-h-0 flex items-end justify-center pt-4 sm:pt-6">
          {/* Soft Pastel Oval Floor Shadow */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              bottom: '1.5%',
              left: '9%',
              width: '82%',
              height: '21%',
              borderRadius: '50%',
              background: 'linear-gradient(115deg, #F8E8EE, #E0F2FE)',
              border: '1px solid #ffffff',
              boxShadow: '0 20px 38px #59748010, inset 0 -9px 0 #c8dce33d',
            }}
          />

          {/* Static Uncropped Pet Illustrations (zero outer card, zero head wobble/tilt) */}
          <div
            className="relative w-[90%] sm:w-[86%] h-[92%] mb-[2%] z-[2] flex items-end justify-center"
            style={{ mixBlendMode: 'multiply' }}
          >
            <StaticPetArtwork accessory={accessory} progress={progress} />
          </div>

          {/* Pastel Spa Shower (Stage 02) */}
          <motion.div
            style={{
              opacity: bath,
              position: 'absolute',
              top: '6%',
              left: '6%',
              width: '15%',
              maxWidth: 100,
              rotate: -15,
              zIndex: 3,
              pointerEvents: 'none',
            }}
          >
            <svg viewBox="0 0 100 120" aria-label="Pastel spa shower">
              <path
                d="M21 63V28Q21 7 44 7H54Q72 7 72 30"
                fill="none"
                stroke="#A7D9EB"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <path d="M52 35Q72 13 92 35v10H52Z" fill="#83C4DF" />
              {[56, 72, 88].map((x) => (
                <path
                  key={x}
                  d={`M${x} 57v12m0 12v10`}
                  stroke="#94D4EF"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              ))}
            </svg>
          </motion.div>

          {/* Retro Blow Dryer (Stage 03) */}
          <motion.div
            style={{
              opacity: dry,
              x: dryerX,
              position: 'absolute',
              right: '5%',
              top: '4%',
              width: '18%',
              maxWidth: 145,
              rotate: 20,
              zIndex: 3,
              pointerEvents: 'none',
            }}
          >
            <svg viewBox="0 0 160 150" aria-label="Retro blow dryer">
              <path d="m72 62 7 68q18 12 31-4L98 65" fill="#D49BB5" />
              <path d="M32 19h62q55 0 55 32T94 84H32Z" fill="#E6C4D8" />
              <path d="m32 19-25 9v47l25 9Z" fill="#B9DCEC" />
              <ellipse cx="119" cy="51" rx="17" ry="21" fill="#D4A9C0" />
              <path d="M112 37v28m7-30v32m7-28v24" stroke="#FAEDF3" strokeWidth="3" />
              <path
                d="M3 43h-25m23 14h-35m36 14h-24"
                stroke="#BCE0F2"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          </motion.div>

          {/* Warm Wind Streams */}
          <motion.svg
            viewBox="0 0 300 130"
            aria-hidden="true"
            style={{
              opacity: dry,
              position: 'absolute',
              right: '16%',
              top: '16%',
              width: '36%',
              height: '28%',
              pointerEvents: 'none',
              zIndex: 3,
            }}
          >
            <defs>
              <linearGradient id="warmWind">
                <stop stopColor="#F3C990" stopOpacity="0" />
                <stop offset="1" stopColor="#E9BB82" stopOpacity=".8" />
              </linearGradient>
            </defs>
            {[20, 50, 80].map((v, i) => (
              <motion.path
                key={v}
                d={`M290 ${v} C220 ${v - 20} 140 ${v + 40} 10 ${v + 12}`}
                fill="none"
                stroke="url(#warmWind)"
                strokeWidth="3"
                strokeLinecap="round"
                animate={
                  reduced
                    ? {}
                    : {
                        pathLength: [0, 1],
                        opacity: [0, 0.8, 0],
                      }
                }
                transition={{
                  duration: 0.95,
                  delay: i * 0.16,
                  repeat: Infinity,
                }}
              />
            ))}
          </motion.svg>

          {/* Fresh & Fabulous Sparkles */}
          <motion.div
            style={{
              opacity: accessory,
              position: 'absolute',
              inset: 0,
              zIndex: 3,
              pointerEvents: 'none',
            }}
          >
            {Array.from({ length: 12 }, (_, i) => (
              <motion.svg
                key={i}
                width={10 + (i % 3) * 3}
                height={14 + (i % 3) * 3}
                viewBox="0 0 20 24"
                style={{
                  position: 'absolute',
                  left: `${8 + ((i * 23) % 85)}%`,
                  top: `${5 + ((i * 17) % 65)}%`,
                  willChange: 'transform',
                }}
                animate={
                  reduced
                    ? {}
                    : {
                        y: [0, -8, 0],
                        scale: [0.75, 1.15, 0.75],
                        rotate: [0, 18, 0],
                      }
                }
                transition={{
                  duration: 1.3 + (i % 3) * 0.35,
                  delay: i * 0.08,
                  repeat: Infinity,
                }}
              >
                <path
                  d="M10 0Q11 10 20 12Q11 14 10 24Q9 14 0 12Q9 10 10 0"
                  fill={['#BCE0F2', '#E6C4D8', '#EACD9C'][i % 3]}
                />
              </motion.svg>
            ))}
          </motion.div>

          {/* Decorative Paws & Gentle Care Note */}
          <motion.div
            style={{
              opacity: accessory,
              position: 'absolute',
              left: '6%',
              top: '44%',
              rotate: -18,
              pointerEvents: 'none',
            }}
          >
            <Paw color="#86C9E3" />
          </motion.div>
          <motion.div
            style={{
              opacity: accessory,
              position: 'absolute',
              right: '8%',
              top: '56%',
              pointerEvents: 'none',
            }}
          >
            <Paw color="#D6A8C4" />
          </motion.div>
          <div
            className="hidden sm:block"
            style={{
              position: 'absolute',
              left: '1%',
              bottom: '9%',
              transform: 'rotate(-8deg)',
              fontSize: 12,
              color: '#548197',
              padding: '7px 13px',
              background: 'rgba(255,255,255,0.82)',
              border: '1px solid white',
              borderRadius: 14,
              pointerEvents: 'none',
            }}
          >
            Gentle care, always.
          </div>

          {/* Frosted Review Comment Badge in Right Negative Space */}
          <div className="hidden lg:block absolute right-2 bottom-[14%] max-w-[200px] rounded-2xl bg-white/80 backdrop-blur-md border border-white px-3.5 py-2.5 shadow-xs pointer-events-none">
            <p className="text-[11px] font-medium text-[#273F4B] leading-snug">
              “Cage-free drying kept Milo wagging the whole time!”
            </p>
            <p className="text-[10px] font-bold text-[#EC2E8A] mt-1">
              Rhea D. · Golden Retriever
            </p>
          </div>
        </div>

        {/* Full-Viewport Iridescent Glossy 3D Soap Bubbles */}
        {BUBBLE_SPECS.map((spec, idx) => (
          <ShinyBubble key={idx} spec={spec} index={idx} p={progress} />
        ))}

        {/* Interactive Cursor / Touch Soap Bubble Scrub */}
        <AnimatePresence>
          {scrubBubbles.map((b) => (
            <motion.div
              key={b.id}
              initial={{ opacity: 0.95, scale: 0.35, y: 0 }}
              animate={{ opacity: 0, scale: 1.3, y: -85 }}
              exit={{ opacity: 0 }}
              transition={{ type: 'spring', stiffness: 180, damping: 18 }}
              style={{
                position: 'absolute',
                left: b.x - b.size / 2,
                top: b.y - b.size / 2,
                width: b.size,
                height: b.size,
                borderRadius: '50%',
                pointerEvents: 'none',
                zIndex: 8,
                border: '1px solid rgba(255,255,255,0.92)',
                background:
                  b.color === 'blue'
                    ? 'radial-gradient(circle at 28% 24%, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.22) 24%, rgba(0,149,217,0.28) 68%, rgba(236,46,138,0.26) 100%)'
                    : 'radial-gradient(circle at 28% 24%, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.22) 24%, rgba(236,46,138,0.28) 68%, rgba(188,224,242,0.34) 100%)',
                boxShadow:
                  '0 8px 18px rgba(0,149,217,0.16), inset 2px 3px 8px rgba(255,255,255,0.98), inset -4px -4px 10px rgba(236,46,138,0.24)',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  left: '18%',
                  top: '14%',
                  width: '32%',
                  height: '16%',
                  borderRadius: '50%',
                  background: 'rgba(255,255,255,0.98)',
                  transform: 'rotate(-32deg)',
                }}
              />
            </motion.div>
          ))}
        </AnimatePresence>

        {/* Bottom 4-Stage Interactive Stepper + CTA */}
        <div className="relative z-10 w-full max-w-3xl mx-auto px-3 sm:px-6 text-center shrink-0">
          <div
            role="group"
            aria-label="Spa transformation stages"
            className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-[#EEF3F6]/90 backdrop-blur-md border border-[#E4EBF0]"
          >
            {labels.map((label, i) => {
              const active = stage === i;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => go(i)}
                  aria-pressed={active}
                  className={`min-h-[42px] px-2.5 py-1.5 rounded-full text-[11px] sm:text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap truncate ${
                    active
                      ? 'bg-white text-[#0095D9] shadow-xs'
                      : 'text-[#8697A1] hover:text-[#273F4B]'
                  }`}
                >
                  <span className="opacity-55 mr-1 font-mono-num">0{i + 1}</span>
                  {label}
                </button>
              );
            })}
          </div>

          <div className="h-1 bg-[#E4EDF1] rounded-full mt-2.5 mx-4 overflow-hidden">
            <motion.div
              className="h-full bg-gradient-to-r from-[#0095D9] to-[#EC2E8A] origin-left"
              style={{ scaleX: progress }}
            />
          </div>

          <motion.div
            style={{ y: ctaY, opacity: ctaOpacity }}
            className="mt-3 flex flex-wrap items-center justify-center gap-3"
          >
            <div className="inline-flex items-center gap-1 bg-white/85 border border-slate-200/80 rounded-full p-1">
              {(['dog', 'cat', 'other'] as PetSpecies[]).map((pet) => (
                <button
                  key={pet}
                  type="button"
                  onClick={() => onSelectPet(pet)}
                  className={`cursor-pointer px-3 py-1.5 rounded-full text-xs font-bold capitalize transition-colors ${
                    selectedPet === pet
                      ? pet === 'cat'
                        ? 'bg-[#EC2E8A] text-white'
                        : 'bg-[#0095D9] text-white'
                      : 'text-slate-600 hover:text-[#1E1E1E]'
                  }`}
                >
                  {pet === 'other' ? 'Other Pets' : pet}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onCheckAvailability}
              className="cursor-pointer inline-flex items-center gap-2.5 rounded-full text-white font-display font-bold text-xs sm:text-sm px-6 py-3 shadow-md bg-[#0095D9] hover:bg-[#007eb8] transition-colors min-h-[44px] whitespace-nowrap"
            >
              <span>Check Availability &amp; Book Slot</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </motion.div>

          <p className="text-[10px] tracking-[2px] text-[#92A3AD] uppercase mt-2">
            Scroll to see the happy happen
          </p>
        </div>
      </div>
    </section>
  );
};
