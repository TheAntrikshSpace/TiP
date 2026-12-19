import React, { useState } from 'react';
import { Menu, X, User as UserIcon, ShieldCheck, ClipboardList } from 'lucide-react';
import type { User } from '../types.ts';

export type AppRoute = 'home' | 'book' | 'profile' | 'reception' | 'admin';

interface NavbarProps {
  currentRoute: AppRoute;
  user: User | null;
  onNavigate: (route: AppRoute, sectionId?: string) => void;
  onOpenAuth: () => void;
}

export function TidyPawsLogo() {
  return (
    <img
      src="/assets/tidy-paws-logo.png"
      alt="Tidy Paws Pet Salon & Spa"
      draggable={false}
      className="h-9 sm:h-11 w-auto object-contain select-none"
    />
  );
}

export const Navbar: React.FC<NavbarProps> = ({ currentRoute, user, onNavigate, onOpenAuth }) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleProfileClick = () => {
    setMobileOpen(false);
    if (!user) {
      onOpenAuth();
      return;
    }
    if (user.role === 'owner') onNavigate('admin');
    else if (user.role === 'reception') onNavigate('reception');
    else onNavigate('profile');
  };

  const handleLink = (route: AppRoute, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(route, sectionId);
  };

  const profileLabel = !user
    ? 'Profile / Login'
    : user.role === 'owner'
      ? 'Owner Panel'
      : user.role === 'reception'
        ? 'Reception Desk'
        : user.firstName || 'My Profile';

  return (
    <header className="sticky top-0 z-50 w-full bg-white/85 backdrop-blur-md border-b border-slate-200/60">
      {/* Desktop Header */}
      <div className="hidden md:flex max-w-7xl mx-auto px-6 h-20 items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => handleLink('home')}
          className="shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0095D9] rounded-lg"
          aria-label="Tidy Paws Home"
        >
          <TidyPawsLogo />
        </button>

        <nav className="flex items-center gap-8 text-sm font-medium text-[#1E1E1E]/80" aria-label="Primary Navigation">
          <button
            type="button"
            onClick={() => handleLink('book')}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#0095D9] py-2 border-b-2 ${
              currentRoute === 'book' ? 'border-[#0095D9] text-[#0095D9] font-semibold' : 'border-transparent'
            }`}
          >
            Check Availability
          </button>
          <button
            type="button"
            onClick={() => handleLink('home', 'services')}
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#0095D9] py-2 border-b-2 border-transparent"
          >
            Services
          </button>
          <button
            type="button"
            onClick={() => handleLink('home', 'happy-pets')}
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#0095D9] py-2 border-b-2 border-transparent"
          >
            Happy Pets
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {user && user.role === 'owner' && (
            <button
              type="button"
              onClick={() => handleLink('reception')}
              className="whitespace-nowrap shrink-0 cursor-pointer px-3.5 py-2 rounded-full text-xs font-semibold text-[#1E1E1E] border border-slate-200 hover:border-[#0095D9] hover:text-[#0095D9] transition-colors min-h-[40px]"
            >
              Reception
            </button>
          )}
          <button
            type="button"
            onClick={handleProfileClick}
            className="whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-[#1E1E1E] text-white hover:bg-[#0095D9] transition-colors min-h-[44px]"
          >
            {user?.role === 'owner' ? (
              <ShieldCheck className="w-4 h-4 text-[#EC2E8A]" />
            ) : user?.role === 'reception' ? (
              <ClipboardList className="w-4 h-4 text-[#BCE0F2]" />
            ) : (
              <UserIcon className="w-4 h-4" />
            )}
            <span>{profileLabel}</span>
          </button>
        </div>
      </div>

      {/* Mobile Header */}
      <div className="flex md:hidden h-16 px-4 items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => handleLink('home')}
          className="shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0095D9] rounded-lg"
          aria-label="Tidy Paws Home"
        >
          <TidyPawsLogo />
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleLink('book')}
            className="whitespace-nowrap shrink-0 cursor-pointer bg-[#0095D9] text-white px-4 py-2 rounded-full text-xs font-semibold min-h-[40px] flex items-center justify-center shadow-sm hover:bg-[#007eb8] transition-colors"
          >
            Book Now
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200/80 text-[#1E1E1E] hover:bg-slate-100/70 transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200/70 bg-white/95 backdrop-blur-lg px-4 py-4 space-y-2">
          <button
            type="button"
            onClick={() => handleLink('book')}
            className="w-full text-left px-4 py-3 rounded-xl text-base font-medium text-[#1E1E1E] hover:bg-[#BCE0F2]/30 transition-colors min-h-[44px]"
          >
            Check Availability
          </button>
          <button
            type="button"
            onClick={() => handleLink('home', 'services')}
            className="w-full text-left px-4 py-3 rounded-xl text-base font-medium text-[#1E1E1E] hover:bg-[#BCE0F2]/30 transition-colors min-h-[44px]"
          >
            Services
          </button>
          <button
            type="button"
            onClick={() => handleLink('home', 'happy-pets')}
            className="w-full text-left px-4 py-3 rounded-xl text-base font-medium text-[#1E1E1E] hover:bg-[#BCE0F2]/30 transition-colors min-h-[44px]"
          >
            Happy Pets
          </button>
          <button
            type="button"
            onClick={handleProfileClick}
            className="w-full flex items-center justify-between px-4 py-3 rounded-xl text-base font-semibold bg-[#1E1E1E] text-white min-h-[44px]"
          >
            <span>{profileLabel}</span>
            <UserIcon className="w-4 h-4" />
          </button>
        </div>
      )}
    </header>
  );
};
