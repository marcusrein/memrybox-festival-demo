#!/bin/bash

# MemryBox Startup Script - Robust port conflict resolution
# Usage: ./start-memrybox.sh

echo "🚀 Starting MemryBox with port conflict resolution..."

# Function to kill processes on a port
kill_port() {
  local port=$1
  echo "🔍 Checking for processes on port $port..."

  if lsof -ti:$port > /dev/null 2>&1; then
    echo "🔥 Killing processes on port $port..."
    lsof -ti:$port | xargs kill -9 2>/dev/null || true
    sleep 2
    echo "✅ Port $port cleared"
  else
    echo "✅ Port $port is available"
  fi
}

# Clean up ports
kill_port 3000
kill_port 3001

echo ""
echo "📡 Starting API server on port 3000..."
cd mobile/server
npm run clean-start

echo ""
echo "✅ MemryBox is starting up!"
echo "📱 Frontend: http://localhost:3001"
echo "🔗 API: http://localhost:3000/api"
echo "💾 Health: http://localhost:3000/api/health"
echo ""
echo "🛑 Press Ctrl+C to stop all servers"

# Function to cleanup on exit
cleanup() {
  echo ""
  echo "🛑 Shutting down MemryBox..."
  kill $SERVER_PID 2>/dev/null || true
  kill $FRONTEND_PID 2>/dev/null || true
  kill_port 3000
  kill_port 3001
  echo "✅ MemryBox stopped"
  exit 0
}

# Set up cleanup on script exit
trap cleanup SIGINT SIGTERM

# Wait for processes
wait