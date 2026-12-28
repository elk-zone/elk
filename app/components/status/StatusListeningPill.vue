<script setup lang="ts">
import type { mastodon } from 'masto'

const props = defineProps<{
  status: mastodon.v1.Status
}>()

const track = useStatusListeningTrack(() => props.status)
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
      border="~ base"
      bg-card
      ps-1.5
      pe-2.5
      py-0.5
      text-xs
      text-secondary
      transition-colors
      hover="border-primary text-primary"
      @click.stop
    >
      <img
        v-if="showArtwork"
        :src="track.cover_url!"
        alt=""
        loading="lazy"
        w-4
        h-4
        rounded-full
        object-cover
        shrink-0
        @error="coverFailed = true"
      >
      <span v-else i-ri:music-2-line text-primary shrink-0 aria-hidden="true" />
      <span truncate>
        <span op-75>{{ $t('status.listening_to') }}: </span>
        <span font-semibold text-base>{{ track.artist }}</span>
        <span op-60> — </span>
        <span>{{ track.track }}</span>
      </span>
    </NuxtLink>
  </div>
</template>
