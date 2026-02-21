#!/bin/bash

# Zero-Downtime Deployment Test Script
# Run this DURING a deploy to verify no 502/503 errors

STAGING_URL="${1:-https://memrybox-sol-staging.up.railway.app}"
ENDPOINT="/api/health"
INTERVAL=1
DURATION=120  # Run for 2 minutes (enough time for a deploy)

echo "=========================================="
echo "Zero-Downtime Deployment Test"
echo "=========================================="
echo "URL: ${STAGING_URL}${ENDPOINT}"
echo "Interval: ${INTERVAL}s"
echo "Duration: ${DURATION}s"
echo ""
echo "Start a deploy now, then watch for errors..."
echo "Press Ctrl+C to stop"
echo ""
echo "Time       | Status | Response Time"
echo "----------------------------------------"

success=0
failures=0
start_time=$(date +%s)

while true; do
    current_time=$(date +%s)
    elapsed=$((current_time - start_time))

    if [ $elapsed -ge $DURATION ]; then
        break
    fi

    timestamp=$(date '+%H:%M:%S')

    # Make request and capture status code and time
    response=$(curl -s -o /dev/null -w "%{http_code} %{time_total}" "${STAGING_URL}${ENDPOINT}" 2>/dev/null)
    status=$(echo $response | cut -d' ' -f1)
    time_ms=$(echo $response | cut -d' ' -f2 | awk '{printf "%.0f", $1 * 1000}')

    if [ "$status" = "200" ]; then
        echo "$timestamp | $status    | ${time_ms}ms"
        ((success++))
    else
        echo "$timestamp | $status    | ${time_ms}ms  ❌ ERROR"
        ((failures++))
    fi

    sleep $INTERVAL
done

echo ""
echo "=========================================="
echo "Results"
echo "=========================================="
echo "Total requests: $((success + failures))"
echo "Successful (200): $success"
echo "Failed: $failures"

if [ $failures -eq 0 ]; then
    echo ""
    echo "✅ ZERO DOWNTIME - All requests succeeded!"
else
    echo ""
    echo "❌ DOWNTIME DETECTED - $failures requests failed"
fi
