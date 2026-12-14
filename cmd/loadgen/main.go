// Command loadgen generates reproducible synthetic GPS traffic against X1.
package main

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"math"
	"math/rand"
	"net/http"
	"os"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

type config struct {
	baseURL        string
	trips          int
	interval       time.Duration
	jitter         time.Duration
	duration       time.Duration
	subscribers    int
	reconnectBurst int
	centerLat      float64
	centerLon      float64
	spreadKM       float64
	seed           int64
	runID          string
	output         string
}

type result struct {
	StartedAt               time.Time    `json:"started_at"`
	DurationSeconds         float64      `json:"duration_seconds"`
	Seed                    int64        `json:"seed"`
	RunID                   string       `json:"run_id"`
	ActiveTrips             int          `json:"active_trips"`
	UpdatesPerTripPerSecond float64      `json:"target_updates_per_trip_per_second"`
	JitterMilliseconds      int64        `json:"jitter_milliseconds"`
	SubscribersPerTrip      int          `json:"subscribers_per_trip"`
	ReconnectBurstPerTrip   int          `json:"reconnect_burst_subscribers_per_trip"`
	CenterLatitude          float64      `json:"center_latitude"`
	CenterLongitude         float64      `json:"center_longitude"`
	SpreadKilometers        float64      `json:"synthetic_geographic_spread_km"`
	SubscriberConnections   uint64       `json:"subscriber_connections"`
	Attempted               uint64       `json:"attempted_updates"`
	AveragePayloadBytes     float64      `json:"average_payload_bytes"`
	Accepted                uint64       `json:"accepted_updates"`
	AcceptedPerSecond       float64      `json:"accepted_updates_per_second"`
	Rejected                uint64       `json:"rejected_updates"`
	RequestErrors           uint64       `json:"request_errors"`
	DeliveredEvents         uint64       `json:"delivered_events"`
	ObservedSequenceGaps    uint64       `json:"observed_sequence_gaps_across_subscribers"`
	DeliveryMisses          uint64       `json:"delivery_misses_at_shutdown"`
	CoalescedUpdates        uint64       `json:"server_coalesced_updates"`
	PeakHeapAllocBytes      uint64       `json:"server_peak_sampled_heap_alloc_bytes"`
	PeakGoroutines          uint64       `json:"server_peak_sampled_goroutines"`
	IngestLatency           distribution `json:"ingest_latency_ms"`
	DeliveryLatency         distribution `json:"request_to_sse_latency_ms"`
	SubscriberAge           distribution `json:"subscriber_age_since_server_receive_ms"`
	Notes                   []string     `json:"notes"`
}

type distribution struct {
	Count uint64  `json:"count"`
	P50   float64 `json:"p50"`
	P95   float64 `json:"p95"`
	P99   float64 `json:"p99"`
	Max   float64 `json:"max"`
}

type gpsFix struct {
	EventID    string    `json:"event_id"`
	Sequence   uint64    `json:"sequence"`
	RecordedAt time.Time `json:"recorded_at"`
	Latitude   float64   `json:"latitude"`
	Longitude  float64   `json:"longitude"`
	AccuracyM  float64   `json:"accuracy_m"`
	SpeedMPS   float64   `json:"speed_mps"`
	HeadingDeg float64   `json:"heading_deg"`
}

type sampleSet struct {
	mu     sync.Mutex
	values []float64
}

func (s *sampleSet) add(d time.Duration) {
	s.mu.Lock()
	s.values = append(s.values, float64(d)/float64(time.Millisecond))
	s.mu.Unlock()
}

func (s *sampleSet) summarize() distribution {
	s.mu.Lock()
	values := append([]float64(nil), s.values...)
	s.mu.Unlock()
	if len(values) == 0 {
		return distribution{}
	}
	sort.Float64s(values)
	percentile := func(p float64) float64 {
		idx := int(float64(len(values)-1) * p)
		return values[idx]
	}
	return distribution{Count: uint64(len(values)), P50: percentile(.50), P95: percentile(.95), P99: percentile(.99), Max: values[len(values)-1]}
}

