<script setup lang="ts">
import { listMeetingTypes, type MeetingType } from '~/api/generated'

useHead({ title: 'Типы встреч' })

const {
  data: meetingTypes,
  status,
  refresh,
} = useLazyAsyncData(
  'owner-meeting-types',
  async () => (await listMeetingTypes({ throwOnError: true })).data.items,
)

const creating = ref(false)
const createdId = ref<string | null>(null)
const toast = useToast()

const onCreated = (meetingType: MeetingType) => {
  // A new meeting type always joins the end of the list.
  meetingTypes.value = [...(meetingTypes.value ?? []), meetingType]
  createdId.value = meetingType.id
  creating.value = false
  toast.add({
    title: 'Тип встречи создан',
    description: meetingType.name,
    color: 'success',
    icon: 'i-lucide-circle-check',
    actions: [
      {
        label: 'Страница для Гостей',
        to: `/book/${meetingType.id}`,
        color: 'neutral',
        variant: 'outline',
      },
    ],
  })
}
</script>

<template>
  <div>
    <OwnerTabs />

    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-bold tracking-tight text-highlighted">Типы встреч</h1>
      <UButton icon="i-lucide-plus" @click="creating = true">Создать тип встречи</UButton>
    </div>

    <div
      v-if="status === 'pending' || status === 'idle'"
      class="grid gap-3"
      aria-busy="true"
      aria-label="Загрузка типов встреч"
    >
      <USkeleton v-for="placeholder in 2" :key="placeholder" class="h-20 w-full" />
    </div>

    <LoadErrorAlert
      v-else-if="status === 'error'"
      title="Не удалось загрузить типы встреч"
      @retry="refresh()"
    />

    <p v-else-if="!meetingTypes?.length" class="py-10 text-center text-lg text-muted">
      Типов встреч пока нет
    </p>

    <!-- Creation order, oldest first: the same list guests see. -->
    <ul
      v-else
      class="divide-y divide-default rounded-lg border border-default"
      aria-label="Типы встреч"
    >
      <li
        v-for="meetingType in meetingTypes"
        :key="meetingType.id"
        class="grid gap-1 p-4 transition-colors"
        :class="meetingType.id === createdId ? 'bg-success/10' : ''"
        :data-created="meetingType.id === createdId ? 'true' : undefined"
      >
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <p class="font-semibold text-highlighted">{{ meetingType.name }}</p>
          <span class="text-sm text-muted">{{ formatDuration(meetingType.durationMinutes) }}</span>
        </div>
        <NuxtLink
          :to="`/book/${meetingType.id}`"
          class="w-fit font-mono text-sm break-all text-muted hover:underline"
        >
          /book/{{ meetingType.id }}
        </NuxtLink>
        <p
          v-if="meetingType.description"
          class="text-sm break-words whitespace-pre-line text-muted"
        >
          {{ meetingType.description }}
        </p>
      </li>
    </ul>

    <!-- Closes only by «Отмена» and ×: a click outside or Escape would lose the input. -->
    <UModal v-model:open="creating" title="Новый тип встречи" :dismissible="false">
      <template #body>
        <MeetingTypeForm @created="onCreated" @cancel="creating = false" />
      </template>
    </UModal>
  </div>
</template>
