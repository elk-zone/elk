<script setup lang="ts">
import type { mastodon } from 'masto'

const props = defineProps<{
  account: mastodon.v1.Account
}>()

const track = useAccountNowPlaying(() => props.account)
const enableDataSaving = usePreferences('enableDataSaving')
const coverFailed = ref(false)

watch(() => track.value?.cover_url, () => {
  coverFailed.value = false
})

const showArtwork = computed(() => !enableDataSaving.value && !!track.value?.cover_url && !coverFailed.value)
const tooltip = computed(() => {
  if (!track.value?.artist || !track.value?.track)
    return ''
  const base = `${track.value.artist} — ${track.value.track}`
  return track.value.album ? `${base} (${track.value.album})` : base
})
</script>

<template>
  <div v-if="track && track.artist && track.track" pt-1>
    <NuxtLink
      external
      target="_blank"
      rel="noopener noreferrer"
      :to="track.url"
      :title="tooltip"
      inline-flex
      items-center
      gap-1.5
      max-w-full
      rounded-full
      border="~ primary/40"
      bg-card
      ps-1.5
      pe-3
      py-0.5
      text-xs
      text-base
      transition-colors
      hover="border-primary text-primary"
    >
      <img
        v-if="showArtwork"
        :src="track.cover_url!"
        alt=""
        loading="lazy"
        w-4.5
        h-4.5
        rounded-full
        object-cover
        shrink-0
        @error="coverFailed = true"
      >
      <span v-else i-ri:music-2-line text-primary shrink-0 aria-hidden="true" />
      <span truncate>
        <span text-primary font-semibold>{{ $t('account.listening_now') }} · </span>
        <span font-semibold>{{ track.artist }}</span>
        <span op-60> — </span>
        <span>{{ track.track }}</span>
      </span>
    </NuxtLink>
  </div>
</template>
