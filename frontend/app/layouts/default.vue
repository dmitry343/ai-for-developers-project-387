<script setup lang="ts">
const { serviceName } = useAppConfig()
const route = useRoute()

// The header link leads to the other part of the service: from the guest pages to the owner section and back.
// Icon names stay literal so the icon scan bundles both.
const sectionLink = computed(() =>
  route.path === '/owner' || route.path.startsWith('/owner/')
    ? { to: '/book', icon: 'i-lucide-user-round', label: 'Для гостя' }
    : { to: '/owner', icon: 'i-lucide-user-round-cog', label: 'Для владельца' },
)
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <header
      class="sticky top-0 z-10 border-b border-default bg-default/85 backdrop-blur supports-backdrop-filter:bg-default/75"
    >
      <UContainer class="flex min-h-16 max-w-5xl items-center justify-between gap-2">
        <!-- The logo always leads to the guest part of the service. -->
        <NuxtLink
          to="/"
          class="group inline-flex items-center gap-2.5 rounded-md font-bold tracking-tight whitespace-nowrap text-highlighted focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <span
            class="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-inverted text-inverted transition-colors group-hover:bg-inverted/85"
            aria-hidden="true"
          >
            <UIcon name="i-lucide-calendar-days" class="size-4" />
          </span>
          {{ serviceName }}
        </NuxtLink>
        <UButton :to="sectionLink.to" variant="ghost" color="neutral" :icon="sectionLink.icon">
          <!-- Narrow phones get the icon only; the label stays the link's accessible name. -->
          <span class="max-[399px]:sr-only">{{ sectionLink.label }}</span>
        </UButton>
      </UContainer>
    </header>
    <UContainer as="main" class="max-w-5xl flex-1 pt-8 pb-16 md:pt-12 md:pb-20">
      <slot />
    </UContainer>
  </div>
</template>
