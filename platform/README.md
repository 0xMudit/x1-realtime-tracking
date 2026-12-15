# Run the X1 event pipeline

This local exercise uses synthetic data. Use Node 24 and Docker Compose. Run from the platform directory.

```sh
npm ci
docker compose up -d
docker compose ps
npm test
```

Allow the broker to start before testing. The test starts an isolated consumer and two loopback HTTP gateways. Stop any existing X1 worker before running it. Run the following on the dedicated test stack to exercise a real Redis stop and restart.

```sh
node test.mjs --outage
```

## How do I connect the web app?

Run `npm run worker` and `npm start` in separate terminals from this directory. In the repository root add the following to your local untracked environment and start the web app with `npm run dev`.

```dotenv
X1_GATEWAY_URL=http://127.0.0.1:4321
```

Open a pickup zone, wait for a synchronized checkpoint and visit /engineering. The map emits synthetic location batches when the room advances. Journey changes send a separate lifecycle event with a trip ID and vehicle ID, without the guest's coordinates, address, payment details, PIN or credentials.

The gateway accepts JSON arrays at POST /events, up to 1,000 events and 256 KiB. GET /latest/{trip} reads a snapshot. GET /stream/{trip} subscribes via SSE. GET /metrics reads shared counters. Keys are synthetic trip IDs or layout-and-vehicle IDs.

## How do I configure another environment?

The worker and gateway read DATABASE_URL, REDIS_URL and KAFKA_BROKERS. Defaults match the Compose ports on loopback. X1_GATEWAY_TOKEN enables bearer authentication when set on both the gateway and Next.js. The web reservation cache separately accepts UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN. Keep all credentials server-side.

Compose credentials, plaintext Kafka and unencrypted database defaults are for local development. Never expose these ports publicly. Hosting requires a private network or authenticated TLS proxy, persistent worker and gateway processes and compatible managed storage. Vercel hosts the web tier only. The optional bridge sends telemetry after the response and can drop events during an ingress failure.

Use `docker compose stop` to stop the dedicated services while retaining data. The benchmark creates new trip IDs on each run. Plan a retention policy before continuous use.

[Architecture and failure behavior](../docs/architecture/STREAMING.md)
