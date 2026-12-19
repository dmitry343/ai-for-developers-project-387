<script setup lang="ts">
import { listMeetingTypes } from '~/api/generated'

useHead({ title: 'Типы встреч' })

// Lazy: the page renders at once with skeletons, the catalog fills in when the API answers.
const {
  data: meetingTypes,
  status,
  refresh,
} = useLazyAsyncData(
  'meeting-types',
  async () => (await listMeetingTypes({ throwOnError: true })).data.items,
)
</script>

<template>
  <section class="mx-auto max-w-3xl" aria-labelledby="catalog-title">
    <h1 id="catalog-title" class="mb-2 text-3xl font-bold tracking-tight text-highlighted">
      Выберите тип встречи
    </h1>
    <p class="mb-8 text-lg text-muted">Затем выберите удобные дату и время.</p>

    <div
      v-if="status === 'pending' || status === 'idle'"
      class="grid gap-4 sm:grid-cols-2"
      aria-busy="true"
      aria-label="Загрузка типов встреч"
    >
      <UCard v-for="placeholder in 2" :key="placeholder">
        <div class="flex items-start justify-between gap-3">
          <USkeleton class="h-6 w-2/5" />
          <USkeleton class="h-6 w-16" />
        </div>
        <USkeleton class="mt-3 h-4 w-full" />
        <USkeleton class="mt-2 h-4 w-3/4" />
      </UCard>
    </div>

    <LoadErrorAlert
      v-else-if="status === 'error'"
      title="Не удалось загрузить типы встреч"
      @retry="refresh()"
    />

    <UCard v-else-if="!meetingTypes?.length" :ui="{ body: 'py-10 text-center' }">
      <p class="text-lg text-muted">Типов встреч пока нет</p>
    </UCard>

    <ul v-else role="list" class="grid gap-4 sm:grid-cols-2">
      <li v-for="meetingType in meetingTypes" :key="meetingType.id">
        <!-- The whole card leads to the meeting type page. -->
        <NuxtLink
          :to="`/book/${meetingType.id}`"
          class="block h-full rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <UCard class="h-full transition hover:ring-2 hover:ring-inverted">
            <div class="flex items-start justify-between gap-3">
              <h2 class="text-lg font-semibold text-highlighted">{{ meetingType.name }}</h2>
              <UBadge variant="subtle" color="neutral" icon="i-lucide-clock" class="shrink-0">
                {{ formatDuration(meetingType.durationMinutes) }}
              </UBadge>
            </div>
            <!-- Line breaks of the description are kept; no empty line when there is none. -->
            <p v-if="meetingType.description" class="mt-2 whitespace-pre-line text-muted">
              {{ meetingType.description }}
            </p>
          </UCard>
        </NuxtLink>
      </li>
    </ul>
  </section>
</template>
