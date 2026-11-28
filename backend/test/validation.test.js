const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanText, validateBooking, validateLead } = require('../utils/validation');

test('lead validation requires at least one usable contact method', () => {
  const result = validateLead({ name: 'Ravi Kumar', interest: 'purchase' });
  assert.ok(result.errors.includes('Email or phone is required'));
});

test('lead validation normalizes contact data and consent', () => {
  const result = validateLead({
    name: ' Ravi Kumar ',
    email: 'RAVI@EXAMPLE.COM',
    phone: '+91 98765 43210',
    source: 'whatsapp',
    consent: { whatsapp: true }
  });
  assert.deepEqual(result.errors, []);
  assert.equal(result.value.email, 'ravi@example.com');
  assert.equal(result.value.phone, '9876543210');
  assert.equal(result.value.consent.whatsapp, true);
});

test('booking validation rejects past dates', () => {
  const result = validateBooking({
    name: 'Ravi Kumar', email: 'ravi@example.com', phone: '9876543210',
    date: '2020-01-01', timeSlot: '10:00 AM', type: 'test-ride',
    city: 'Indore', pincode: '452001', consent: { privacyAccepted: true }
  });
  assert.ok(result.errors.includes('Date cannot be in the past'));
});

test('booking validation accepts a future test-drive request', () => {
  const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const result = validateBooking({
    name: 'Ravi Kumar', email: 'ravi@example.com', phone: '+91 98765 43210',
    vehicle: 'Nexon EV', date: future, timeSlot: '11:00 AM', type: 'test-ride', city: 'Indore', pincode: '452001',
    consent: { privacyAccepted: true }
  });
  assert.deepEqual(result.errors, []);
  assert.equal(result.value.phone, '9876543210');
});

test('home test drive requires address and privacy consent', () => {
  const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const result = validateBooking({
    name: 'Ravi Kumar', email: 'ravi@example.com', phone: '9876543210',
    vehicle: 'Nexon EV', date: future, timeSlot: '11:00 AM', type: 'test-ride', testDriveMode: 'home',
    city: 'Indore', pincode: '452001', address: 'Short'
  });
  assert.ok(result.errors.includes('Complete home address is required for a home test drive'));
  assert.ok(result.errors.includes('Privacy consent is required'));
});

test('cleanText removes angle brackets and caps length', () => {
  const cleaned = cleanText('<script>alert</script>', 12);
  assert.equal(cleaned.length, 12);
  assert.equal(/[<>]/.test(cleaned), false);
});

test('rescheduling rejects missing date and time', () => {
  const result = validateBooking({}, { partial: true, requireSchedule: true });
  assert.ok(result.errors.includes('Valid date is required'));
  assert.ok(result.errors.includes('Select a valid time slot'));
});

test('booking rejects rollover dates, unknown slots and long PIN codes', () => {
  const result = validateBooking({
    name: 'Ravi Kumar', email: 'ravi@example.com', phone: '9876543210', vehicle: 'Nexon EV',
    date: '2030-02-30', timeSlot: 'midnight', city: 'Indore', pincode: '4520019', consent: { privacyAccepted: true }
  });
  assert.ok(result.errors.includes('Valid date is required'));
  assert.ok(result.errors.includes('Select a valid time slot'));
  assert.ok(result.errors.includes('Valid 6-digit PIN code is required'));
});

test('today uses India business timezone and rejects elapsed slots', () => {
  const body = { name: 'Ravi Kumar', email: 'ravi@example.com', phone: '9876543210', vehicle: 'Nexon EV', date: '2030-01-02', timeSlot: '10:00 AM', city: 'Indore', pincode: '452001', consent: { privacyAccepted: true } };
  assert.deepEqual(validateBooking(body, { now: new Date('2030-01-01T23:00:00Z') }).errors, []);
  assert.ok(validateBooking(body, { now: new Date('2030-01-02T05:00:00Z') }).errors.includes('Selected time slot has already passed'));
});

test('consent evidence uses server time and strict booleans', () => {
  const result = validateLead({ name: 'Ravi Kumar', email: 'ravi@example.com', consent: { whatsapp: 'true', capturedAt: 'not-a-date' } });
  assert.equal(result.value.consent.whatsapp, false);
  assert.equal(result.value.consent.capturedAt, undefined);
});
