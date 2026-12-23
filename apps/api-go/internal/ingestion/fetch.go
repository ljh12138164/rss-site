package ingestion

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"time"
)

const MaxFeedBytes = 10_000_000

const feedUserAgent = "rss-site/1.0 (+https://github.com/ljh12138164/rss-site)"

func readBounded(r io.Reader, contentLength int64, maxBytes int64) ([]byte, error) {
	if contentLength > maxBytes {
		return nil, fmt.Errorf("signal feed exceeded the response size limit")
	}
	limited := io.LimitReader(r, maxBytes+1)
	buf, err := io.ReadAll(limited)
	if err != nil {
		return nil, err
	}
	if int64(len(buf)) > maxBytes {
		return nil, fmt.Errorf("signal feed exceeded the response size limit")
	}
	return buf, nil
}

func FetchSignalFeed(ctx context.Context, client *http.Client, rawURL string, timeout time.Duration, maxBytes int64) (string, error) {
	if timeout <= 0 {
		timeout = 30 * time.Second
	}
	if maxBytes <= 0 {
		maxBytes = MaxFeedBytes
	}
	if client == nil {
		client = http.DefaultClient
	}
	reqCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	req, err := http.NewRequestWithContext(reqCtx, http.MethodGet, rawURL, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("User-Agent", feedUserAgent)
	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("signal feed responded with %d", resp.StatusCode)
	}
	raw, err := readBounded(resp.Body, resp.ContentLength, maxBytes)
	if err != nil {
		return "", err
	}
	return string(raw), nil
}
