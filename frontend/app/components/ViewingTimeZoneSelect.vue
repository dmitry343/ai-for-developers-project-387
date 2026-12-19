<script setup lang="ts">
import type { SelectMenuItem } from '@nuxt/ui'

// Switcher of the Часовой пояс просмотра, shared by the guest and the owner pages.
const props = defineProps<{ ownerTimeZone: string }>()

const { timeZone, deviceTimeZone, isChosen, resetToDevice } = useViewingTimeZone(
  () => props.ownerTimeZone,
)

interface TimeZoneItem {
  label: string
  value: string
  /** Spaces instead of underscores, so that «new york» finds America/New_York. */
  search: string
}

const item = (zone: string): TimeZoneItem => ({
  label: timeZoneLabel(zone),
  value: zone,
  search: zone.replaceAll('_', ' '),
})

const groupLabel = (label: string) => ({ type: 'label' as const, label })

const items = computed<SelectMenuItem[][]>(() => [
  ...(deviceTimeZone.value ? [[groupLabel('Ваше устройство'), item(deviceTimeZone.value)]] : []),
  [groupLabel('Часовой пояс Владельца'), item(props.ownerTimeZone)],
  [groupLabel('Популярные'), ...popularTimeZones.map(item)],
  [groupLabel('Все пояса'), ...allTimeZones().map(item)],
])
</script>

<template>
  <div class="grid gap-1 text-sm">
    <USelectMenu
      v-model="timeZone"
      :items="items"
      value-key="value"
      :filter-fields="['label', 'search']"
      icon="i-lucide-globe"
      class="w-full"
      aria-label="Часовой пояс просмотра"
      :search-input="{ placeholder: 'Поиск пояса, например Moscow' }"
    />
    <p v-if="isChosen" class="text-muted">
      Выбрано вручную ·
      <UButton
        variant="link"
        color="neutral"
        size="sm"
        class="p-0 align-baseline underline"
        @click="resetToDevice"
      >
        вернуть пояс устройства
      </UButton>
    </p>
  </div>
</template>
