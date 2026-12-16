# Database and network recovery

Run `npm start` from the project root. Keep that terminal open.
Run `npm run check:db` in a second terminal for a read-only connection/ping check.
It does not display your URI/password or change records/indexes.

The server retries an unsuccessful initial network connection, with delays of
1, 2, 4, 8, 16 and then at most 30 seconds between attempts. Each connection
attempt also has a 10-second selection timeout. After an established connection
is interrupted, the MongoDB driver reconnects the existing connection pool.
Readiness is withheld until indexes are ready. During a detected outage,
database-dependent APIs return 503 with Retry-After; a failed request is not a
confirmed booking. Retry the request using its existing booking request ID.
Previously saved Google Sheets queue items can resume when connectivity returns.
Invalid URI, authentication, TLS and index failures need operator attention.
No indexes or records are dropped, and database access rules are unchanged.

## Wi-Fi and mobile hotspots

Atlas permits database connections only from allowed source public IP addresses.
Switching the laptop from home Wi-Fi to a hotspot can change that address.
For local development: Atlas project → Security / Network Access → IP Access
List → add your current public IP (temporary entry if appropriate), then retry
`npm run check:db`. Verify the correct project/cluster and allow only the needed
address. Never post backend/.env, API keys or database passwords in chat/GitHub.

For showroom production, host the backend on a service with stable, explicitly
allowed outbound IPs or a supported private network. Customers then access the
HTTPS website from Wi-Fi or mobile data without connecting directly to Atlas.
A tunnel exposes the laptop website; it does not change the laptop's database
IP or fix ISP DNS/firewall restrictions. No code can guarantee connectivity
without internet or through a network that blocks database traffic.

Official references:
- https://mongoosejs.com/docs/connections.html
- https://mongoosejs.com/docs/migrating_to_9.html
- https://www.mongodb.com/docs/atlas/security/ip-access-list/

## Voice waveform

The landing card shows an illustrative voice preview, not microphone volume.
Its bars autoplay while visible, without Pause signal or Animate signal controls.
At the showroom owner's request this preview also animates with the OS reduced-motion
setting enabled. Animation pauses offscreen or in a hidden tab to avoid unnecessary
work. The preview does not open the microphone or start a call.
