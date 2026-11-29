<script setup lang="ts">
defineProps<{
  code: string
  caption?: string
}>()
</script>

<template>
  <figure class="code-block">
    <pre><code>{{ code }}</code></pre>
    <figcaption v-if="caption">{{ caption }}</figcaption>
  </figure>
</template>
