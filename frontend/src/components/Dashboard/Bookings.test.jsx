import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import Bookings from './Bookings';
import API from '../../utils/api';
vi.mock('../../utils/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn()
  }
}));
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      role: 'manager'
    }
  })
}));
let root, node;
const rows = [{
  _id: 'one',
  bookingCode: 'TEV-VOICE',
  name: 'Voice Customer',
  phone: '9876543210',
  source: 'elevenlabs',
  date: '2099-12-25T00:00:00Z',
  timeSlot: '11:00 AM',
  vehicle: 'Nexon EV',
  status: 'pending'
}, {
  _id: 'two',
  bookingCode: 'TEV-WEB',
  name: 'Form Customer',
  phone: '9876543211',
  source: 'website',
  date: '2099-12-25T00:00:00Z',
  timeSlot: '12:00 PM',
  vehicle: 'Tiago EV',
  status: 'pending'
}];
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  node = document.createElement('div');
  document.body.append(node);
  root = createRoot(node);
  API.get.mockImplementation(async url => ({
    data: {
      bookings: url.includes('source=elevenlabs') ? [rows[0]] : url.includes('source=website') ? [rows[1]] : rows,
      total: 2
    }
  }));
});
afterEach(async () => {
  await act(async () => root.unmount());
  node.remove();
  vi.restoreAllMocks();
});
test('manager sees separate voice channel and booking reference, and can switch to website requests', async () => {
  await act(async () => root.render(<Bookings />));
  expect(node.textContent).toContain('TEV-VOICE');
  expect(node.textContent).toContain('TEV-WEB');
  const group = node.querySelector('[aria-label="Booking source"]');
  await act(async () => [...group.querySelectorAll('button')].find(b => b.textContent === 'ElevenLabs voice').click());
  expect(API.get.mock.lastCall[0]).toContain('source=elevenlabs');
  expect(node.textContent).toContain('TEV-VOICE');
  expect(node.textContent).not.toContain('TEV-WEB');
  expect(group.querySelector('[aria-pressed=true]').textContent).toBe('ElevenLabs voice');
  await act(async () => [...group.querySelectorAll('button')].find(b => b.textContent === 'Website form').click());
  expect(node.textContent).not.toContain('TEV-VOICE');
  expect(node.textContent).toContain('TEV-WEB');
});
test('saved-booking event refreshes an open staff dashboard', async () => {
  await act(async () => root.render(<Bookings />));
  const count = API.get.mock.calls.length;
  await act(async () => window.dispatchEvent(new Event('ev:booking-saved')));
  expect(API.get.mock.calls.length).toBe(count + 1);
});
