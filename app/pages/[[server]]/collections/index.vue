<script setup lang="ts">
import type { mastodon } from 'masto'

type CollectionsTab = 'my_collections' | 'in_collections'

definePageMeta({
  middleware: 'auth',
})

const { t } = useI18n()
const client = useMastoClient()
const accountId = currentUser.value?.account?.id

const tab = ref<CollectionsTab>('my_collections')
const tabOptions: { name: CollectionsTab, display: string }[] = [
  { name: 'my_collections', display: t('tab.my_collections') },
  { name: 'in_collections', display: t('tab.in_collections') },
]

const collectionsData = ref<mastodon.v1.Collections | null>(null)
const inCollectionsData = ref<mastodon.v1.Collections | null>(null)
const collectionsNotSupported = ref(false)
if (accountId) {
  const [collectionsResult, inCollectionsResult] = await Promise.allSettled([
    client.v1.accounts.$select(accountId).collections.list(),
    client.v1.accounts.$select(accountId).inCollections.list(),
  ])
  if (collectionsResult.status === 'fulfilled') {
    collectionsData.value = collectionsResult.value
  }
  else {
    collectionsNotSupported.value = true
  }
  if (inCollectionsResult.status === 'fulfilled') {
    inCollectionsData.value = inCollectionsResult.value
  }
}

const activeCollections = computed(() =>
  tab.value === 'my_collections' ? collectionsData.value?.collections : inCollectionsData.value?.collections,
)

const inputRef = ref<HTMLInputElement>()
const actionError = ref<string | undefined>(undefined)
const busy = ref(false)
const createText = ref('')
const enableSubmit = computed(() => createText.value.trim().length > 0)

async function createCollection() {
  if (busy.value || !enableSubmit.value) {
    return
  }

  busy.value = true
  actionError.value = undefined
  await nextTick()
  try {
    const { collection } = await client.v1.collections.create({
      name: createText.value.trim(),
      sensitive: false,
      discoverable: true,
    })
    if (collectionsData.value) {
      collectionsData.value = {
        ...collectionsData.value,
        collections: [...collectionsData.value.collections, collection],
      }
    }
    createText.value = ''
  }
  catch (err) {
    console.error(err)
    actionError.value = (err as Error).message
    await nextTick()
    inputRef.value?.focus()
  }
  finally {
    busy.value = false
  }
}

function clearError(focusInput: boolean) {
  actionError.value = undefined
  if (focusInput) {
    nextTick(() => inputRef.value?.focus())
  }
}

function updateEntry(collection: mastodon.v1.Collection) {
  if (!collectionsData.value) {
    return
  }

  collectionsData.value = {
    ...collectionsData.value,
    collections: collectionsData.value.collections.map(c => c.id === collection.id ? collection : c),
  }
}

function removeEntry(id: string) {
  if (!collectionsData.value) {
    return
  }

  collectionsData.value = {
    ...collectionsData.value,
    collections: collectionsData.value.collections.filter(c => c.id !== id),
  }
}
</script>

<template>
  <div>
    <div flex w-full items-center lg:text-lg>
      <button
        v-for="option in tabOptions"
        :key="option.name"
        flex flex-auto cursor-pointer px3 m1 rounded transition-all
        hover:bg-active transition-100
        @click="tab = option.name"
      >
        <span
          mxa px4 py3 text-center border-b-3
          :class="tab === option.name ? 'font-bold border-primary' : 'op50 border-transparent'"
        >{{ option.display }}</span>
      </button>
    </div>

    <div v-if="activeCollections?.length" divide-y divide="$c-border">
      <template v-if="tab === 'my_collections'">
        <CollectionEntry
          v-for="collection in activeCollections"
          :key="collection.id"
          :model-value="collection"
          @update:model-value="updateEntry"
          @collection-removed="removeEntry"
        />
      </template>
      <template v-else>
        <NuxtLink
          v-for="collection in activeCollections"
          :key="collection.id"
          :to="{
            name: 'collection',
            params: { server: currentServer, id: collection.id },
          }"
          block p-4 hover:bg-active transition-100
        >
          <div flex items-center gap-3>
            <div i-ri:shapes-line text-xl shrink-0 text-secondary />
            <div flex="~ col" min-w-0>
              <div font-bold truncate>
                {{ collection.name }}
              </div>
              <div v-if="collection.description" text-sm text-secondary truncate>
                {{ collection.description }}
              </div>
              <div text-sm text-secondary>
                <CommonLocalizedNumber keypath="collection.item_count" :count="collection.itemCount" />
              </div>
            </div>
          </div>
        </NuxtLink>
      </template>
    </div>
    <div v-else-if="collectionsNotSupported" p-4 text-secondary text-sm text-center>
      {{ $t('error.collections_not_supported') }}
    </div>
    <div v-else p-4 text-secondary text-sm text-center>
      {{ $t('collection.no_collections') }}
    </div>

    <form
      v-if="tab === 'my_collections' && !collectionsNotSupported"
      border="t base"
      p-4 w-full
      flex="~ wrap" relative gap-3
      :aria-describedby="actionError ? 'create-collection-error' : undefined"
      :class="actionError ? 'border border-base border-rounded rounded-be-is-0 rounded-be-ie-0 border-b-unset border-$c-danger-active' : null"
      @submit.prevent="createCollection"
    >
      <div
        bg-base border="~ base" flex-1 h10 ps-1 pe-4 rounded-2 w-full flex="~ row"
        items-center relative focus-within:box-shadow-outline gap-3
      >
        <input
          ref="inputRef"
          v-model="createText"
          bg-transparent
          outline="focus:none"
          px-4
          pb="1px"
          flex-1
          placeholder-text-secondary
          maxlength="40"
          :placeholder="$t('collection.name_placeholder')"
          @keypress.enter="createCollection"
        >
      </div>
      <div flex="~ col" gap-y-4 gap-x-2 sm="~ justify-between flex-row">
        <button flex="~ row" gap-x-2 items-center btn-solid :disabled="!enableSubmit || busy">
          <span v-if="busy" aria-hidden="true" block animate-spin preserve-3d class="rtl-flip">
            <span block i-ri:loader-2-fill aria-hidden="true" />
          </span>
          <span v-else aria-hidden="true" block i-ri:add-line class="rtl-flip" />
          {{ $t('collection.create') }}
        </button>
      </div>
    </form>
    <CommonErrorMessage
      v-if="actionError"
      id="create-collection-error"
      described-by="create-collection-failed"
      class="rounded-bs-is-0 rounded-bs-ie-0 border-t-dashed m-b-2"
    >
      <header id="create-collection-failed" flex justify-between>
        <div flex items-center gap-x-2 font-bold>
          <div aria-hidden="true" i-ri:error-warning-fill />
          <p>{{ $t('collection.create_failed') }}</p>
        </div>
        <CommonTooltip placement="bottom" :content="$t('list.clear_error')">
          <button
            flex rounded-4 p1 hover:bg-active cursor-pointer transition-100 :aria-label="$t('list.clear_error')"
            @click="clearError(true)"
          >
            <span aria-hidden="true" w="1.75em" h="1.75em" i-ri:close-line />
          </button>
        </CommonTooltip>
      </header>
      <ol ps-2 sm:ps-1>
        <li flex="~ col sm:row" gap-y-1 sm:gap-x-2>
          <strong sr-only>{{ $t('list.error_prefix') }}</strong>
          <span>{{ actionError }}</span>
        </li>
      </ol>
    </CommonErrorMessage>
  </div>
</template>
