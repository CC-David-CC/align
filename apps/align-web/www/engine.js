// SPDX-License-Identifier: GPL-3.0-only
// Align in Playground (patches/pluraleyes.yaml in github.com/daijro/openplayground): the engine, a WASI module
// (apps/align-web/src/lib.rs), over the in-memory files of wasi.js. `call` runs one command; `progress(update)` gets
// what a running command reports.
import { Files, wasi } from './wasi.js'

export const files = new Files()

export async function start(source, progress) {
  const { imports, setMemory } = wasi(files)
  const decoder = new TextDecoder()
  const encoder = new TextEncoder()
  let x
  const env = {
    wasi_snapshot_preview1: imports,
    playground: { progress: (p, l) => progress(JSON.parse(decoder.decode(new Uint8Array(x.memory.buffer, p, l).slice()))) },
  }
  source = await source
  const instance = source instanceof WebAssembly.Module ? await WebAssembly.instantiate(source, env) : (await WebAssembly.instantiate(source, env)).instance
  x = instance.exports
  setMemory(x.memory)
  x._initialize?.()
  return {
    /** One command: its reply, or a throw with its error. */
    call(request) {
      const bytes = encoder.encode(JSON.stringify(request))
      const ptr = x.pg_alloc(bytes.length)
      new Uint8Array(x.memory.buffer, ptr, bytes.length).set(bytes)
      let code
      try {
        code = x.pg_call(ptr, bytes.length)
      } finally {
        x.pg_free(ptr, bytes.length)
      }
      const reply = JSON.parse(decoder.decode(new Uint8Array(x.memory.buffer, x.pg_reply_ptr(), x.pg_reply_len()).slice()))
      if (code !== 0) throw new Error(reply)
      return reply
    },
  }
}
