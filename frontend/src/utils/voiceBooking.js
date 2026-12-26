import { API_URL } from './config';
// This is anonymous pending-request intake, never a payment or slot-confirmation authority.
export function createVoiceBookingClient({
  request = fetch,
  onSaved = () => {},
  conversationId = () => ''
} = {}) {
  let session = null,
    sessionRequest = null,
    inFlight = null;
  async function post(path, body, token) {
    const result = await request(`${API_URL}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? {
          'X-EV-Voice-Session': token
        } : {})
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(path === '/voice/session' ? 4000 : 10000)
    });
    const data = await result.json();
    return {
      status: result.status,
      data
    };
  }
  async function submit(parameters) {
    if (parameters?.customerConfirmed !== true || parameters?.consent?.privacyAccepted !== true) return {
      success: false,
      message: 'Please read back the details and ask permission to submit and store them before booking.'
    };
    if (!session) {
      if (!sessionRequest) sessionRequest = post('/voice/session', {}).then(({
        data
      }) => {
        if (!data.success || typeof data.token !== 'string') throw Error('session');
        session = data.token;
        return session;
      }).finally(() => {
        sessionRequest = null;
      });
      await sessionRequest;
    }
    const payload = {
      ...parameters,
      conversationId: conversationId() || undefined,
      type: 'test-ride'
    };
    let result;
    try {
      result = await post('/voice/website-bookings', payload, session);
    } catch {
      result = await post('/voice/website-bookings', payload, session);
    }
    const {
      status,
      data
    } = result;
    if (data.success === true && typeof data.booking?.bookingCode === 'string') {
      try {
        onSaved(data.booking);
      } catch {/* A UI callback failure cannot erase a saved server receipt. */}
      return {
        success: true,
        duplicate: data.duplicate === true,
        booking: data.booking,
        message: 'The request is saved. Read the reference to the customer. The dealership still needs to confirm the slot.'
      };
    }
    return {
      success: false,
      message: status === 400 || status === 409 ? data.message : status === 401 ? 'Booking session expired. Check the existing request before starting another call.' : 'The booking service is temporarily unavailable. Do not claim the request was saved.',
      errors: status === 400 ? data.errors : undefined
    };
  }
  return async parameters => {
    // Coalesce retries of the same payload; never silently reuse an in-flight result for changed details.
    const key = JSON.stringify(parameters);
    if (inFlight) return inFlight.key === key ? inFlight.task : JSON.stringify({
      success: false,
      message: 'A previous submission is still processing. Wait for its result before changing details.'
    });
    const task = submit(parameters).catch(() => ({
      success: false,
      message: 'The submission result could not be verified. Retry the identical details in this call; do not claim a confirmation.'
    })).then(value => JSON.stringify(value));
    inFlight = {
      key,
      task
    };
    try {
      return await task;
    } finally {
      if (inFlight?.task === task) inFlight = null;
    }
  };
}
