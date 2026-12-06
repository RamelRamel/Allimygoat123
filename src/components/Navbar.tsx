import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export type AppSection = 'archive' | 'statistics' | 'sources' | 'forums' | 'security';

interface NavbarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
}

const NAV_ITEMS: Array<{ id: AppSection; label: string }> = [
  { id: 'archive', label: 'Archive' },
  { id: 'statistics', label: 'Statistics' },
  { id: 'sources', label: 'Sources' },
  { id: 'forums', label: 'Forums' },
  { id: 'security', label: 'Security' },
];

export function Navbar({ activeSection, onNavigate }: NavbarProps) {
  const { isAuthenticated, user, openAuthModal } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (id: AppSection) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('archive')}
          className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-[#0B1F3A] whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A] rounded"
        >
          KnowYourRep
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A] ${
                  active
                    ? 'border-[#0B1F3A] text-[#0B1F3A] font-semibold'
                    : 'border-transparent hover:text-[#0B1F3A] hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center gap-3 shrink-0">
          {isAuthenticated && user ? (
            <button
              type="button"
              onClick={() => handleSelect('security')}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 max-w-[180px] truncate focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A] focus-visible:ring-offset-2"
            >
              {user.displayName}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A] focus-visible:ring-offset-2"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden p-2 text-[#0B1F3A] hover:bg-slate-100 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`block w-full text-left px-3 py-2.5 text-sm font-medium rounded-md ${
                activeSection === item.id
                  ? 'bg-[#0B1F3A] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}
