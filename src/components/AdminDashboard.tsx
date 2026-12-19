import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Calendar,
  Camera,
  Check,
  Clock,
  CreditCard,
  Download,
  Edit3,
  FileCheck2,
  Instagram,
  KeyRound,
  LogOut,
  Megaphone,
  MessageCircle,
  Plus,
  Search,
  Send,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { formatTime12h, SALON_ADDRESS_DEFAULT, SALON_WHATSAPP_NUMBER } from '../data/breeds.ts';
import type {
  Booking,
  BookingStatus,
  ConsentAuditLog,
  CustomerDirectoryItem,
  InstagramReel,
  IntegrationSettings,
  SalonSettings,
  ServiceCategory,
  ServicePackage,
  SlotAvailability,
  SpaAddon,
  User,
} from '../types.ts';

interface AdminDashboardProps {
  mode: 'reception' | 'owner';
  user: User;
  token: string | null;
  services: ServicePackage[];
  addons: SpaAddon[];
  settings: SalonSettings | null;
  onCatalogRefresh: () => void;
  onLogout: () => void;
}

type OwnerTab =
  | 'schedule'
  | 'slots'
  | 'services'
  | 'broadcast'
  | 'instagram'
  | 'integrations'
  | 'consent';

type DatePreset = 'all' | 'today' | 'week' | 'month' | 'custom';

