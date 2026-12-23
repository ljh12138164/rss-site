package cron

import (
	"encoding/binary"
	"math"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestCompactVectorStore(t *testing.T) {
	u1 := "11111111-1111-4111-8111-111111111111"
	u2 := "22222222-2222-4222-8222-222222222222"
	id1, ok := parseUUID16(u1)
	if !ok || formatUUID16(id1) != u1 {
		t.Fatalf("uuid roundtrip failed: %v %q", ok, formatUUID16(id1))
	}
	id2, _ := parseUUID16(u2)
	k1Hex := strings.Repeat("ab", 32)
	k1, ok := parseHex32(k1Hex)
	if !ok {
		t.Fatal("parseHex32 failed")
	}

	dir := t.TempDir()
	var buf [4096]byte
	for i := 0; i < 1024; i++ {
		binary.LittleEndian.PutUint32(buf[i*4:i*4+4], math.Float32bits(float32(i)/1024.0))
	}
	if err := os.WriteFile(filepath.Join(dir, k1Hex), buf[:], 0o644); err != nil {
		t.Fatal(err)
	}
	r := newNewsEventRunner(dir, "", nil)
	var raw [4096]byte
	var unit [1024]float32
	found, err := r.readVectorInto(k1Hex, &raw, &unit)
	if err != nil || !found {
		t.Fatalf("readVectorInto failed: found=%v err=%v", found, err)
	}

	nowMs := time.Now().UnixMilli()
	oldMs := time.Now().AddDate(0, 0, -200).UnixMilli()
	r.setVector(compactVec(id1, 1, k1, &unit, oldMs))
	r.setVector(compactVec(id2, 2, k1, &unit, nowMs))
	// Update existing entry in place.
	r.setVector(compactVec(id2, 3, k1, &unit, nowMs))
	if len(r.vectors) != 2 || len(r.vecIdx) != 2 {
		t.Fatalf("expected 2 entries, got slice=%d map=%d", len(r.vectors), len(r.vecIdx))
	}
	r.evictExpiredMemory()
	if len(r.vectors) != 1 || r.vectors[0].id != id2 || r.vectors[0].version != 3 || r.vecIdx[id2] != 0 {
		t.Fatalf("eviction swap-remove failed: vectors=%d idx=%v", len(r.vectors), r.vecIdx)
	}
}
