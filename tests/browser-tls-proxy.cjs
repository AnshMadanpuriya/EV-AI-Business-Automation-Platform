// Disposable HTTPS-to-HTTP proxy for the browser deployment regression only.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');
const { spawnSync } = require('node:child_process');
module.exports = async function createTestTunnel(originPort, port) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ev-browser-tls-'));
  try {
    const key = path.join(dir, 'key.pem'), cert = path.join(dir, 'cert.pem');
    const generated = spawnSync('openssl', ['req', '-x509', '-nodes', '-newkey', 'rsa:2048', '-keyout', key, '-out', cert, '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost', '-days', '1'], { encoding: 'utf8', timeout: 15000 });
    if (generated.status !== 0) throw new Error('Browser TLS regression requires OpenSSL to generate its disposable certificate.');
    const server = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
      const upstream = http.request({ hostname: '127.0.0.1', port: originPort, path: req.url, method: req.method, headers: req.headers }, response => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      });
      upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end('Test origin unavailable'); });
      req.pipe(upstream);
    });
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
    return { close: () => new Promise(resolve => server.close(() => { fs.rmSync(dir, { recursive: true, force: true }); resolve(); })) };
  } catch (error) { fs.rmSync(dir, { recursive: true, force: true }); throw error; }
};
