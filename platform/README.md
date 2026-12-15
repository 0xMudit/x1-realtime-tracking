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

## How does the hosted demo run?

The public repository deploys the `platform` directory to Render as one Node 24 web service. Use `npm ci --omit=dev`, `npm run host` and the health path `/healthz`. The guest website runs separately on Vercel. Render's public Git URL deployment requires manual redeployment after platform changes.

1. Create the Aiven Kafka topic `x1.location.v1` with two partitions. Set `KAFKA_MANAGED=true`, `KAFKA_TLS=true`, the SASL endpoint in `KAFKA_BROKERS`, and `KAFKA_USERNAME`, `KAFKA_PASSWORD` and `KAFKA_CA`. The CA accepts PEM with escaped newlines.
2. Set `DATABASE_URL` to the Neon TLS connection and `REDIS_URL` to an Upstash rediss URL. The worker initializes its own tables.
3. Set the same random server-only `X1_GATEWAY_TOKEN` on Render and Vercel. Use at least 32 random bytes. Set `X1_GATEWAY_URL` to the HTTPS service origin on Vercel. Configure the web cache with `KV_REST_API_URL` and `KV_REST_API_TOKEN`. Keep private Blob storage connected for reservations.
4. Deploy both services and open the ride demo. The worker runs cleanup every 15 minutes while awake. It prunes event history older than six hours and latest snapshots older than one day. Kafka retention is separate.

The [free Render service](https://render.com/docs/free) can sleep. Availability and usage limits apply to [Aiven Kafka](https://aiven.io/docs/products/kafka/free-tier/kafka-free-tier), Neon and Upstash. A sleeping gateway may miss the first export. Keep the map open for the next checkpoint. The public health endpoint only confirms the server started. Check actual event delivery before claiming recovery.

## How do I verify a hosted installation?

Run from the repo root after installing the root and platform packages. Supply only `DATABASE_URL`, `X1_GATEWAY_URL` and `X1_GATEWAY_TOKEN` through a private environment. Use your own trusted gateway and web origin.

```sh
node platform/hosted-uat.mjs https://x1-kashmir.vercel.app
```

This writes two distinct synthetic test events under a random trip ID, replays one of them and checks a real web checkpoint against PostgreSQL. Rows expire through normal cleanup. It also verifies bearer authentication, validation, cache reads, SSE and shared metrics. Run outage and throughput tests only on the local Compose stack.

[Architecture and failure behavior](../docs/architecture/STREAMING.md)
