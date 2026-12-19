<script setup lang="ts">
import type { FormError } from '@nuxt/ui'
import { createMeetingType, type MeetingType } from '~/api/generated'

// Creation of a Тип встречи. The browser checks the fields by the server's rules only when a field loses
// focus and on submit, not while it is edited; the server's 422 errors land on their fields, any other
// failure above the buttons with the input kept. The identifier follows the name until the owner edits it.
const emit = defineEmits<{ created: [meetingType: MeetingType]; cancel: [] }>()

const DURATION_PRESETS = [15, 30, 45, 60, 90]

const fields = reactive<MeetingTypeFields>({
  id: '',
  name: '',
  description: '',
  durationMinutes: 30,
})
const idEdited = ref(false)
const submitting = ref(false)
const submitError = ref<string | null>(null)
const form = useTemplateRef('form')

watch(
  () => fields.name,
  (name) => {
    if (!idEdited.value) fields.id = identifierFromName(name)
  },
)

const validate = (state: Partial<MeetingTypeFields>): FormError[] =>
  validateMeetingTypeFields({
    id: state.id ?? '',
    name: state.name ?? '',
    description: state.description ?? '',
    durationMinutes: state.durationMinutes ?? undefined,
  })

const isField = (name: string): name is MeetingTypeFieldName =>
  name === 'id' || name === 'name' || name === 'description' || name === 'durationMinutes'

const submit = async () => {
  if (submitting.value) return
  submitting.value = true
  submitError.value = null
  try {
    const { data: created, error } = await createMeetingType({
      body: {
        id: fields.id.trim(),
        name: fields.name,
        durationMinutes: fields.durationMinutes ?? 0,
        ...(fields.description.trim() ? { description: fields.description } : {}),
      },
    })
    if (created) {
      emit('created', created)
      return
    }
    const fieldErrors = Object.entries(
      error?.code === 'validation_failed' ? (error.errors ?? {}) : {},
    )
      .filter(([name]) => isField(name))
      .map(([name, messages]) => ({ name, message: messages[0] ?? '' }))
    if (fieldErrors.length > 0) form.value?.setErrors(fieldErrors)
    else submitError.value = requestErrorMessage(error)
  } catch {
    submitError.value = REQUEST_FAILED
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <UForm
    ref="form"
    :state="fields"
    :validate="validate"
    :validate-on="['blur']"
    class="grid gap-4"
    aria-label="Новый тип встречи"
    @submit="submit"
  >
    <UFormField label="Название" name="name" required help="До 100 символов. Его видят Гости.">
      <UInput v-model="fields.name" class="w-full" placeholder="Например, Консультация" autofocus />
    </UFormField>

    <UFormField
      label="Идентификатор"
      name="id"
      required
      :help="
        idEdited
          ? 'Строчные латинские буквы, цифры и дефис, 3–64 символа. После создания изменить нельзя.'
          : 'Подставлен из названия — можно изменить. После создания изменить нельзя.'
      "
    >
      <UInput
        v-model="fields.id"
        class="w-full"
        placeholder="consultation"
        :ui="{ base: 'pl-15' }"
        @input="idEdited = true"
      >
        <template #leading>
          <span class="text-sm text-muted" aria-hidden="true">/book/</span>
        </template>
      </UInput>
    </UFormField>

    <UFormField label="Длительность, минут" name="durationMinutes" required help="От 5 до 720.">
      <div class="flex flex-wrap items-center gap-2">
        <UInputNumber
          v-model="fields.durationMinutes"
          :min="1"
          :step="5"
          :step-snapping="false"
          class="w-36"
        />
        <UButton
          v-for="minutes in DURATION_PRESETS"
          :key="minutes"
          size="xs"
          color="neutral"
          :variant="fields.durationMinutes === minutes ? 'solid' : 'soft'"
          :aria-label="`${minutes} минут`"
          :aria-pressed="fields.durationMinutes === minutes"
          @click="fields.durationMinutes = minutes"
        >
          {{ minutes }}
        </UButton>
      </div>
    </UFormField>

    <UFormField label="Описание" name="description" hint="Необязательно">
      <UTextarea v-model="fields.description" class="w-full" :rows="3" autoresize />
      <template #help>
        <span :class="fields.description.length > 1000 ? 'text-error' : ''">
          {{ fields.description.length }} / 1000
        </span>
      </template>
    </UFormField>

    <UAlert
      v-if="submitError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="submitError"
      role="alert"
    />

    <div class="flex gap-2">
      <UButton type="submit" :loading="submitting">Создать</UButton>
      <UButton variant="ghost" color="neutral" @click="emit('cancel')">Отмена</UButton>
    </div>
  </UForm>
</template>
