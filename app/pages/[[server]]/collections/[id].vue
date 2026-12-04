<script setup lang="ts">
import type { mastodon } from 'masto'

definePageMeta({
  name: 'collection',
})

const { t } = useI18n()
const params = useRoute().params
const collectionId = computed(() => params.id as string)

const client = useMastoClient()

const collectionsNotSupported = ref(false)

const { data: collectionData } = await useAsyncData<mastodon.v1.CollectionWithAccounts | null>(
  () => `collection-${collectionId.value}`,
  () => client.v1.collections.$select(collectionId.value).fetch().catch(() => {
    collectionsNotSupported.value = true
    return null
  }),
  { immediate: import.meta.client, default: () => shallowRef() },
)

const accounts = computed(() => collectionData.value?.accounts ?? [])
const collection = computed(() => collectionData.value?.collection)
const ownerAccount = computed(() => accounts.value.find(account => account.id === collection.value?.accountId) ?? accounts.value[0])
const memberAccounts = computed(() => accounts.value.filter(account => account.id !== ownerAccount.value?.id))
const isOwner = computed(() => collection.value?.accountId === currentUser.value?.account?.id)

const query = ref('')
const { accounts: searchAccounts, loading: searchLoading } = useSearch(query)
const results = computed(() => query.value.trim().length === 0 ? [] : searchAccounts.value)

const actionError = ref<string | undefined>(undefined)
const actionBusy = ref(false)
const isAtLimit = computed(() => (collection.value?.itemCount ?? 0) >= 25)

function getItem(accountId: string) {
  return collection.value?.items.find(item => item.accountId === accountId)
}

function isInCollection(accountId: string) {
  return !!getItem(accountId)
}

function addBlockedReason(account: mastodon.v1.Account) {
  const policy = account.featureApproval?.current_user
  if (policy === 'denied' || policy === 'unknown') {
    return t('collection.cannot_feature')
  }
  if (isAtLimit.value) {
    return t('collection.limit_reached')
  }
  return null
}

async function addAccount(account: mastodon.v1.Account) {
  if (actionBusy.value || !collectionData.value) {
    return
  }

  actionBusy.value = true
  actionError.value = undefined
  try {
    const { collectionItem } = await client.v1.collections.$select(collectionId.value).items.create({
      accountId: account.id,
    })
    collectionData.value = {
      ...collectionData.value,
      accounts: [...collectionData.value.accounts, account],
      collection: {
        ...collectionData.value.collection,
        itemCount: collectionData.value.collection.itemCount + 1,
        items: [...collectionData.value.collection.items, collectionItem],
      },
    }
    query.value = ''
  }
  catch (err) {
    console.error(err)
    actionError.value = (err as Error).message
  }
  finally {
    actionBusy.value = false
  }
}

async function removeAccount(account: mastodon.v1.Account) {
  const item = getItem(account.id)
  if (actionBusy.value || !item || !collectionData.value) {
    return
  }

  actionBusy.value = true
  actionError.value = undefined
  try {
    await client.v1.collections.$select(collectionId.value).items.$select(item.id).remove()
    collectionData.value = {
      ...collectionData.value,
      accounts: collectionData.value.accounts.filter(a => a.id !== account.id),
      collection: {
        ...collectionData.value.collection,
        itemCount: Math.max(0, collectionData.value.collection.itemCount - 1),
        items: collectionData.value.collection.items.filter(i => i.id !== item.id),
      },
    }
  }
  catch (err) {
    console.error(err)
    actionError.value = (err as Error).message
  }
  finally {
    actionBusy.value = false
  }
}

useHydratedHead({
  title: t('nav.collections'),
})
</script>

