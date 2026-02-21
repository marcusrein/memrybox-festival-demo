#!/usr/bin/env node
/**
 * Remove DEBUG console.log statements before production
 * Removes logs containing: 🔍, DEBUG, or verbose patterns in hot paths
 *
 * Usage: node scripts/remove-debug-logs.js [--dry-run]
 */

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const DRY_RUN = process.argv.includes('--dry-run')

const FILES_TO_CLEAN = [
  path.join(__dirname, '../index.js'),
  path.join(__dirname, '../db/DatabaseService.cjs')
]

// Patterns to remove (full line removal)
const REMOVE_PATTERNS = [
  /console\.log\(.*🔍.*\)/,                           // 🔍 DEBUG emoji
  /console\.log\(.*DEBUG.*\)/,                        // DEBUG text
  /console\.log\(.*JSON\.stringify.*\)/,              // Full object dumps
  /console\.log\(`\s*🔍.*`\)/,                       // Template literals with 🔍
]

// Additional specific patterns for hot paths (frequently called functions)
const HOT_PATH_PATTERNS = [
  // User lookup logs (called on every request)
  /console\.log\(`\s*🔍 DB getOrCreateUser:.*`\)/,
  /console\.log\(`\s*🔍 DB: Lookup by address result:.*`\)/,
  /console\.log\(`\s*🔍 DB: Trying email lookup.*`\)/,
  /console\.log\(`\s*🔍 DB: Lookup by email result:.*`\)/,

  // getUserQRAssociations (called frequently)
  /console\.log\(`\s*📊 getUserQRAssociations\(.*`\)/,

  // Gallery status checks (called on every box view)
  /console\.log\(`\s*🔍 DEBUG \[getMemryBox\].*`\)/,
]

function cleanFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8')
  const lines = content.split('\n')

  const allPatterns = [...REMOVE_PATTERNS, ...HOT_PATH_PATTERNS]

  let removedCount = 0
  const removedLines = []
  const newLines = []

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    let shouldRemove = false

    // Check if line matches any removal pattern
    for (const pattern of allPatterns) {
      if (pattern.test(line)) {
        shouldRemove = true
        removedCount++
        removedLines.push({
          lineNum: i + 1,
          content: line.trim()
        })
        break
      }
    }

    if (!shouldRemove) {
      newLines.push(line)
    }
  }

  return {
    original: content,
    cleaned: newLines.join('\n'),
    removedCount,
    removedLines
  }
}

function main() {
  console.log('🧹 DEBUG Log Cleaner for Production\n')

  if (DRY_RUN) {
    console.log('🔍 DRY RUN MODE - No files will be modified\n')
  }

  let totalRemoved = 0

  for (const filePath of FILES_TO_CLEAN) {
    const fileName = path.basename(filePath)
    console.log(`\n📄 Processing: ${fileName}`)
    console.log('─'.repeat(60))

    if (!fs.existsSync(filePath)) {
      console.log(`   ⚠️  File not found: ${filePath}`)
      continue
    }

    const result = cleanFile(filePath)

    if (result.removedCount === 0) {
      console.log(`   ✅ No DEBUG logs found`)
      continue
    }

    console.log(`   🗑️  Found ${result.removedCount} DEBUG log(s) to remove:\n`)

    // Show first 10 removed lines
    const linesToShow = result.removedLines.slice(0, 10)
    for (const { lineNum, content } of linesToShow) {
      const preview = content.length > 80 ? content.slice(0, 77) + '...' : content
      console.log(`      Line ${lineNum}: ${preview}`)
    }

    if (result.removedLines.length > 10) {
      console.log(`      ... and ${result.removedLines.length - 10} more`)
    }

    if (!DRY_RUN) {
      // Create backup
      const backupPath = `${filePath}.backup-${Date.now()}`
      fs.writeFileSync(backupPath, result.original)
      console.log(`\n   💾 Backup created: ${path.basename(backupPath)}`)

      // Write cleaned file
      fs.writeFileSync(filePath, result.cleaned)
      console.log(`   ✅ Cleaned file written`)
    }

    totalRemoved += result.removedCount
  }

  console.log('\n' + '═'.repeat(60))
  console.log(`\n📊 Summary: ${totalRemoved} DEBUG log(s) ${DRY_RUN ? 'found' : 'removed'}`)

  if (DRY_RUN) {
    console.log('\n💡 Run without --dry-run to actually remove the logs')
  } else {
    console.log('\n✅ Production-ready! DEBUG logs removed.')
    console.log('💡 Backups created with .backup-{timestamp} extension')
  }
}

main()
