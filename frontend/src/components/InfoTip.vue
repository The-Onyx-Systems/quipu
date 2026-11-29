<script setup lang="ts">
defineProps<{
  text: string
  link?: { href: string; label: string }
}>()
</script>

<template>
  <span class="info-tip" tabindex="0">
    <span class="info-mark" aria-hidden="true">i</span>
    <span class="info-pop" role="tooltip">
      {{ text }}
      <a v-if="link" :href="link.href" target="_blank" rel="noopener">{{ link.label }}</a>
    </span>
    <span class="sr-only">{{ text }}</span>
  </span>
</template>
