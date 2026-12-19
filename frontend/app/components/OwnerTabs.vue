<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

// Tabs of the owner section, under its caption.
const items: NavigationMenuItem[] = [
  { label: 'Встречи', icon: 'i-lucide-calendar-days', to: '/owner/meetings' },
  { label: 'Типы встреч', icon: 'i-lucide-layout-list', to: '/owner/meeting-types' },
]
</script>

<template>
  <div class="mb-6 border-b border-default">
    <p class="mb-2 text-sm text-muted">Раздел владельца</p>
    <UNavigationMenu :items="items" highlight class="-mb-px" aria-label="Раздел владельца" />
  </div>
</template>
