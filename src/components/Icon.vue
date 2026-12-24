<script setup>
defineProps({ name: { type: String, required: true }, size: { type: Number, default: 20 } })
const paths = {
  logo: 'M8 3h10l3 3v15H8z M8 7H3v14h5 M18 3v4h3 M11.5 11h6 M11.5 15h6',
  note: 'M6 3h9l5 5v13H6z M15 3v5h5 M9 12h8 M9 16h6',
  plus: 'M12 5v14 M5 12h14',
  search: 'M21 21l-4.4-4.4 M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  pin: 'M16 3l5 5-3 1-3 6-2 2-6-6 2-2 6-3z M9 15l-6 6',
  sort: 'M8 6h12 M8 12h9 M8 18h6 M4 5v14 M2 17l2 2 2-2',
  trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 14h10l1-14 M10 11v6 M14 11v6',
  check: 'M5 12l4 4L19 6',
  close: 'M6 6l12 12 M18 6L6 18',
  arrow: 'M19 12H5 M12 5l-7 7 7 7',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z M12 6v6l4 2',
  alert: 'M12 9v4 M12 17h.01 M10.3 3.8 2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0Z',
  refresh: 'M20 10a8 8 0 1 0-2 8 M20 4v6h-6',
  chevron: 'm7 10 5 5 5-5',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  feather: 'M20 4c-7-1-14 6-14 13l4-1 3-3 5-2 2-7z M4 20 14 10'
}
</script>
<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="paths[name] || paths.note"/>
  </svg>
</template>
