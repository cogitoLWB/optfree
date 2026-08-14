#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CERT_DIR="$ROOT_DIR/certs"
mkdir -p "$CERT_DIR"
chmod 700 "$CERT_DIR"

CA_KEY="${LOCAL_CA_KEY:-$CERT_DIR/optfree-local-ca.key}"
CA_CERT="${LOCAL_CA_CERT:-$CERT_DIR/optfree-local-ca.crt}"

if [[ ! -f "$CA_KEY" || ! -f "$CA_CERT" ]]; then
  if [[ -n "${LOCAL_CA_KEY:-}" || -n "${LOCAL_CA_CERT:-}" ]]; then
    echo "Configured LOCAL_CA_KEY or LOCAL_CA_CERT does not exist" >&2
    exit 1
  fi
  openssl genrsa -out "$CERT_DIR/optfree-local-ca.key" 4096
  chmod 600 "$CERT_DIR/optfree-local-ca.key"
  openssl req -x509 -new -sha256 -days 3650 \
    -key "$CERT_DIR/optfree-local-ca.key" \
    -out "$CERT_DIR/optfree-local-ca.crt" \
    -subj "/CN=OptFree Local Root CA/O=OptFree Development" \
    -addext "basicConstraints=critical,CA:TRUE,pathlen:0" \
    -addext "keyUsage=critical,keyCertSign,cRLSign" \
    -addext "subjectKeyIdentifier=hash"
fi

if [[ ! -f "$CERT_DIR/localhost.key" || ! -f "$CERT_DIR/localhost.crt" ]]; then
  CONFIG="$(mktemp)"
  trap 'rm -f "$CONFIG"' EXIT
  HOST_IP="$(hostname -I 2>/dev/null | cut -d' ' -f1 || true)"
  cat > "$CONFIG" <<EOF
[req]
distinguished_name = dn
req_extensions = ext
prompt = no
[dn]
CN = localhost
O = OptFree Local
[ext]
subjectAltName = @alt
keyUsage = critical, digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
[alt]
DNS.1 = localhost
IP.1 = 127.0.0.1
IP.2 = ::1
EOF
  if [[ -n "$HOST_IP" ]]; then printf 'IP.3 = %s\n' "$HOST_IP" >> "$CONFIG"; fi
  openssl genrsa -out "$CERT_DIR/localhost.key" 3072
  chmod 600 "$CERT_DIR/localhost.key"
  openssl req -new -key "$CERT_DIR/localhost.key" -out "$CERT_DIR/localhost.csr" -config "$CONFIG"
  openssl x509 -req -sha256 -days 825 \
    -in "$CERT_DIR/localhost.csr" \
    -CA "$CA_CERT" \
    -CAkey "$CA_KEY" \
    -CAcreateserial \
    -copy_extensions copy \
    -out "$CERT_DIR/localhost.crt" \
    -extensions ext -extfile "$CONFIG"
  rm -f "$CERT_DIR/localhost.csr" "$CERT_DIR/optfree-local-ca.srl"
fi

echo "Local CA ready: $CA_CERT"