<template>
  <MainContent back>
    <template #title>
      <MainTitle>
        {{ t('nav.collections') }}
      </MainTitle>
    </template>

    <template v-if="collectionsNotSupported">
      <CommonNotFound>
        {{ $t('error.collections_not_supported') }}
      </CommonNotFound>
    </template>
    <template v-else-if="!collectionData">
      <CommonNotFound>
        {{ $t('error.collection_not_found') }}
      </CommonNotFound>
    </template>
    <template v-else-if="collection">
      <div p-4 border="b base" space-y-3>
        <div flex items-center gap-2 text-start text-lg font-bold>
          {{ collection.name }}
        </div>

        <div v-if="ownerAccount" flex items-center gap-2 text-sm text-secondary>
          <span mr5>{{ $t('collection.created_by') }}</span>
          <AccountInlineInfo :account="ownerAccount" class="pl1" />
        </div>

        <div flex text-sm text-secondary gap-4>
          <span>{{ $t('collection.item_count', [collection.itemCount]) }}</span>
        </div>

        <div v-if="collection.description" text-secondary>
          {{ collection.description }}
        </div>

        <div v-if="collection.tag" flex items-center gap-2>
          <NuxtLink :to="getTagRoute(collection.tag.name)" text-primary text-sm font-bold hover:underline>
            #{{ collection.tag.name }}
          </NuxtLink>
        </div>
      </div>

      <div v-if="isOwner" relative group>
        <form
          border="t base"
          p-4 w-full
          flex="~ wrap" relative gap-3
          @submit.prevent
        >
          <div
            bg-base border="~ base" flex-1 h10 ps-1 pe-4 rounded-2 w-full flex="~ row"
            items-center relative focus-within:box-shadow-outline gap-3
            ps-4
          >
            <div i-ri:search-2-line pointer-events-none text-secondary mt="1px" class="rtl-flip" />
            <input
              v-model="query"
              bg-transparent
              outline="focus:none"
              ps-3
              rounded-3
              pb="1px"
              h-full
              w-full
              placeholder-text-secondary
              :placeholder="$t('collection.search_placeholder')"
              @keydown.esc.prevent="query = ''"
              @keydown.enter.prevent
            >
            <button v-if="query.length" type="button" btn-action-icon text-secondary @click="query = ''">
              <span aria-hidden="true" class="i-ri:close-line" />
            </button>
          </div>
        </form>

        <div left-0 top-18 absolute w-full z-10 group-focus-within="pointer-events-auto visible" invisible pointer-events-none>
          <div w-full bg-base border="~ dark" rounded-3 max-h-100 overflow-auto :class="results.length === 0 ? 'py2' : null">
            <span v-if="query.trim().length === 0" block text-center text-sm text-secondary>
              {{ $t('collection.search_desc') }}
            </span>
            <template v-else-if="!searchLoading">
              <div
                v-for="result in results"
                :key="result.id"
                flex
                border="b base"
                py2 px4
                hover:bg-active justify-between transition-100 items-center
              >
                <AccountInfo :account="result.data" />
                <CommonTooltip
                  :content="isInCollection(result.data.id)
                    ? $t('collection.remove_account')
                    : addBlockedReason(result.data) ?? $t('collection.add_account')"
                >
                  <button
                    text-sm p2 border-1 transition-colors
                    border-dark
                    btn-action-icon
                    bg-base
                    :disabled="actionBusy || (!isInCollection(result.data.id) && !!addBlockedReason(result.data))"
                    :hover="isInCollection(result.data.id) ? 'text-red' : 'text-green'"
                    @click="isInCollection(result.data.id) ? removeAccount(result.data) : addAccount(result.data)"
                  >
                    <span :class="isInCollection(result.data.id) ? 'i-ri:check-line' : 'i-ri:add-line'" />
                  </button>
                </CommonTooltip>
              </div>
              <span v-if="results.length === 0" block text-center text-sm text-secondary>
                {{ $t('search.search_empty') }}
              </span>
            </template>
            <div v-else>
              <SearchResultSkeleton />
              <SearchResultSkeleton />
              <SearchResultSkeleton />
            </div>
          </div>
        </div>
      </div>

      <CommonErrorMessage
        v-if="actionError"
        id="collection-action-error"
        described-by="collection-action-failed"
        class="rounded-bs-is-0 rounded-bs-ie-0 border-t-dashed m-b-2"
      >
        <header id="collection-action-failed" flex justify-between>
          <div flex items-center gap-x-2 font-bold>
            <div aria-hidden="true" i-ri:error-warning-fill />
            <p>{{ $t('collection.action_error') }}</p>
          </div>
          <CommonTooltip placement="bottom" :content="$t('collection.clear_error')">
            <button
              flex rounded-4 p1 hover:bg-active cursor-pointer transition-100 :aria-label="$t('collection.clear_error')"
              @click="actionError = undefined"
            >
              <span aria-hidden="true" w="1.75em" h="1.75em" i-ri:close-line />
            </button>
          </CommonTooltip>
        </header>
        <ol ps-2 sm:ps-1>
          <li flex="~ col sm:row" gap-y-1 sm:gap-x-2>
            <strong sr-only>{{ $t('collection.error_prefix') }}</strong>
            <span>{{ actionError }}</span>
          </li>
        </ol>
      </CommonErrorMessage>

      <div v-if="memberAccounts.length > 0" divide-y divide="$c-border">
        <div
          v-for="account in memberAccounts"
          :key="account.id"
          py3 px4 space-y-2
        >
          <div flex justify-between items-center>
            <AccountInfo
              :account="account"
              hover-card
              as="router-link"
              shrink overflow-hidden
              :to="getAccountRoute(account)"
            />
            <div flex items-center gap-2>
              <span v-if="getItem(account.id)?.state === 'pending'" text-xs text-secondary>
                {{ $t('collection.pending') }}
              </span>
              <AccountFollowButton :account="account" />
              <CommonTooltip v-if="isOwner" :content="$t('collection.remove_account')" hover="text-red">
                <button
                  text-sm p2 border-1 transition-colors
                  border-dark
                  btn-action-icon
                  bg-base
                  :disabled="actionBusy"
                  @click="removeAccount(account)"
                >
                  <span aria-hidden="true" i-ri:user-minus-line />
                </button>
              </CommonTooltip>
            </div>
          </div>
          <div v-if="account.note" text-sm text-secondary>
            <ContentRich
              :content="account.note" :emojis="account.emojis"
            />
          </div>
        </div>
      </div>
      <div v-else p-4 text-secondary text-sm text-center>
        {{ $t('collection.empty') }}
      </div>
    </template>
  </MainContent>
</template>
