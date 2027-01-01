package cache

import (
	"slices"
	"testing"
)

func TestDailyPublicationRefreshesRSS(t *testing.T) {
	paths, err := ResolveRevalidationPaths(RevalidationScope{DailyReportDate: "2026-12-31"})
	for _, path := range []string{"/", "/daily", "/daily/2026-12-31", "/feeds/daily.xml"} {
		if err != nil || !slices.Contains(paths, path) {
			t.Fatalf("missing %s: %v %v", path, paths, err)
		}
	}
}
