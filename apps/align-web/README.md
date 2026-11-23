# Align in WebOS

Install Rust 1.100.0 with the wasm32-wasip1 target. From the repository root
run `scripts/build-web.sh dist`. The build uses the browser crate's
Cargo.lock and packages the HTML, module worker, WASI adapter and portable
Align engine. Put the output in `native/` beside `workspace.mjs` and
`workspace.css` when mounting it in WebOS.

In WebOS, add recordings from Files or choose an entire folder. The worker
matches the recordings and the page displays the resulting timeline. Save
Result writes the native Align synchronization JSON with the exact linked
Files revisions. Open saved result restores those revisions and the solved
timeline. A conflicting save can be recovered with Save As.

Device files remain local to the browser worker. To save a reopenable result,
add its recordings through WebOS Files. Export writes one ZIP containing the
selected Premiere Pro, Resolve and Final Cut Pro timelines and any generated
audio. Keep the original media in the same folder layout when relinking it
on the editing computer. The browser uses Align's portable in-process formats.
Containers requiring an FFmpeg process, AAF and imported editing timelines
require the desktop or CLI build.

Align is licensed under GPL-3.0-only. The corresponding source archive served
with the browser app includes the pinned source, browser Cargo lockfile,
vendored browser dependencies and offline build instructions.