type observations struct {
	mu           sync.Mutex
	sent         map[string]time.Time
	latency      sampleSet
	delivery     sampleSet
	staleness    sampleSet
	delivered    atomic.Uint64
	sequenceGaps atomic.Uint64
}

type serverStats struct {
	CoalescedUpdates uint64 `json:"coalesced_updates_total"`
	HeapAllocBytes   uint64 `json:"heap_alloc_bytes"`
	Goroutines       int    `json:"goroutines"`
}

func main() {
	cfg := config{}
	flag.StringVar(&cfg.baseURL, "url", "http://localhost:8080", "X1 base URL")
	flag.IntVar(&cfg.trips, "trips", 10, "number of concurrent active trips")
	flag.DurationVar(&cfg.interval, "interval", time.Second, "target update interval per trip")
	flag.DurationVar(&cfg.jitter, "jitter", 200*time.Millisecond, "uniform random scheduling jitter on either side of interval")
	flag.DurationVar(&cfg.duration, "duration", 30*time.Second, "measurement duration")
	flag.IntVar(&cfg.subscribers, "subscribers", 1, "steady SSE subscribers per active trip")
	flag.IntVar(&cfg.reconnectBurst, "reconnect-burst", 0, "extra SSE subscribers per trip that connect together halfway through and reconnect once")
	flag.Float64Var(&cfg.centerLat, "center-lat", 37.7749, "synthetic route center latitude")
	flag.Float64Var(&cfg.centerLon, "center-lon", -122.4194, "synthetic route center longitude")
	flag.Float64Var(&cfg.spreadKM, "spread-km", 1, "maximum spread of trip starts around route center")
	flag.Int64Var(&cfg.seed, "seed", 1, "random seed for reproducible route and jitter")
	flag.StringVar(&cfg.runID, "run-id", "", "optional stable workload namespace; default is a unique timestamp")
	flag.StringVar(&cfg.output, "output", "", "optional path for JSON results")
	flag.Parse()
	if err := validateConfig(cfg); err != nil {
		fmt.Fprintln(os.Stderr, "loadgen:", err)
		os.Exit(2)
	}
	if err := run(cfg); err != nil {
		fmt.Fprintln(os.Stderr, "loadgen:", err)
		os.Exit(1)
	}
}

