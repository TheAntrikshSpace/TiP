import React, { useEffect, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  PawPrint,
  Plus,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { buildGoogleCalendarUrl, buildWhatsappUrl, formatTime12h } from '../data/breeds.ts';
import type { Booking, BookingStatus, Pet, PetSpecies, SalonSettings, User } from '../types.ts';

interface CustomerDashboardProps {
  user: User;
  token: string | null;
  settings: SalonSettings | null;
  onUserUpdated: (token: string | null, user: User) => void;
  onLogout: () => void;
  onBookNow: () => void;
}

const BOOKING_STATUS_BADGE: Record<BookingStatus, { label: string; color: string }> = {
  confirmed: { label: 'Confirmed', color: 'text-emerald-700' },
  checked_in: { label: 'Checked In', color: 'text-amber-700' },
  in_grooming: { label: 'In Grooming 🫧', color: 'text-[#0095D9]' },
  ready_for_pickup: { label: 'Ready for Pickup 🐾', color: 'text-[#EC2E8A]' },
  completed: { label: 'Completed', color: 'text-slate-600' },
  cancelled: { label: 'Cancelled', color: 'text-rose-600' },
};

export const CustomerDashboard: React.FC<CustomerDashboardProps> = ({
  user,
  token,
  settings,
  onUserUpdated,
  onLogout,
  onBookNow,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'security'>('overview');

  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [mobile, setMobile] = useState(user.mobile);
  const [marketingOptIn, setMarketingOptIn] = useState(Boolean(user.marketingOptIn));
  const [profileSaved, setProfileSaved] = useState(false);

  const [pets, setPets] = useState<Pet[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  const [showAddPet, setShowAddPet] = useState(false);
  const [newPetName, setNewPetName] = useState('');
  const [newPetSpecies, setNewPetSpecies] = useState<PetSpecies>('dog');
  const [newPetBreed, setNewPetBreed] = useState('');
  const [newPetWeight, setNewPetWeight] = useState('');
  const [newPetAge, setNewPetAge] = useState('');

  // Security & Password State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpPreview, setOtpPreview] = useState<string | null>(null);
  const [otpRequested, setOtpRequested] = useState(false);
  const [securityMsg, setSecurityMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const authHeaders = (extra?: Record<string, string>): HeadersInit => ({
    ...(extra || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [petsRes, bookingsRes] = await Promise.all([
        fetch('/api/customer/pets', { credentials: 'include', headers: authHeaders() }),
        fetch('/api/customer/bookings', { credentials: 'include', headers: authHeaders() }),
      ]);
      const pData = await petsRes.json();
      const bData = await bookingsRes.json();
      if (Array.isArray(pData.pets)) setPets(pData.pets);
      if (Array.isArray(bData.bookings)) setBookings(bData.bookings);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [token]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaved(false);
    const res = await fetch('/api/customer/profile', {
      method: 'PUT',
      credentials: 'include',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ firstName, lastName, mobile, marketingOptIn }),
    });
    const data = await res.json();
    if (res.ok) {
      onUserUpdated(data.token || token, data.user);
      setProfileSaved(true);
      window.setTimeout(() => setProfileSaved(false), 3000);
    }
  };

  const handleAddPet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPetName.trim()) return;
    const res = await fetch('/api/customer/pets', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        name: newPetName.trim(),
        species: newPetSpecies,
        breed: newPetBreed.trim(),
        weightKg: newPetWeight.trim(),
        age: newPetAge.trim(),
      }),
    });
    if (res.ok) {
      setNewPetName('');
      setNewPetBreed('');
      setNewPetWeight('');
      setNewPetAge('');
      setShowAddPet(false);
      loadData();
    }
  };

  const handleDeletePet = async (petId: number) => {
    await fetch(`/api/customer/pets/${petId}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: authHeaders(),
    });
    setPets((prev) => prev.filter((p) => p.id !== petId));
  };

  const handleCancelBooking = async (bookingId: number) => {
    const res = await fetch(`/api/customer/bookings/${bookingId}/cancel`, {
      method: 'PATCH',
      credentials: 'include',
      headers: authHeaders(),
    });
    if (res.ok) loadData();
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityMsg(null);
    if (newPassword.length < 8) {
      setSecurityMsg({ type: 'err', text: 'New password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setSecurityMsg({ type: 'err', text: 'New password and confirmation do not match.' });
      return;
    }
    const res = await fetch('/api/customer/change-password', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      setSecurityMsg({ type: 'err', text: data.error || 'Could not update password.' });
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setSecurityMsg({ type: 'ok', text: 'Password updated successfully.' });
  };

  const handleSendSetPasswordOtp = async () => {
    setSecurityMsg(null);
    const res = await fetch('/api/auth/send-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.email }),
    });
    const data = await res.json();
    if (res.ok) {
      setOtpRequested(true);
      if (data.previewCode) setOtpPreview(data.previewCode);
      setSecurityMsg({ type: 'ok', text: `6-digit OTP sent to ${user.email}.` });
    } else {
      setSecurityMsg({ type: 'err', text: data.error || 'Could not send OTP.' });
    }
  };

  const handleSetPasswordWithOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityMsg(null);
    if (newPassword.length < 8 || newPassword !== confirmPassword) {
      setSecurityMsg({ type: 'err', text: 'Passwords must match and be at least 8 characters.' });
      return;
    }
    const res = await fetch('/api/customer/set-password', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ code: otpCode.trim(), newPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      setSecurityMsg({ type: 'err', text: data.error || 'Verification failed.' });
      return;
    }
    setOtpCode('');
    setNewPassword('');
    setConfirmPassword('');
    setOtpRequested(false);
    setOtpPreview(null);
    onUserUpdated(token, { ...user, hasPassword: true });
    setSecurityMsg({ type: 'ok', text: 'Password enabled! You can now sign in with email + password.' });
  };

  const handleLogoutAllDevices = async () => {
    await fetch('/api/customer/logout-all', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
    });
    onLogout();
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-widest uppercase text-[#0095D9]">Customer Dashboard</p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#1E1E1E] mt-1">
            Welcome back, {user.firstName}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`cursor-pointer px-4 py-2 rounded-full text-xs font-bold min-h-[40px] border ${
              activeTab === 'overview'
                ? 'bg-[#1E1E1E] text-white border-[#1E1E1E]'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Pets &amp; Bookings
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold min-h-[40px] border ${
              activeTab === 'security'
                ? 'bg-[#1E1E1E] text-white border-[#1E1E1E]'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Security &amp; Password</span>
          </button>
          <button
            type="button"
            onClick={onBookNow}
            className="cursor-pointer px-5 py-2.5 rounded-full bg-[#0095D9] hover:bg-[#007eb8] text-white text-sm font-semibold min-h-[44px]"
          >
            New Booking
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-slate-200 hover:border-slate-300 text-sm font-semibold text-slate-700 min-h-[44px]"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {activeTab === 'security' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-2xl bg-white border border-slate-200/80 p-6 space-y-4">
              <div className="flex items-center gap-2 font-display font-bold text-lg text-[#1E1E1E]">
                <ShieldCheck className="w-5 h-5 text-[#0095D9]" />
                <h2>Connected Login Methods</h2>
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between rounded-xl bg-[#FAFBFD] border border-slate-200 p-3.5">
                  <div>
                    <p className="font-semibold text-[#1E1E1E]">Email Address &amp; OTP</p>
                    <p className="text-xs text-slate-500">{user.email}</p>
                  </div>
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                    Verified
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[#FAFBFD] border border-slate-200 p-3.5">
                  <div>
                    <p className="font-semibold text-[#1E1E1E]">Google Sign-In</p>
                    <p className="text-xs text-slate-500">One-tap Gmail sign-in</p>
                  </div>
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                      user.googleConnected ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {user.googleConnected ? 'Connected' : 'Standby'}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleLogoutAllDevices}
                  className="w-full min-h-[44px] rounded-full border border-rose-200 text-rose-700 hover:bg-rose-50 text-sm font-bold cursor-pointer"
                >
                  Log Out of All Devices
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200/80 p-6 space-y-5">
            <div className="flex items-center gap-2 font-display font-bold text-lg text-[#1E1E1E]">
              <Lock className="w-5 h-5 text-[#EC2E8A]" />
              <h2>{user.hasPassword ? 'Change Password' : 'Set a Password via Email OTP'}</h2>
            </div>

            {securityMsg && (
              <div
                className={`rounded-xl px-4 py-3 text-sm font-medium ${
                  securityMsg.type === 'ok'
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border border-rose-200 text-rose-700'
                }`}
              >
                {securityMsg.text}
              </div>
            )}

            {user.hasPassword ? (
              <form onSubmit={handleChangePassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Current Password</label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      New Password (min 8 chars)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Confirm New Password</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="cursor-pointer px-6 py-2.5 rounded-full bg-[#0095D9] hover:bg-[#007eb8] text-white text-sm font-bold min-h-[44px]"
                >
                  Update Password
                </button>
              </form>
            ) : (
              <form onSubmit={handleSetPasswordWithOtp} className="space-y-4">
                <p className="text-sm text-slate-600">
                  Your account uses Google or Email OTP sign-in. Verify your email with a 6-digit code to set a permanent password too.
                </p>

                {!otpRequested ? (
                  <button
                    type="button"
                    onClick={handleSendSetPasswordOtp}
                    className="cursor-pointer px-5 py-2.5 rounded-full bg-[#0095D9] text-white text-sm font-bold min-h-[44px]"
                  >
                    Send 6-Digit OTP to {user.email}
                  </button>
                ) : (
                  <div className="space-y-4">
                    {otpPreview && (
                      <div className="rounded-xl bg-[#BCE0F2]/40 border border-[#0095D9]/30 p-3 text-xs text-[#1E1E1E]">
                        <span className="font-bold">Email OTP Standby Mode:</span> Code{' '}
                        <span className="font-mono-num font-bold text-[#0095D9] text-sm">{otpPreview}</span>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">6-Digit Email OTP</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="123456"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base tracking-widest font-mono-num"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="New password (min 8 chars)"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base"
                      />
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Confirm password"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base"
                      />
                    </div>
                    <button
                      type="submit"
                      className="cursor-pointer px-6 py-2.5 rounded-full bg-[#EC2E8A] text-white text-sm font-bold min-h-[44px]"
                    >
                      Verify OTP &amp; Set Password
                    </button>
                  </div>
                )}
              </form>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: Profile & Pets */}
          <div className="lg:col-span-5 space-y-6">
            <form onSubmit={handleSaveProfile} className="rounded-2xl bg-white border border-slate-200/80 p-6 space-y-4">
              <div className="flex items-center gap-2 font-display font-bold text-lg text-[#1E1E1E]">
                <UserIcon className="w-5 h-5 text-[#0095D9]" />
                <h2>My Details</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">First Name</label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Last Name</label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Mobile Number</label>
                <input
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Email Address</label>
                <input
                  type="email"
                  value={user.email}
                  disabled
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-base text-slate-500"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={marketingOptIn}
                  onChange={(e) => setMarketingOptIn(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#0095D9]"
                />
                <span>Receive festive grooming offers &amp; reminders via WhatsApp (+91 7738480014)</span>
              </label>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="submit"
                  className="cursor-pointer inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#1E1E1E] hover:bg-[#0095D9] text-white text-sm font-semibold min-h-[44px] transition-colors"
                >
                  <Check className="w-4 h-4" />
                  <span>Save Details</span>
                </button>
                {profileSaved && <span className="text-xs font-semibold text-emerald-600">Saved!</span>}
              </div>
            </form>

            {/* My Pets */}
            <div className="rounded-2xl bg-white border border-slate-200/80 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-display font-bold text-lg text-[#1E1E1E]">
                  <PawPrint className="w-5 h-5 text-[#EC2E8A]" />
                  <h2>My Pets</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddPet((v) => !v)}
                  className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#BCE0F2]/40 text-[#0095D9] text-xs font-bold min-h-[40px]"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add New Pet</span>
                </button>
              </div>

              {showAddPet && (
                <form onSubmit={handleAddPet} className="rounded-xl bg-[#FAFBFD] border border-slate-200 p-4 space-y-3">
                  <input
                    type="text"
                    value={newPetName}
                    onChange={(e) => setNewPetName(e.target.value)}
                    required
                    placeholder="Pet Name *"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-base"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    {(['dog', 'cat', 'other'] as PetSpecies[]).map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => setNewPetSpecies(sp)}
                        className={`py-2 rounded-xl text-xs font-bold capitalize border min-h-[40px] cursor-pointer ${
                          newPetSpecies === sp
                            ? 'bg-[#0095D9] text-white border-[#0095D9]'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {sp}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={newPetBreed}
                    onChange={(e) => setNewPetBreed(e.target.value)}
                    placeholder="Breed or Species"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-base"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newPetWeight}
                      onChange={(e) => setNewPetWeight(e.target.value)}
                      placeholder="Weight (e.g. 10 kg)"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-base"
                    />
                    <input
                      type="text"
                      value={newPetAge}
                      onChange={(e) => setNewPetAge(e.target.value)}
                      placeholder="Age (e.g. 2 yrs)"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-base"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full min-h-[44px] rounded-full bg-[#0095D9] text-white text-sm font-bold cursor-pointer"
                  >
                    Save Pet
                  </button>
                </form>
              )}

              {pets.length === 0 ? (
                <p className="text-sm text-slate-500 py-3">
                  No pets saved yet. Add a pet here or during your next booking.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pets.map((pet) => (
                    <div
                      key={pet.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#FAFBFD] px-4 py-3"
                    >
                      <div>
                        <p className="font-display font-bold text-sm text-[#1E1E1E]">{pet.name}</p>
                        <p className="text-xs text-slate-500 capitalize">
                          {pet.species}
                          {pet.breed ? ` · ${pet.breed}` : ''}
                          {pet.weightKg ? ` · ${pet.weightKg}` : ''}
                          {pet.age ? ` · ${pet.age}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeletePet(pet.id)}
                        aria-label={`Remove ${pet.name}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: My Bookings */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl bg-white border border-slate-200/80 p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-[#1E1E1E]">My Bookings</h2>

              {loading ? (
                <div className="space-y-3">
                  <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                  <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                </div>
              ) : bookings.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center space-y-3">
                  <p className="text-sm text-slate-500">You don’t have any appointments yet.</p>
                  <button
                    type="button"
                    onClick={onBookNow}
                    className="cursor-pointer px-5 py-2.5 rounded-full bg-[#0095D9] text-white text-sm font-semibold min-h-[44px]"
                  >
                    Check Availability
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {bookings.map((b) => {
                    const st = BOOKING_STATUS_BADGE[b.status] || BOOKING_STATUS_BADGE.confirmed;
                    return (
                      <div key={b.id} className="rounded-2xl border border-slate-200/80 bg-[#FAFBFD] p-5 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <span className="font-mono-num text-xs text-slate-500">
                              {b.referenceCode} · {b.date} at {formatTime12h(b.timeSlot)} · {b.paymentStatus}
                            </span>
                            <h3 className="font-display font-bold text-base text-[#1E1E1E]">
                              {b.serviceName} — {b.petName}
                            </h3>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className={`text-xs font-bold ${st.color}`}>{st.label}</span>
                            <span className="font-display font-extrabold text-base text-[#1E1E1E] tabular-nums">
                              ₹{b.totalInr.toLocaleString('en-IN')}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-200/70">
                          <a
                            href={buildWhatsappUrl(b, settings, true)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-600 text-white text-xs font-semibold min-h-[40px]"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp Receipt</span>
                          </a>
                          <a
                            href={buildGoogleCalendarUrl(b, settings)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0095D9] text-white text-xs font-semibold min-h-[40px]"
                          >
                            <CalendarIcon className="w-3.5 h-3.5" />
                            <span>Google Calendar</span>
                          </a>
                          {b.status === 'confirmed' && (
                            <button
                              type="button"
                              onClick={() => handleCancelBooking(b.id)}
                              className="cursor-pointer ml-auto px-3.5 py-2 rounded-full border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold min-h-[40px]"
                            >
                              Cancel Appointment
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
