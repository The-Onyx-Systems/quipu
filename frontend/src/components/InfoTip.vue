<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    text: string
    link?: { href: string; label: string }
    placement?: 'top' | 'below'
  }>(),
  { placement: 'top' },
)

const POP_WIDTH = 250
const MARGIN = 8

const anchorEl = ref<HTMLElement | null>(null)
const open = ref(false)
const popStyle = ref<Record<string, string>>({})

/**
 * The tooltip is rendered with position: fixed so it can extend beyond
 * tables, panels and sticky headers without being clipped, and it stays
 * above every other interface element. It exists in the DOM only while
 * hovered or focused.
 */
function place() {
  const anchor = anchorEl.value
  if (!anchor) return
  const rect = anchor.getBoundingClientRect()
  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight
  const left = Math.min(
    Math.max(rect.left + rect.width / 2 - POP_WIDTH / 2, MARGIN),
    Math.max(MARGIN, viewportWidth - POP_WIDTH - MARGIN),
  )
  if (props.placement === 'below') {
    popStyle.value = { left: `${left}px`, top: `${rect.bottom + 9}px` }
  } else {
    popStyle.value = {
      left: `${left}px`,
      bottom: `${Math.max(MARGIN, viewportHeight - rect.top + 9)}px`,
    }
  }
}

function show() {
  place()
  open.value = true
  document.addEventListener('scroll', hide, { capture: true, passive: true })
  document.addEventListener('pointerdown', onPointerDown, true)
}

function hide() {
  open.value = false
  document.removeEventListener('scroll', hide, { capture: true })
  document.removeEventListener('pointerdown', onPointerDown, true)
}

function onPointerDown(event: PointerEvent) {
  if (anchorEl.value && !anchorEl.value.contains(event.target as Node)) hide()
}

onBeforeUnmount(() => {
  document.removeEventListener('scroll', hide, { capture: true })
  document.removeEventListener('pointerdown', onPointerDown, true)
})
</script>

<template>
  <span
    ref="anchorEl"
    class="info-tip"
    tabindex="0"
    :aria-label="text"
    @mouseenter="show"
    @mouseleave="hide"
    @focus="show"
    @blur="hide"
    @keydown.escape="hide"
  >
    <svg class="info-icon" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.3" />
      <line x1="8" y1="7.4" x2="8" y2="11.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
      <circle cx="8" cy="4.7" r="0.95" fill="currentColor" />
    </svg>
    <span v-if="open" class="info-pop" :class="placement" :style="popStyle" role="tooltip">
      {{ text }}
      <a v-if="link" :href="link.href" target="_blank" rel="noopener">{{ link.label }}</a>
    </span>
  </span>
</template>
