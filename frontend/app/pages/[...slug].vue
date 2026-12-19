<script setup lang="ts">
// Any path without a page of its own. The SPA answers it on the client: the web server returns
// index.html with status 200 for every unknown path (docs/adr/0004-spa-frontend-single-frankenphp-process.md).
useHead({ title: 'Страница не найдена' })
</script>

<template>
  <UCard
    as="section"
    class="mx-auto mt-6 max-w-xl text-center md:mt-12"
    :ui="{ body: 'flex flex-col items-center px-6 py-10 sm:px-12 sm:py-14' }"
  >
    <span
      class="mb-6 inline-flex size-14 items-center justify-center rounded-lg border border-default bg-muted text-highlighted"
      aria-hidden="true"
    >
      <UIcon name="i-lucide-map-pin-off" class="size-7" />
    </span>
    <h1 class="mb-4 text-3xl font-bold tracking-tight text-highlighted md:text-4xl">
      Страница не найдена
    </h1>
    <p class="mb-7 max-w-[28em] text-lg text-muted">
      Возможно, ссылка устарела или в адресе опечатка.
    </p>
    <UButton to="/book" size="lg">Перейти в каталог</UButton>
  </UCard>
</template>