func validateConfig(c config) error {
	if c.trips < 1 || c.trips > 100000 {
		return errors.New("-trips must be between 1 and 100000")
	}
	if c.subscribers < 0 || c.subscribers > 1000 {
		return errors.New("-subscribers must be between 0 and 1000")
	}
	if c.reconnectBurst < 0 || c.reconnectBurst > 10000 {
		return errors.New("-reconnect-burst must be between 0 and 10000")
	}
	if c.interval <= 0 {
		return errors.New("-interval must be positive")
	}
	if c.jitter < 0 || c.jitter >= c.interval {
		return errors.New("-jitter must be non-negative and smaller than -interval")
	}
	if c.duration <= 0 {
		return errors.New("-duration must be positive")
	}
	if c.centerLat < -85 || c.centerLat > 85 {
		return errors.New("-center-lat must be between -85 and 85")
	}
	if c.centerLon < -180 || c.centerLon > 180 {
		return errors.New("-center-lon must be between -180 and 180")
	}
	if c.spreadKM < 0 || c.spreadKM > 100 {
		return errors.New("-spread-km must be between 0 and 100")
	}
	if c.runID != "" && (strings.Trim(c.runID, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_") != "" || c.runID == "." || c.runID == "..") {
		return errors.New("-run-id may contain only letters, numbers, hyphens, and underscores")
	}
	if c.output != "" && strings.TrimSpace(c.output) == "" {
		return errors.New("-output must be a non-empty path")
	}
	return nil
}

func run(cfg config) error {
	started := time.Now()
	runID := cfg.runID
	if runID == "" {
		runID = started.UTC().Format("20060102T150405.000000000")
	}
	deadline := started.Add(cfg.duration)
	ctx, cancel := context.WithDeadline(context.Background(), deadline)
	defer cancel()
	base := strings.TrimRight(cfg.baseURL, "/")
	transport := &http.Transport{MaxIdleConns: cfg.trips*cfg.subscribers + cfg.trips, MaxIdleConnsPerHost: cfg.trips*cfg.subscribers + cfg.trips, MaxConnsPerHost: 0}
	defer transport.CloseIdleConnections()
	client := &http.Client{Transport: transport}
	obs := &observations{sent: make(map[string]time.Time)}
	var attempted, accepted, rejected, requestErrors atomic.Uint64
	var subscriberConnections atomic.Uint64
	var payloadBytes atomic.Uint64
	initialStats, err := readServerStats(client, base)
	if err != nil {
		return fmt.Errorf("read initial server benchmark stats: %w", err)
	}
	var peakHeap, peakGoroutines atomic.Uint64
	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		maxHeap, maxGoroutines := initialStats.HeapAllocBytes, uint64(initialStats.Goroutines)
		ticker := time.NewTicker(250 * time.Millisecond)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				peakHeap.Store(maxHeap)
				peakGoroutines.Store(maxGoroutines)
				return
			case <-ticker.C:
				current, err := readServerStats(client, base)
				if err != nil {
					continue
				}
				if current.HeapAllocBytes > maxHeap {
					maxHeap = current.HeapAllocBytes
				}
				if uint64(current.Goroutines) > maxGoroutines {
					maxGoroutines = uint64(current.Goroutines)
				}
			}
		}
	}()

	for trip := 0; trip < cfg.trips; trip++ {
		tripID := fmt.Sprintf("bench-%d-%s-%06d", cfg.seed, runID, trip)
		for subscriber := 0; subscriber < cfg.subscribers; subscriber++ {
			wg.Add(1)
			go func(tripID string) {
				defer wg.Done()
				consume(ctx, client, base, tripID, obs, &subscriberConnections)
			}(tripID)
		}
	}
	if cfg.reconnectBurst > 0 {
		for trip := 0; trip < cfg.trips; trip++ {
			tripID := fmt.Sprintf("bench-%d-%s-%06d", cfg.seed, runID, trip)
			for i := 0; i < cfg.reconnectBurst; i++ {
				wg.Add(1)
				go func(tripID string) {
					defer wg.Done()
					burstAt := time.NewTimer(cfg.duration / 2)
					select {
					case <-ctx.Done():
						burstAt.Stop()
						return
					case <-burstAt.C:
					}
					burstCtx, burstCancel := context.WithCancel(ctx)
					finished := make(chan struct{})
					go func() { defer close(finished); consume(burstCtx, client, base, tripID, obs, &subscriberConnections) }()
					select {
					case <-ctx.Done():
						burstCancel()
						<-finished
						return
					case <-time.After(time.Second):
					}
					burstCancel()
					<-finished
					consume(ctx, client, base, tripID, obs, &subscriberConnections)
				}(tripID)
			}
		}
	}
	for trip := 0; trip < cfg.trips; trip++ {
		tripIndex := trip
		tripID := fmt.Sprintf("bench-%d-%s-%06d", cfg.seed, runID, tripIndex)
		wg.Add(1)
		go func() {
			defer wg.Done()
			rng := rand.New(rand.NewSource(cfg.seed + int64(tripIndex)*7919))
			deviceID := fmt.Sprintf("bench-driver-%d-%s-%06d", cfg.seed, runID, tripIndex)
			sequence := uint64(0)
			for time.Now().Before(deadline) {
				sequence++
				location := syntheticLocation(cfg.seed, runID, tripIndex, sequence, rng, cfg.centerLat, cfg.centerLon, cfg.spreadKM)
				attempted.Add(1)
				requestStart := time.Now()
				obs.mu.Lock()
				obs.sent[location.EventID] = requestStart
				obs.mu.Unlock()
				body, _ := json.Marshal(location)
				payloadBytes.Add(uint64(len(body)))
				req, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/v1/trips/"+tripID+"/locations", strings.NewReader(string(body)))
				if err == nil {
					req.Header.Set("Content-Type", "application/json")
					req.Header.Set("X-Device-ID", deviceID)
					resp, requestErr := client.Do(req)
					if requestErr != nil {
						err = requestErr
					} else {
						_, _ = io.Copy(io.Discard, resp.Body)
						_ = resp.Body.Close()
						obs.latency.add(time.Since(requestStart))
						if resp.StatusCode == http.StatusAccepted {
							accepted.Add(1)
						} else {
							rejected.Add(1)
							obs.mu.Lock()
							delete(obs.sent, location.EventID)
							obs.mu.Unlock()
						}
					}
				}
				if err != nil {
					requestErrors.Add(1)
					obs.mu.Lock()
					delete(obs.sent, location.EventID)
					obs.mu.Unlock()
				}
				wait := cfg.interval
				if cfg.jitter > 0 {
					wait += time.Duration(rng.Int63n(int64(2*cfg.jitter)+1)) - cfg.jitter
				}
				if wait < 0 {
					wait = 0
				}
				timer := time.NewTimer(wait)
				select {
				case <-ctx.Done():
					timer.Stop()
					return
				case <-timer.C:
				}
			}
		}()
	}

	<-ctx.Done()
	// Allow in-flight event streams and requests to observe cancellation and exit.
	wg.Wait()
	obs.mu.Lock()
	outstanding := uint64(len(obs.sent))
	obs.mu.Unlock()
	measured := time.Since(started)
	finalStats, err := readServerStats(client, base)
	if err != nil {
		return fmt.Errorf("read final server benchmark stats: %w", err)
	}
	if finalStats.CoalescedUpdates < initialStats.CoalescedUpdates {
		return errors.New("server coalescing counter moved backwards during the run")
	}
	r := result{
		StartedAt: started.UTC(), DurationSeconds: measured.Seconds(), Seed: cfg.seed, RunID: runID, ActiveTrips: cfg.trips,
		UpdatesPerTripPerSecond: 1 / cfg.interval.Seconds(), JitterMilliseconds: cfg.jitter.Milliseconds(), SubscribersPerTrip: cfg.subscribers, ReconnectBurstPerTrip: cfg.reconnectBurst,
		CenterLatitude: cfg.centerLat, CenterLongitude: cfg.centerLon, SpreadKilometers: cfg.spreadKM,
		Attempted: attempted.Load(), Accepted: accepted.Load(), AcceptedPerSecond: float64(accepted.Load()) / measured.Seconds(), Rejected: rejected.Load(), RequestErrors: requestErrors.Load(),
		AveragePayloadBytes:   float64(payloadBytes.Load()) / math.Max(1, float64(attempted.Load())),
		SubscriberConnections: subscriberConnections.Load(),
		DeliveredEvents:       obs.delivered.Load(), ObservedSequenceGaps: obs.sequenceGaps.Load(), DeliveryMisses: outstanding,
		CoalescedUpdates: finalStats.CoalescedUpdates - initialStats.CoalescedUpdates, PeakHeapAllocBytes: peakHeap.Load(), PeakGoroutines: peakGoroutines.Load(),
		IngestLatency: obs.latency.summarize(), DeliveryLatency: obs.delivery.summarize(), SubscriberAge: obs.staleness.summarize(),
		Notes: []string{"Synthetic coordinates only; the route repeats around San Francisco.", "Single process and in-memory state only; these results are not distributed capacity claims.", "Request-to-SSE latency uses client monotonic time; delivery may coalesce intermediate points.", "Server heap and goroutine peaks are sampled every 250ms; server CPU must be measured separately.", "Subscriber age subtracts server received_at from local wall time and requires synchronized clocks when client and server differ.", "Sequence gaps are counted per subscriber and may reflect coalescing, loss, or reconnect snapshots."},
	}
	encoded, err := json.MarshalIndent(r, "", "  ")
	if err != nil {
		return err
	}
	fmt.Println(string(encoded))
	if cfg.output != "" {
		if err := os.WriteFile(cfg.output, append(encoded, '\n'), 0o644); err != nil {
			return err
		}
	}
	return nil
}

