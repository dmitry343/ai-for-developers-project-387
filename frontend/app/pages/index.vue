<script setup lang="ts">
const steps = [
  'Выберите тип встречи.',
  'Выберите дату и время в ближайшие 14 дней.',
  'Подтвердите бронирование — регистрация не нужна.',
]
</script>

<template>
  <section class="mx-auto flex max-w-3xl flex-col items-center pt-6 pb-4 text-center">
    <UBadge variant="outline" color="neutral" size="lg" class="mb-5 rounded-full px-3">
      Бронирование встреч онлайн
    </UBadge>
    <h1
      class="mb-4 text-4xl font-bold tracking-tight text-balance text-highlighted sm:text-5xl md:text-[3.25rem] md:leading-tight"
    >
      Забронируйте встречу в удобное время
    </h1>
    <p class="mb-8 max-w-[34em] text-lg text-pretty text-muted md:text-xl">
      Выберите подходящий тип встречи и свободное время — без долгой переписки о том, когда всем
      удобно.
    </p>
    <UButton to="/book" size="xl" class="w-full justify-center sm:w-auto">Записаться</UButton>
  </section>

  <section
    class="mt-10 border-t border-default pt-10 md:mt-16 md:pt-14"
    aria-labelledby="how-it-works"
  >
    <h2
      id="how-it-works"
      class="mb-8 text-center text-2xl font-bold tracking-tight text-highlighted md:text-3xl"
    >
      Как это работает
    </h2>
    <!-- role="list" keeps list semantics in Safari, which drops them with list-style: none. -->
    <ol role="list" aria-labelledby="how-it-works" class="grid gap-4 md:grid-cols-3 md:gap-5">
      <UCard
        v-for="(step, index) in steps"
        :key="step"
        as="li"
        :ui="{ body: 'flex flex-col gap-4' }"
      >
        <span
          class="inline-flex size-9 items-center justify-center rounded-md border border-default bg-muted font-bold text-highlighted tabular-nums"
          aria-hidden="true"
        >
          {{ index + 1 }}
        </span>
        <p class="text-lg leading-snug font-medium text-highlighted">{{ step }}</p>
      </UCard>
    </ol>
    <div class="mt-10 flex justify-center">
      <UButton to="/book" size="xl" class="w-full justify-center sm:w-auto">Записаться</UButton>
    </div>
  </section>
</template>
