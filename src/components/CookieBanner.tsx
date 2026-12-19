import React, { useEffect, useState } from 'react';
import { Cookie } from 'lucide-react';

export const CookieBanner: React.FC = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('tp_cookie_consent');
      if (!saved) setVisible(true);
    } catch {
      setVisible(true);
    }
  }, []);

  const choose = (choice: 'all' | 'essential') => {
    try {
      window.localStorage.setItem('tp_cookie_consent', choice);
    } catch {
      // ignore storage failure
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie preferences"
      className="fixed bottom-4 inset-x-4 sm:left-auto sm:right-6 sm:max-w-md z-50 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-start gap-3">
        <Cookie className="w-5 h-5 text-[#0095D9] shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          <p className="font-display font-bold text-[#1E1E1E] mb-1">Cookie &amp; Session Notice</p>
          <p>
            Tidy Paws uses essential secure session cookies for sign-in, booking slots, and preferences.
          </p>
        </div>
      </div>
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => choose('essential')}
          className="cursor-pointer px-4 py-2 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[40px]"
        >
          Essential Only
        </button>
        <button
          type="button"
          onClick={() => choose('all')}
          className="cursor-pointer px-4 py-2 rounded-full bg-[#0095D9] hover:bg-[#007eb8] text-white text-xs font-bold min-h-[40px]"
        >
          Accept All
        </button>
      </div>
    </div>
  );
};
