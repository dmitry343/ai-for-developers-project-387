<script setup lang="ts">
// A page's data failed to load: what failed, a hint, and «Повторить», which emits `retry`.
defineProps<{ title: string }>()
const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <UAlert
    color="error"
    variant="subtle"
    icon="i-lucide-circle-alert"
    :title="title"
    description="Проверьте подключение и попробуйте ещё раз."
    :actions="[
      {
        label: 'Повторить',
        color: 'neutral',
        variant: 'outline',
        icon: 'i-lucide-rotate-cw',
        onClick: () => emit('retry'),
      },
    ]"
  />
</template>
