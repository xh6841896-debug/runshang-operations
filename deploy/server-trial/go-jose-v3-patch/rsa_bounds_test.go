// CVE-2026-116587 回补回归：通过公开 JWK 解析入口覆盖超限模数、异常素数与正常密钥兼容性。
package jose

import (
	"crypto/rand"
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"math/big"
	"strings"
	"testing"
)

func TestRunshangRSABounds(t *testing.T) {
	encode := func(bits int) string {
		return base64.RawURLEncoding.EncodeToString(new(big.Int).Lsh(big.NewInt(1), uint(bits-1)).Bytes())
	}
	for _, sample := range []struct {
		name string
		fields map[string]string
		message string
	}{
		{"public-modulus", map[string]string{"kty":"RSA", "n":encode(8192), "e":"AQAB"}, "modulus too large"},
		{"private-modulus", map[string]string{"kty":"RSA", "n":encode(8192), "e":"AQAB", "d":"Aw", "p":"Aw", "q":"Aw"}, "modulus too large"},
		{"private-prime-p", map[string]string{"kty":"RSA", "n":encode(2048), "e":"AQAB", "d":"Aw", "p":encode(16384), "q":"Aw"}, "p * q != n"},
		{"private-prime-q", map[string]string{"kty":"RSA", "n":encode(2048), "e":"AQAB", "d":"Aw", "p":"Aw", "q":encode(16384)}, "p * q != n"},
	} {
		t.Run(sample.name, func(t *testing.T) {
			payload, err := json.Marshal(sample.fields)
			if err != nil { t.Fatal(err) }
			var key JSONWebKey
			err = json.Unmarshal(payload, &key)
			if err == nil || !strings.Contains(err.Error(), sample.message) {
				t.Fatalf("untrusted RSA parameters bypassed early bounds: %v", err)
			}
		})
	}
}

func TestRunshangRSARoundtrip(t *testing.T) {
	// 回补不能破坏网关正常的 RSA 签名身份；同时验证公开密钥与私钥序列化后仍可解析。
	private, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil { t.Fatal(err) }
	for _, material := range []interface{}{private, &private.PublicKey} {
		payload, err := json.Marshal(JSONWebKey{Key:material})
		if err != nil { t.Fatal(err) }
		var parsed JSONWebKey
		if err := json.Unmarshal(payload, &parsed); err != nil { t.Fatal(err) }
		if !parsed.Valid() { t.Fatal("normal RSA key became invalid") }
	}
}
