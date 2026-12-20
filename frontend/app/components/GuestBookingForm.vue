<script setup lang="ts">
// The guest data of a Бронирование. Field errors are the server's (422), shown under their fields;
// an error of the whole request is shown above the fields.
export interface GuestDetails {
  guestName: string
  guestEmail: string
  guestTopic: string
  guestComment: string
}

defineProps<{
  fieldErrors: Partial<Record<keyof GuestDetails, string>>
  error: string | null
  submitting: boolean
}>()
const emit = defineEmits<{ submit: []; edit: [field: keyof GuestDetails] }>()
const details = defineModel<GuestDetails>({ required: true })

// The server trims the topic and counts characters (not UTF-16 units); the counter follows the same rule.
const topicLength = computed(() => [...details.value.guestTopic.trim()].length)
</script>

<template>
  <form class="grid gap-4" novalidate aria-label="Данные Гостя" @submit.prevent="emit('submit')">
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="error"
      role="alert"
    />
    <UFormField label="Имя" name="guestName" required :error="fieldErrors.guestName">
      <UInput
        v-model="details.guestName"
        class="w-full"
        autocomplete="name"
        maxlength="100"
        @update:model-value="emit('edit', 'guestName')"
      />
    </UFormField>
    <UFormField label="Email" name="guestEmail" required :error="fieldErrors.guestEmail">
      <UInput
        v-model="details.guestEmail"
        class="w-full"
        type="email"
        autocomplete="email"
        maxlength="254"
        @update:model-value="emit('edit', 'guestEmail')"
      />
    </UFormField>
    <UFormField label="Тема встречи" name="guestTopic" required :error="fieldErrors.guestTopic">
      <UInput
        v-model="details.guestTopic"
        class="w-full"
        @update:model-value="emit('edit', 'guestTopic')"
      />
      <template #help>
        <span :class="topicLength > 100 ? 'text-error' : ''">{{ topicLength }} / 100</span>
      </template>
    </UFormField>
    <UFormField
      label="Комментарий"
      name="guestComment"
      hint="Необязательно"
      :error="fieldErrors.guestComment"
    >
      <UTextarea
        v-model="details.guestComment"
        class="w-full"
        :rows="3"
        maxlength="1000"
        @update:model-value="emit('edit', 'guestComment')"
      />
    </UFormField>
    <UButton type="submit" size="lg" block :loading="submitting">Забронировать</UButton>
  </form>
</template>
