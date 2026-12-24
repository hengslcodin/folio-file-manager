<script setup>
import { computed, onMounted, onBeforeUnmount, ref, nextTick } from 'vue'
import Icon from './components/Icon.vue'
import { notesApi } from './api.js'

const notes = ref([])
const loading = ref(true)
const listError = ref('')
const error = ref('')
const search = ref('')
const filter = ref('all')
const sort = ref('recent')
const selectedId = ref(null)
const editing = ref(false)
const isNew = ref(false)
const draft = ref({ title: '', content: '', pinned: false })
const busy = ref(false)
const toast = ref('')
const mobileEditor = ref(false)
const titleInput = ref(null)
const dialog = ref(null)
const confirmAction = ref(null)
const confirmation = ref({ title: '', message: '', button: '', danger: false })
let toastTimer

const selected = computed(() => notes.value.find(note => note.id === selectedId.value) || null)
const hasEditor = computed(() => isNew.value || Boolean(selected.value))
const dirty = computed(() => {
  if (isNew.value) return Boolean(draft.value.title || draft.value.content || draft.value.pinned)
  return selected.value && ['title', 'content', 'pinned'].some(key => draft.value[key] !== selected.value[key])
})
const visibleNotes = computed(() => {
  const term = search.value.trim().toLocaleLowerCase()
  return notes.value
    .filter(note => (filter.value === 'all' || note.pinned) && (!term || (note.title + '\n' + note.content).toLocaleLowerCase().includes(term)))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return Number(b.pinned) - Number(a.pinned)
      if (sort.value === 'title') return a.title.localeCompare(b.title) || a.id - b.id
      if (sort.value === 'created') return b.created_at.localeCompare(a.created_at) || b.id - a.id
      return b.updated_at.localeCompare(a.updated_at) || b.id - a.id
    })
})
const pinnedCount = computed(() => notes.value.filter(note => note.pinned).length)
const wordCount = computed(() => draft.value.content.trim().split(/\s+/u).filter(Boolean).length)
const canSave = computed(() => hasEditor.value && !busy.value && Boolean(draft.value.title.trim()) && (isNew.value || dirty.value))

function displayDate(value, full = false) {
  if (!value) return ''
  const date = new Date(value)
  return new Intl.DateTimeFormat(undefined, full
    ? { dateStyle: 'medium', timeStyle: 'short' }
    : { month: 'short', day: 'numeric', ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }
  ).format(date)
}

