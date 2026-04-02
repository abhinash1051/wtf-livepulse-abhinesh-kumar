import React, { useState } from 'react';
import Dashboard from './pages/Dashboard';
import Analytics from './pages/Analytics';
import { LayoutDashboard, BarChart3, Settings } from 'lucide-react';

function App() {
  const [activeTab, setActiveTab] = useState('dashboard');

  return (
    <div className="min-h-screen bg-background text-primary font-sans selection:bg-accent/30">
      {/* Sidebar / Navigation */}
      <aside className="fixed left-0 top-0 h-full w-16 md:w-20 bg-card border-r border-slate-800 flex flex-col items-center py-8 z-50">
        <div className="mb-12">
          <div className="w-10 h-10 bg-accent rounded flex items-center justify-center shadow-[0_0_15px_#00F5FF]">
            <span className="text-background font-black text-xl italic tracking-tighter">W</span>
          </div>
        </div>

        <nav className="flex flex-col gap-8 flex-1">
          <NavButton
            active={activeTab === 'dashboard'}
            onClick={() => setActiveTab('dashboard')}
            icon={<LayoutDashboard size={20} />}
            label="DASHBOARD"
          />
          <NavButton
            active={activeTab === 'analytics'}
            onClick={() => setActiveTab('analytics')}
            icon={<BarChart3 size={20} />}
            label="ANALYTICS"
          />
        </nav>

        <div className="mt-auto">
          <button className="text-secondary hover:text-accent transition-colors p-3">
            <Settings size={20} />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="pl-16 md:pl-20 min-h-screen">
        {/* Top Header */}
        <header className="h-16 border-b border-slate-800 bg-background/50 backdrop-blur-md sticky top-0 z-40 px-8 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h1 className="text-sm font-black tracking-[0.3em] text-primary uppercase">
              WTF_LIVEPULSE // <span className="text-accent">{activeTab.toUpperCase()}</span>
            </h1>
          </div>
          <div className="flex items-center gap-6">
            <div className="text-[10px] font-mono text-secondary">
              SYSTEM_TIME: <span className="text-primary">{new Date().toLocaleTimeString()}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse shadow-[0_0_5px_#22c55e]"></div>
              <span className="text-[9px] font-black tracking-widest text-secondary uppercase">DATA_LINK_SECURE</span>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <div className="p-8 max-w-[1600px] mx-auto">
          {activeTab === 'dashboard' ? <Dashboard /> : <Analytics />}
        </div>
      </main>
    </div>
  );
}

const NavButton = ({ active, onClick, icon, label }) => (
  <button
    onClick={onClick}
    className={`flex flex-col items-center gap-1 group transition-all relative ${active ? 'text-accent' : 'text-secondary hover:text-primary'}`}
  >
    <div className={`p-3 rounded-lg transition-colors ${active ? 'bg-accent/10' : 'group-hover:bg-slate-800'}`}>
      {icon}
    </div>
    <span className="text-[8px] font-black tracking-widest">{label}</span>
    {active && (
      <div className="absolute -left-3 top-1/2 -translate-y-1/2 w-1 h-8 bg-accent rounded-r shadow-[0_0_10px_#00F5FF]"></div>
    )}
  </button>
);

export default App;
