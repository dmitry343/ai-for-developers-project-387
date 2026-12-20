<script setup lang="ts">
import { listMeetings } from '~/api/generated'

useHead({ title: 'Предстоящие встречи' })

// Lazy: the page renders at once with skeletons, the list fills in when the API answers. The moment of the
// answer is "now" for the «Идёт сейчас» badge and for «Сегодня»/«Завтра»; the list does not refresh itself.
const { data, status, refresh } = useLazyAsyncData('upcoming-meetings', async () => ({
  ...(await listMeetings({ throwOnError: true })).data,
  receivedAt: Date.now(),
}))

const { timeZone } = useViewingTimeZone(() => data.value?.ownerTimeZone)
const days = computed(() => groupMeetingsByDay(data.value?.items ?? [], timeZone.value))
const now = computed(() => data.value?.receivedAt ?? Date.now())
</script>

<template>
  <div>
    <OwnerTabs />

    <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">Предстоящие встречи</h1>
        <p v-if="data?.items.length" class="text-muted">Всего: {{ data.items.length }}</p>
      </div>
      <div v-if="data" class="w-full sm:w-80">
        <ViewingTimeZoneSelect :owner-time-zone="data.ownerTimeZone" />
      </div>
    </div>

    <div
      v-if="status === 'pending' || status === 'idle'"
      class="grid gap-3"
      aria-busy="true"
      aria-label="Загрузка встреч"
    >
      <USkeleton class="h-8 w-1/3" />
      <USkeleton v-for="placeholder in 3" :key="placeholder" class="h-16 w-full" />
    </div>

    <LoadErrorAlert
      v-else-if="status === 'error'"
      title="Не удалось загрузить встречи"
      @retry="refresh()"
    />

    <div v-else-if="!data?.items.length" class="mx-auto max-w-md py-16 text-center">
      <UIcon name="i-lucide-calendar-check" class="size-10 text-muted" />
      <h2 class="mt-4 text-xl font-semibold text-highlighted">Предстоящих встреч нет</h2>
      <p class="mt-2 text-muted">Когда Гость забронирует время, Встреча появится здесь.</p>
      <UButton class="mt-6" variant="soft" to="/book" icon="i-lucide-external-link">
        Каталог для Гостей
      </UButton>
    </div>

    <template v-else>
      <section
        v-for="day in days"
        :key="day.key"
        class="mb-8"
        :aria-labelledby="`meeting-day-${day.key}`"
      >
        <!-- Sticks under the page header (h-16) while the day scrolls. -->
        <h2
          :id="`meeting-day-${day.key}`"
          class="sticky top-16 z-[1] mb-2 border-b border-default bg-default/90 py-2 text-base font-semibold text-highlighted backdrop-blur"
        >
          {{ meetingDayHeading(day.key, timeZone, now) }}
          <span class="ml-2 text-sm font-normal text-muted">
            {{ day.meetings.length }}
          </span>
        </h2>
        <ul class="divide-y divide-default">
          <!-- On phones the columns go one under another. -->
          <li
            v-for="meeting in day.meetings"
            :key="meeting.id"
            class="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[8rem_1fr_1fr]"
          >
            <div class="font-medium text-highlighted tabular-nums">
              {{ formatTime(Date.parse(meeting.start), timeZone) }}–{{
                formatTime(Date.parse(meeting.end), timeZone)
              }}
              <UBadge
                v-if="isInProgress(meeting, now)"
                color="success"
                variant="subtle"
                size="sm"
                class="mt-1"
              >
                Идёт сейчас
              </UBadge>
            </div>
            <div class="min-w-0">
              <p class="font-medium text-highlighted">{{ meeting.guestName }}</p>
              <a
                :href="`mailto:${meeting.guestEmail}`"
                class="block truncate text-sm text-muted hover:underline"
              >
                {{ meeting.guestEmail }}
              </a>
              <p class="text-sm text-muted">{{ meeting.meetingType.name }}</p>
            </div>
            <div
              v-if="meeting.guestTopic || meeting.guestComment"
              class="grid min-w-0 content-start gap-1 text-sm"
            >
              <div v-if="meeting.guestTopic" class="min-w-0">
                <p class="text-muted">Тема встречи</p>
                <p class="break-words whitespace-pre-line text-highlighted">
                  {{ meeting.guestTopic }}
                </p>
              </div>
              <p
                v-if="meeting.guestComment"
                class="min-w-0 break-words whitespace-pre-line text-muted"
              >
                {{ meeting.guestComment }}
              </p>
            </div>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
