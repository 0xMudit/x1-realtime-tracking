package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

type Location struct {
	EventID    string    `json:"event_id"`
	Sequence   uint64    `json:"sequence"`
	RecordedAt time.Time `json:"recorded_at"`
	Latitude   float64   `json:"latitude"`
	Longitude  float64   `json:"longitude"`
	AccuracyM  float64   `json:"accuracy_m"`
	SpeedMPS   float64   `json:"speed_mps"`
	HeadingDeg float64   `json:"heading_deg"`
	DeviceID   string    `json:"-"`
	ReceivedAt time.Time `json:"received_at"`
}

type tripState struct {
	latest   Location
	byDevice map[string]uint64
	seen     map[string]struct{}
	subs     map[chan Location]struct{}
}

type memoryStore struct {
	mu        sync.Mutex
	trips     map[string]*tripState
	coalesced uint64
}

func newMemoryStore() *memoryStore { return &memoryStore{trips: make(map[string]*tripState)} }

var errOutOfOrder = errors.New("sequence must be greater than the last accepted sequence for this device")

func (s *memoryStore) accept(tripID string, loc Location) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	state := s.trips[tripID]
	if state == nil {
		state = &tripState{byDevice: make(map[string]uint64), seen: make(map[string]struct{}), subs: make(map[chan Location]struct{})}
		s.trips[tripID] = state
	}
	if _, duplicate := state.seen[loc.EventID]; duplicate {
		return nil
	}
	if loc.Sequence <= state.byDevice[loc.DeviceID] {
		return errOutOfOrder
	}
	state.seen[loc.EventID] = struct{}{}
	state.byDevice[loc.DeviceID] = loc.Sequence
	state.latest = loc
	for ch := range state.subs {
		// A map needs the freshest position, not a queue of obsolete points.
		select {
		case ch <- loc:
		default:
			s.coalesced++
			select {
			case <-ch:
			default:
			}
			select {
			case ch <- loc:
			default:
			}
		}
	}
	return nil
}

func (s *memoryStore) stats() (activeTrips, activeSubscribers int, coalesced uint64) {
	s.mu.Lock()
	defer s.mu.Unlock()
	activeTrips = len(s.trips)
	coalesced = s.coalesced
	for _, state := range s.trips {
		activeSubscribers += len(state.subs)
	}
	return
}

func (s *memoryStore) subscribe(tripID string) (Location, <-chan Location, func()) {
	s.mu.Lock()
	state := s.trips[tripID]
	if state == nil {
		state = &tripState{byDevice: make(map[string]uint64), seen: make(map[string]struct{}), subs: make(map[chan Location]struct{})}
		s.trips[tripID] = state
	}
	ch := make(chan Location, 1)
	state.subs[ch] = struct{}{}
	snapshot := state.latest
	s.mu.Unlock()
	return snapshot, ch, func() {
		s.mu.Lock()
		delete(state.subs, ch)
		close(ch)
		s.mu.Unlock()
	}
}

type server struct{ store *memoryStore }

func main() {
	s := &server{store: newMemoryStore()}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /", s.home)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) })
	mux.HandleFunc("GET /internal/benchmark-stats", s.benchmarkStats)
	mux.HandleFunc("POST /v1/trips/{tripID}/locations", s.ingest)
	mux.HandleFunc("GET /v1/trips/{tripID}/events", s.events)
	addr := ":8080"
	log.Printf("X1 tracking demo listening on %s", addr)
	log.Fatal(http.ListenAndServe(addr, logRequests(mux)))
}

func (s *server) benchmarkStats(w http.ResponseWriter, _ *http.Request) {
	trips, subscribers, coalesced := s.store.stats()
	var memory runtime.MemStats
	runtime.ReadMemStats(&memory)
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"active_trips": trips, "active_subscribers": subscribers, "coalesced_updates_total": coalesced,
		"heap_alloc_bytes": memory.HeapAlloc, "heap_sys_bytes": memory.HeapSys, "goroutines": runtime.NumGoroutine(),
	})
}

func (s *server) ingest(w http.ResponseWriter, r *http.Request) {
	tripID := r.PathValue("tripID")
	deviceID := strings.TrimSpace(r.Header.Get("X-Device-ID"))
	if tripID == "" || deviceID == "" {
		http.Error(w, "trip ID and X-Device-ID are required", http.StatusBadRequest)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16*1024)
	var loc Location
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&loc); err != nil {
		http.Error(w, "invalid JSON location", http.StatusBadRequest)
		return
	}
	loc.DeviceID = deviceID
	loc.ReceivedAt = time.Now().UTC()
	if err := validate(loc); err != nil {
		http.Error(w, err.Error(), http.StatusUnprocessableEntity)
		return
	}
	if err := s.store.accept(tripID, loc); err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusConflict)
		_ = json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusAccepted)
	_ = json.NewEncoder(w).Encode(map[string]any{"accepted": true, "sequence": loc.Sequence, "received_at": loc.ReceivedAt})
}

func validate(loc Location) error {
	switch {
	case strings.TrimSpace(loc.EventID) == "":
		return errors.New("event_id is required")
	case loc.Sequence == 0:
		return errors.New("sequence must be greater than zero")
	case loc.RecordedAt.IsZero():
		return errors.New("recorded_at is required")
	case loc.RecordedAt.After(time.Now().Add(30 * time.Second)):
		return errors.New("recorded_at is too far in the future")
	case loc.RecordedAt.Before(time.Now().Add(-10 * time.Minute)):
		return errors.New("location is too old")
	case loc.Latitude < -90 || loc.Latitude > 90:
		return errors.New("latitude must be between -90 and 90")
	case loc.Longitude < -180 || loc.Longitude > 180:
		return errors.New("longitude must be between -180 and 180")
	case loc.AccuracyM < 0 || loc.AccuracyM > 10000:
		return errors.New("accuracy_m must be between 0 and 10000")
	case loc.SpeedMPS < 0 || loc.SpeedMPS > 100:
		return errors.New("speed_mps must be between 0 and 100")
	case loc.HeadingDeg < 0 || loc.HeadingDeg >= 360:
		return errors.New("heading_deg must be in [0, 360)")
	default:
		return nil
	}
}

func (s *server) events(w http.ResponseWriter, r *http.Request) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache, no-transform")
	w.Header().Set("X-Accel-Buffering", "no")
	snapshot, ch, cancel := s.store.subscribe(r.PathValue("tripID"))
	defer cancel()
	if snapshot.Sequence > 0 {
		writeEvent(w, snapshot)
		flusher.Flush()
	}
	keepalive := time.NewTicker(20 * time.Second)
	defer keepalive.Stop()
	for {
		select {
		case <-r.Context().Done():
			return
		case loc, open := <-ch:
			if !open {
				return
			}
			writeEvent(w, loc)
			flusher.Flush()
		case <-keepalive.C:
			_, _ = fmt.Fprint(w, ": keepalive\n\n")
			flusher.Flush()
		}
	}
}

func writeEvent(w http.ResponseWriter, loc Location) {
	b, _ := json.Marshal(loc)
	_, _ = fmt.Fprintf(w, "id: %s\nevent: location\ndata: %s\n\n", strconv.FormatUint(loc.Sequence, 10), b)
}

func (s *server) home(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path != "/" {
		http.NotFound(w, r)
		return
	}
	http.ServeFile(w, r, "index.html")
}

func logRequests(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		log.Printf("method=%s path=%s duration=%s", r.Method, r.URL.Path, time.Since(start).Round(time.Millisecond))
	})
}
