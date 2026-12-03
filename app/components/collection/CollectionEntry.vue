<script setup lang="ts">
import type { mastodon } from 'masto'
import { useForm } from 'slimeform'

const emit = defineEmits<{
  (e: 'collectionRemoved', id: string): void
}>()
const collection = defineModel<mastodon.v1.Collection>({ required: true })

const { t } = useI18n()
const client = useMastoClient()

const { form, isDirty, submitter, reset } = useForm({
  form: () => ({ id: collection.value.id, name: collection.value.name }),
})

const isEditing = ref<boolean>(false)
const deleting = ref<boolean>(false)
const actionError = ref<string | undefined>(undefined)

const input = ref<HTMLInputElement>()
const editBtn = ref<HTMLButtonElement>()
const deleteBtn = ref<HTMLButtonElement>()

async function prepareEdit() {
  isEditing.value = true
  actionError.value = undefined
  await nextTick()
  input.value?.focus()
}
async function cancelEdit() {
  isEditing.value = false
  actionError.value = undefined

  await nextTick()
  reset()
  editBtn.value?.focus()
}

const { submit, submitting } = submitter(async () => {
  try {
    const { collection: updatedCollection } = await client.v1.collections.$select(form.id).update({
      name: form.name,
    })
    collection.value = updatedCollection
    cancelEdit()
  }
  catch (err) {
    console.error(err)
    actionError.value = (err as Error).message
    await nextTick()
    input.value?.focus()
  }
})

async function removeCollection() {
  if (deleting.value)
    return

  const confirmDelete = await openConfirmDialog({
    title: t('confirm.delete_collection.title'),
    description: t('confirm.delete_collection.description', [collection.value.name]),
    confirm: t('confirm.delete_collection.confirm'),
    cancel: t('confirm.delete_collection.cancel'),
  })

  deleting.value = true
  actionError.value = undefined
  await nextTick()

  if (confirmDelete.choice === 'confirm') {
    await nextTick()
    try {
      await client.v1.collections.$select(collection.value.id).remove()
      emit('collectionRemoved', collection.value.id)
    }
    catch (err) {
      console.error(err)
      actionError.value = (err as Error).message
      await nextTick()
      deleteBtn.value?.focus()
    }
    finally {
      deleting.value = false
    }
  }
  else {
    deleting.value = false
  }
}

async function clearError() {
  actionError.value = undefined
  await nextTick()
  if (isEditing.value)
    input.value?.focus()
  else
    deleteBtn.value?.focus()
}

onDeactivated(cancelEdit)
</script>

<template>
  <form
    hover:bg-active flex justify-between items-center gap-x-2
    :aria-describedby="actionError ? `action-collection-error-${collection.id}` : undefined"
    :class="actionError ? 'border border-base border-rounded rounded-be-is-0 rounded-be-ie-0 border-b-unset border-$c-danger-active' : null"
    @submit.prevent="submit"
  >
    <div
      v-if="isEditing"
      bg-base border="~ base" h10 m2 ps-1 pe-4 rounded-3 w-full flex="~ row"
      items-center relative focus-within:box-shadow-outline gap-3
    >
      <CommonTooltip :content="$t('collection.cancel_edit')">
        <button
          type="button"
          rounded-full text-sm p2 transition-colors
          hover:text-primary
          @click="cancelEdit()"
        >
          <span block text-current i-ri:close-fill />
        </button>
      </CommonTooltip>
      <input
        ref="input"
        v-model="form.name"
        maxlength="40"
        rounded-3 w-full bg-transparent
        outline="focus:none" pe-4 pb="1px"
        flex-1 placeholder-text-secondary
        @keydown.esc="cancelEdit()"
      >
    </div>
    <NuxtLink v-else :to="getCollectionRoute(collection)" block grow p4 flex="~ row" items-center gap-3>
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
    </NuxtLink>
    <div mr4 flex gap2>
      <CommonTooltip v-if="isEditing" :content="$t('collection.save')">
        <button
          type="submit"
          text-sm p2 border-1 transition-colors
          border-dark hover:text-primary
          btn-action-icon
          :disabled="deleting || !isDirty || submitting"
        >
          <span v-if="submitting" aria-hidden="true" block animate-spin preserve-3d class="rtl-flip">
            <span block i-ri:loader-2-fill aria-hidden="true" />
          </span>
          <span v-else block text-current i-ri:save-2-fill class="rtl-flip" />
        </button>
      </CommonTooltip>
      <CommonTooltip v-else :content="$t('collection.edit')">
        <button
          ref="editBtn"
          type="button"
          text-sm p2 border-1 transition-colors
          border-dark hover:text-primary
          btn-action-icon
          @click.prevent="prepareEdit"
        >
          <span block text-current i-ri:edit-2-line class="rtl-flip" />
        </button>
      </CommonTooltip>
      <CommonTooltip :content="$t('collection.delete')">
        <button
          ref="deleteBtn"
          type="button"
          text-sm p2 border-1 transition-colors
          border-dark hover:text-primary
          btn-action-icon
          :disabled="isEditing"
          @click.prevent="removeCollection"
        >
          <span v-if="deleting" aria-hidden="true" block animate-spin preserve-3d class="rtl-flip">
            <span block i-ri:loader-2-fill aria-hidden="true" />
          </span>
          <span v-else block text-current i-ri:delete-bin-2-line class="rtl-flip" />
        </button>
      </CommonTooltip>
    </div>
  </form>
  <CommonErrorMessage
    v-if="actionError"
    :id="`action-collection-error-${collection.id}`"
    :described-by="`action-collection-failed-${collection.id}`"
    class="rounded-bs-is-0 rounded-bs-ie-0 border-t-dashed m-b-2"
  >
    <header :id="`action-collection-failed-${collection.id}`" flex justify-between>
      <div flex items-center gap-x-2 font-bold>
        <div aria-hidden="true" i-ri:error-warning-fill />
        <p>{{ $t(`collection.${isEditing ? 'edit_error' : 'delete_error'}`) }}</p>
      </div>
      <CommonTooltip placement="bottom" :content="$t('collection.clear_error')">
        <button
          flex rounded-4 p1 hover:bg-active cursor-pointer transition-100 :aria-label="$t('collection.clear_error')"
          @click="clearError"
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
</template>
