import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import DashboardPage from './DashboardPage';

let mockUser;
const mockLogout = vi.fn();
const mockNavigate = vi.fn();
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser, logout: mockLogout }) }));
vi.mock('react-router-dom', () => ({
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>,
  useNavigate: () => mockNavigate,
  useLocation: () => ({ pathname: '/dashboard/leads' }),
  Routes: ({ children }) => <>{children}</>,
  Route: ({ element }) => element,
}));
vi.mock('../components/Dashboard/Sidebar', () => ({ default: () => <div>Staff navigation</div> }));
vi.mock('../components/Dashboard/Overview', () => ({ default: () => <div>Staff overview</div> }));
vi.mock('../components/Dashboard/Leads', () => ({ default: () => <div>Staff leads</div> }));
vi.mock('../components/Dashboard/Bookings', () => ({ default: () => <div>Staff bookings</div> }));
vi.mock('../components/Dashboard/Conversations', () => ({ default: () => <div>Staff conversations</div> }));
vi.mock('../components/Dashboard/Integrations', () => ({ default: () => <div>Staff sync status</div> }));
vi.mock('../components/Dashboard/Analytics', () => ({ default: () => <div>Staff analytics</div> }));

test('customer dashboard works on nested URLs without mounting staff views or fetching CRM data', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  mockUser = { role: 'user', name: 'Test Customer', email: 'customer@example.com' };
  const originalFetch = global.fetch;
  global.fetch = vi.fn();
  const container = document.createElement('div');
  const root = createRoot(container);
  try {
    await act(async () => root.render(<DashboardPage />));
    expect(container.textContent).toContain('Your dashboard');
    expect(container.textContent).toContain('customer@example.com');
    expect(container.textContent).not.toContain('Staff');
    expect(container.querySelector('a[href="/#ev-explorer"]')).not.toBeNull();
    expect(container.querySelector('a[href="/#calculator"]')).not.toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
    await act(async () => container.querySelector('button').click());
    expect(mockLogout).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/login', { replace: true });
    for (const role of ['admin', 'manager', 'agent', 'viewer']) {
      mockUser = { ...mockUser, role };
      await act(async () => root.render(<DashboardPage />));
      expect(container.textContent).toContain('Staff overview');
      expect(container.textContent).toContain('Staff leads');
      expect(container.textContent).not.toContain('Your dashboard');
    }
  } finally {
    await act(async () => root.unmount());
    global.fetch = originalFetch;
  }
});
