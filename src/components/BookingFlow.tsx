import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  MessageCircle,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  CAT_BREEDS,
  DOG_BREEDS,
  buildGoogleCalendarUrl,
  buildWhatsappMessage,
  buildWhatsappUrl,
  formatTime12h,
} from '../data/breeds.ts';
import type {
  Booking,
  Groomer,
  PaymentMethod,
  Pet,
  PetSpecies,
  SalonSettings,
  ServiceCategory,
  ServicePackage,
  SlotAvailability,
  SpaAddon,
  User,
} from '../types.ts';
import { AuthPanel } from './AuthModal.tsx';

interface BookingFlowProps {
  user: User | null;
  token: string | null;
  services: ServicePackage[];
  addons: SpaAddon[];
  groomers: Groomer[];
  settings: SalonSettings | null;
  initialCategory?: ServiceCategory;
  initialServiceId?: number;
  initialPetType?: PetSpecies;
  onAuthSuccess: (token: string, user: User) => void;
  onDoneHome: () => void;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const BookingFlow: React.FC<BookingFlowProps> = ({
  user,
  token,
  services,
  addons,
  groomers,
  settings,
  initialCategory = 'grooming',
  initialServiceId,
  initialPetType = 'dog',
  onAuthSuccess,
  onDoneHome,
}) => {
  const [step, setStep] = useState(1);

  // Step 1
  const [category, setCategory] = useState<ServiceCategory>(initialCategory);
  const [petType, setPetType] = useState<PetSpecies>(initialPetType);
  const [breedQuery, setBreedQuery] = useState('');
  const [selectedBreed, setSelectedBreed] = useState('');
  const [breedDropdownOpen, setBreedDropdownOpen] = useState(false);
  const [otherSpeciesText, setOtherSpeciesText] = useState('');
  const [weightVal, setWeightVal] = useState('');
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lbs'>('kg');
  const [ageVal, setAgeVal] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState<number | null>(initialServiceId || null);

  // Step 2
  const [selectedAddonIds, setSelectedAddonIds] = useState<number[]>([]);
  const [groomerName, setGroomerName] = useState('No preference — First available');
  const [petNotes, setPetNotes] = useState('');

  // Step 3
  const [savedPets, setSavedPets] = useState<Pet[]>([]);
  const [selectedSavedPetId, setSelectedSavedPetId] = useState<number | 'new'>('new');
  const [petName, setPetName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerMobile, setOwnerMobile] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');

  // Step 4 & Step 6 Waiver (Unchecked by default)
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [photoConsent, setPhotoConsent] = useState(true);
  const [marketingOptIn, setMarketingOptIn] = useState(false);

  // Step 5 (Calendar & Multi-Capacity Slots)
  const today = useMemo(() => new Date(), []);
  const [calMonth, setCalMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState(() => toIsoDate(today));
  const [slots, setSlots] = useState<SlotAvailability[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState('');

  // Step 6 (Pay at Salon Default + Standby Guard)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('salon');
  const [standbyModalOpen, setStandbyModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);
  const [waDispatchStatus, setWaDispatchStatus] = useState<string>('');

  useEffect(() => {
    if (user) {
      setOwnerName(`${user.firstName} ${user.lastName}`.trim());
      setOwnerMobile(user.mobile || '');
      setOwnerEmail(user.email || '');
      setMarketingOptIn(Boolean(user.marketingOptIn));
      if (user.role === 'customer') {
        fetch('/api/customer/pets', {
          credentials: 'include',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
          .then((r) => r.json())
          .then((data) => {
            if (Array.isArray(data.pets)) {
              setSavedPets(data.pets);
              if (data.pets.length > 0 && selectedSavedPetId === 'new' && !petName) {
                const first = data.pets[0] as Pet;
                setSelectedSavedPetId(first.id);
                setPetName(first.name);
              }
            }
          })
          .catch(() => {});
      }
    }
  }, [user, token]);

  useEffect(() => {
    setSlotsLoading(true);
    fetch(`/api/availability?date=${encodeURIComponent(selectedDate)}`)
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.slots)) setSlots(data.slots);
      })
      .catch(() => {})
      .finally(() => setSlotsLoading(false));
  }, [selectedDate]);

  const breedList = petType === 'dog' ? DOG_BREEDS : petType === 'cat' ? CAT_BREEDS : [];
  const filteredBreeds = breedList.filter((b) =>
    b.toLowerCase().includes(breedQuery.trim().toLowerCase())
  );

  const matchingServices = services.filter((s) => {
    if (s.category !== category) return false;
    if (s.petType === 'all') return true;
    return s.petType === petType;
  });

  const petDetailsReady =
    petType === 'other'
      ? otherSpeciesText.trim().length > 1
      : Boolean(selectedBreed || breedQuery.trim()) && weightVal.trim().length > 0 && ageVal.trim().length > 0;

  const selectedService = services.find((s) => s.id === selectedServiceId) || null;
  const selectedAddons = addons.filter((a) => selectedAddonIds.includes(a.id));
  const addonsTotal = selectedAddons.reduce((sum, a) => sum + a.priceInr, 0);
  const grandTotal = (selectedService?.priceInr || 0) + addonsTotal;

  const toggleAddon = (id: number) => {
    setSelectedAddonIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDayIdx = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = [];
    for (let i = 0; i < firstDayIdx; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
    return cells;
  }, [calMonth]);

  const todayIso = toIsoDate(today);

  const handleSelectPayment = (method: PaymentMethod) => {
    if ((method === 'upi' || method === 'card') && !settings?.onlinePaymentActive) {
      setStandbyModalOpen(true);
      return;
    }
    setPaymentMethod(method);
  };

  const handleConfirmBooking = async () => {
    if (!selectedService || !selectedDate || !selectedTimeSlot) return;
    if (!termsAccepted) {
      setSubmitError('Please accept the Terms & Conditions and Liability Waiver.');
      return;
    }
    setSubmitError('');
    setSubmitting(true);
    try {
      const resolvedBreed =
        petType === 'other'
          ? otherSpeciesText.trim()
          : selectedBreed || breedQuery.trim();
      const resolvedPetName =
        petType === 'other'
          ? petName.trim() || otherSpeciesText.trim()
          : petName.trim() || resolvedBreed;

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/bookings', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          serviceId: selectedService.id,
          addonIds: selectedAddonIds,
          groomerName,
          date: selectedDate,
          timeSlot: selectedTimeSlot,
          paymentMethod,
          notes: petNotes,
          customerName: ownerName.trim(),
          customerMobile: ownerMobile.trim(),
          customerEmail: ownerEmail.trim(),
          petId: selectedSavedPetId === 'new' ? null : selectedSavedPetId,
          petName: resolvedPetName,
          petSpecies: petType,
          petBreed: resolvedBreed,
          petWeight: weightVal ? `${weightVal} ${weightUnit}` : '',
          petAge: ageVal,
          termsAccepted,
          photoConsent,
          marketingOptIn,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'PAYMENT_STANDBY') {
          setStandbyModalOpen(true);
          return;
        }
        setSubmitError(data.error || 'Could not confirm booking.');
        if (res.status === 409) setStep(5);
      } else {
        setConfirmedBooking(data.booking);
        // Fire automated WhatsApp notification route (Live API or Standby Log)
        fetch('/api/notifications/whatsapp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bookingId: data.booking.id }),
        })
          .then((r) => r.json())
          .then((waRes) => {
            setWaDispatchStatus(waRes.customerDispatch?.mode || 'standby');
          })
          .catch(() => {});
      }
    } catch {
      setSubmitError('Network error while confirming booking.');
    } finally {
      setSubmitting(false);
    }
  };

  const stepTitles = [
    'Pet & Package',
    'Add-ons',
    'Owner Details',
    'Waiver',
    'Date & Time',
    'Payment',
  ];

  // --- CONFIRMATION VIEW ---
  if (confirmedBooking) {
    const waMessage = buildWhatsappMessage(confirmedBooking, settings);
    const waFallbackSalonUrl = buildWhatsappUrl(confirmedBooking, settings, true);
    const gcalUrl = buildGoogleCalendarUrl(
      confirmedBooking,
      settings,
      selectedService?.durationMins || 60
    );

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
        <div className="rounded-3xl bg-white border border-slate-200/80 shadow-sm p-6 sm:p-10 space-y-8">
          <div className="text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <p className="font-mono-num text-xs font-bold text-[#0095D9] tracking-widest uppercase">
              Order #{confirmedBooking.referenceCode} Confirmed
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#1E1E1E]">
              We can’t wait to pamper {confirmedBooking.petName}!
            </h1>
            <p className="text-sm text-slate-600">
              {confirmedBooking.serviceName} · {confirmedBooking.date} at{' '}
              {formatTime12h(confirmedBooking.timeSlot)}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-2xl bg-[#FAFBFD] border border-slate-200/80 p-5 text-sm">
            <div>
              <span className="text-xs text-slate-500 block">Stylist</span>
              <span className="font-semibold text-[#1E1E1E]">{confirmedBooking.groomerName}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Payment Status</span>
              <span className="font-semibold text-[#1E1E1E]">{confirmedBooking.paymentStatus}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Total Amount</span>
              <span className="font-display font-extrabold text-lg text-[#1E1E1E] tabular-nums">
                ₹{confirmedBooking.totalInr.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* WhatsApp Confirmation & Calendar Card */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <MessageCircle className="w-5 h-5 text-emerald-600" />
                <h2 className="font-display font-bold text-base text-[#1E1E1E]">
                  WhatsApp Confirmation (+91 7738480014)
                </h2>
              </div>
              <span className="text-xs font-mono-num text-emerald-700 font-semibold">
                {waDispatchStatus === 'meta_cloud' || waDispatchStatus === 'partner'
                  ? `Auto-sent to ${confirmedBooking.customerMobile}`
                  : 'Standby Ready · Instant Receipt'}
              </span>
            </div>

            <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-700 bg-white rounded-xl border border-emerald-200/70 p-4 leading-relaxed">
              {waMessage}
            </pre>

            <div className="flex flex-col sm:flex-row gap-3">
              <a
                href={gcalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#0095D9] hover:bg-[#007eb8] text-white font-semibold text-sm px-5 py-3.5 rounded-full min-h-[48px] transition-colors"
              >
                <CalendarIcon className="w-4 h-4" />
                <span>Save to Google Calendar</span>
              </a>

              <a
                href={waFallbackSalonUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#16A34A] hover:bg-[#15803d] text-white font-semibold text-sm px-5 py-3.5 rounded-full min-h-[48px] transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Send / Save Receipt on WhatsApp</span>
              </a>
            </div>
          </div>

          <div className="text-center pt-2">
            <button
              type="button"
              onClick={onDoneHome}
              className="cursor-pointer text-sm font-semibold text-slate-600 hover:text-[#0095D9] py-2 px-4 min-h-[44px]"
            >
              Return to Tidy Paws Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <div className="mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-bold tracking-widest uppercase text-[#0095D9]">
              Online Spa Reservation · Mira Road East
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#1E1E1E] mt-1">
              Check Availability &amp; Book
            </h1>
          </div>
          {selectedService && (
            <div className="rounded-2xl bg-white border border-slate-200/80 px-4 py-2.5 text-sm flex items-center gap-3 self-start">
              <span className="text-slate-500">{selectedService.name}</span>
              <span className="font-display font-extrabold text-[#1E1E1E] tabular-nums">
                ₹{grandTotal.toLocaleString('en-IN')}
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {stepTitles.map((title, idx) => {
            const num = idx + 1;
            const active = step === num;
            const done = step > num;
            return (
              <button
                key={title}
                type="button"
                disabled={num > step}
                onClick={() => num < step && setStep(num)}
                className={`text-left px-3 py-2.5 rounded-xl border text-xs transition-colors min-h-[44px] ${
                  active
                    ? 'bg-[#0095D9] text-white border-[#0095D9] font-bold'
                    : done
                      ? 'bg-[#BCE0F2]/35 text-[#1E1E1E] border-[#BCE0F2] font-semibold cursor-pointer'
                      : 'bg-white text-slate-400 border-slate-200/70'
                }`}
              >
                <span className="font-mono-num block text-[10px] opacity-80">Step 0{num}</span>
                <span className="truncate block">{title}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-3xl bg-white border border-slate-200/80 shadow-sm p-5 sm:p-8">
        {/* STEP 1 */}
        {step === 1 && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#1E1E1E]">
                  1. Choose Service &amp; Pet Details
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Tell us about your companion to reveal tailored packages.
                </p>
              </div>
              <div className="inline-flex p-1 rounded-full bg-slate-100 self-start">
                <button
                  type="button"
                  onClick={() => {
                    setCategory('grooming');
                    setSelectedServiceId(null);
                  }}
                  className={`cursor-pointer px-5 py-2.5 rounded-full text-sm font-semibold min-h-[44px] transition-all ${
                    category === 'grooming' ? 'bg-white text-[#0095D9] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Grooming
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCategory('boarding');
                    setSelectedServiceId(null);
                  }}
                  className={`cursor-pointer px-5 py-2.5 rounded-full text-sm font-semibold min-h-[44px] transition-all ${
                    category === 'boarding' ? 'bg-white text-[#EC2E8A] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Boarding
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#1E1E1E] mb-2">Pet Type</label>
              <div className="grid grid-cols-3 gap-3 max-w-md">
                {(['dog', 'cat', 'other'] as PetSpecies[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setPetType(type);
                      setSelectedBreed('');
                      setBreedQuery('');
                      setSelectedServiceId(null);
                    }}
                    className={`cursor-pointer min-h-[48px] rounded-2xl border text-sm font-bold capitalize transition-all ${
                      petType === type
                        ? type === 'cat'
                          ? 'bg-[#E6C4D8]/40 border-[#EC2E8A] text-[#EC2E8A]'
                          : 'bg-[#BCE0F2]/40 border-[#0095D9] text-[#0095D9]'
                        : 'bg-[#FAFBFD] border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {type === 'other' ? 'Other Pets' : type}
                  </button>
                ))}
              </div>
            </div>

            {petType !== 'other' ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="relative">
                  <label className="block text-sm font-semibold text-[#1E1E1E] mb-1.5">
                    {petType === 'dog' ? 'Dog Breed *' : 'Cat Breed *'}
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={selectedBreed || breedQuery}
                      onFocus={() => setBreedDropdownOpen(true)}
                      onChange={(e) => {
                        setSelectedBreed('');
                        setBreedQuery(e.target.value);
                        setBreedDropdownOpen(true);
                      }}
                      placeholder={`Search ${petType} breed...`}
                      className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-[#1E1E1E] focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
                    />
                  </div>
                  {breedDropdownOpen && (
                    <div className="absolute z-20 mt-1 w-full max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                      {filteredBreeds.length > 0 ? (
                        filteredBreeds.map((breed) => (
                          <button
                            key={breed}
                            type="button"
                            onClick={() => {
                              setSelectedBreed(breed);
                              setBreedQuery(breed);
                              setBreedDropdownOpen(false);
                            }}
                            className="w-full text-left px-4 py-2.5 text-sm hover:bg-[#BCE0F2]/30 text-[#1E1E1E] cursor-pointer min-h-[44px]"
                          >
                            {breed}
                          </button>
                        ))
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBreed(breedQuery);
                            setBreedDropdownOpen(false);
                          }}
                          className="w-full text-left px-4 py-3 text-sm text-[#0095D9] font-semibold cursor-pointer"
                        >
                          Use "{breedQuery}"
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#1E1E1E] mb-1.5">Weight *</label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min="0.5"
                      step="0.5"
                      value={weightVal}
                      onChange={(e) => setWeightVal(e.target.value)}
                      placeholder="e.g. 12"
                      className="flex-1 min-w-0 w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-[#1E1E1E] focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
                    />
                    <div className="inline-flex shrink-0 rounded-xl border border-slate-300 bg-slate-50 p-1">
                      {(['kg', 'lbs'] as const).map((u) => (
                        <button
                          key={u}
                          type="button"
                          onClick={() => setWeightUnit(u)}
                          className={`px-3 rounded-lg text-xs font-bold cursor-pointer min-h-[36px] ${
                            weightUnit === u ? 'bg-white text-[#0095D9] shadow-xs' : 'text-slate-500'
                          }`}
                        >
                          {u}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#1E1E1E] mb-1.5">Age *</label>
                  <input
                    type="text"
                    value={ageVal}
                    onChange={(e) => setAgeVal(e.target.value)}
                    placeholder="e.g. 2 years / 6 months"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-[#1E1E1E] focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
                  />
                </div>
              </div>
            ) : (
              <div className="max-w-xl">
                <label className="block text-sm font-semibold text-[#1E1E1E] mb-1.5">
                  Pet Name &amp; Species / Scientific Name *
                </label>
                <input
                  type="text"
                  value={otherSpeciesText}
                  onChange={(e) => setOtherSpeciesText(e.target.value)}
                  placeholder="e.g., Rabbit (Oryctolagus cuniculus), Guinea Pig, Iguana, Parrot"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-[#1E1E1E] focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
                />
              </div>
            )}

            <div className="pt-4 border-t border-slate-200/80">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-lg font-bold text-[#1E1E1E]">
                  Matching {category === 'grooming' ? 'Spa Packages' : 'Boarding Suites'}
                </h3>
                {!petDetailsReady && (
                  <span className="text-xs text-[#EC2E8A] font-medium">
                    Fill in your pet’s details above to unlock selection
                  </span>
                )}
              </div>

              {petDetailsReady || selectedServiceId ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {matchingServices.map((pkg) => {
                    const selected = selectedServiceId === pkg.id;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => setSelectedServiceId(pkg.id)}
                        className={`text-left rounded-2xl border p-5 transition-all cursor-pointer ${
                          selected
                            ? 'border-[#0095D9] bg-[#BCE0F2]/20 ring-2 ring-[#0095D9]/25'
                            : 'border-slate-200 bg-[#FAFBFD] hover:border-[#BCE0F2]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="font-display font-bold text-base text-[#1E1E1E] block">
                              {pkg.name}
                            </span>
                            <span className="text-xs text-slate-500 font-mono-num">
                              {pkg.durationMins >= 1440 ? '24-hour stay' : `${pkg.durationMins} mins`}
                            </span>
                          </div>
                          <span className="font-display font-extrabold text-lg text-[#0095D9] tabular-nums">
                            ₹{pkg.priceInr.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-2">{pkg.description}</p>
                        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
                          {pkg.inclusions.map((inc) => (
                            <span key={inc} className="inline-flex items-center gap-1">
                              <Check className="w-3.5 h-3.5 text-[#0095D9]" />
                              {inc}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-[#FAFBFD] p-8 text-center text-sm text-slate-500">
                  Enter your pet’s {petType === 'other' ? 'species' : 'breed, weight, and age'} above to reveal matching packages and pricing.
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={!selectedServiceId}
                onClick={() => setStep(2)}
                className="cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-2 bg-[#0095D9] hover:bg-[#007eb8] text-white font-display font-bold text-sm px-5 sm:px-7 py-3.5 rounded-full min-h-[48px] text-center justify-center flex-1 sm:flex-none min-w-0 transition-colors"
              >
                <span>Continue to Add-ons</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div className="space-y-8">
            <div>
              <h2 className="font-display text-xl font-bold text-[#1E1E1E]">
                2. Optional Spa Add-Ons &amp; Stylist
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Customize the session or skip straight to owner details.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {addons.map((addon) => {
                const checked = selectedAddonIds.includes(addon.id);
                return (
                  <label
                    key={addon.id}
                    className={`flex items-start gap-3.5 p-4 rounded-2xl border cursor-pointer transition-colors min-h-[64px] ${
                      checked
                        ? 'border-[#0095D9] bg-[#BCE0F2]/20'
                        : 'border-slate-200 bg-[#FAFBFD] hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAddon(addon.id)}
                      className="mt-1 w-5 h-5 rounded accent-[#0095D9] cursor-pointer"
                    />
                    <div className="flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-[#1E1E1E]">{addon.name}</span>
                        <span className="font-mono-num text-sm font-bold text-[#0095D9] tabular-nums">
                          +₹{addon.priceInr}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">{addon.description}</p>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
              <div>
                <label className="block text-sm font-semibold text-[#1E1E1E] mb-2">
                  Groomer / Stylist Preference
                </label>
                <select
                  value={groomerName}
                  onChange={(e) => setGroomerName(e.target.value)}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-[#1E1E1E] focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
                >
                  <option value="No preference — First available">No preference — First available</option>
                  {groomers.map((g) => (
                    <option key={g.id} value={g.name}>
                      {g.name} ({g.specialty})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#1E1E1E] mb-2">
                  Care Notes (matting, skin sensitivity, anxiety)
                </label>
                <input
                  type="text"
                  value={petNotes}
                  onChange={(e) => setPetNotes(e.target.value)}
                  placeholder="Optional notes for your groomer..."
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-[#1E1E1E] focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="cursor-pointer inline-flex shrink-0 items-center gap-2 px-4 sm:px-5 py-3 rounded-full border border-slate-200 text-sm font-semibold text-slate-700 min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="cursor-pointer inline-flex items-center gap-2 bg-[#0095D9] hover:bg-[#007eb8] text-white font-display font-bold text-sm px-5 sm:px-7 py-3.5 rounded-full min-h-[48px] text-center justify-center flex-1 sm:flex-none min-w-0"
              >
                <span>Continue to Owner Details</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <div className="space-y-8">
            <div>
              <h2 className="font-display text-xl font-bold text-[#1E1E1E]">
                3. Owner &amp; Pet Profile
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                {user
                  ? 'Your saved account details are auto-filled below.'
                  : 'Sign in or register in seconds below—your booking progress stays saved.'}
              </p>
            </div>

            {!user && (
              <div className="rounded-2xl bg-[#FAFBFD] border border-slate-200 p-5 sm:p-6">
                <p className="text-sm font-bold text-[#1E1E1E] mb-4">
                  Sign in or Create Your Tidy Paws Profile
                </p>
                <AuthPanel
                  inline
                  onSuccess={(newToken, newUser) => {
                    onAuthSuccess(newToken, newUser);
                  }}
                />
              </div>
            )}

            {user && savedPets.length > 0 && (
              <div>
                <label className="block text-sm font-semibold text-[#1E1E1E] mb-2">
                  Select a Saved Pet or Add Another
                </label>
                <div className="flex flex-wrap gap-2.5">
                  {savedPets.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedSavedPetId(p.id);
                        setPetName(p.name);
                      }}
                      className={`cursor-pointer px-4 py-2.5 rounded-full text-sm font-semibold border min-h-[44px] ${
                        selectedSavedPetId === p.id
                          ? 'bg-[#0095D9] text-white border-[#0095D9]'
                          : 'bg-white text-[#1E1E1E] border-slate-200 hover:border-[#0095D9]'
                      }`}
                    >
                      {p.name} ({p.breed || p.species})
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSavedPetId('new');
                      setPetName('');
                    }}
                    className={`cursor-pointer inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-sm font-semibold border min-h-[44px] ${
                      selectedSavedPetId === 'new'
                        ? 'bg-[#EC2E8A] text-white border-[#EC2E8A]'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add another pet</span>
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-[#1E1E1E] mb-1.5">Pet’s Name *</label>
                <input
                  type="text"
                  value={petName}
                  onChange={(e) => setPetName(e.target.value)}
                  placeholder="e.g. Coco, Simba"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-[#1E1E1E] focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1E1E1E] mb-1.5">Owner Full Name *</label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-[#1E1E1E] focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1E1E1E] mb-1.5">
                  WhatsApp Mobile Number *
                </label>
                <input
                  type="tel"
                  value={ownerMobile}
                  onChange={(e) => setOwnerMobile(e.target.value)}
                  placeholder="9876543210 or +91 98765 43210"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-[#1E1E1E] focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1E1E1E] mb-1.5">Email Address *</label>
                <input
                  type="email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-[#1E1E1E] focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="cursor-pointer inline-flex shrink-0 items-center gap-2 px-4 sm:px-5 py-3 rounded-full border border-slate-200 text-sm font-semibold text-slate-700 min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                disabled={!petName.trim() || !ownerName.trim() || ownerMobile.trim().length < 7 || !ownerEmail.includes('@')}
                onClick={() => setStep(4)}
                className="cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-2 bg-[#0095D9] hover:bg-[#007eb8] text-white font-display font-bold text-sm px-5 sm:px-7 py-3.5 rounded-full min-h-[48px] text-center justify-center flex-1 sm:flex-none min-w-0"
              >
                <span>Continue to Waiver</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: Comprehensive Terms, Consent & Liability Waiver */}
        {step === 4 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-xl font-bold text-[#1E1E1E]">
                4. Terms &amp; Conditions, Consent &amp; Liability Waiver
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Please read carefully. Acceptance is logged with an IST timestamp for your safety and ours.
              </p>
            </div>

            <div className="h-64 overflow-y-auto rounded-2xl border border-slate-200 bg-[#FAFBFD] p-5 text-sm text-slate-700 space-y-3 leading-relaxed">
              <p className="font-bold text-[#1E1E1E]">1. Pre-existing Health &amp; Behavior Disclosure</p>
              <p>
                I confirm my pet is vaccinated (Rabies &amp; core DHPP/FVRCP where applicable), healthy, and free of contagious parasites. I have disclosed any allergies, sensitive skin, medical conditions, anxiety, or aggressive tendencies.
              </p>
              <p className="font-bold text-[#1E1E1E]">2. Grooming &amp; Matted Coat Disclaimer</p>
              <p>
                I understand that de-matting severely tangled fur or grooming anxious/wriggling pets carries minor risks (such as nicks, razor burn, skin redness, or temporary stress) despite professional gentle handling. I authorize Tidy Paws to prioritize comfort over vanity—including humane shave-downs or pausing grooming if a pet becomes dangerously stressed.
              </p>
              <p className="font-bold text-[#1E1E1E]">3. Limitation of Liability &amp; Self-Injury Clause</p>
              <p>
                While Tidy Paws exercises utmost professional care, the salon shall not be held liable for minor accidental nicks/scratches, pre-existing conditions revealed during grooming, stress-related reactions, or injuries resulting from a pet’s own sudden movement or behavior.
              </p>
              <p className="font-bold text-[#1E1E1E]">4. Emergency Veterinary Care Authorization</p>
              <p>
                In the rare event of an unexpected medical emergency where I cannot be reached immediately, I authorize Tidy Paws Pet Salon &amp; Spa to seek urgent veterinary care at the nearest clinic at my expense.
              </p>
              <p className="font-bold text-[#1E1E1E]">5. Late Pickup, Cancellation &amp; Boarding Policy</p>
              <p>
                Cancellations or reschedules must be requested at least 4 hours prior. Grooming pets should be picked up within 45 minutes of the WhatsApp “Ready for Pickup” alert; extended late holding may incur a gentle daycare holding fee.
              </p>
            </div>

            <div className="space-y-3">
              <label className="flex items-start gap-3 p-4 rounded-2xl border border-slate-200 bg-white cursor-pointer min-h-[52px]">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-0.5 w-5 h-5 rounded accent-[#0095D9] cursor-pointer shrink-0"
                />
                <span className="text-sm font-semibold text-[#1E1E1E]">
                  I have read and agree to the Tidy Paws Terms &amp; Conditions, Pet Grooming Consent &amp; Liability Waiver. *
                </span>
              </label>

              <label className="flex items-start gap-3 px-4 py-3 rounded-2xl border border-slate-200/70 bg-[#FAFBFD] cursor-pointer">
                <input
                  type="checkbox"
                  checked={photoConsent}
                  onChange={(e) => setPhotoConsent(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-[#0095D9] cursor-pointer shrink-0"
                />
                <span className="text-xs sm:text-sm text-slate-700">
                  <strong>Photo &amp; Social Media Consent (Optional):</strong> Tidy Paws may share cute before/after photos of my pet on Instagram.
                </span>
              </label>

              <label className="flex items-start gap-3 px-4 py-3 rounded-2xl border border-slate-200/70 bg-[#FAFBFD] cursor-pointer">
                <input
                  type="checkbox"
                  checked={marketingOptIn}
                  onChange={(e) => setMarketingOptIn(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-[#EC2E8A] cursor-pointer shrink-0"
                />
                <span className="text-xs sm:text-sm text-slate-700">
                  <strong>WhatsApp Updates Opt-In (Optional):</strong> Receive festival grooming offers &amp; reminders via WhatsApp (+91 7738480014).
                </span>
              </label>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="cursor-pointer inline-flex shrink-0 items-center gap-2 px-4 sm:px-5 py-3 rounded-full border border-slate-200 text-sm font-semibold text-slate-700 min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                disabled={!termsAccepted}
                onClick={() => setStep(5)}
                className="cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-2 bg-[#0095D9] hover:bg-[#007eb8] text-white font-display font-bold text-sm px-5 sm:px-7 py-3.5 rounded-full min-h-[48px] text-center justify-center flex-1 sm:flex-none min-w-0"
              >
                <span>Choose Date &amp; Time</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 5 */}
        {step === 5 && (
          <div className="space-y-8">
            <div>
              <h2 className="font-display text-xl font-bold text-[#1E1E1E]">
                5. Pick Date &amp; Available Time Slot
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Live multi-station availability updates automatically as slots are booked.
              </p>
            </div>

            {submitError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 text-sm font-medium">
                {submitError}
              </div>
            )}

            <div className="max-w-md mx-auto rounded-2xl border border-slate-200 bg-[#FAFBFD] p-4 sm:p-5">
              <div className="flex items-center justify-between mb-4">
                <button
                  type="button"
                  onClick={() =>
                    setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))
                  }
                  aria-label="Previous month"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-white cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <span className="font-display font-bold text-base text-[#1E1E1E]">
                  {calMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))
                  }
                  aria-label="Next month"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-white cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-400 mb-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calendarDays.map((day, idx) => {
                  if (!day) return <div key={`empty-${idx}`} />;
                  const iso = toIsoDate(day);
                  const isPast = iso < todayIso;
                  const isSelected = iso === selectedDate;
                  return (
                    <button
                      key={iso}
                      type="button"
                      disabled={isPast}
                      onClick={() => {
                        setSelectedDate(iso);
                        setSelectedTimeSlot('');
                      }}
                      className={`min-h-[44px] rounded-xl text-sm font-semibold tabular-nums transition-colors ${
                        isSelected
                          ? 'bg-[#0095D9] text-white shadow-xs cursor-pointer'
                          : isPast
                            ? 'text-slate-300 cursor-not-allowed'
                            : 'bg-white text-[#1E1E1E] hover:bg-[#BCE0F2]/40 cursor-pointer border border-slate-200/60'
                      }`}
                    >
                      {day.getDate()}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="font-display font-bold text-base text-[#1E1E1E] mb-3 flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#0095D9]" />
                <span>Available Times for {selectedDate}</span>
              </h3>

              {slotsLoading ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {Array.from({ length: 4 }, (_, i) => (
                    <div key={i} className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {slots.map((slot) => {
                    const available = !slot.blocked && slot.remaining > 0;
                    const chosen = selectedTimeSlot === slot.timeSlot;
                    return (
                      <button
                        key={slot.timeSlot}
                        type="button"
                        disabled={!available}
                        onClick={() => setSelectedTimeSlot(slot.timeSlot)}
                        className={`min-h-[60px] p-3 rounded-2xl border text-left transition-all ${
                          chosen
                            ? 'bg-[#0095D9] text-white border-[#0095D9] shadow-sm cursor-pointer'
                            : available
                              ? 'bg-[#FAFBFD] hover:border-[#0095D9] border-slate-200 cursor-pointer'
                              : 'bg-slate-100 border-slate-200 opacity-55 cursor-not-allowed'
                        }`}
                      >
                        <span className="font-display font-bold text-sm block tabular-nums">
                          {formatTime12h(slot.timeSlot)}
                        </span>
                        <span
                          className={`text-xs font-semibold block mt-0.5 ${
                            chosen
                              ? 'text-white/90'
                              : slot.blocked
                                ? 'text-slate-500'
                                : slot.remaining === 0
                                  ? 'text-rose-600'
                                  : slot.remaining === 1
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                          }`}
                        >
                          {slot.blocked
                            ? 'Closed'
                            : slot.remaining === 0
                              ? 'Full'
                              : `${slot.remaining} ${slot.remaining === 1 ? 'slot' : 'slots'} left`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(4)}
                className="cursor-pointer inline-flex shrink-0 items-center gap-2 px-4 sm:px-5 py-3 rounded-full border border-slate-200 text-sm font-semibold text-slate-700 min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                disabled={!selectedTimeSlot}
                onClick={() => setStep(6)}
                className="cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-2 bg-[#0095D9] hover:bg-[#007eb8] text-white font-display font-bold text-sm px-5 sm:px-7 py-3.5 rounded-full min-h-[48px] text-center justify-center flex-1 sm:flex-none min-w-0"
              >
                <span>Review &amp; Confirm</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 6: Summary, Payment (Pay at Salon Default + Standby Guard), & Confirmation */}
        {step === 6 && selectedService && (
          <div className="space-y-8">
            <div>
              <h2 className="font-display text-xl font-bold text-[#1E1E1E]">
                6. Booking Summary &amp; Payment
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Pay at Salon / Shop is active right now—confirm to reserve your slot instantly.
              </p>
            </div>

            {submitError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 text-sm font-medium">
                {submitError}
              </div>
            )}

            <div className="rounded-2xl bg-[#FAFBFD] border border-slate-200 p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200/80">
                <div>
                  <span className="text-xs font-semibold text-[#0095D9] uppercase">
                    {category} · {petType}
                  </span>
                  <h3 className="font-display font-bold text-lg text-[#1E1E1E]">
                    {selectedService.name}
                  </h3>
                </div>
                <span className="font-display font-extrabold text-xl text-[#1E1E1E] tabular-nums">
                  ₹{selectedService.priceInr.toLocaleString('en-IN')}
                </span>
              </div>

              {selectedAddons.length > 0 && (
                <div className="space-y-1.5 pb-4 border-b border-slate-200/80 text-sm">
                  {selectedAddons.map((a) => (
                    <div key={a.id} className="flex justify-between text-slate-600">
                      <span>{a.name}</span>
                      <span className="font-mono-num">₹{a.priceInr}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-slate-700">
                <div>
                  <span className="text-xs text-slate-500 block">Pet &amp; Breed</span>
                  <strong>{petName}</strong> · {petType === 'other' ? otherSpeciesText : selectedBreed || breedQuery}
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Date &amp; Time</span>
                  <strong>{selectedDate}</strong> at <strong>{formatTime12h(selectedTimeSlot)}</strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Stylist</span>
                  <strong>{groomerName}</strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Customer</span>
                  <strong>{ownerName}</strong> ({ownerMobile})
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200/80 flex items-center justify-between">
                <span className="font-display font-bold text-base text-[#1E1E1E]">Total Payable</span>
                <span className="font-display font-extrabold text-2xl text-[#0095D9] tabular-nums">
                  ₹{grandTotal.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#1E1E1E] mb-3">
                Payment Option
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { id: 'salon' as PaymentMethod, label: 'Pay at Salon / Shop (Cash or UPI)', icon: Check },
                  { id: 'upi' as PaymentMethod, label: 'Pay Online (UPI / Paytm / PhonePe)', icon: Sparkles },
                  { id: 'card' as PaymentMethod, label: 'Pay Online (Debit / Credit Card)', icon: CreditCard },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = paymentMethod === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectPayment(opt.id)}
                      className={`cursor-pointer min-h-[54px] px-4 py-3 rounded-2xl border flex items-center gap-2.5 text-left text-xs sm:text-sm font-semibold transition-all ${
                        active
                          ? 'bg-[#BCE0F2]/30 border-[#0095D9] text-[#0095D9]'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Final Step 6 Waiver Check */}
            <label className="flex items-start gap-3 p-4 rounded-2xl border border-slate-200 bg-[#FAFBFD] cursor-pointer">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                className="mt-0.5 w-5 h-5 rounded accent-[#0095D9] cursor-pointer shrink-0"
              />
              <span className="text-xs sm:text-sm font-semibold text-[#1E1E1E]">
                I confirm I have read and agree to the Tidy Paws Terms &amp; Conditions, Pet Grooming Consent &amp; Liability Waiver. *
              </span>
            </label>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(5)}
                className="cursor-pointer inline-flex shrink-0 items-center gap-2 px-4 sm:px-5 py-3 rounded-full border border-slate-200 text-sm font-semibold text-slate-700 min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                disabled={submitting || !termsAccepted}
                onClick={handleConfirmBooking}
                className="cursor-pointer disabled:opacity-50 inline-flex items-center gap-2 bg-[#0095D9] hover:bg-[#007eb8] text-white font-display font-bold text-sm px-8 py-3.5 rounded-full min-h-[48px] shadow-md shadow-[#0095D9]/25"
              >
                <span>
                  {submitting
                    ? 'Confirming...'
                    : `Confirm Booking · ₹${grandTotal.toLocaleString('en-IN')}`}
                </span>
                <CheckCircle2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Graceful Online Payment Standby Notice Modal */}
      {standbyModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setStandbyModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-6 sm:p-7 shadow-2xl border border-slate-200 space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="font-display text-xl font-extrabold text-[#1E1E1E]">
              Online Payment in Maintenance Standby
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Online payment is currently unavailable (maintenance). Please select <strong>Pay at Salon / Shop</strong> to confirm your slot right now—you can pay via Cash or UPI at the salon!
            </p>
            <button
              type="button"
              onClick={() => {
                setPaymentMethod('salon');
                setStandbyModalOpen(false);
              }}
              className="w-full min-h-[48px] rounded-full bg-[#0095D9] hover:bg-[#007eb8] text-white font-display font-bold text-sm cursor-pointer"
            >
              Switch to Pay at Salon &amp; Confirm
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
