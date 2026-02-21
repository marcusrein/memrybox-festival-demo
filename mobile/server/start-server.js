#!/usr/bin/env node

/**
 * Robust server startup script that handles port conflicts
 * and ensures only one server instance is running
 */

import { exec } from 'child_process'
import { promisify } from 'util'
import fs from 'fs'
import path from 'path'

const execAsync = promisify(exec)
const __dirname = path.dirname(new URL(import.meta.url).pathname)

const DESIRED_PORT = 3000
const PID_FILE = path.join(__dirname, '.server.pid')

async function killProcessOnPort(port) {
  try {
    console.log(`🔍 Checking for processes on port ${port}...`)
    const { stdout } = await execAsync(`lsof -ti:${port}`)
    const pids = stdout.trim().split('\n').filter(pid => pid)

    if (pids.length > 0) {
      console.log(`🔥 Killing ${pids.length} processes on port ${port}: ${pids.join(', ')}`)
      await execAsync(`kill -9 ${pids.join(' ')}`)
      // Wait a moment for processes to fully terminate
      await new Promise(resolve => setTimeout(resolve, 2000))
    } else {
      console.log(`✅ Port ${port} is available`)
    }
  } catch (error) {
    if (!error.message.includes('No such process')) {
      console.log(`✅ Port ${port} is available (no processes found)`)
    }
  }
}

async function savePid() {
  try {
    fs.writeFileSync(PID_FILE, process.pid.toString())
    console.log(`📝 Saved server PID ${process.pid} to ${PID_FILE}`)
  } catch (error) {
    console.warn(`⚠️ Could not save PID file: ${error.message}`)
  }
}

async function killPreviousServer() {
  try {
    if (fs.existsSync(PID_FILE)) {
      const oldPid = fs.readFileSync(PID_FILE, 'utf8').trim()
      console.log(`🔍 Found previous server PID: ${oldPid}`)

      try {
        await execAsync(`kill -9 ${oldPid}`)
        console.log(`🔥 Killed previous server (PID: ${oldPid})`)
      } catch (error) {
        console.log(`✅ Previous server already terminated`)
      }

      fs.unlinkSync(PID_FILE)
    }
  } catch (error) {
    console.log(`✅ No previous server to clean up`)
  }
}

async function startServer() {
  console.log('🚀 Starting MemryBox server with port conflict resolution...')

  // Kill any previous server instance
  await killPreviousServer()

  // Kill any processes on our desired port
  await killProcessOnPort(DESIRED_PORT)

  // Also clean up port 3001 (React dev server)
  await killProcessOnPort(3001)

  console.log(`📡 Starting server on port ${DESIRED_PORT}...`)

  // Save our PID for future cleanup
  await savePid()

  // Import and start the actual server
  const { default: app } = await import('./index.js')

  console.log(`✅ MemryBox server successfully started on port ${DESIRED_PORT}`)
}

// Cleanup on exit
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down server...')
  if (fs.existsSync(PID_FILE)) {
    fs.unlinkSync(PID_FILE)
  }
  process.exit(0)
})

process.on('SIGTERM', () => {
  console.log('\n🛑 Shutting down server...')
  if (fs.existsSync(PID_FILE)) {
    fs.unlinkSync(PID_FILE)
  }
  process.exit(0)
})

startServer().catch(error => {
  console.error('❌ Failed to start server:', error)
  process.exit(1)
})