function notify(message) {
  toast.value = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = '' }, 3500)
}
function resetEditor() {
  selectedId.value = null
  editing.value = false
  isNew.value = false
  draft.value = { title: '', content: '', pinned: false }
  error.value = ''
  mobileEditor.value = false
}
function populate(note, openOnMobile = true) {
  selectedId.value = note.id
  editing.value = false
  isNew.value = false
  draft.value = { title: note.title, content: note.content, pinned: note.pinned }
  error.value = ''
  mobileEditor.value = openOnMobile
}
async function loadNotes() {
  loading.value = true
  listError.value = ''
  try {
    notes.value = await notesApi.list()
    if (notes.value.length && !hasEditor.value) populate(notes.value[0], false)
  } catch (err) { listError.value = err.message || 'Unable to load notes.' }
  finally { loading.value = false }
}
function withDiscardGuard(action) {
  if (busy.value) return
  if (!dirty.value) { action(); return }
  ask('Discard unsaved changes?', 'Choose Cancel to keep editing this note.', 'Discard changes', true, action)
}
function ask(title, message, button, danger, action) {
  confirmation.value = { title, message, button, danger }
  confirmAction.value = action
  dialog.value.showModal()
}
function dismissDialog() {
  confirmAction.value = null
  dialog.value.close()
}
function confirmDialog() {
  const action = confirmAction.value
  dismissDialog()
  action?.()
}
function newNote() {
  withDiscardGuard(async () => {
    selectedId.value = null
    editing.value = true
    isNew.value = true
    draft.value = { title: '', content: '', pinned: filter.value === 'pinned' }
    error.value = ''
    mobileEditor.value = true
    await nextTick()
    titleInput.value?.focus()
  })
}
function selectNote(note) {
  if (!isNew.value && selectedId.value === note.id) { mobileEditor.value = true; return }
  withDiscardGuard(() => populate(note))
}
async function editNote() {
  if (busy.value || !selected.value) return
  editing.value = true
  await nextTick()
  titleInput.value?.focus()
}
function cancelEdit() {
  withDiscardGuard(() => {
    if (isNew.value) resetEditor()
    else if (selected.value) populate(selected.value)
  })
}
function backToList() {
  withDiscardGuard(() => {
    if (isNew.value) resetEditor()
    else if (selected.value) populate(selected.value, false)
    mobileEditor.value = false
  })
}
function changeFilter(value) {
  filter.value = value
  mobileEditor.value = false
}
async function saveNote() {
  if (!editing.value || !canSave.value) return
  busy.value = true
  error.value = ''
  try {
    const payload = { title: draft.value.title.trim(), content: draft.value.content, pinned: draft.value.pinned }
    const creating = isNew.value
    const saved = creating ? await notesApi.create(payload) : await notesApi.update(selectedId.value, payload)
    notes.value = creating ? [saved, ...notes.value] : notes.value.map(note => note.id === saved.id ? saved : note)
    // Ensure the saved note remains visible after creation or unpinning.
    if (filter.value === 'pinned' && !saved.pinned) filter.value = 'all'
    const term = search.value.trim().toLocaleLowerCase()
    if (term && !(saved.title + '\n' + saved.content).toLocaleLowerCase().includes(term)) search.value = ''
    populate(saved)
    notify(creating ? 'Note created.' : 'Changes saved.')
  } catch (err) {
    error.value = err.message || 'Unable to save your note.'
  } finally { busy.value = false }
}
function deleteNote() {
  if (!selected.value || busy.value) return
  const note = selected.value
  ask('Delete this note?', `You can’t recover “${note.title}” once you delete it.`, 'Delete note', true, async () => {
    busy.value = true
    error.value = ''
    try {
      await notesApi.delete(note.id)
      notes.value = notes.value.filter(item => item.id !== note.id)
      resetEditor()
      if (visibleNotes.value.length) populate(visibleNotes.value[0], false)
      notify('Note deleted.')
    } catch (err) { error.value = err.message || 'Unable to delete your note.' }
    finally { busy.value = false }
  })
}
function onKeydown(event) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && hasEditor.value) {
    event.preventDefault()
    if (!dialog.value?.open) saveNote()
  }
}
function beforeUnload(event) {
  if (dirty.value) { event.preventDefault(); event.returnValue = '' }
}
onMounted(() => {
  loadNotes()
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('beforeunload', beforeUnload)
})
onBeforeUnmount(() => {
  clearTimeout(toastTimer)
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('beforeunload', beforeUnload)
})
</script>

