import { describe, expect, it } from 'vitest'
import { mentionHost } from '~/composables/misc'

describe('mentionHost', () => {
  it('keeps a real subdomain', () => {
    expect(mentionHost('social.instance.com')).toBe('social.instance.com')
  })

  it('treats the mobile m. host as the instance', () => {
    expect(mentionHost('m.webtoo.ls')).toBe('webtoo.ls')
    expect(mentionHost('m.social.instance.com')).toBe('social.instance.com')
  })

  it('leaves a two-label host unchanged', () => {
    expect(mentionHost('mastodon.social')).toBe('mastodon.social')
  })
})