func readServerStats(client *http.Client, base string) (serverStats, error) {
	var stats serverStats
	resp, err := client.Get(base + "/internal/benchmark-stats")
	if err != nil {
		return stats, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return stats, fmt.Errorf("benchmark stats endpoint returned HTTP %d", resp.StatusCode)
	}
	if err := json.NewDecoder(resp.Body).Decode(&stats); err != nil {
		return stats, err
	}
	return stats, nil
}

var route = [][2]float64{{37.7749, -122.4194}, {37.7761, -122.4168}, {37.7782, -122.4137}, {37.7804, -122.4109}, {37.7827, -122.4081}, {37.7848, -122.4055}, {37.7872, -122.4026}, {37.7891, -122.3998}}

func syntheticLocation(seed int64, runID string, trip int, sequence uint64, rng *rand.Rand, centerLat, centerLon, spreadKM float64) gpsFix {
	point := route[(sequence-1)%uint64(len(route))]
	// Stable offsets spread trip starts in the selected area while keeping all data synthetic.
	latOffset := (float64((trip*37)%101)/100 - .5) * spreadKM / 111
	lonOffset := (float64((trip*61)%101)/100 - .5) * spreadKM / (111 * math.Cos(centerLat*math.Pi/180))
	return gpsFix{
		EventID: fmt.Sprintf("bench-%d-%s-%06d-%012d", seed, runID, trip, sequence), Sequence: sequence,
		RecordedAt: time.Now().UTC(), Latitude: centerLat + point[0] - route[0][0] + latOffset, Longitude: centerLon + point[1] - route[0][1] + lonOffset,
		AccuracyM: 4 + rng.Float64()*8, SpeedMPS: 3 + rng.Float64()*12, HeadingDeg: rng.Float64() * 359.999,
	}
}

