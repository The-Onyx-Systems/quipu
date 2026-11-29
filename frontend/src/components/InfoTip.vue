<script setup lang="ts">
withDefaults(
  defineProps<{
    text: string
    link?: { href: string; label: string }
    placement?: 'top' | 'below'
  }>(),
  { placement: 'top' },
)
</script>

<template>
  <span class="info-tip" tabindex="0" :aria-label="text">
    <svg class="info-icon" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.3" />
      <line x1="8" y1="7.4" x2="8" y2="11.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
      <circle cx="8" cy="4.7" r="0.95" fill="currentColor" />
    </svg>
    <span class="info-pop" :class="placement" role="tooltip">
      {{ text }}
      <a v-if="link" :href="link.href" target="_blank" rel="noopener">{{ link.label }}</a>
    </span>
  </span>
</template>
