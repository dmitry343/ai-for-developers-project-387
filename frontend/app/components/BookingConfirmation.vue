<script setup lang="ts">
import type { Meeting } from '~/api/generated'

// «Встреча забронирована»: shown once, on the page of the Бронирование. There is no link to a meeting.
const props = defineProps<{ meeting: Meeting; timeZone: string }>()

const start = computed(() => Date.parse(props.meeting.start))
const end = computed(() => Date.parse(props.meeting.end))
const day = computed(() => {
  const text = formatDayKey(dayKeyOf(start.value, props.timeZone))
  return text.charAt(0).toUpperCase() + text.slice(1)
})
</script>

<template>
  <UCard as="section" class="mx-auto max-w-lg" :ui="{ body: 'p-6 sm:p-8' }">
    <div class="text-center">
      <UIcon name="i-lucide-circle-check" class="size-12 text-success" />
      <h1 class="mt-3 text-2xl font-bold tracking-tight text-highlighted">Встреча забронирована</h1>
    </div>
    <dl
      class="mt-6 grid grid-cols-1 gap-x-4 gap-y-1 rounded-lg border border-default p-4 sm:grid-cols-[auto_1fr] sm:gap-y-2"
    >
      <dt class="text-muted">Тип встречи</dt>
      <dd class="mb-2 sm:mb-0">{{ meeting.meetingType.name }}</dd>
      <dt class="text-muted">Когда</dt>
      <dd class="mb-2 sm:mb-0">
        {{ day }}, {{ formatTime(start, timeZone) }}–{{ formatTime(end, timeZone) }}
        <span class="block text-sm text-muted">{{ timeZoneLabel(timeZone, start) }}</span>
      </dd>
      <dt class="text-muted">Имя</dt>
      <dd class="mb-2 break-words sm:mb-0">{{ meeting.guestName }}</dd>
      <dt class="text-muted">Email</dt>
      <dd class="mb-2 break-all sm:mb-0">{{ meeting.guestEmail }}</dd>
      <template v-if="meeting.guestTopic">
        <dt class="text-muted">Тема встречи</dt>
        <dd class="mb-2 break-words whitespace-pre-line sm:mb-0">{{ meeting.guestTopic }}</dd>
      </template>
      <template v-if="meeting.guestComment">
        <dt class="text-muted">Комментарий</dt>
        <dd class="break-words whitespace-pre-line">{{ meeting.guestComment }}</dd>
      </template>
    </dl>
    <p class="mt-4 text-center text-sm text-muted">
      Сохраните эти данные: отдельной ссылки на Встречу нет.
    </p>
    <div class="mt-6 text-center">
      <UButton to="/book" variant="outline" color="neutral">Забронировать другую встречу</UButton>
    </div>
  </UCard>
</template>
