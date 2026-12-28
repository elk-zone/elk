import { describe, expect, it, vi } from 'vitest'
import {
  discoverFediScrobbleProfile,
  FediScrobbleClient,
  shouldShowPostListeningPill,
} from '../../app/utils/fediscrobble'

describe('fediscrobble', () => {
  it('discovers profiles from labeled metadata fields and fediscrobble hosts', () => {
    const customDomain = discoverFediScrobbleProfile([
      {
        name: 'Listening',
        value: '<a href="https://music.example.org/@alice">music.example.org/@alice</a>',
        verifiedAt: '2026-12-01T00:00:00Z',
      },
    ])
    expect(customDomain).toEqual({
      origin: 'https://music.example.org',
      handle: 'alice',
      profileUrl: 'https://music.example.org/users/alice',
      verified: true,
      source: 'field',
    })

    const hostHint = discoverFediScrobbleProfile([
      {
        name: 'Website',
        value: '<a href="https://fediscrobble.app/users/jcrabapple">fediscrobble.app/users/jcrabapple</a>',
      },
    ])
    expect(hostHint?.origin).toBe('https://fediscrobble.app')
    expect(hostHint?.handle).toBe('jcrabapple')
    expect(hostHint?.verified).toBe(false)
  })

  it('supports bio fallback without false positives on unrelated music mentions', () => {
    const bioMatch = discoverFediScrobbleProfile([], {
      note: '<p>FediScrobble: <a href="https://music.example.org/@bob">music.example.org/@bob</a></p>',
    })
    expect(bioMatch).toEqual({
      origin: 'https://music.example.org',
      handle: 'bob',
      profileUrl: 'https://music.example.org/users/bob',
      verified: false,
      source: 'bio',
    })

    const unrelated = discoverFediScrobbleProfile([], {
      note: '<p>I love music! Follow <a href="https://mastodon.social/@band">@band</a></p>',
    })
    expect(unrelated).toBeNull()

    const requireVerified = discoverFediScrobbleProfile([], {
      note: '<p><a href="https://fediscrobble.app/@bob">fediscrobble.app/@bob</a></p>',
      requireVerified: true,
    })
    expect(requireVerified).toBeNull()
  })

  it('never queries direct messages', () => {
    expect(shouldShowPostListeningPill({ visibility: 'direct' })).toBe(false)
    expect(shouldShowPostListeningPill({ visibility: 'public' })).toBe(true)
    expect(shouldShowPostListeningPill({ visibility: 'unlisted' })).toBe(true)
  })

  it('coalesces concurrent timeline lookups into a single batched POST and sanitizes URLs', async () => {
    const mockFetch = vi.fn<typeof fetch>(async () => new Response(
      JSON.stringify({
        actor: { url: 'https://fediscrobble.app/users/alice' },
        results: {
          '2026-12-08T15:00:00Z': {
            matched: true,
            live: false,
            track: 'Digital Bath',
            artist: 'Deftones',
            album: 'White Pony',
            cover_url: 'javascript:alert(1)',
            listened_at: '2026-12-08T14:59:00Z',
            delta_seconds: 60,
            url: 'javascript:alert(2)',
          },
          '2026-12-08T14:00:00Z': null,
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    ))

    const client = new FediScrobbleClient({ fetchImpl: mockFetch, batchDelayMs: 5 })
    const profile = { origin: 'https://fediscrobble.app', handle: 'alice' }

    const [t1, t2] = await Promise.all([
      client.getListeningAt(profile, '2026-12-08T15:00:00Z'),
      client.getListeningAt(profile, '2026-12-08T14:00:00Z'),
    ])

    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(t1?.artist).toBe('Deftones')
    expect(t1?.track).toBe('Digital Bath')
    expect(t1?.url).toBe('https://fediscrobble.app/users/alice')
    expect(t1?.cover_url).toBeNull()
    expect(t2).toBeNull()

    // Cached repeat call triggers zero additional fetches
    const cached = await client.getListeningAt(profile, '2026-12-08T15:00:00Z')
    expect(cached?.track).toBe('Digital Bath')
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  it('backs off per origin after network failures', async () => {
    const mockFetch = vi.fn<typeof fetch>(async () => {
      throw new Error('ECONNREFUSED')
    })

    const client = new FediScrobbleClient({
      fetchImpl: mockFetch,
      batchDelayMs: 1,
      originBackoffMs: 60_000,
    })
    const profile = { origin: 'https://offline.example.test', handle: 'alice' }

    expect(await client.getNowPlaying(profile)).toBeNull()
    expect(await client.getNowPlaying(profile)).toBeNull()
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })
})
