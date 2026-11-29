import { onBeforeUnmount, ref } from 'vue'

/**
 * Shared tooltip behavior for fixed-position popovers that must escape
 * clipping containers and paint above every stacking context. The popover
 * exists in the DOM only while the anchor is hovered or focused.
 */
export function useFixedTip(placement: () => 'top' | 'below', popWidth = 250) {
  const MARGIN = 8
  const anchorEl = ref<HTMLElement | null>(null)
  const open = ref(false)
  const popStyle = ref<Record<string, string>>({})

  function place() {
    const anchor = anchorEl.value
    if (!anchor) return
    const rect = anchor.getBoundingClientRect()
    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight
    const left = Math.min(
      Math.max(rect.left + rect.width / 2 - popWidth / 2, MARGIN),
      Math.max(MARGIN, viewportWidth - popWidth - MARGIN),
    )
    if (placement() === 'below') {
      popStyle.value = { left: `${left}px`, top: `${rect.bottom + 9}px` }
    } else {
      popStyle.value = {
        left: `${left}px`,
        bottom: `${Math.max(MARGIN, viewportHeight - rect.top + 9)}px`,
      }
    }
  }

  function hide() {
    open.value = false
    document.removeEventListener('scroll', hide, { capture: true })
    document.removeEventListener('pointerdown', onPointerDown, true)
  }

  function onPointerDown(event: PointerEvent) {
    if (anchorEl.value && !anchorEl.value.contains(event.target as Node)) hide()
  }

  function show() {
    place()
    open.value = true
    document.addEventListener('scroll', hide, { capture: true, passive: true })
    document.addEventListener('pointerdown', onPointerDown, true)
  }

  onBeforeUnmount(() => {
    document.removeEventListener('scroll', hide, { capture: true })
    document.removeEventListener('pointerdown', onPointerDown, true)
  })

  return { anchorEl, open, popStyle, show, hide }
}
