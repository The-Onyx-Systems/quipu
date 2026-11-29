<script setup lang="ts">
import { useFixedTip } from '../lib/useFixedTip'
import VizIcon from './VizIcon.vue'

withDefaults(
  defineProps<{
    icon: string
    text: string
    active?: boolean
  }>(),
  { active: false },
)

const emit = defineEmits<{ click: [] }>()

const { anchorEl, open, popStyle, show, hide } = useFixedTip(() => 'below', 220)
</script>

<template>
  <button
    ref="anchorEl"
    class="qv-btn tip-btn"
    :class="{ on: active }"
    type="button"
    :aria-label="text"
    @mouseenter="show"
    @mouseleave="hide"
    @focus="show"
    @blur="hide"
    @keydown.escape="hide"
    @click="emit('click')"
  >
    <VizIcon :name="icon" />
  </button>
  <span v-if="open" class="info-pop below" :style="popStyle" role="tooltip">{{ text }}</span>
</template>
