import React, { lazy, Suspense } from 'react';
import { MotionConfig } from 'framer-motion';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
const LandingPage = lazy(() => import('./pages/LandingPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const SubscriptionCheckoutPage = lazy(() => import('./pages/SubscriptionCheckoutPage'));


const ProtectedRoute = ({ children, staffOnly = false }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#080C14' }}>
      <div style={{ width: 32, height: 32, border: '2px solid #0066FF', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
  if (user && staffOnly && !['admin', 'manager', 'agent', 'viewer'].includes(user.role)) return <div className="p-8 text-white"><h1 className="text-xl mb-3">Staff access required</h1><p>Your account cannot access dealership customer records. Ask the owner for staff access.</p><a href="/" className="text-ev-cyan">Back to website</a></div>;
  const returnTo = `${location.pathname}${location.search}`;
  return user
    ? children
    : <Navigate to={`/login?next=${encodeURIComponent(returnTo)}`} replace />;
};

const SupportDock = lazy(() => import('./components/Support/SupportDock'));

const AppRoutes = () => {
  const location = useLocation();
  return (
  <>
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/dashboard/*" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
      <Route path="/subscribe/:planCode" element={<ProtectedRoute><SubscriptionCheckoutPage /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
    {location.pathname === '/' && <Suspense fallback={null}><SupportDock /></Suspense>}
    <Toaster
      position="top-right"
      toastOptions={{
        style: { background: '#0D1422', color: '#E8EDF5', border: '1px solid #1A2540' },
        success: { iconTheme: { primary: '#00FF88', secondary: '#0D1422' } },
        error:   { iconTheme: { primary: '#FF4444', secondary: '#0D1422' } },
      }}
    />
  </>
  );
};

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <MotionConfig reducedMotion="user"><Suspense fallback={<div role="status" className="p-8 text-white">Loading…</div>}><AppRoutes /></Suspense></MotionConfig>
      </AuthProvider>
    </BrowserRouter>
  );
}
