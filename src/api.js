async function request(path, options = {}) {
  const response = await fetch('/api' + path, {
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers }
  })
  if (response.status === 204) return null
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(result?.error || `Request failed (${response.status}).`)
  return result
}

export const notesApi = {
  list: () => request('/notes'),
  get: id => request(`/notes/${id}`),
  create: note => request('/notes', { method: 'POST', body: JSON.stringify(note) }),
  update: (id, note) => request(`/notes/${id}`, { method: 'PATCH', body: JSON.stringify(note) }),
  delete: id => request(`/notes/${id}`, { method: 'DELETE' })
}
