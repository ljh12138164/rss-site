package imgproxy

import "testing"

func TestSafetyAndSigning(t *testing.T) {
	if !IsSafeExternalImageURL("https://images.example.com/a.jpg") {
		t.Fatal("expected valid external image url")
	}
	for _, bad := range []string{
		"http://127.0.0.1/a.png",
		"http://10.0.0.1/a.png",
		"http://192.168.1.1/a.png",
		"http://localhost/a.png",
		"https://example.com/icon.svg",
		"file:///etc/passwd",
	} {
		if IsSafeExternalImageURL(bad) {
			t.Fatalf("expected unsafe URL to be rejected: %s", bad)
		}
	}
	sig := Sign("https://images.example.com/a.jpg", 320, 200, "test-secret")
	if !Verify("https://images.example.com/a.jpg", 320, 200, sig, "test-secret") {
		t.Fatal("signature verify failed")
	}
	if Verify("https://images.example.com/b.jpg", 320, 200, sig, "test-secret") {
		t.Fatal("tampered URL should fail verify")
	}
	u := CreateThumbnailURL("http://imgproxy:8080", "test-secret", "https://images.example.com/a.jpg", 320, 200)
	if u == "" {
		t.Fatal("expected signed thumbnail URL")
	}
}
