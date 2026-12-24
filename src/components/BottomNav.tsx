import React from 'react';
import { Home, Swords, BookOpen, Layers, ShoppingCart } from 'lucide-react';

export type MainTab = 'home' | 'matches' | 'learn' | 'cards' | 'shop';

interface BottomNavProps {
  active: MainTab;
  onChange: (tab: MainTab) => void;
  badges?: Partial<Record<MainTab, boolean>>;
}

const ITEMS: Array<{ id: MainTab; label: string; icon: React.ReactNode }> = [
  { id: 'home', label: 'الرئيسية', icon: <Home size={21} /> },
  { id: 'matches', label: 'المباريات', icon: <Swords size={21} /> },
  { id: 'learn', label: 'القواعد', icon: <BookOpen size={21} /> },
  { id: 'cards', label: 'البطاقات', icon: <Layers size={21} /> },
  { id: 'shop', label: 'المتجر', icon: <ShoppingCart size={21} /> },
];

export const BottomNav: React.FC<BottomNavProps> = ({ active, onChange, badges = {} }) => (
  <nav
    aria-label="التنقل الرئيسي"
    className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t-2 border-[#e9dff5] shadow-[0_-8px_24px_rgba(43,27,79,0.08)] pb-[env(safe-area-inset-bottom)]"
  >
    <div className="max-w-lg mx-auto grid grid-cols-5 px-2">
      {ITEMS.map((item) => {
        const isActive = active === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-0.5 py-2 min-h-[58px] rounded-2xl transition-colors ${
              isActive ? 'text-[#6d28d9]' : 'text-[#857b98] hover:text-[#4c1d95]'
            }`}
          >
            {isActive && <span className="absolute top-0 w-8 h-1 rounded-full bg-[#6d28d9]" />}
            <span className={`transition-transform ${isActive ? 'scale-110' : ''}`}>{item.icon}</span>
            <span className="text-[10px] font-extrabold leading-none">{item.label}</span>
            {badges[item.id] && <span className="absolute top-2 left-1/2 translate-x-4 w-2 h-2 rounded-full bg-[#f97316] ring-2 ring-white" />}
          </button>
        );
      })}
    </div>
  </nav>
);
