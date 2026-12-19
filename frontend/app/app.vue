<script setup lang="ts">
import { ru } from '@nuxt/ui/locale'

const { serviceName } = useAppConfig()

// Pages set only their own part of the title; the home page sets none and gets the bare service name.
useHead({
  htmlAttrs: { lang: 'ru' },
  titleTemplate: (title) => (title ? `${title} — ${serviceName}` : serviceName),
})
</script>

<template>
  <UApp :locale="ru">
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
