// SPDX-License-Identifier: GPL-3.0-only
// Align in Playground (patches/pluraleyes.yaml in github.com/daijro/openplayground): the engine in a worker, so the
// page stays responsive while a shoot synchronizes. Messages:
//
//   from the page                                   back
//   { start, module }                               { started }, or { failed }
//   { add, path, blob } or { add, path, bytes }     (media for the engine; a Blob is read where it is needed)
//   { remove, path }
//   { call, id, request }                           { id, reply } or { id, error }, then the files it wrote:
//                                                   { id, written: [{ path, bytes }] }
//   and, while a call runs, its progress: { progress }
import { files, start } from './engine.js'

let engine = null

onmessage = async ({ data }) => {
  if (data.start) {
    try {
      engine = await start(data.module, (progress) => postMessage({ progress }))
      postMessage({ started: true })
    } catch (e) {
      postMessage({ failed: String(e.message ?? e) })
    }
  } else if (data.add) {
    if (data.blob) files.putBlob(data.path, data.blob)
    else files.put(data.path, data.bytes)
  } else if (data.remove) files.remove(data.remove, false)
  else if (data.call) {
    files.takeChanges()
    let reply, error
    try {
      reply = engine.call(data.request)
    } catch (e) {
      error = String(e.message ?? e)
    }
    const exportRoot = data.request.cmd === 'export' && !error ? data.request.directory + '/' : null
    const written = files
      .takeChanges()
      .filter((p) => exportRoot && p.startsWith(exportRoot) && files.bytes(p))
      .map((path) => ({ path, bytes: files.bytes(path).slice() }))
    postMessage({ id: data.id, reply, error, written }, written.map((w) => w.bytes.buffer))
  }
}
