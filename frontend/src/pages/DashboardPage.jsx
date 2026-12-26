import React, { useState } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import Sidebar from '../components/Dashboard/Sidebar';
import Overview from '../components/Dashboard/Overview';
import Leads from '../components/Dashboard/Leads';
import Bookings from '../components/Dashboard/Bookings';
import Conversations from '../components/Dashboard/Conversations';
import Analytics from '../components/Dashboard/Analytics';
import Integrations from '../components/Dashboard/Integrations';
import { useAuth } from '../context/AuthContext';
import { isStaff } from '../utils/accountAccess';
import CustomerDashboard from './CustomerDashboard';

const PAGE_TITLES = {
  '/dashboard': 'Overview',
  '/dashboard/leads': 'Leads',
  '/dashboard/bookings': 'Bookings',
  '/dashboard/conversations': 'Conversations',
  '/dashboard/analytics': 'Analytics',
  '/dashboard/integrations': 'Google Sheets sync',
};

export default function DashboardPage() {
  const { user } = useAuth();
  return isStaff(user) ? <StaffDashboard /> : <CustomerDashboard />;
}

function StaffDashboard() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user } = useAuth();
  const location = useLocation();
  const title = PAGE_TITLES[location.pathname] || 'Dashboard';

  return (
    <div className="min-h-screen bg-ev-darker flex">
      {/* Desktop sidebar */}
      <div className="hidden lg:flex flex-shrink-0">
        <Sidebar />
      </div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <div className="relative z-10 flex-shrink-0 animate-slide-up">
            <button aria-label="Close dashboard menu" onClick={() => setSidebarOpen(false)} className="absolute top-2 right-2 min-w-[44px] min-h-[44px] p-2 text-white z-20"><X size={18} /></button><Sidebar mobile onClose={() => setSidebarOpen(false)} />
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="bg-ev-card border-b border-ev-border px-4 sm:px-6 py-3.5 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <button aria-label="Open dashboard menu" onClick={() => setSidebarOpen(true)} className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center text-gray-400 hover:text-white transition-colors">
              <Menu size={20} />
            </button>
            <div>
              <h2 className="font-display font-semibold text-white text-sm sm:text-base">{title}</h2>
              <div className="text-xs text-gray-500 hidden sm:block">
                {new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* User avatar */}
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-gradient-to-br from-ev-blue to-ev-cyan rounded-full flex items-center justify-center text-white font-bold text-xs">
                {user?.name?.charAt(0).toUpperCase()}
              </div>
              <span className="hidden sm:block text-sm text-white font-medium">{user?.name?.split(' ')[0]}</span>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Routes>
            <Route index element={<Overview />} />
            <Route path="leads" element={<Leads />} />
            <Route path="bookings" element={<Bookings />} />
            <Route path="conversations" element={<Conversations />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="integrations" element={<Integrations />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

