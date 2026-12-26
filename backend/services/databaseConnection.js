'use strict';

// Never log connection strings or driver messages: these can contain credentials.
function databaseFailure(error) {
  const text = `${error?.name || ''} ${error?.code || ''} ${error?.message || ''}`;
  if (error?.code === 18 || /authentication failed|bad auth/i.test(text)) return 'AUTH';
  if (/MongoParseError|MongoInvalidArgumentError|invalid scheme/i.test(text)) return 'CONFIG';
  if (/certificate|SSL|TLS/i.test(text)) return 'TLS';
  if (/ENOTFOUND|EAI_AGAIN|querySrv|ECONNREFUSED.*_mongodb/i.test(text)) return 'DNS';
  return 'NETWORK';
}
const guidance = {
  AUTH: 'Check the database user and URL-encoded password in backend/.env.',
  CONFIG: 'Check MONGODB_URI in backend/.env, then restart.',
  TLS: 'Check the system clock and trusted certificates. TLS verification remains enabled.',
  DNS: 'Check this network DNS and Atlas cluster address; retrying automatically.',
  NETWORK: 'Check internet, Atlas IP access list and outbound MongoDB connectivity; retrying automatically.',
  INDEX: 'Index initialization failed. Check schema/index conflicts and database permissions, then restart. No indexes were dropped.',
};

function createDatabaseConnection({ mongoose, uri, getModels, setReady, logger = console,
  schedule = setTimeout, cancel = clearTimeout, options = {} }) {
  let stopped = false, timer, pending, driverMode = false, generation = 0, attempts = 0;
  let state = 'disconnected', failure = null, indexFailure = false;
  const mark = value => { state = value; setReady(value === 'ready'); };
  const report = code => {
    if (failure !== code) logger.warn(`[database:${code}] ${guidance[code]}`);
    failure = code;
  };
  async function ready() {
    const current = generation;
    try {
      await Promise.all(getModels().map(model => model.init()));
      if (stopped || current !== generation || mongoose.connection.readyState !== 1) return false;
      const restored = state !== 'ready';
      failure = null; attempts = 0; mark('ready');
      if (restored) logger.info('MongoDB connected and indexes ready');
      return true;
    } catch (error) {
      if (stopped || current !== generation) return false;
      // init() caches its result; do not spin on a rejected index initialization.
      indexFailure = true; mark('needs-attention'); report('INDEX'); return false;
    }
  }
  function retry() {
    if (stopped || timer || driverMode) return;
    const delay = Math.min(30000, 1000 * 2 ** Math.min(attempts++, 5));
    timer = schedule(() => { timer = null; void connect(); }, delay);
    timer?.unref?.();
  }
  function connect() {
    if (stopped || indexFailure) return Promise.resolve(false);
    if (pending) return pending;
    if (driverMode) return Promise.resolve(state === 'ready');
    if (timer) { cancel(timer); timer = null; }
    mark('connecting');
    pending = (async () => {
      try {
        await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, connectTimeoutMS: 10000,
          heartbeatFrequencyMS: 5000, maxPoolSize: 10, minPoolSize: 0, ...options });
        if (stopped) return false;
        driverMode = true;
        return await ready();
      } catch (error) {
        if (stopped) return false;
        const code = databaseFailure(error);
        mark(['AUTH', 'CONFIG', 'TLS'].includes(code) ? 'needs-attention' : 'retrying'); report(code);
        if (state === 'retrying') retry();
        return false;
      } finally { pending = null; }
    })();
    return pending;
  }
  const disconnected = () => {
    generation++;
    if (stopped) return;
    mark(indexFailure ? 'needs-attention' : 'reconnecting');
    // Once connected, the driver owns reconnection of the existing pool.
    if (driverMode && !indexFailure) report('NETWORK');
  };
  const connected = () => { if (driverMode && !stopped && !indexFailure) void ready(); };
  const error = err => { if (!stopped && driverMode && !indexFailure) report(databaseFailure(err)); };
  const closed = () => { if (driverMode) stop(); };
  function stop() {
    stopped = true; generation++;
    if (timer) cancel(timer);
    timer = null; mark('stopped');
    for (const [name, listener] of listeners) mongoose.connection.off(name, listener);
  }
  const listeners = [['disconnected', disconnected], ['connected', connected], ['error', error], ['close', closed]];
  for (const [name, listener] of listeners) mongoose.connection.on(name, listener);
  return { connect, stop, snapshot: () => ({ state, failure }) };
}
module.exports = { createDatabaseConnection, databaseFailure };
