#!/usr/bin/env bash
# Benchmark tiga skenario sesuai soal.
#
# Cara pakai dari root repositori di WSL:
#   bash scripts/benchmark.sh 3
#   bash scripts/benchmark.sh 2
#   bash scripts/benchmark.sh 1
#
# Argumen pertama hanya label jumlah shard untuk nama berkas hasil.
# SHARD_COUNT aplikasi dan reseed harus sudah diubah sebelum skrip ini
# dijalankan. Lihat README.md bagian Benchmark.

set -u

SHARD_LABEL="${1:-3}"
BASE_URL="${BASE_URL:-http://localhost:3000}"
RESULT_DIR="benchmark-results"
mkdir -p "$RESULT_DIR"

run_benchmark() {
  local name="$1"
  local url="$2"
  local output="${RESULT_DIR}/shard-${SHARD_LABEL}-${name}.txt"

  echo
  echo "=== ${name}: ${url} (SHARD_COUNT=${SHARD_LABEL}) ==="
  # Perintah ini setara dengan perintah pada soal. Opsi --yes hanya
  # mencegah npx berhenti untuk meminta konfirmasi instalasi autocannon.
  npx --yes autocannon -c 20 -d 15 "$url" | tee "$output"
}

run_benchmark "customers-7" "${BASE_URL}/customers/7"
run_benchmark "customers" "${BASE_URL}/customers"
run_benchmark "products" "${BASE_URL}/products"

echo
echo "Hasil mentah tersimpan di folder ${RESULT_DIR}/"
echo "Catat Req/Sec, Latency Avg, dan Latency p99 ke BENCHMARK.md."