function getTodayIso(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function addDaysIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

const STATUS_BADGE_MAP: Record<BookingStatus, { label: string; className: string }> = {
  confirmed: { label: 'Confirmed', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  checked_in: { label: 'Checked In', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  in_grooming: { label: 'In Grooming', className: 'bg-sky-50 text-[#0095D9] border-sky-200' },
  ready_for_pickup: { label: 'Ready for Pickup', className: 'bg-pink-50 text-[#EC2E8A] border-pink-200' },
  completed: { label: 'Completed', className: 'bg-slate-100 text-slate-700 border-slate-200' },
  cancelled: { label: 'Cancelled', className: 'bg-rose-50 text-rose-700 border-rose-200' },
};

function resizePosterFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 640;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  mode,
  user,
  token,
  services,
  addons,
  settings,
  onCatalogRefresh,
  onLogout,
}) => {
  const isOwner = mode === 'owner' && user.role === 'owner';
  const [activeTab, setActiveTab] = useState<OwnerTab>('schedule');

  const authHeaders = (extra?: Record<string, string>): HeadersInit => ({
    ...(extra || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  });

  // Schedule, Date Presets & Queue State
  const todayIso = getTodayIso();
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customFrom, setCustomFrom] = useState(todayIso);
  const [customTo, setCustomTo] = useState(todayIso);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(true);

  // "Pet Ready!" Modal State
  const [readyModalBooking, setReadyModalBooking] = useState<Booking | null>(null);
  const [readyPhotoPreview, setReadyPhotoPreview] = useState<string>('');
  const [readyMessage, setReadyMessage] = useState('');
  const [readySending, setReadySending] = useState(false);
  const [readyResult, setReadyResult] = useState<{ fallbackUrl: string; mode: string; status: string } | null>(null);

  // Slots & Hours State
  const [slotConfigDate, setSlotConfigDate] = useState<'default' | string>(todayIso);
  const [slots, setSlots] = useState<SlotAvailability[]>([]);
  const [openHour, setOpenHour] = useState(settings?.openHour || '09:30');
  const [closeHour, setCloseHour] = useState(settings?.closeHour || '20:00');
  const [salonAddress, setSalonAddress] = useState(settings?.salonAddress || SALON_ADDRESS_DEFAULT);
  const [salonWhatsapp, setSalonWhatsapp] = useState(settings?.salonWhatsapp || SALON_WHATSAPP_NUMBER);
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Owner Services & Add-ons CRUD State
  const [editingService, setEditingService] = useState<ServicePackage | null>(null);
  const [svcCategory, setSvcCategory] = useState<ServiceCategory>('grooming');
  const [svcPetType, setSvcPetType] = useState<'dog' | 'cat' | 'other' | 'all'>('dog');
  const [svcName, setSvcName] = useState('');
  const [svcDesc, setSvcDesc] = useState('');
  const [svcDuration, setSvcDuration] = useState(60);
  const [svcPrice, setSvcPrice] = useState(999);
  const [svcInclusions, setSvcInclusions] = useState('');

  const [addonName, setAddonName] = useState('');
  const [addonDesc, setAddonDesc] = useState('');
  const [addonPrice, setAddonPrice] = useState(299);

  // Owner Instagram Feed State
  const [reels, setReels] = useState<InstagramReel[]>(settings?.reels || []);
  const [newReelUrl, setNewReelUrl] = useState('');
  const [newReelVideoUrl, setNewReelVideoUrl] = useState('');
  const [newReelTitle, setNewReelTitle] = useState('');
  const [newReelTag, setNewReelTag] = useState('');
  const [newReelCover, setNewReelCover] = useState('');
  const [mediaUploading, setMediaUploading] = useState<'video' | 'image' | null>(null);
  const [reelsSaved, setReelsSaved] = useState(false);

  // Owner WhatsApp Broadcast State
  const [customers, setCustomers] = useState<CustomerDirectoryItem[]>([]);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<number[]>([]);
  const [marketingOnly, setMarketingOnly] = useState(true);
  const [broadcastMessage, setBroadcastMessage] = useState(
    'Hi {{CustomerName}}! 🐾 We have cozy spa slots open for {{PetName}} this week at Tidy Paws Mira Road East. Reply BOOK to reserve your slot!'
  );
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastResults, setBroadcastResults] = useState<
    { customerName: string; mobile: string; personalizedMessage: string; status: string; waUrl: string }[]
  >([]);

  // Owner Waiver Audit Logs State
  const [consentLogs, setConsentLogs] = useState<ConsentAuditLog[]>([]);
  const [consentLoading, setConsentLoading] = useState(false);

  // Owner Integrations State
  const [integrations, setIntegrations] = useState<IntegrationSettings | null>(null);
  const [secretInputs, setSecretInputs] = useState({
    paytmKey: '',
    phonepeSalt: '',
    razorpaySecret: '',
    waPartnerKey: '',
    waAccessToken: '',
    googleSecret: '',
    emailApiKey: '',
    igAccessToken: '',
  });
  const [integrationsSaved, setIntegrationsSaved] = useState(false);

  useEffect(() => {
    if (settings) {
      setOpenHour(settings.openHour || '09:30');
      setCloseHour(settings.closeHour || '20:00');
      setSalonAddress(settings.salonAddress || SALON_ADDRESS_DEFAULT);
      setSalonWhatsapp(settings.salonWhatsapp || SALON_WHATSAPP_NUMBER);
      setReels(settings.reels || []);
    }
  }, [settings]);

  const loadBookings = async () => {
    setBookingsLoading(true);
    try {
      const res = await fetch('/api/reception/bookings', {
        credentials: 'include',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (Array.isArray(data.bookings)) setBookings(data.bookings);
    } catch {
      // ignore
    } finally {
      setBookingsLoading(false);
    }
  };

  const loadSlots = async () => {
    const queryDate = slotConfigDate === 'default' ? todayIso : slotConfigDate;
    const res = await fetch(`/api/availability?date=${encodeURIComponent(queryDate)}`);
    const data = await res.json();
    if (Array.isArray(data.slots)) setSlots(data.slots);
  };

  const loadCustomers = async () => {
    if (!isOwner) return;
    const res = await fetch('/api/admin/customers', {
      credentials: 'include',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (Array.isArray(data.customers)) {
      setCustomers(data.customers);
      setSelectedCustomerIds(
        data.customers.filter((c: CustomerDirectoryItem) => c.marketingOptIn).map((c: CustomerDirectoryItem) => c.id)
      );
    }
  };

  const loadConsentLogs = async () => {
    if (!isOwner) return;
    setConsentLoading(true);
    try {
      const res = await fetch('/api/admin/consent-logs', {
        credentials: 'include',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (Array.isArray(data.logs)) setConsentLogs(data.logs);
    } finally {
      setConsentLoading(false);
    }
  };

  const loadIntegrations = async () => {
    if (!isOwner) return;
    const res = await fetch('/api/admin/integrations', {
      credentials: 'include',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (data.integrations) setIntegrations(data.integrations);
  };

  useEffect(() => {
    loadBookings();
  }, [token]);

  useEffect(() => {
    loadSlots();
  }, [slotConfigDate]);

  useEffect(() => {
    if (!isOwner) return;
    if (activeTab === 'broadcast') loadCustomers();
    if (activeTab === 'consent') loadConsentLogs();
    if (activeTab === 'integrations') loadIntegrations();
  }, [activeTab, isOwner]);

  const handleStatusChange = async (id: number, status: BookingStatus) => {
    await fetch(`/api/reception/bookings/${id}/status`, {
      method: 'PATCH',
      credentials: 'include',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status }),
    });
    await Promise.all([loadBookings(), loadSlots()]);
  };

  const openPetReadyModal = (b: Booking) => {
    setReadyModalBooking(b);
    setReadyPhotoPreview('');
    setReadyResult(null);
    setReadyMessage(
      `Yay! ${b.petName} is fresh, fluffy, and waiting for you at Tidy Paws! 🐾✨ Please come pick them up at Mira Road East whenever you're ready.`
    );
  };

  const handleSendPetReady = async () => {
    if (!readyModalBooking) return;
    setReadySending(true);
    try {
      await handleStatusChange(readyModalBooking.id, 'ready_for_pickup');
      const res = await fetch('/api/notifications/pet-ready', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          bookingId: readyModalBooking.id,
          message: readyMessage,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setReadyResult({
          fallbackUrl: data.fallbackUrl,
          mode: data.mode || 'standby',
          status: data.status || 'standby_queued',
        });
      }
    } finally {
      setReadySending(false);
    }
  };

  const handleSlotUpdate = async (timeSlot: string, capacity: number, blocked: boolean) => {
    await fetch('/api/reception/slots', {
      method: 'PUT',
      credentials: 'include',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        date: slotConfigDate,
        timeSlot,
        capacity,
        blocked,
      }),
    });
    loadSlots();
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      category: svcCategory,
      petType: svcPetType,
      name: svcName,
      description: svcDesc,
      durationMins: Number(svcDuration),
      priceInr: Number(svcPrice),
      inclusions: svcInclusions
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };

    const url = editingService ? `/api/admin/services/${editingService.id}` : '/api/admin/services';
    const method = editingService ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      credentials: 'include',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      setEditingService(null);
      setSvcName('');
      setSvcDesc('');
      setSvcInclusions('');
      onCatalogRefresh();
    }
  };

  const handleEditServiceClick = (s: ServicePackage) => {
    setEditingService(s);
    setSvcCategory(s.category);
    setSvcPetType(s.petType);
    setSvcName(s.name);
    setSvcDesc(s.description);
    setSvcDuration(s.durationMins);
    setSvcPrice(s.priceInr);
    setSvcInclusions(s.inclusions.join(', '));
  };

  const handleDeleteService = async (id: number) => {
    await fetch(`/api/admin/services/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: authHeaders(),
    });
    onCatalogRefresh();
  };

  const handleAddAddon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addonName.trim()) return;
    await fetch('/api/admin/addons', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: addonName, description: addonDesc, priceInr: Number(addonPrice) }),
    });
    setAddonName('');
    setAddonDesc('');
    onCatalogRefresh();
  };

  const handleDeleteAddon = async (id: number) => {
    await fetch(`/api/admin/addons/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: authHeaders(),
    });
    onCatalogRefresh();
  };

  const handleSaveHoursSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsSaved(false);
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      credentials: 'include',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        openHour,
        closeHour,
        salonAddress,
        salonWhatsapp,
      }),
    });
    if (res.ok) {
      setSettingsSaved(true);
      onCatalogRefresh();
      window.setTimeout(() => setSettingsSaved(false), 3000);
    }
  };

  const handleSaveReels = async () => {
    setReelsSaved(false);
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      credentials: 'include',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reels }),
    });
    if (res.ok) {
      setReelsSaved(true);
      onCatalogRefresh();
      window.setTimeout(() => setReelsSaved(false), 3000);
    }
  };

  const uploadMediaFile = async (file: File, kind: 'video' | 'image'): Promise<string | null> => {
    setMediaUploading(kind);
    try {
      const res = await fetch(
        `/api/admin/upload-media?kind=${kind}&filename=${encodeURIComponent(file.name)}`,
        {
          method: 'POST',
          credentials: 'include',
          headers: authHeaders({ 'Content-Type': file.type || 'application/octet-stream' }),
          body: file,
        }
      );
      const data = await res.json();
      if (res.ok && data.url) {
        return String(data.url);
      }
      return null;
    } catch {
      return null;
    } finally {
      setMediaUploading(null);
    }
  };

  const handleAddReel = () => {
    if (!newReelTitle.trim() || (!newReelUrl.trim() && !newReelVideoUrl.trim())) return;
    setReels((prev) => [
      {
        id: `reel-${Date.now()}`,
        url: newReelUrl.trim() || 'https://www.instagram.com/tidypawspetgrooming/',
        videoUrl: newReelVideoUrl.trim() || undefined,
        title: newReelTitle.trim(),
        petTag: newReelTag.trim() || 'Tidy Paws Spa',
        coverImage: newReelCover.trim(),
      },
      ...prev,
    ]);
    setNewReelUrl('');
    setNewReelVideoUrl('');
    setNewReelTitle('');
    setNewReelTag('');
    setNewReelCover('');
  };

  const moveReel = (index: number, dir: -1 | 1) => {
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= reels.length) return;
    setReels((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const handleSaveIntegrations = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!integrations) return;
    setIntegrationsSaved(false);

    const payload = {
      payment: {
        paytm: { ...integrations.payment.paytm, merchantKey: secretInputs.paytmKey || undefined },
        phonepe: { ...integrations.payment.phonepe, saltKey: secretInputs.phonepeSalt || undefined },
        razorpay: { ...integrations.payment.razorpay, keySecret: secretInputs.razorpaySecret || undefined },
      },
      whatsapp: {
        ...integrations.whatsapp,
        partnerApiKey: secretInputs.waPartnerKey || undefined,
        accessToken: secretInputs.waAccessToken || undefined,
      },
      authEmail: {
        ...integrations.authEmail,
        googleClientSecret: secretInputs.googleSecret || undefined,
        emailApiKey: secretInputs.emailApiKey || undefined,
      },
      instagram: {
        ...integrations.instagram,
        igAccessToken: secretInputs.igAccessToken || undefined,
      },
    };

    const res = await fetch('/api/admin/integrations', {
      method: 'PUT',
      credentials: 'include',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok && data.integrations) {
      setIntegrations(data.integrations);
      setSecretInputs({
        paytmKey: '',
        phonepeSalt: '',
        razorpaySecret: '',
        waPartnerKey: '',
        waAccessToken: '',
        googleSecret: '',
        emailApiKey: '',
        igAccessToken: '',
      });
      setIntegrationsSaved(true);
      onCatalogRefresh();
      window.setTimeout(() => setIntegrationsSaved(false), 3000);
    }
  };

  const handleSendBroadcast = async () => {
    setBroadcastSending(true);
    setBroadcastResults([]);
    try {
      const res = await fetch('/api/notifications/broadcast', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          customerIds: selectedCustomerIds,
          messageTemplate: broadcastMessage,
          marketingOnly,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.results)) {
        setBroadcastResults(data.results);
      }
    } finally {
      setBroadcastSending(false);
    }
  };

  // Date & Search Filtering for Bookings
  const weekStartIso = addDaysIso(todayIso, -6);
  const monthPrefix = todayIso.slice(0, 7);

  const filteredBookings = bookings.filter((b) => {
    if (datePreset === 'today' && b.date !== todayIso) return false;
    if (datePreset === 'week' && (b.date < weekStartIso || b.date > todayIso)) return false;
    if (datePreset === 'month' && !b.date.startsWith(monthPrefix)) return false;
    if (datePreset === 'custom' && (b.date < customFrom || b.date > customTo)) return false;
    if (statusFilter !== 'all' && b.status !== statusFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      b.customerName.toLowerCase().includes(q) ||
      b.petName.toLowerCase().includes(q) ||
      b.referenceCode.toLowerCase().includes(q) ||
      b.serviceName.toLowerCase().includes(q) ||
      b.customerMobile.toLowerCase().includes(q)
    );
  });

  const exportBookingsCsv = () => {
    const headers = [
      'Reference',
      'Date',
      'Time Slot',
      'Status',
      'Payment Status',
      'Total INR',
      'Customer Name',
      'Mobile',
      'Email',
      'Pet Name',
      'Species',
      'Breed',
      'Service',
      'Groomer',
    ];
    const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filteredBookings.map((b) =>
      [
        b.referenceCode,
        b.date,
        formatTime12h(b.timeSlot),
        b.status,
        b.paymentStatus,
        b.totalInr,
        b.customerName,
        b.customerMobile,
        b.customerEmail,
        b.petName,
        b.petSpecies,
        b.petBreed,
        b.serviceName,
        b.groomerName,
      ]
        .map(esc)
        .join(',')
    );
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tidy-paws-bookings-${datePreset}-${todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeTotalRevenue = filteredBookings
    .filter((b) => b.status !== 'cancelled')
    .reduce((sum, b) => sum + b.totalInr, 0);

  const visibleCustomers = customers.filter((c) => (!marketingOnly ? true : c.marketingOptIn));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-widest uppercase text-[#EC2E8A] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>{isOwner ? 'Owner Admin Console' : 'Reception Desk Panel'}</span>
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#1E1E1E] mt-1">
            {isOwner ? 'Salon Operations, Marketing & Controls' : 'Live Pet Queue & Daily Schedule'}
          </h1>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="cursor-pointer self-start md:self-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-slate-200 hover:border-slate-300 text-sm font-semibold text-slate-700 min-h-[44px]"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Owner Multi-Tab Bar */}
      {isOwner && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {(
            [
              { id: 'schedule', label: 'Queue & Logs', icon: Calendar },
              { id: 'slots', label: 'Slots & Hours', icon: Clock },
              { id: 'services', label: 'Packages & ₹', icon: Sparkles },
              { id: 'broadcast', label: 'WhatsApp Broadcast', icon: Megaphone },
              { id: 'instagram', label: 'Instagram Feed', icon: Instagram },
              { id: 'integrations', label: 'Integrations', icon: KeyRound },
              { id: 'consent', label: 'Waiver Audit', icon: FileCheck2 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`cursor-pointer shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold min-h-[42px] border transition-colors ${
                  active
                    ? 'bg-[#1E1E1E] text-white border-[#1E1E1E]'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-[#0095D9]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* QUEUE & CUSTOMER LOGS (Reception always sees this + Slots; Owner sees on 'schedule') */}
      {(activeTab === 'schedule' || !isOwner) && (
        <div className="space-y-6">
          {/* Owner Monthly & Daily KPI Summary */}
          {isOwner && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl bg-white border border-slate-200/80 p-4">
                <p className="text-xs font-semibold text-slate-500">Filtered Bookings</p>
                <p className="font-display text-2xl font-extrabold text-[#1E1E1E] mt-1 tabular-nums">
                  {filteredBookings.length}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200/80 p-4">
                <p className="text-xs font-semibold text-slate-500">Revenue (Excl. Cancelled)</p>
                <p className="font-display text-2xl font-extrabold text-[#0095D9] mt-1 tabular-nums">
                  ₹{activeTotalRevenue.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200/80 p-4">
                <p className="text-xs font-semibold text-slate-500">In Grooming / Ready</p>
                <p className="font-display text-2xl font-extrabold text-[#EC2E8A] mt-1 tabular-nums">
                  {filteredBookings.filter((b) => b.status === 'in_grooming' || b.status === 'ready_for_pickup').length}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200/80 p-4">
                <p className="text-xs font-semibold text-slate-500">Pay at Salon Due</p>
                <p className="font-display text-2xl font-extrabold text-[#1E1E1E] mt-1 tabular-nums">
                  {filteredBookings.filter((b) => b.paymentStatus === 'Pay at Salon' && b.status !== 'cancelled').length}
                </p>
              </div>
            </div>
          )}

          {/* Appointments & Queue Panel */}
          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: 'All Dates' },
                    { id: 'today', label: 'Today' },
                    { id: 'week', label: 'This Week' },
                    { id: 'month', label: 'This Month' },
                    { id: 'custom', label: 'Custom Range' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setDatePreset(preset.id)}
                    className={`cursor-pointer px-3.5 py-2 rounded-full text-xs font-bold min-h-[38px] ${
                      datePreset === preset.id
                        ? 'bg-[#0095D9] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {datePreset === 'custom' && (
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={customFrom}
                      onChange={(e) => setCustomFrom(e.target.value)}
                      className="min-h-[40px] px-3 py-1 rounded-xl border border-slate-300 text-sm"
                    />
                    <span className="text-xs text-slate-500">to</span>
                    <input
                      type="date"
                      value={customTo}
                      onChange={(e) => setCustomTo(e.target.value)}
                      className="min-h-[40px] px-3 py-1 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                )}

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Pet, customer, ref, phone..."
                    className="min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                {isOwner && (
                  <button
                    type="button"
                    onClick={exportBookingsCsv}
                    className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold min-h-[40px]"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export CSV / Excel</span>
                  </button>
                )}
              </div>
            </div>

            {/* Status filter pills */}
            <div className="flex flex-wrap gap-1.5">
              {(
                ['all', 'confirmed', 'checked_in', 'in_grooming', 'ready_for_pickup', 'completed', 'cancelled'] as const
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`cursor-pointer px-3.5 py-1.5 rounded-full text-xs font-bold capitalize min-h-[36px] ${
                    statusFilter === st ? 'bg-[#1E1E1E] text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {st.replace(/_/g, ' ')}
                </button>
              ))}
            </div>

            {bookingsLoading ? (
              <div className="h-32 rounded-xl bg-slate-100 animate-pulse" />
            ) : filteredBookings.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">No appointments match the selected filters.</p>
            ) : (
              <div className="space-y-3">
                {filteredBookings.map((b) => {
                  const badge = STATUS_BADGE_MAP[b.status] || STATUS_BADGE_MAP.confirmed;
                  return (
                    <div
                      key={b.id}
                      className="rounded-2xl border border-slate-200/80 bg-[#FAFBFD] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num text-xs font-bold text-[#0095D9]">{b.referenceCode}</span>
                          <span className="text-xs text-slate-500 tabular-nums">
                            {b.date} · {formatTime12h(b.timeSlot)}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${badge.className}`}>
                            {badge.label}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-700">
                            {b.paymentStatus}
                          </span>
                        </div>

                        <p className="font-display font-bold text-base text-[#1E1E1E]">
                          {b.petName}{' '}
                          <span className="text-xs font-normal text-slate-500 capitalize">
                            ({b.petSpecies}
                            {b.petBreed ? ` · ${b.petBreed}` : ''})
                          </span>
                        </p>

                        <p className="text-xs text-slate-600">
                          Owner: <span className="font-semibold text-[#1E1E1E]">{b.customerName}</span> ({b.customerMobile}) · Service:{' '}
                          <span className="font-semibold text-[#1E1E1E]">{b.serviceName}</span> ({b.groomerName})
                          {isOwner && (
                            <span className="ml-2 font-mono-num font-bold text-[#0095D9]">
                              · ₹{b.totalInr.toLocaleString('en-IN')}
                            </span>
                          )}
                        </p>
                      </div>

                      {/* One-Tap Reception Flow + Pet Ready Camera */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {b.status === 'confirmed' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(b.id, 'checked_in')}
                            className="cursor-pointer px-3.5 py-2 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold min-h-[40px]"
                          >
                            Check In
                          </button>
                        )}
                        {b.status === 'checked_in' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(b.id, 'in_grooming')}
                            className="cursor-pointer px-3.5 py-2 rounded-full bg-[#0095D9] hover:bg-[#007eb8] text-white text-xs font-bold min-h-[40px]"
                          >
                            Start Grooming
                          </button>
                        )}
                        {(b.status === 'in_grooming' || b.status === 'ready_for_pickup') && (
                          <button
                            type="button"
                            onClick={() => openPetReadyModal(b)}
                            className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#EC2E8A] hover:bg-[#d32279] text-white text-xs font-bold min-h-[40px]"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>Pet Ready! Photo + WhatsApp</span>
                          </button>
                        )}
                        {b.status === 'ready_for_pickup' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(b.id, 'completed')}
                            className="cursor-pointer px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold min-h-[40px]"
                          >
                            Mark Completed
                          </button>
                        )}

                        <select
                          value={b.status}
                          onChange={(e) => handleStatusChange(b.id, e.target.value as BookingStatus)}
                          aria-label={`Status for ${b.referenceCode}`}
                          className="min-h-[40px] px-3 py-1 rounded-xl border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
                        >
                          <option value="confirmed">Confirmed</option>
                          <option value="checked_in">Checked In</option>
                          <option value="in_grooming">In Grooming</option>
                          <option value="ready_for_pickup">Ready for Pickup</option>
                          <option value="completed">Completed</option>
                          <option value="cancelled">Cancelled (Free Slot)</option>
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SLOTS & HOURS TAB (Reception sees below schedule; Owner sees on 'slots' tab) */}
      {(!isOwner || activeTab === 'slots') && (
        <div className="space-y-8">
          <div className="rounded-2xl bg-white border border-slate-200/80 p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display font-bold text-lg text-[#1E1E1E] flex items-center gap-2">
                  <Clock className="w-5 h-5 text-[#0095D9]" />
                  <span>Manage Slot Availability &amp; Concurrent Capacity</span>
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Adjust simultaneous grooming stations per time slot or block specific hours.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSlotConfigDate('default')}
                  className={`cursor-pointer px-3.5 py-2 rounded-full text-xs font-bold min-h-[40px] border ${
                    slotConfigDate === 'default'
                      ? 'bg-[#1E1E1E] text-white border-[#1E1E1E]'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  All Days Default
                </button>
                <input
                  type="date"
                  value={slotConfigDate === 'default' ? todayIso : slotConfigDate}
                  onChange={(e) => setSlotConfigDate(e.target.value)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {slots.map((slot) => (
                <div
                  key={slot.timeSlot}
                  className={`rounded-2xl border p-4 space-y-3 ${
                    slot.blocked ? 'bg-slate-100 border-slate-200 opacity-75' : 'bg-[#FAFBFD] border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-base text-[#1E1E1E] tabular-nums">
                      {formatTime12h(slot.timeSlot)}
                    </span>
                    <span className="text-xs font-mono-num text-slate-500">
                      {slot.bookedCount}/{slot.capacity} booked
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-600">Stations:</label>
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSlotUpdate(slot.timeSlot, Math.max(0, slot.capacity - 1), slot.blocked)}
                        className="w-8 h-8 rounded-lg border border-slate-300 bg-white font-bold text-sm cursor-pointer"
                      >
                        -
                      </button>
                      <span className="w-6 text-center font-mono-num font-bold text-sm">{slot.capacity}</span>
                      <button
                        type="button"
                        onClick={() => handleSlotUpdate(slot.timeSlot, Math.min(12, slot.capacity + 1), slot.blocked)}
                        className="w-8 h-8 rounded-lg border border-slate-300 bg-white font-bold text-sm cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSlotUpdate(slot.timeSlot, slot.capacity, !slot.blocked)}
                    className={`w-full min-h-[38px] rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                      slot.blocked
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white border border-rose-200 text-rose-700 hover:bg-rose-50'
                    }`}
                  >
                    {slot.blocked ? 'Unblock Hour' : 'Block Hour'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {isOwner && (
            <form
              onSubmit={handleSaveHoursSettings}
              className="rounded-2xl bg-white border border-slate-200/80 p-6 space-y-4 max-w-2xl"
            >
              <h2 className="font-display font-bold text-lg text-[#1E1E1E] flex items-center gap-2">
                <SettingsIcon className="w-5 h-5 text-[#0095D9]" />
                <span>Salon Hours, Address &amp; Official WhatsApp</span>
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Opening Time</label>
                  <input
                    type="time"
                    value={openHour}
                    onChange={(e) => setOpenHour(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-base"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Closing Time</label>
                  <input
                    type="time"
                    value={closeHour}
                    onChange={(e) => setCloseHour(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-base"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Salon Address</label>
                <input
                  type="text"
                  value={salonAddress}
                  onChange={(e) => setSalonAddress(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Official WhatsApp Number</label>
                <input
                  type="text"
                  value={salonWhatsapp}
                  onChange={(e) => setSalonWhatsapp(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base"
                />
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  className="cursor-pointer inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#0095D9] text-white text-sm font-bold min-h-[44px]"
                >
                  <Check className="w-4 h-4" />
                  <span>Save Salon Info</span>
                </button>
                {settingsSaved && <span className="text-xs font-bold text-emerald-600">Saved!</span>}
              </div>
            </form>
          )}
        </div>
      )}

      {/* OWNER PACKAGES & ADD-ONS CRUD */}
      {isOwner && activeTab === 'services' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-6">
            <form onSubmit={handleSaveService} className="rounded-2xl bg-white border border-slate-200/80 p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-[#1E1E1E]">
                {editingService ? 'Edit Package' : 'Add Service Package'}
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
                  <select
                    value={svcCategory}
                    onChange={(e) => setSvcCategory(e.target.value as ServiceCategory)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="grooming">Grooming</option>
                    <option value="boarding">Boarding</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Pet Type</label>
                  <select
                    value={svcPetType}
                    onChange={(e) => setSvcPetType(e.target.value as 'dog' | 'cat' | 'other' | 'all')}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="dog">Dog</option>
                    <option value="cat">Cat</option>
                    <option value="other">Other Pets</option>
                    <option value="all">All Pets</option>
                  </select>
                </div>
              </div>
              <input
                type="text"
                value={svcName}
                onChange={(e) => setSvcName(e.target.value)}
                required
                placeholder="Package Name *"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base"
              />
              <textarea
                value={svcDesc}
                onChange={(e) => setSvcDesc(e.target.value)}
                rows={2}
                placeholder="Short description..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-base"
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Duration (mins)</label>
                  <input
                    type="number"
                    min="15"
                    value={svcDuration}
                    onChange={(e) => setSvcDuration(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={svcPrice}
                    onChange={(e) => setSvcPrice(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base"
                  />
                </div>
              </div>
              <input
                type="text"
                value={svcInclusions}
                onChange={(e) => setSvcInclusions(e.target.value)}
                placeholder="Inclusions (comma-separated, e.g. Bath, Blow Dry, Nail Trim)"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-full bg-[#0095D9] text-white text-sm font-bold cursor-pointer"
                >
                  {editingService ? 'Update Package' : 'Add Package'}
                </button>
                {editingService && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingService(null);
                      setSvcName('');
                      setSvcDesc('');
                      setSvcInclusions('');
                    }}
                    className="px-4 min-h-[44px] rounded-full border border-slate-200 text-sm font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <form onSubmit={handleAddAddon} className="rounded-2xl bg-white border border-slate-200/80 p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-[#1E1E1E]">Spa Add-Ons</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={addonName}
                  onChange={(e) => setAddonName(e.target.value)}
                  placeholder="Add-on name"
                  className="sm:col-span-2 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <input
                  type="number"
                  value={addonPrice}
                  onChange={(e) => setAddonPrice(Number(e.target.value))}
                  placeholder="₹"
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <input
                type="text"
                value={addonDesc}
                onChange={(e) => setAddonDesc(e.target.value)}
                placeholder="Short description..."
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-full bg-[#EC2E8A] text-white text-sm font-bold cursor-pointer"
              >
                Add Spa Add-On
              </button>
              <div className="divide-y divide-slate-100 pt-2">
                {addons.map((a) => (
                  <div key={a.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                    <div>
                      <span className="font-semibold text-[#1E1E1E]">{a.name}</span>
                      <span className="font-mono-num text-xs text-[#0095D9] ml-2">₹{a.priceInr}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteAddon(a.id)}
                      className="text-slate-400 hover:text-rose-600 p-1.5 cursor-pointer"
                      aria-label={`Delete ${a.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </form>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-2xl bg-white border border-slate-200/80 p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-[#1E1E1E]">
                Active Service Packages ({services.length})
              </h2>
              <div className="space-y-3">
                {services.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-2xl border border-slate-200/80 bg-[#FAFBFD] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <span className="text-xs font-semibold uppercase text-[#0095D9]">
                        {s.category} · {s.petType} · {s.durationMins}m
                      </span>
                      <h3 className="font-display font-bold text-base text-[#1E1E1E]">{s.name}</h3>
                      <p className="text-xs text-slate-600 mt-0.5">{s.description}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-display font-extrabold text-lg text-[#1E1E1E] tabular-nums">
                        ₹{s.priceInr.toLocaleString('en-IN')}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleEditServiceClick(s)}
                        aria-label={`Edit ${s.name}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full border border-slate-200 bg-white hover:border-[#0095D9] text-slate-700 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteService(s.id)}
                        aria-label={`Remove ${s.name}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full border border-slate-200 bg-white hover:border-rose-300 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* OWNER WHATSAPP BROADCAST TAB */}
      {isOwner && activeTab === 'broadcast' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/80 p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-[#1E1E1E] flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-emerald-600" />
              <span>Compose Broadcast (+91 7738480014)</span>
            </h2>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setBroadcastMessage((m) => `${m} {{CustomerName}}`)}
                className="cursor-pointer px-3 py-1.5 rounded-full bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                + Insert {'{{CustomerName}}'}
              </button>
              <button
                type="button"
                onClick={() => setBroadcastMessage((m) => `${m} {{PetName}}`)}
                className="cursor-pointer px-3 py-1.5 rounded-full bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                + Insert {'{{PetName}}'}
              </button>
            </div>

            <textarea
              rows={5}
              value={broadcastMessage}
              onChange={(e) => setBroadcastMessage(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base"
            />

            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={marketingOnly}
                onChange={(e) => setMarketingOnly(e.target.checked)}
                className="w-4 h-4 accent-[#0095D9]"
              />
              <span>Send only to Marketing Opt-In customers (recommended)</span>
            </label>

            <button
              type="button"
              onClick={handleSendBroadcast}
              disabled={broadcastSending || selectedCustomerIds.length === 0}
              className="w-full min-h-[46px] rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>
                {broadcastSending
                  ? 'Dispatching...'
                  : `Send WhatsApp Message (${selectedCustomerIds.length} Selected)`}
              </span>
            </button>

            {broadcastResults.length > 0 && (
              <div className="rounded-xl bg-[#FAFBFD] border border-slate-200 p-4 space-y-2.5">
                <p className="text-xs font-bold text-[#1E1E1E]">
                  Dispatch Log ({broadcastResults.length} processed)
                </p>
                <div className="space-y-2 max-h-52 overflow-y-auto">
                  {broadcastResults.map((r, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 text-xs border-b border-slate-100 pb-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#1E1E1E] truncate">{r.customerName}</p>
                        <p className="text-slate-500">{r.status}</p>
                      </div>
                      <a
                        href={r.waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 px-3 py-1.5 rounded-full bg-emerald-600 text-white font-semibold"
                      >
                        Open WA
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200/80 p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-lg text-[#1E1E1E]">
                Recipients ({visibleCustomers.length})
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCustomerIds(visibleCustomers.map((c) => c.id))}
                  className="cursor-pointer text-xs font-bold text-[#0095D9]"
                >
                  Select All
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => setSelectedCustomerIds([])}
                  className="cursor-pointer text-xs font-bold text-slate-500"
                >
                  Clear
                </button>
              </div>
            </div>

            {visibleCustomers.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                No customers match the selected Marketing Opt-In filter yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-[420px] overflow-y-auto">
                {visibleCustomers.map((c) => {
                  const checked = selectedCustomerIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 cursor-pointer ${
                        checked ? 'border-[#0095D9] bg-[#BCE0F2]/20' : 'border-slate-200 bg-[#FAFBFD]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedCustomerIds((prev) =>
                              checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                            )
                          }
                          className="w-4 h-4 accent-[#0095D9]"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-[#1E1E1E] truncate">
                            {c.firstName} {c.lastName}{' '}
                            <span className="font-mono-num text-xs text-slate-500">({c.mobile || 'No phone'})</span>
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            Pets: {c.petNames} {c.petBreeds !== '—' ? `· ${c.petBreeds}` : ''}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                          c.marketingOptIn ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {c.marketingOptIn ? 'Opted In' : 'Transactional Only'}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* OWNER MANAGE INSTAGRAM FEED */}
      {isOwner && activeTab === 'instagram' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/80 p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-[#1E1E1E] flex items-center gap-2">
              <Instagram className="w-5 h-5 text-[#EC2E8A]" />
              <span>Add Transformation Clip / Reel</span>
            </h2>
            <p className="text-xs text-slate-500">
              Clips play inside the website Lightbox with zero Instagram redirects. Upload a direct MP4 URL or paste an Instagram Reel link.
            </p>

            <input
              type="text"
              value={newReelTitle}
              onChange={(e) => setNewReelTitle(e.target.value)}
              placeholder="Clip Title * (e.g. Golden Retriever Cloud Blow-Dry)"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <input
              type="text"
              value={newReelTag}
              onChange={(e) => setNewReelTag(e.target.value)}
              placeholder="Breed / Service Tag (e.g. Shih Tzu · Full Spa)"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">
                MP4 Video File or URL (plays directly inside website)
              </label>
              <input
                type="text"
                value={newReelVideoUrl}
                onChange={(e) => setNewReelVideoUrl(e.target.value)}
                placeholder="/uploads/...mp4 or https://.../video.mp4"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/*"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    const url = await uploadMediaFile(f, 'video');
                    if (url) setNewReelVideoUrl(url);
                  }
                }}
                className="text-xs text-slate-600"
              />
            </div>

            <input
              type="text"
              value={newReelUrl}
              onChange={(e) => setNewReelUrl(e.target.value)}
              placeholder="Optional Instagram Reel / Post URL"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">
                Poster Thumbnail Image (Upload or URL)
              </label>
              <input
                type="text"
                value={newReelCover}
                onChange={(e) => setNewReelCover(e.target.value)}
                placeholder="/uploads/...jpg or poster image URL"
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 text-xs"
              />
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    const url = await uploadMediaFile(f, 'image');
                    if (url) {
                      setNewReelCover(url);
                    } else {
                      const dataUrl = await resizePosterFile(f);
                      setNewReelCover(dataUrl);
                    }
                  }
                }}
                className="text-xs text-slate-600"
              />
            </div>

            <button
              type="button"
              onClick={handleAddReel}
              disabled={mediaUploading !== null}
              className="w-full min-h-[44px] rounded-full bg-[#EC2E8A] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>
                {mediaUploading === 'video'
                  ? 'Uploading MP4...'
                  : mediaUploading === 'image'
                    ? 'Uploading Poster...'
                    : 'Add to Showcase List'}
              </span>
            </button>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200/80 p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display font-bold text-lg text-[#1E1E1E]">
                Homepage Feed Order ({reels.length})
              </h2>
              <div className="flex items-center gap-3">
                {reelsSaved && <span className="text-xs font-bold text-emerald-600">Feed Published!</span>}
                <button
                  type="button"
                  onClick={handleSaveReels}
                  className="cursor-pointer px-5 py-2 rounded-full bg-[#0095D9] text-white text-xs font-bold min-h-[40px]"
                >
                  Save &amp; Publish Feed
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {reels.map((r, idx) => (
                <div
                  key={r.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-[#FAFBFD] p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {r.coverImage ? (
                      <img
                        src={r.coverImage}
                        alt={r.title}
                        referrerPolicy="no-referrer"
                        className="w-12 h-14 rounded-xl object-cover shrink-0 bg-slate-200"
                      />
                    ) : (
                      <div className="w-12 h-14 rounded-xl bg-slate-200 shrink-0 flex items-center justify-center text-[10px] text-slate-500">
                        Poster
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-display font-bold text-sm text-[#1E1E1E] truncate">{r.title}</p>
                      <p className="text-xs text-[#EC2E8A] font-semibold truncate">{r.petTag}</p>
                      <p className="text-[11px] text-slate-500 truncate">{r.videoUrl || r.url}</p>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5">
                        <label className="cursor-pointer px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-[#0096D6] hover:border-[#0096D6]">
                          <span>Replace MP4</span>
                          <input
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime,video/*"
                            className="sr-only"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              const url = await uploadMediaFile(f, 'video');
                              if (url) {
                                setReels((prev) =>
                                  prev.map((item) => (item.id === r.id ? { ...item, videoUrl: url } : item))
                                );
                              }
                            }}
                          />
                        </label>
                        <label className="cursor-pointer px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-[#EC2E8A] hover:border-[#EC2E8A]">
                          <span>Replace Poster</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              const url = (await uploadMediaFile(f, 'image')) || (await resizePosterFile(f));
                              setReels((prev) =>
                                prev.map((item) => (item.id === r.id ? { ...item, coverImage: url } : item))
                              );
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => moveReel(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Move up"
                      className="p-2 rounded-lg border border-slate-200 bg-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveReel(idx, 1)}
                      disabled={idx === reels.length - 1}
                      aria-label="Move down"
                      className="p-2 rounded-lg border border-slate-200 bg-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setReels((prev) => prev.filter((item) => item.id !== r.id))}
                      aria-label={`Remove ${r.title}`}
                      className="p-2 rounded-lg border border-slate-200 bg-white text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* OWNER PLUG-AND-PLAY INTEGRATIONS SETTINGS */}
      {isOwner && activeTab === 'integrations' && integrations && (
        <form onSubmit={handleSaveIntegrations} className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl bg-[#BCE0F2]/30 border border-[#0095D9]/20 p-5">
            <div>
              <h2 className="font-display font-bold text-lg text-[#1E1E1E]">
                Plug-and-Play Integrations (Standby / Live)
              </h2>
              <p className="text-sm text-slate-600">
                Everything runs smoothly in Standby Mode right now. Paste live merchant keys or tokens whenever ready—secrets are stored securely on the server and never sent back to browsers.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {integrationsSaved && <span className="text-xs font-bold text-emerald-700">Saved!</span>}
              <button
                type="submit"
                className="cursor-pointer px-6 py-2.5 rounded-full bg-[#0095D9] text-white text-sm font-bold min-h-[44px]"
              >
                Save Integration Keys
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Payment Gateways */}
            <div className="rounded-2xl bg-white border border-slate-200/80 p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base text-[#1E1E1E] flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-[#0095D9]" />
                  <span>Indian Payment Gateways</span>
                </h3>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                  {integrations.payment.paytm.enabled ||
                  integrations.payment.phonepe.enabled ||
                  integrations.payment.razorpay.enabled
                    ? 'Online Active'
                    : 'Standby (Pay at Salon)'}
                </span>
              </div>

              {/* Paytm */}
              <div className="rounded-xl bg-[#FAFBFD] border border-slate-200 p-4 space-y-2.5">
                <label className="flex items-center justify-between text-sm font-bold text-[#1E1E1E] cursor-pointer">
                  <span>Paytm Business</span>
                  <input
                    type="checkbox"
                    checked={integrations.payment.paytm.enabled}
                    onChange={(e) =>
                      setIntegrations({
                        ...integrations,
                        payment: {
                          ...integrations.payment,
                          paytm: { ...integrations.payment.paytm, enabled: e.target.checked },
                        },
                      })
                    }
                    className="w-4 h-4 accent-[#0095D9]"
                  />
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={integrations.payment.paytm.merchantId}
                    onChange={(e) =>
                      setIntegrations({
                        ...integrations,
                        payment: {
                          ...integrations.payment,
                          paytm: { ...integrations.payment.paytm, merchantId: e.target.value },
                        },
                      })
                    }
                    placeholder="Paytm Merchant ID (MID)"
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="password"
                    value={secretInputs.paytmKey}
                    onChange={(e) => setSecretInputs({ ...secretInputs, paytmKey: e.target.value })}
                    placeholder={
                      integrations.payment.paytm.merchantKeySet ? 'Key configured (enter to update)' : 'Merchant Key'
                    }
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                </div>
              </div>

              {/* PhonePe */}
              <div className="rounded-xl bg-[#FAFBFD] border border-slate-200 p-4 space-y-2.5">
                <label className="flex items-center justify-between text-sm font-bold text-[#1E1E1E] cursor-pointer">
                  <span>PhonePe PG</span>
                  <input
                    type="checkbox"
                    checked={integrations.payment.phonepe.enabled}
                    onChange={(e) =>
                      setIntegrations({
                        ...integrations,
                        payment: {
                          ...integrations.payment,
                          phonepe: { ...integrations.payment.phonepe, enabled: e.target.checked },
                        },
                      })
                    }
                    className="w-4 h-4 accent-[#0095D9]"
                  />
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={integrations.payment.phonepe.merchantId}
                    onChange={(e) =>
                      setIntegrations({
                        ...integrations,
                        payment: {
                          ...integrations.payment,
                          phonepe: { ...integrations.payment.phonepe, merchantId: e.target.value },
                        },
                      })
                    }
                    placeholder="PhonePe Merchant ID"
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="password"
                    value={secretInputs.phonepeSalt}
                    onChange={(e) => setSecretInputs({ ...secretInputs, phonepeSalt: e.target.value })}
                    placeholder={
                      integrations.payment.phonepe.saltKeySet ? 'Salt configured (enter to update)' : 'PhonePe Salt Key'
                    }
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                </div>
              </div>

              {/* Razorpay */}
              <div className="rounded-xl bg-[#FAFBFD] border border-slate-200 p-4 space-y-2.5">
                <label className="flex items-center justify-between text-sm font-bold text-[#1E1E1E] cursor-pointer">
                  <span>Razorpay (UPI / Cards)</span>
                  <input
                    type="checkbox"
                    checked={integrations.payment.razorpay.enabled}
                    onChange={(e) =>
                      setIntegrations({
                        ...integrations,
                        payment: {
                          ...integrations.payment,
                          razorpay: { ...integrations.payment.razorpay, enabled: e.target.checked },
                        },
                      })
                    }
                    className="w-4 h-4 accent-[#0095D9]"
                  />
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={integrations.payment.razorpay.keyId}
                    onChange={(e) =>
                      setIntegrations({
                        ...integrations,
                        payment: {
                          ...integrations.payment,
                          razorpay: { ...integrations.payment.razorpay, keyId: e.target.value },
                        },
                      })
                    }
                    placeholder="Razorpay Key ID"
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="password"
                    value={secretInputs.razorpaySecret}
                    onChange={(e) => setSecretInputs({ ...secretInputs, razorpaySecret: e.target.value })}
                    placeholder={
                      integrations.payment.razorpay.keySecretSet ? 'Secret set (enter to update)' : 'Key Secret'
                    }
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                </div>
              </div>
            </div>

            {/* WhatsApp Cloud / Partner API Settings */}
            <div className="rounded-2xl bg-white border border-slate-200/80 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base text-[#1E1E1E] flex items-center gap-2">
                  <Bell className="w-5 h-5 text-emerald-600" />
                  <span>WhatsApp API (+91 7738480014)</span>
                </h3>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 capitalize">
                  {integrations.whatsapp.mode.replace('_', ' ')}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Active Mode</label>
                <select
                  value={integrations.whatsapp.mode}
                  onChange={(e) =>
                    setIntegrations({
                      ...integrations,
                      whatsapp: {
                        ...integrations.whatsapp,
                        mode: e.target.value as IntegrationSettings['whatsapp']['mode'],
                      },
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="standby">Standby (Graceful Queue + 1-Tap wa.me Link)</option>
                  <option value="partner">WhatsApp Coexistence Partner (Interakt / Wati / AiSensy)</option>
                  <option value="meta_cloud">Direct Meta WhatsApp Cloud API</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Sender Number</label>
                  <input
                    type="text"
                    value={integrations.whatsapp.senderNumber}
                    onChange={(e) =>
                      setIntegrations({
                        ...integrations,
                        whatsapp: { ...integrations.whatsapp, senderNumber: e.target.value },
                      })
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Booking Template Name</label>
                  <input
                    type="text"
                    value={integrations.whatsapp.bookingTemplateName}
                    onChange={(e) =>
                      setIntegrations({
                        ...integrations,
                        whatsapp: { ...integrations.whatsapp, bookingTemplateName: e.target.value },
                      })
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              </div>

              {integrations.whatsapp.mode === 'partner' && (
                <div className="rounded-xl bg-[#FAFBFD] border border-slate-200 p-3.5 space-y-2">
                  <input
                    type="url"
                    value={integrations.whatsapp.partnerEndpoint}
                    onChange={(e) =>
                      setIntegrations({
                        ...integrations,
                        whatsapp: { ...integrations.whatsapp, partnerEndpoint: e.target.value },
                      })
                    }
                    placeholder="https://api.interakt.ai/... (Partner API Endpoint)"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="password"
                    value={secretInputs.waPartnerKey}
                    onChange={(e) => setSecretInputs({ ...secretInputs, waPartnerKey: e.target.value })}
                    placeholder={
                      integrations.whatsapp.partnerApiKeySet
                        ? 'Partner API Key configured'
                        : 'Partner Bearer API Key'
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                </div>
              )}

              {integrations.whatsapp.mode === 'meta_cloud' && (
                <div className="rounded-xl bg-[#FAFBFD] border border-slate-200 p-3.5 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={integrations.whatsapp.graphApiVersion}
                      onChange={(e) =>
                        setIntegrations({
                          ...integrations,
                          whatsapp: { ...integrations.whatsapp, graphApiVersion: e.target.value },
                        })
                      }
                      placeholder="API Version (v26.0)"
                      className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={integrations.whatsapp.phoneNumberId}
                      onChange={(e) =>
                        setIntegrations({
                          ...integrations,
                          whatsapp: { ...integrations.whatsapp, phoneNumberId: e.target.value },
                        })
                      }
                      placeholder="Phone Number ID"
                      className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={integrations.whatsapp.businessAccountId}
                      onChange={(e) =>
                        setIntegrations({
                          ...integrations,
                          whatsapp: { ...integrations.whatsapp, businessAccountId: e.target.value },
                        })
                      }
                      placeholder="WABA Business ID"
                      className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={integrations.whatsapp.petReadyTemplateName}
                      onChange={(e) =>
                        setIntegrations({
                          ...integrations,
                          whatsapp: { ...integrations.whatsapp, petReadyTemplateName: e.target.value },
                        })
                      }
                      placeholder="Pet Ready Template Name"
                      className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={integrations.whatsapp.broadcastTemplateName}
                      onChange={(e) =>
                        setIntegrations({
                          ...integrations,
                          whatsapp: { ...integrations.whatsapp, broadcastTemplateName: e.target.value },
                        })
                      }
                      placeholder="Broadcast Template Name"
                      className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <input
                    type="password"
                    value={secretInputs.waAccessToken}
                    onChange={(e) => setSecretInputs({ ...secretInputs, waAccessToken: e.target.value })}
                    placeholder={
                      integrations.whatsapp.accessTokenSet
                        ? 'Permanent Access Token saved'
                        : 'Meta Permanent Access Token'
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                </div>
              )}
            </div>

            {/* Auth & Email OTP + Instagram Graph */}
            <div className="rounded-2xl bg-white border border-slate-200/80 p-6 space-y-4 lg:col-span-2">
              <h3 className="font-display font-bold text-base text-[#1E1E1E]">
                Google OAuth, Email OTP &amp; Instagram Graph Sync
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-xl bg-[#FAFBFD] border border-slate-200 p-4 space-y-2.5">
                  <label className="flex items-center justify-between text-sm font-bold text-[#1E1E1E] cursor-pointer">
                    <span>Google Login OAuth</span>
                    <input
                      type="checkbox"
                      checked={integrations.authEmail.googleEnabled}
                      onChange={(e) =>
                        setIntegrations({
                          ...integrations,
                          authEmail: { ...integrations.authEmail, googleEnabled: e.target.checked },
                        })
                      }
                      className="w-4 h-4 accent-[#0095D9]"
                    />
                  </label>
                  <input
                    type="text"
                    value={integrations.authEmail.googleClientId}
                    onChange={(e) =>
                      setIntegrations({
                        ...integrations,
                        authEmail: { ...integrations.authEmail, googleClientId: e.target.value },
                      })
                    }
                    placeholder="GOOGLE_CLIENT_ID"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="password"
                    value={secretInputs.googleSecret}
                    onChange={(e) => setSecretInputs({ ...secretInputs, googleSecret: e.target.value })}
                    placeholder={integrations.authEmail.googleClientSecretSet ? 'Client Secret Set' : 'GOOGLE_CLIENT_SECRET'}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                </div>

                <div className="rounded-xl bg-[#FAFBFD] border border-slate-200 p-4 space-y-2.5">
                  <label className="block text-sm font-bold text-[#1E1E1E]">Email OTP Provider</label>
                  <select
                    value={integrations.authEmail.emailProvider}
                    onChange={(e) =>
                      setIntegrations({
                        ...integrations,
                        authEmail: {
                          ...integrations.authEmail,
                          emailProvider: e.target.value as IntegrationSettings['authEmail']['emailProvider'],
                        },
                      })
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  >
                    <option value="standby">Standby (Instant Preview Code)</option>
                    <option value="gmail_smtp">Gmail App Password</option>
                    <option value="resend">Resend API</option>
                    <option value="brevo">Brevo API</option>
                  </select>
                  <input
                    type="email"
                    value={integrations.authEmail.emailUser}
                    onChange={(e) =>
                      setIntegrations({
                        ...integrations,
                        authEmail: { ...integrations.authEmail, emailUser: e.target.value },
                      })
                    }
                    placeholder="Sender Email (e.g. hello@tidypaws.in)"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="password"
                    value={secretInputs.emailApiKey}
                    onChange={(e) => setSecretInputs({ ...secretInputs, emailApiKey: e.target.value })}
                    placeholder={integrations.authEmail.emailApiKeySet ? 'SMTP / API Key Set' : 'SMTP Password / API Key'}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                </div>

                <div className="rounded-xl bg-[#FAFBFD] border border-slate-200 p-4 space-y-2.5">
                  <label className="flex items-center justify-between text-sm font-bold text-[#1E1E1E] cursor-pointer">
                    <span>Instagram Graph Sync</span>
                    <input
                      type="checkbox"
                      checked={integrations.instagram.graphEnabled}
                      onChange={(e) =>
                        setIntegrations({
                          ...integrations,
                          instagram: { ...integrations.instagram, graphEnabled: e.target.checked },
                        })
                      }
                      className="w-4 h-4 accent-[#EC2E8A]"
                    />
                  </label>
                  <input
                    type="text"
                    value={integrations.instagram.igUserId}
                    onChange={(e) =>
                      setIntegrations({
                        ...integrations,
                        instagram: { ...integrations.instagram, igUserId: e.target.value },
                      })
                    }
                    placeholder="IG_USER_ID"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="password"
                    value={secretInputs.igAccessToken}
                    onChange={(e) => setSecretInputs({ ...secretInputs, igAccessToken: e.target.value })}
                    placeholder={integrations.instagram.igAccessTokenSet ? 'IG Token Set' : 'IG_ACCESS_TOKEN'}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                </div>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* OWNER WAIVER & CONSENT AUDIT LOG (READ-ONLY) */}
      {isOwner && activeTab === 'consent' && (
        <div className="rounded-2xl bg-white border border-slate-200/80 p-6 space-y-4">
          <div>
            <h2 className="font-display font-bold text-lg text-[#1E1E1E] flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-[#0095D9]" />
              <span>Terms &amp; Liability Waiver Audit Trail (Read-Only)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Permanent, tamper-proof timestamped proof recorded in IST on every confirmed booking.
            </p>
          </div>

          {consentLoading ? (
            <div className="h-32 rounded-xl bg-slate-100 animate-pulse" />
          ) : consentLogs.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">No waiver logs recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-4 font-semibold">Booking Ref</th>
                    <th className="py-2.5 pr-4 font-semibold">Customer</th>
                    <th className="py-2.5 pr-4 font-semibold">Timestamp (IST)</th>
                    <th className="py-2.5 pr-4 font-semibold">Terms</th>
                    <th className="py-2.5 pr-4 font-semibold">IP Address</th>
                    <th className="py-2.5 pr-4 font-semibold">Photo Consent</th>
                    <th className="py-2.5 font-semibold">Checkbox</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {consentLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-3 pr-4 font-mono-num font-bold text-[#0095D9]">{l.referenceCode}</td>
                      <td className="py-3 pr-4">
                        <span className="font-semibold text-[#1E1E1E] block">{l.customerName}</span>
                        <span className="text-slate-500">{l.customerEmail}</span>
                      </td>
                      <td className="py-3 pr-4 tabular-nums">{l.acceptedTimestampIst}</td>
                      <td className="py-3 pr-4 font-mono-num">{l.termsVersion}</td>
                      <td className="py-3 pr-4 font-mono-num text-slate-500">{l.ipAddress}</td>
                      <td className="py-3 pr-4">{l.photoConsent ? 'Allowed' : 'No'}</td>
                      <td className="py-3 font-bold text-emerald-700">{l.checkboxState ? 'Verified' : 'Unchecked'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* RECEPTION "PET READY!" CAMERA UPLOAD + WHATSAPP DISPATCH MODAL */}
      {readyModalBooking && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#EC2E8A]">Pet Ready Alert</p>
                <h3 className="font-display font-extrabold text-xl text-[#1E1E1E]">
                  {readyModalBooking.petName} ({readyModalBooking.customerName})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReadyModalBooking(null)}
                className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#FAFBFD] border border-slate-200 p-4 space-y-3">
              <label className="block text-xs font-semibold text-slate-600">
                Snap Fresh &amp; Fluffy Photo (Optional Preview for WhatsApp)
              </label>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    const url = URL.createObjectURL(f);
                    setReadyPhotoPreview(url);
                  }
                }}
                className="text-xs text-slate-600"
              />
              {readyPhotoPreview && (
                <img
                  src={readyPhotoPreview}
                  alt="Pet ready preview"
                  className="w-full h-44 object-cover rounded-xl border border-slate-200"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                WhatsApp Message (Auto-filled)
              </label>
              <textarea
                rows={3}
                value={readyMessage}
                onChange={(e) => setReadyMessage(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            {readyResult ? (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-3">
                <p className="text-xs font-bold text-emerald-800">
                  Marked Ready for Pickup · WhatsApp status: {readyResult.status} ({readyResult.mode})
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={readyResult.fallbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-emerald-600 text-white text-xs font-bold min-h-[40px]"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Open WhatsApp Chat with Photo Notice</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setReadyModalBooking(null)}
                    className="cursor-pointer px-4 py-2.5 rounded-full bg-white border border-slate-200 text-xs font-semibold"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={handleSendPetReady}
                  disabled={readySending}
                  className="flex-1 min-h-[44px] rounded-full bg-[#EC2E8A] hover:bg-[#d32279] text-white text-sm font-bold cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  <span>{readySending ? 'Sending...' : "Send 'Pet Ready!' WhatsApp"}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