<template>
  <div class="app-shell" :class="{ 'mobile-editing': mobileEditor && hasEditor }">
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark"><Icon name="logo" :size="25"/></span>
        <div><span class="brand-name">folio<span>.</span></span><span class="brand-caption">Notes</span></div>
      </div>
      <div class="topbar-end">
        <span class="server-state" :class="{ failed: listError }"><span></span>{{ listError ? 'Disconnected' : loading ? 'Connecting' : 'Connected' }}</span>
        <button class="btn primary top-new" @click="newNote" :disabled="busy || loading || Boolean(listError)"><Icon name="plus" :size="18"/> New note</button>
      </div>
    </header>

    <aside class="sidebar">
      <div class="sidebar-main">
        <p class="section-label">Workspace</p>
        <nav aria-label="Note filters">
          <button class="nav-item" :class="{ active: filter === 'all' }" :aria-pressed="filter === 'all'" @click="changeFilter('all')">
            <Icon name="note"/><span>All notes</span><span class="nav-count">{{ notes.length }}</span>
          </button>
          <button class="nav-item" :class="{ active: filter === 'pinned' }" :aria-pressed="filter === 'pinned'" @click="changeFilter('pinned')">
            <Icon name="pin"/><span>Pinned</span><span class="nav-count">{{ pinnedCount }}</span>
          </button>
        </nav>
      </div>
    </aside>

    <main class="workspace">
      <section class="notes-panel" aria-label="Note list">
        <div class="list-heading">
          <div><h1>{{ filter === 'pinned' ? 'Pinned notes' : 'All notes' }}</h1><p>{{ visibleNotes.length }} {{ visibleNotes.length === 1 ? 'note' : 'notes' }}<span v-if="search"> found</span></p></div>
          <button class="icon-btn mobile-new" type="button" title="New note" aria-label="New note" @click="newNote" :disabled="busy || loading || Boolean(listError)"><Icon name="plus"/></button>
        </div>
        <div class="list-tools">
          <div class="search-box">
            <Icon name="search" :size="18"/>
            <input v-model="search" type="search" placeholder="Search notes…" aria-label="Search notes"/>
            <button v-if="search" class="plain-btn" aria-label="Clear search" type="button" @click="search = ''"><Icon name="close" :size="15"/></button>
          </div>
          <div class="sort-control">
            <Icon name="sort" :size="17"/>
            <label for="note-sort" class="sr-only">Sort notes</label>
            <select id="note-sort" v-model="sort"><option value="recent">Last edited</option><option value="created">Newest first</option><option value="title">Title A–Z</option></select>
            <Icon name="chevron" :size="14"/>
          </div>
        </div>

        <div v-if="loading" class="list-message"><span class="spinner"></span><p>Loading notes…</p></div>
        <div v-else-if="listError" class="list-message">
          <Icon name="alert" :size="28"/><strong>Could not load notes</strong><p>{{ listError }}</p>
          <button class="btn secondary" @click="loadNotes"><Icon name="refresh" :size="17"/> Retry</button>
        </div>
        <div v-else-if="!visibleNotes.length" class="list-message">
          <span class="empty-icon"><Icon :name="search ? 'search' : filter === 'pinned' ? 'pin' : 'note'" :size="28"/></span>
          <strong>{{ search ? 'No matching notes' : filter === 'pinned' ? 'Nothing pinned yet' : 'No notes yet' }}</strong>
          <p>{{ search ? 'Try a word from the title or the note itself.' : filter === 'pinned' ? 'Pin a note and save it to see it here.' : 'Your saved notes will appear here.' }}</p>
          <button v-if="search" class="btn secondary" @click="search = ''">Clear search</button>
          <button v-else-if="filter === 'all'" class="btn secondary" @click="newNote"><Icon name="plus" :size="16"/> Create note</button>
        </div>
        <div v-else class="note-list">
          <button v-for="note in visibleNotes" :key="note.id" class="note-card" :class="{ chosen: !isNew && selectedId === note.id }" :aria-pressed="!isNew && selectedId === note.id" @click="selectNote(note)">
            <div class="note-card-top"><span class="note-symbol"><Icon name="note" :size="18"/></span><span class="note-card-title">{{ note.title }}</span><Icon v-if="note.pinned" class="pin-mark" name="pin" :size="16"/></div>
            <p>{{ note.content.trim() || 'No content' }}</p>
            <div class="note-card-meta"><Icon name="clock" :size="14"/><time :datetime="note.updated_at">{{ displayDate(note.updated_at) }}</time></div>
          </button>
        </div>
      </section>

      <section class="editor-panel" aria-label="Note editor">
        <template v-if="hasEditor">
          <div class="editor-toolbar">
            <div class="editor-breadcrumb">
              <button class="icon-btn back-btn" type="button" aria-label="Back to notes" @click="backToList"><Icon name="arrow"/></button>
              <Icon class="editor-file-icon" name="note" :size="19"/>
              <span>{{ isNew ? 'New note' : editing ? 'Edit note' : 'View note' }}</span>
              <span class="draft-state" :class="{ unsaved: isNew || dirty }"><span></span>{{ isNew || dirty ? 'Unsaved' : 'Saved' }}</span>
            </div>
            <div class="editor-actions">
              <button v-if="editing" type="button" class="icon-btn" :class="{ 'pin-active': draft.pinned }" :aria-pressed="draft.pinned" :aria-label="draft.pinned ? 'Unpin note' : 'Pin note'" :title="draft.pinned ? 'Unpin note' : 'Pin note'" :disabled="busy" @click="draft.pinned = !draft.pinned"><Icon name="pin" :size="19"/></button>
              <button v-if="!editing" type="button" class="icon-btn danger-icon" title="Delete note" aria-label="Delete note" :disabled="busy" @click="deleteNote"><Icon name="trash" :size="19"/></button>
            </div>
          </div>

          <article v-if="!editing && selected" class="workspace-form" aria-label="Saved note">
            <div class="writing-area reader" :key="selected.id">
              <h2 class="reader-title">{{ selected.title }}</h2>
              <div class="editor-dates"><Icon name="clock" :size="15"/> Last edited {{ displayDate(selected.updated_at, true) }}
                <span v-if="selected.pinned"> · Pinned</span>
              </div>
              <div class="writing-divider"></div>
              <p class="reader-body">{{ selected.content || 'No content' }}</p>
              <p v-if="error" class="error-message" role="alert">{{ error }}</p>
            </div>
            <footer class="editor-footer">
              <span class="word-count">{{ wordCount.toLocaleString() }} {{ wordCount === 1 ? 'word' : 'words' }}</span>
              <div class="save-actions">
                <button type="button" class="btn secondary" :disabled="busy" @click="resetEditor">Close</button>
                <button type="button" class="btn primary" :disabled="busy" @click="editNote">Edit</button>
              </div>
            </footer>
          </article>
          <form v-else class="workspace-form" @submit.prevent="saveNote">
            <div class="writing-area">
              <div class="title-label"><label for="note-title">Title</label><span>{{ draft.title.length }}/120</span></div>
              <input id="note-title" ref="titleInput" v-model="draft.title" class="title-input" placeholder="Give your note a title" maxlength="120" required :disabled="busy"/>
              <div class="editor-dates" v-if="selected && !isNew"><Icon name="clock" :size="15"/> Last edited {{ displayDate(selected.updated_at, true) }}</div>
              <div class="editor-dates" v-else>Not saved yet</div>
              <div class="writing-divider"></div>
              <div class="title-label"><label for="note-content">Content</label><span>{{ draft.content.length.toLocaleString() }}/20,000</span></div>
              <textarea id="note-content" v-model="draft.content" placeholder="Write a note…" maxlength="20000" :disabled="busy"></textarea>
              <p v-if="error" class="error-message" role="alert"><Icon name="alert" :size="18"/> {{ error }}</p>
            </div>
            <footer class="editor-footer">
              <span class="word-count">{{ wordCount.toLocaleString() }} {{ wordCount === 1 ? 'word' : 'words' }}</span>
              <div class="save-actions">
                <button class="btn secondary" type="button" :disabled="busy" @click="cancelEdit">Cancel</button>
                <button class="btn primary" type="submit" :disabled="!canSave"><Icon :name="busy ? 'clock' : 'check'" :size="18"/>{{ busy ? 'Saving…' : isNew ? 'Create note' : 'Save changes' }}</button>
              </div>
            </footer>
          </form>
        </template>
        <div v-else class="editor-empty">
          <div class="paper-stack"><span></span><span></span><div><Icon name="note" :size="45"/></div></div>
          <h2>{{ loading ? 'Opening your notes…' : 'Choose a note' }}</h2>
          <p>{{ loading ? 'This should only take a moment.' : 'Open a note from the list or start a new one.' }}</p>
          <button v-if="!loading && !listError" class="btn primary" @click="newNote"><Icon name="plus" :size="18"/> New note</button>
        </div>
      </section>
    </main>

    <dialog ref="dialog" aria-labelledby="confirm-title" aria-describedby="confirm-message" @cancel.prevent="dismissDialog" @click.self="dismissDialog" class="confirm-dialog">
      <div class="confirm-icon"><Icon name="alert" :size="24"/></div>
      <h2 id="confirm-title">{{ confirmation.title }}</h2><p id="confirm-message">{{ confirmation.message }}</p>
      <div class="confirm-actions">
        <button class="btn secondary" type="button" autofocus @click="dismissDialog">Cancel</button>
        <button class="btn danger" type="button" @click="confirmDialog">{{ confirmation.button }}</button>
      </div>
    </dialog>
    <Transition><div v-if="toast" class="toast" role="status"><Icon name="check" :size="19"/>{{ toast }}<button type="button" class="plain-btn" aria-label="Dismiss notification" @click="toast = ''"><Icon name="close" :size="16"/></button></div></Transition>
  </div>
</template>
