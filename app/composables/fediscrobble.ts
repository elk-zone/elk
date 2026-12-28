import type { mastodon } from 'masto'
import type { MaybeRefOrGetter } from 'vue'
import type { ListeningTrack } from '~/utils/fediscrobble'

export function useStatusListeningTrack(status: MaybeRefOrGetter<mastodon.v1.Status>) {
  const enabled = usePreferences('experimentalFediScrobble')
  const track = ref<ListeningTrack | null>(null)

  watchEffect((onCleanup) => {
    let cancelled = false
    onCleanup(() => {
      cancelled = true
    })

    if (!import.meta.client || !enabled.value) {
      track.value = null
      return
    }

    const current = toValue(status)
    if (!shouldShowPostListeningPill(current)) {
      track.value = null
      return
    }

    const profile = discoverFediScrobbleProfile(current.account.fields, {
      note: current.account.note,
    })
    if (!profile) {
      track.value = null
      return
    }

    fediScrobbleClient.getListeningAt(profile, current.createdAt).then((result) => {
      if (!cancelled)
        track.value = result
    })
  })

  return track
}

export function useAccountNowPlaying(account: MaybeRefOrGetter<mastodon.v1.Account>) {
  const enabled = usePreferences('experimentalFediScrobble')
  const track = ref<ListeningTrack | null>(null)

  watchEffect((onCleanup) => {
    let cancelled = false
    onCleanup(() => {
      cancelled = true
    })

    if (!import.meta.client || !enabled.value) {
      track.value = null
      return
    }

    const current = toValue(account)
    const profile = discoverFediScrobbleProfile(current.fields, {
      note: current.note,
    })
    if (!profile) {
      track.value = null
      return
    }

    fediScrobbleClient.getNowPlaying(profile).then((result) => {
      if (!cancelled)
        track.value = result
    })
  })

  return track
}
