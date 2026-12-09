import { createVoiceBookingClient } from './voiceBooking';
const body = {
  name: 'QA customer',
  email: 'qa@example.com',
  phone: '9876543210',
  vehicle: 'Nexon EV',
  date: '2099-12-25',
  timeSlot: '11:00 AM',
  city: 'Indore',
  pincode: '452001',
  customerConfirmed: true,
  consent: {
    privacyAccepted: true,
    emailUpdates: false
  }
};
const response = (data, status = 200) => ({
  status,
  json: async () => data
});
test('no booking request without consent and read-back approval', async () => {
  const request = vi.fn(),
    submit = createVoiceBookingClient({
      request
    });
  for (const patch of [{
    customerConfirmed: false
  }, {
    consent: {
      privacyAccepted: false
    }
  }]) expect(JSON.parse(await submit({
    ...body,
    ...patch
  })).success).toBe(false);
  expect(request).not.toHaveBeenCalled();
});
test('client sends scoped capability to same-origin backend and returns only a genuine saved receipt', async () => {
  const onSaved = vi.fn(),
    request = vi.fn().mockResolvedValueOnce(response({
      success: true,
      token: 'scoped-capability'
    })).mockResolvedValue(response({
      success: true,
      booking: {
        bookingCode: 'TEV-QA',
        status: 'pending',
        sheetSyncStatus: 'queued'
      }
    }));
  const submit = createVoiceBookingClient({
    request,
    onSaved,
    conversationId: () => 'conv_qa_123'
  });
  const result = JSON.parse(await submit(body));
  expect(result.booking.status).toBe('pending');
  expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({
    bookingCode: 'TEV-QA'
  }));
  const [url, opts] = request.mock.calls[1];
  expect(url).toBe('/api/voice/website-bookings');
  expect(opts.headers['X-EV-Voice-Session']).toBe('scoped-capability');
  expect(opts.headers.Authorization).toBeUndefined();
  expect(JSON.parse(opts.body)).toMatchObject({
    conversationId: 'conv_qa_123',
    type: 'test-ride'
  });
  await submit(body);
  expect(request.mock.calls.filter(([url]) => url.endsWith('/voice/session'))).toHaveLength(1);
});
test('ambiguous network results retry with the same capability and never fabricate success', async () => {
  const request = vi.fn().mockResolvedValueOnce(response({
    success: true,
    token: 'same-session'
  })).mockRejectedValueOnce(Error('network')).mockResolvedValue(response({
    success: true,
    duplicate: true,
    booking: {
      bookingCode: 'TEV-EXISTING',
      status: 'pending'
    }
  }));
  const submit = createVoiceBookingClient({
    request
  });
  expect(JSON.parse(await submit(body)).booking.bookingCode).toBe('TEV-EXISTING');
  expect(request.mock.calls[1][1].headers).toEqual(request.mock.calls[2][1].headers);
});
test('validation errors are actionable and concurrent changed requests cannot reuse another receipt', async () => {
  let release;
  const request = vi.fn().mockResolvedValueOnce(response({
    success: true,
    token: 'scoped'
  })).mockImplementationOnce(() => new Promise(r => {
    release = r;
  }));
  const submit = createVoiceBookingClient({
    request
  });
  const first = submit(body);
  await vi.waitFor(() => expect(release).toBeTypeOf("function"));
  const changed = JSON.parse(await submit({
    ...body,
    vehicle: 'Other EV'
  }));
  expect(changed.success).toBe(false);
  expect(changed.message).toContain('still processing');
  release(response({
    success: false,
    message: 'Select a valid time slot',
    errors: ['Select a valid time slot']
  }, 400));
  const result = JSON.parse(await first);
  expect(result.message).toContain('valid time slot');
  expect(result.success).toBe(false);
});
