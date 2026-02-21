/**
 * Tests for API client - leaveShare method
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { api, setApiUserAuth } from './api'

describe('api.leaveShare', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    // Set up authenticated user
    setApiUserAuth('test-user@example.com')
    vi.clearAllMocks()
  })

  afterEach(() => {
    // Restore original fetch
    global.fetch = originalFetch
    setApiUserAuth(null)
  })

  it('calls correct endpoint with POST method', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true })
    })
    global.fetch = mockFetch

    const shareId = 'share_abc123'
    await api.leaveShare(shareId)

    expect(mockFetch).toHaveBeenCalledTimes(1)
    const [url, options] = mockFetch.mock.calls[0]

    expect(url).toContain(`/mobile/share/${shareId}/leave`)
    expect(options.method).toBe('POST')
  })

  it('includes auth headers in request', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true })
    })
    global.fetch = mockFetch

    await api.leaveShare('share_abc123')

    const [, options] = mockFetch.mock.calls[0]
    expect(options.headers).toBeDefined()
    expect(options.headers['X-User-Address']).toBe('test-user@example.com')
  })

  it('returns success: true on 200 response', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true })
    })

    const result = await api.leaveShare('share_abc123')

    expect(result.success).toBe(true)
    expect(result.error).toBeUndefined()
  })

  it('returns error on non-ok response', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'Share not found' })
    })

    const result = await api.leaveShare('share_invalid')

    expect(result.success).toBe(false)
    expect(result.error).toBe('Share not found')
  })

  it('returns default error when API returns no error message', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({})
    })

    const result = await api.leaveShare('share_invalid')

    expect(result.success).toBe(false)
    expect(result.error).toBe('Failed to leave share')
  })

  it('handles network errors gracefully', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('Network error'))

    const result = await api.leaveShare('share_abc123')

    expect(result.success).toBe(false)
    expect(result.error).toBe('Network error')
  })

  it('handles JSON parse errors gracefully', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => { throw new Error('Invalid JSON') }
    })

    const result = await api.leaveShare('share_abc123')

    expect(result.success).toBe(false)
    expect(result.error).toBe('Failed to leave share')
  })
})
