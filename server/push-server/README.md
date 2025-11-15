Push Server (Web Push example)

1. Install dependencies

```bash
cd server/push-server
npm install
```

2. Generate VAPID keys (one-time)

```bash
node generateVapidKeys.js
# Copy the PUBLIC and PRIVATE keys printed
```

3. Run server with environment variables

Linux/Mac:

```bash
VAPID_PUBLIC_KEY="<your-public>" VAPID_PRIVATE_KEY="<your-private>" npm start
```

Windows (PowerShell):

```powershell
$env:VAPID_PUBLIC_KEY="<your-public>"; $env:VAPID_PRIVATE_KEY="<your-private>"; npm start
```

4. Client integration

- Client fetches `/vapidPublicKey` and subscribes via Service Worker pushManager, then POST /subscribe with the subscription.
- Use `/triggerStory` to simulate story creation and notify all subscribers.

Notes:

- This example stores subscriptions in memory (Map). Use a proper data store for production.
- Ensure your server is served via HTTPS when deployed (localhost is allowed for testing with recent browsers).
