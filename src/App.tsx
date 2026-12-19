import React, { useCallback, useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { Navbar, type AppRoute } from './components/Navbar.tsx';
import { MotionHero } from './components/MotionHero.tsx';
import { LandingSections } from './components/LandingSections.tsx';
import { BookingFlow } from './components/BookingFlow.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { CustomerDashboard } from './components/CustomerDashboard.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { CookieBanner } from './components/CookieBanner.tsx';
import type {
  Groomer,
  PetSpecies,
  SalonSettings,
  ServiceCategory,
  ServicePackage,
  SpaAddon,
  User,
} from './types.ts';

function pathToRoute(pathname: string): AppRoute {
  if (pathname.startsWith('/admin')) return 'admin';
  if (pathname.startsWith('/reception')) return 'reception';
  if (pathname.startsWith('/book')) return 'book';
  if (pathname.startsWith('/profile')) return 'profile';
  return 'home';
}

function routeToPath(route: AppRoute): string {
  if (route === 'home') return '/';
  return `/${route}`;
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => pathToRoute(window.location.pathname));
  const [selectedPet, setSelectedPet] = useState<PetSpecies>('dog');
  const [bookingInit, setBookingInit] = useState<{
    category?: ServiceCategory;
    serviceId?: number;
    petType?: PetSpecies;
  }>({});

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [services, setServices] = useState<ServicePackage[]>([]);
  const [addons, setAddons] = useState<SpaAddon[]>([]);
  const [groomers, setGroomers] = useState<Groomer[]>([]);
  const [settings, setSettings] = useState<SalonSettings | null>(null);

  const fetchCatalog = useCallback(async () => {
    try {
      const res = await fetch('/api/catalog');
      const data = await res.json();
      if (Array.isArray(data.services)) setServices(data.services);
      if (Array.isArray(data.addons)) setAddons(data.addons);
      if (Array.isArray(data.groomers)) setGroomers(data.groomers);
      if (data.settings) setSettings(data.settings);
    } catch {
      // ignore transient network error
    }
  }, []);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  // Restore session silently from HttpOnly cookie if active
  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user) setUser(data.user);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(pathToRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextRoute: AppRoute, sectionId?: string) => {
    const nextPath = routeToPath(nextRoute);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute(nextRoute);

    if (sectionId) {
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleStartBooking = (
    category?: ServiceCategory,
    serviceId?: number,
    petType?: PetSpecies
  ) => {
    setBookingInit({ category, serviceId, petType: petType || selectedPet });
    navigate('book');
  };

  const handleAuthSuccess = (newToken: string, loggedUser: User, fromModal = true) => {
    setToken(newToken);
    setUser(loggedUser);
    if (fromModal) {
      setAuthModalOpen(false);
      if (loggedUser.role === 'owner') navigate('admin');
      else if (loggedUser.role === 'reception') navigate('reception');
      else if (route === 'home') navigate('profile');
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } catch {
      // ignore
    }
    setToken(null);
    setUser(null);
    navigate('home');
  };

  // Protected route guards for /admin and /reception
  const renderProtectedGuard = (required: 'owner' | 'reception') => (
    <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-5">
      <div className="w-14 h-14 rounded-full bg-slate-100 text-[#1E1E1E] flex items-center justify-center mx-auto">
        <Lock className="w-6 h-6" />
      </div>
      <h1 className="font-display text-2xl font-extrabold text-[#1E1E1E]">
        {required === 'owner' ? 'Owner Access Required' : 'Staff Access Required'}
      </h1>
      <p className="text-sm text-slate-600">
        {required === 'owner'
          ? 'This panel is restricted to the Tidy Paws Owner account.'
          : 'This desk panel is restricted to authorized Reception and Owner accounts.'}
      </p>
      <div className="flex justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="cursor-pointer px-6 py-3 rounded-full bg-[#0095D9] text-white text-sm font-bold min-h-[44px]"
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => navigate('home')}
          className="cursor-pointer px-6 py-3 rounded-full border border-slate-200 text-sm font-semibold text-slate-700 min-h-[44px]"
        >
          Go Home
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAFBFD] text-[#1E1E1E]">
      <Navbar
        currentRoute={route}
        user={user}
        onNavigate={navigate}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <main>
        {route === 'home' && (
          <>
            <MotionHero
              selectedPet={selectedPet}
              onSelectPet={setSelectedPet}
              onCheckAvailability={() => handleStartBooking('grooming', undefined, selectedPet)}
            />
            <LandingSections
              selectedPet={selectedPet}
              services={services}
              settings={settings}
              onStartBooking={handleStartBooking}
            />
          </>
        )}

        {route === 'book' && (
          <BookingFlow
            user={user}
            token={token}
            services={services}
            addons={addons}
            groomers={groomers}
            settings={settings}
            initialCategory={bookingInit.category}
            initialServiceId={bookingInit.serviceId}
            initialPetType={bookingInit.petType || selectedPet}
            onAuthSuccess={(t, u) => handleAuthSuccess(t, u, false)}
            onDoneHome={() => navigate('home')}
          />
        )}

        {route === 'profile' &&
          (user ? (
            user.role === 'owner' ? (
              <AdminDashboard
                mode="owner"
                user={user}
                token={token}
                services={services}
                addons={addons}
                settings={settings}
                onCatalogRefresh={fetchCatalog}
                onLogout={handleLogout}
              />
            ) : user.role === 'reception' ? (
              <AdminDashboard
                mode="reception"
                user={user}
                token={token}
                services={services}
                addons={addons}
                settings={settings}
                onCatalogRefresh={fetchCatalog}
                onLogout={handleLogout}
              />
            ) : (
              <CustomerDashboard
                user={user}
                token={token}
                settings={settings}
                onUserUpdated={(t, u) => {
                  if (t) setToken(t);
                  setUser(u);
                }}
                onLogout={handleLogout}
                onBookNow={() => handleStartBooking()}
              />
            )
          ) : (
            renderProtectedGuard('reception')
          ))}

        {route === 'reception' &&
          (user && (user.role === 'reception' || user.role === 'owner') ? (
            <AdminDashboard
              mode="reception"
              user={user}
              token={token}
              services={services}
              addons={addons}
              settings={settings}
              onCatalogRefresh={fetchCatalog}
              onLogout={handleLogout}
            />
          ) : (
            renderProtectedGuard('reception')
          ))}

        {route === 'admin' &&
          (user && user.role === 'owner' ? (
            <AdminDashboard
              mode="owner"
              user={user}
              token={token}
              services={services}
              addons={addons}
              settings={settings}
              onCatalogRefresh={fetchCatalog}
              onLogout={handleLogout}
            />
          ) : (
            renderProtectedGuard('owner')
          ))}
      </main>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(t, u) => handleAuthSuccess(t, u, true)}
      />

      <CookieBanner />
    </div>
  );
}
