import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Instagram,
  MoveHorizontal,
  Pause,
  Play,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { InstagramReel, PetSpecies, SalonSettings, ServiceCategory, ServicePackage } from '../types.ts';

interface LandingSectionsProps {
  selectedPet: PetSpecies;
  services: ServicePackage[];
  settings: SalonSettings | null;
  onStartBooking: (category?: ServiceCategory, serviceId?: number, petType?: PetSpecies) => void;
}

export const LandingSections: React.FC<LandingSectionsProps> = ({
  selectedPet,
  services,
  settings,
  onStartBooking,
}) => {
  const [sliderPos, setSliderPos] = useState(52);
  const sliderContainerRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);

  const [serviceTab, setServiceTab] = useState<ServiceCategory>('grooming');
  const [activeReelIndex, setActiveReelIndex] = useState<number | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isPaused, setIsPaused] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);

  const isLightboxOpen = activeReelIndex !== null;
  useEffect(() => {
    if (!isLightboxOpen) return;
    const reelCount = reels.length;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveReelIndex(null);
      else if (e.key === 'ArrowRight')
        setActiveReelIndex((i) => (i === null ? i : (i + 1) % reelCount));
      else if (e.key === 'ArrowLeft')
        setActiveReelIndex((i) => (i === null ? i : (i - 1 + reelCount) % reelCount));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLightboxOpen]);

  const updateSliderFromClientX = (clientX: number) => {
    const rect = sliderContainerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSliderPos(Math.max(4, Math.min(96, Math.round(pct))));
  };

  const filteredServices = services.filter((s) => {
    if (s.category !== serviceTab) return false;
    if (s.petType === 'all') return true;
    return s.petType === selectedPet;
  });

  const displayServices =
    filteredServices.length > 0
      ? filteredServices
      : services.filter((s) => s.category === serviceTab);

  const reels = settings?.reels || [];
  const activeReel: InstagramReel | null =
    activeReelIndex !== null && reels[activeReelIndex] ? reels[activeReelIndex] : null;

  const getEmbedUrl = (url: string): string | null => {
    const match = url.match(/instagram\.com\/(?:reel|p)\/([A-Za-z0-9_-]+)/);
    if (!match) return null;
    return `https://www.instagram.com/reel/${match[1]}/embed/`;
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setIsPaused(false);
    } else {
      v.pause();
      setIsPaused(true);
    }
  };

  return (
    <div className="bg-[#FAFBFD] text-[#1E1E1E]">
      {/* Section 1: Interactive Before & After Grooming Slider */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-5 space-y-5">
            <p className="text-xs font-bold tracking-widest uppercase text-[#EC2E8A]">
              Real Spa Transformation
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1E1E1E] text-balance">
              Slide to see the scruffy-to-fluffy glow-up.
            </h2>
            <p className="text-base text-slate-600 leading-relaxed">
              Every coat gets an unhurried warm soak, gentle blow-dry fluffing, and breed-balanced scissor finishing—without rushed cage drying.
            </p>
            <div className="flex flex-wrap items-center gap-6 pt-2 border-t border-slate-200/80 text-sm text-slate-600">
              <div>
                <span className="block font-display font-bold text-xl text-[#1E1E1E] tabular-nums">100%</span>
                <span>Cage-free drying</span>
              </div>
              <div>
                <span className="block font-display font-bold text-xl text-[#0095D9] tabular-nums">pH-Balanced</span>
                <span>Oat &amp; botanical washes</span>
              </div>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onStartBooking('grooming', undefined, selectedPet)}
                className="cursor-pointer inline-flex items-center gap-2.5 bg-[#1E1E1E] hover:bg-[#0095D9] text-white font-semibold text-sm px-6 py-3.5 rounded-full transition-colors min-h-[44px]"
              >
                <span>Book This Glow-Up</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div
              ref={sliderContainerRef}
              onPointerDown={(e) => {
                isDraggingRef.current = true;
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                updateSliderFromClientX(e.clientX);
              }}
              onPointerMove={(e) => {
                if (!isDraggingRef.current) return;
                updateSliderFromClientX(e.clientX);
              }}
              onPointerUp={() => {
                isDraggingRef.current = false;
              }}
              className="relative w-full aspect-[4/3] rounded-3xl overflow-hidden border border-slate-200/80 shadow-lg select-none touch-none cursor-ew-resize bg-white"
            >
              <img
                src="/src/assets/images/after_fluffy_dog_1797428862162.jpg"
                alt="After grooming: ultra-fluffy Cavapoo puppy with sky blue bow"
                referrerPolicy="no-referrer"
                draggable={false}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
              >
                <img
                  src="/src/assets/images/before_scruffy_dog_1797428862082.jpg"
                  alt="Before grooming: scruffy damp Cavapoo puppy"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              </div>

              <span className="absolute top-4 left-4 bg-white/90 backdrop-blur-sm text-[#1E1E1E] text-xs font-bold px-3 py-1.5 rounded-full shadow-xs pointer-events-none">
                Before Bath
              </span>
              <span className="absolute top-4 right-4 bg-[#0095D9]/90 backdrop-blur-sm text-white text-xs font-bold px-3 py-1.5 rounded-full shadow-xs pointer-events-none">
                Spa Fresh
              </span>

              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.3)] pointer-events-none"
                style={{ left: `${sliderPos}%` }}
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-11 h-11 rounded-full bg-white text-[#0095D9] shadow-lg border-2 border-[#BCE0F2] flex items-center justify-center">
                  <MoveHorizontal className="w-5 h-5" />
                </div>
              </div>

              <input
                type="range"
                min={4}
                max={96}
                value={sliderPos}
                onChange={(e) => setSliderPos(Number(e.target.value))}
                aria-label="Before and after grooming comparison slider"
                className="sr-only"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Services & Packages Showcase */}
      <section id="services" className="border-t border-slate-200/70 bg-white py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-xs font-bold tracking-widest uppercase text-[#0095D9] mb-2">
                Tailored Care Menu
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1E1E1E]">
                Grooming &amp; Boarding Packages
              </h2>
            </div>

            <div className="flex w-full sm:inline-flex sm:w-auto items-center p-1 bg-slate-100 rounded-full self-start md:self-auto">
              <button
                type="button"
                onClick={() => setServiceTab('grooming')}
                className={`cursor-pointer flex-1 sm:flex-none px-3 sm:px-5 py-2 sm:py-2.5 rounded-full text-sm font-semibold leading-tight transition-all min-h-[44px] sm:whitespace-nowrap ${
                  serviceTab === 'grooming'
                    ? 'bg-white text-[#0095D9] shadow-xs'
                    : 'text-slate-600 hover:text-[#1E1E1E]'
                }`}
              >
                Grooming Spa
              </button>
              <button
                type="button"
                onClick={() => setServiceTab('boarding')}
                className={`cursor-pointer flex-1 sm:flex-none px-3 sm:px-5 py-2 sm:py-2.5 rounded-full text-sm font-semibold leading-tight transition-all min-h-[44px] sm:whitespace-nowrap ${
                  serviceTab === 'boarding'
                    ? 'bg-white text-[#EC2E8A] shadow-xs'
                    : 'text-slate-600 hover:text-[#1E1E1E]'
                }`}
              >
                Overnight Boarding
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayServices.map((pkg) => (
              <div
                key={pkg.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-[#FAFBFD] p-6 transition-colors hover:border-[#BCE0F2]"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 text-xs text-slate-500 mb-3">
                    <span className="capitalize font-medium">{pkg.petType === 'all' ? 'All Pets' : `${pkg.petType} Care`}</span>
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      <Clock className="w-3.5 h-3.5" />
                      {pkg.durationMins >= 1440 ? '24 hrs' : `${pkg.durationMins} mins`}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#1E1E1E]">{pkg.name}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{pkg.description}</p>

                  <ul className="mt-5 space-y-2 border-t border-slate-200/70 pt-4">
                    {pkg.inclusions.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-sm text-slate-700">
                        <Check className="w-4 h-4 text-[#0095D9] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-200/70 flex items-center justify-between gap-4">
                  <div>
                    <span className="text-xs text-slate-500 block">Starts at</span>
                    <span className="font-display text-2xl font-extrabold text-[#1E1E1E] tabular-nums">
                      ₹{pkg.priceInr.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onStartBooking(
                        pkg.category,
                        pkg.id,
                        pkg.petType === 'all' ? selectedPet : pkg.petType
                      )
                    }
                    className="cursor-pointer inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0095D9] hover:bg-[#007eb8] text-white text-sm font-semibold transition-colors min-h-[44px] whitespace-nowrap"
                  >
                    <span>Book</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: Before Groom Day */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <div className="max-w-2xl mb-12">
          <p className="text-xs font-bold tracking-widest uppercase text-[#EC2E8A] mb-2">
            Stress-Free Prep
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1E1E1E]">
            Before Groom Day
          </h2>
          <p className="mt-2 text-base text-slate-600">
            Three quick things that help our stylists make your pet’s visit gentle, safe, and tail-waggingly smooth.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-7">
            <span className="font-mono-num text-xs font-semibold text-[#0095D9]">01. Safety First</span>
            <h3 className="font-display text-xl font-bold text-[#1E1E1E] mt-2">Vaccine Records</h3>
            <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
              Keep Rabies and DHPP / FVRCP records handy—note them in your pet profile or bring your vaccination booklet on your first visit.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-7">
            <span className="font-mono-num text-xs font-semibold text-[#EC2E8A]">02. Gentle Care</span>
            <h3 className="font-display text-xl font-bold text-[#1E1E1E] mt-2">Tell Us About Them</h3>
            <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
              Share any matting, sensitive paws, sore spots, or nervous habits during booking so your stylist sets a calm, unhurried pace.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-7">
            <span className="font-mono-num text-xs font-semibold text-[#0095D9]">03. Instant Ping</span>
            <h3 className="font-display text-xl font-bold text-[#1E1E1E] mt-2">Photo When Ready</h3>
            <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
              The moment your pet is freshly fluff-dried and styled, we send a happy studio photo and pickup alert straight to your WhatsApp.
            </p>
          </div>
        </div>
      </section>

      {/* Section 4: Follow Our Transformations on Instagram (3-col Desktop / 2-col Mobile, In-Website Lightbox) */}
      <section id="happy-pets" className="border-t border-slate-200/70 bg-white py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-bold tracking-widest uppercase text-[#0095D9] mb-2">
                @tidypawspetgrooming
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1E1E1E]">
                Follow Our Transformations on Instagram
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Tap any Reel below to watch directly inside Tidy Paws without leaving the site.
              </p>
            </div>
            <a
              href={settings?.instagramUrl || 'https://www.instagram.com/tidypawspetgrooming'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-slate-200 hover:border-[#EC2E8A] text-sm font-semibold text-[#1E1E1E] hover:text-[#EC2E8A] transition-colors min-h-[44px] self-start sm:self-auto whitespace-nowrap"
            >
              <Instagram className="w-4 h-4" />
              <span>@tidypawspetgrooming</span>
            </a>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {reels.map((reel, idx) => (
              <div key={reel.id} className="group flex flex-col">
                <button
                  type="button"
                  onClick={() => {
                    setActiveReelIndex(idx);
                    setIsPaused(true);
                  }}
                  className="relative aspect-[9/16] rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/70 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0095D9]"
                >
                  {reel.videoUrl ? (
                    <video
                      poster={reel.coverImage || undefined}
                      playsInline
                      muted
                      preload="metadata"
                      className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                    >
                      <source src={reel.videoUrl} type="video/mp4" />
                    </video>
                  ) : reel.coverImage ? (
                    <img
                      src={reel.coverImage}
                      alt={reel.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#BCE0F2]/50 to-[#F9D8E6]/50 flex items-center justify-center p-4 text-center">
                      <span className="font-display font-bold text-sm text-[#1E1E1E]">{reel.title}</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent opacity-90 sm:opacity-75 group-hover:opacity-95 transition-opacity pointer-events-none" />

                  <div className="absolute top-3 right-3 w-10 h-10 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center text-[#1E1E1E] shadow-sm transition-transform group-hover:scale-110">
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </div>

                  <div className="hidden sm:block absolute bottom-0 inset-x-0 p-4 text-white opacity-95">
                    <span className="text-xs font-medium text-white/80 block mb-0.5">
                      {reel.petTag}
                    </span>
                    <span className="font-display text-base font-bold leading-snug block">
                      {reel.title}
                    </span>
                  </div>
                </button>

                {/* Mobile Caption Below Card */}
                <div className="sm:hidden pt-2 px-1">
                  <p className="font-display text-sm font-bold text-[#1E1E1E] truncate">{reel.title}</p>
                  <p className="text-xs text-slate-500 truncate">{reel.petTag}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 5: Pet Parent Reviews (Mira Road East) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-bold tracking-widest uppercase text-[#EC2E8A] mb-2">
              Mira Road East Reviews
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1E1E1E]">
              Trusted by Happy Pet Parents
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onStartBooking('grooming', undefined, selectedPet)}
            className="cursor-pointer inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#0096D6] hover:bg-[#007eb8] text-white text-sm font-bold min-h-[44px] self-start md:self-auto"
          >
            <span>Book Your Pet’s Spa Day</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              name: 'Rhea Deshmukh',
              pet: 'Milo · Golden Retriever',
              quote:
                'Milo usually panics around blow dryers, but the cage-free hand drying here kept him wagging his tail the entire session. Came home smelling like oat milk!',
            },
            {
              name: 'Karthik Nair',
              pet: 'Coco · Persian Cat',
              quote:
                'Their quiet feline corner is a blessing. Zero barking nearby, super gentle dematting around Coco’s collar, and the WhatsApp photo alert when ready is adorable.',
            },
            {
              name: 'Sneha Kulkarni',
              pet: 'Biscuit · Shih Tzu',
              quote:
                'Super hygienic studio in Mira Road East. Easy slot booking without having to pay upfront online, and Biscuit’s teddy cut stays neat for weeks.',
            },
          ].map((rev) => (
            <div key={rev.name} className="rounded-2xl border border-slate-200/80 bg-white p-6 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center gap-1 text-amber-400">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-current" />
                  ))}
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">“{rev.quote}”</p>
              </div>
              <div className="pt-3 border-t border-slate-100">
                <p className="font-display font-bold text-sm text-[#1E1E1E]">{rev.name}</p>
                <p className="text-xs font-medium text-[#0096D6]">{rev.pet}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200/80 bg-[#FAFBFD] py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <img
              src="/assets/tidy-paws-logo.png"
              alt="Tidy Paws Pet Salon & Spa"
              draggable={false}
              className="h-9 w-auto object-contain"
            />
            <p className="text-sm text-slate-500 mt-1.5">
              {settings?.salonAddress || 'Tidy Paws Luxury Pet Grooming Salon, Mira Road East, Mira-Bhayandar, Maharashtra'}
            </p>
            <p className="text-xs text-slate-400 mt-1 tabular-nums">
              Open daily · {settings?.openHour || '09:30'} – {settings?.closeHour || '20:00'} · WhatsApp +91 7738480014
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm text-slate-600">
            <button
              type="button"
              onClick={() => onStartBooking()}
              className="cursor-pointer hover:text-[#0095D9] font-medium"
            >
              Book Appointment
            </button>
            <a
              href={settings?.instagramUrl || 'https://www.instagram.com/tidypawspetgrooming'}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#EC2E8A] font-medium"
            >
              Instagram
            </a>
            <a
              href={settings?.salonMapUrl || 'https://maps.google.com/?q=Tidy+Paws+Pet+Salon+Mira+Road+East'}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#0095D9] font-medium"
            >
              Directions
            </a>
          </div>
        </div>
      </footer>

      {/* In-Website Video Lightbox Modal (No Redirect on Click) */}
      {activeReel && activeReelIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setActiveReelIndex(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activeReel.title}
            className="relative w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 shrink-0">
              <div className="min-w-0 pr-2">
                <p className="font-display font-bold text-sm text-[#1E1E1E] truncate">
                  {activeReel.title}
                </p>
                <p className="text-xs text-slate-500 truncate">{activeReel.petTag}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveReelIndex(null)}
                aria-label="Close video lightbox"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-600 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Inline Video / Embed Player Stage */}
            <div className="relative aspect-[9/16] max-h-[58dvh] w-full bg-slate-950 flex items-center justify-center overflow-hidden">
              {activeReel.videoUrl ? (
                <>
                  <video
                    key={activeReel.id}
                    ref={videoRef}
                    poster={activeReel.coverImage || undefined}
                    playsInline
                    controls
                    loop
                    muted={isMuted}
                    preload="metadata"
                    onPlay={() => setIsPaused(false)}
                    onPause={() => setIsPaused(true)}
                    className="w-full h-full object-cover"
                  >
                    <source src={activeReel.videoUrl} type="video/mp4" />
                  </video>
                  {isPaused && (
                    <button
                      type="button"
                      onClick={togglePlay}
                      aria-label="Play video"
                      className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/30 transition-colors cursor-pointer"
                    >
                      <span className="w-16 h-16 rounded-full bg-white/95 text-[#0096D6] shadow-xl flex items-center justify-center">
                        <Play className="w-7 h-7 fill-current ml-1" />
                      </span>
                    </button>
                  )}
                  <div className="absolute top-3 left-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={togglePlay}
                      className="min-h-[36px] px-3 rounded-full bg-black/65 text-white text-xs font-semibold flex items-center gap-1.5 backdrop-blur-sm cursor-pointer"
                    >
                      {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                      <span>{isPaused ? 'Play' : 'Pause'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsMuted((m) => !m)}
                      className="min-h-[36px] px-3 rounded-full bg-black/65 text-white text-xs font-semibold flex items-center gap-1.5 backdrop-blur-sm cursor-pointer"
                    >
                      {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                      <span>{isMuted ? 'Unmute' : 'Sound On'}</span>
                    </button>
                  </div>
                </>
              ) : getEmbedUrl(activeReel.url) ? (
                <iframe
                  src={getEmbedUrl(activeReel.url)!}
                  title={activeReel.title}
                  className="w-full h-full border-0"
                  allow="autoplay; clipboard-write; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              ) : activeReel.coverImage ? (
                <img
                  src={activeReel.coverImage}
                  alt={activeReel.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-slate-900 text-white/75 flex items-center justify-center p-6 text-center text-sm">
                  Upload an MP4 clip in Owner Panel → Instagram Feed to play directly here.
                </div>
              )}

              {/* Previous / Next Reel Swipe Arrows */}
              {reels.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous Reel"
                    onClick={() =>
                      setActiveReelIndex((activeReelIndex - 1 + reels.length) % reels.length)
                    }
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/85 hover:bg-white text-[#1E1E1E] shadow-md flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next Reel"
                    onClick={() => setActiveReelIndex((activeReelIndex + 1) % reels.length)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/85 hover:bg-white text-[#1E1E1E] shadow-md flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            {/* Bottom Booking Action + Subtle Instagram Corner Link */}
            <div className="p-4 space-y-2.5 bg-[#FAFBFD] border-t border-slate-100 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveReelIndex(null);
                  onStartBooking('grooming', undefined, selectedPet);
                }}
                className="w-full cursor-pointer inline-flex items-center justify-center gap-2 bg-[#0095D9] hover:bg-[#007eb8] text-white text-sm font-bold py-3 px-5 rounded-full min-h-[46px] transition-colors"
              >
                <span>Book This Grooming Style</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                <span className="font-mono-num">
                  {activeReelIndex + 1} / {reels.length}
                </span>
                <a
                  href={activeReel.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[#EC2E8A] transition-colors"
                >
                  <span>View on Instagram</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