func consume(ctx context.Context, client *http.Client, base, tripID string, obs *observations, connections *atomic.Uint64) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, base+"/v1/trips/"+tripID+"/events", nil)
	if err != nil {
		return
	}
	resp, err := client.Do(req)
	if err != nil {
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return
	}
	connections.Add(1)
	scanner := bufio.NewScanner(resp.Body)
	scanner.Buffer(make([]byte, 4096), 64*1024)
	var data strings.Builder
	var lastSequence uint64
	for scanner.Scan() {
		line := scanner.Text()
		if strings.HasPrefix(line, "data: ") {
			data.WriteString(strings.TrimPrefix(line, "data: "))
		}
		if line == "" && data.Len() > 0 {
			var event struct {
				EventID    string    `json:"event_id"`
				Sequence   uint64    `json:"sequence"`
				ReceivedAt time.Time `json:"received_at"`
			}
			if json.Unmarshal([]byte(data.String()), &event) == nil && event.EventID != "" {
				if !event.ReceivedAt.IsZero() {
					obs.staleness.add(time.Since(event.ReceivedAt))
				}
				obs.mu.Lock()
				if sent, ok := obs.sent[event.EventID]; ok {
					obs.delivery.add(time.Since(sent))
					delete(obs.sent, event.EventID)
					obs.delivered.Add(1)
				}
				obs.mu.Unlock()
				if lastSequence > 0 && event.Sequence > lastSequence+1 {
					obs.sequenceGaps.Add(event.Sequence - lastSequence - 1)
				}
				if event.Sequence > lastSequence {
					lastSequence = event.Sequence
				}
			}
			data.Reset()
		}
	}
}
