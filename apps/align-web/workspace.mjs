// SPDX-License-Identifier: GPL-3.0-only

export const mediaExtensions = ['.mov', '.mp4', '.m4v', '.wav', '.wave', '.bwf', '.aif', '.aiff', '.aifc', '.mp3', '.m4a', '.aac', '.caf'];
const revision = /^[a-f0-9]{64}$/;
const invalidName = /[\\/:\u0000-\u001f]/;

function fileName(value) {
  if (typeof value !== 'string' || !value || value === '.' || value === '..' || invalidName.test(value)) {
    throw Error('Enter a name without slashes.');
  }
  return value;
}

function filePath(value, allowRoot = false) {
  if (typeof value !== 'string') throw Error('Choose a path in My files.');
  const path = value.replace(/^\//, '');
  if (!path && allowRoot) return '';
  path.split('/').forEach(fileName);
  if (path === '.app' || path.startsWith('.app/')) throw Error('Choose a folder outside app settings.');
  return path;
}

function isMedia(path) {
  return mediaExtensions.some(extension => path.toLowerCase().endsWith(extension));
}

export function mount(host) {
  const owner = host.storage.workspaceOwner();
  const session = host.session();
  const abort = new AbortController();
  const {signal} = abort;
  const element = document.createElement('section');
  element.className = 'window-content align-workspace';
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = new URL('./workspace.css', import.meta.url).href;
  const frame = document.createElement('iframe');
  frame.title = 'Align timeline';
  element.append(style, frame);

  let context, releaseWriter;
  let busy = false, dirty = false, transferring = false;
  let pending = Promise.resolve();
  function workspace() {
    if (signal.aborted || owner !== host.storage.workspaceOwner() || session !== host.session() || !context?.valid()) {
      throw new DOMException('This Files workspace ended.', 'AbortError');
    }
    if (transferring) throw Error('Files are being transferred.');
    return context.files;
  }

  async function select(extensions, foldersOnly = false) {
    workspace();
    const selected = await host.storage.pickWorkspaceFile({extensions, foldersOnly, signal});
    workspace();
    return selected == null ? null : filePath(selected, foldersOnly);
  }

  frame.alignWorkspace = {
    onOpen(callback) {
      const location = host.w.launchContext;
      if (location?.storage === 'account' && location.owner === owner) {
        void callback(filePath(location.path), location.restore ? undefined : location.sha256);
      }
    },
    pickMedia: () => select(mediaExtensions),
    pickResult: () => select(['.align.json']),
    confirmDiscard: () => host.ui.confirm('Discard the unsaved Align result?', {confirmLabel: 'Discard', signal}),
    async listMedia() {
      const start = await select([], true);
      if (start == null) return null;
      const matches = [];
      const directories = [start];
      while (directories.length) {
        const parent = directories.pop();
        const {entries} = await workspace().list(parent, {signal});
        for (const entry of entries) {
          if (entry.deleted || entry.name === '.app') continue;
          const path = filePath(parent ? `${parent}/${entry.name}` : entry.name);
          if (entry.directory) directories.push(path);
          else if (isMedia(path)) matches.push(path);
        }
      }
      workspace();
      return matches.sort();
    },
    async chooseName(name, extension) {
      if (!['.align.json', '.zip'].includes(extension)) throw Error('Unsupported output type.');
      const folder = await select([], true);
      if (folder == null) return null;
      const choice = await host.ui.prompt('File name', {title: 'Save Align file', value: name, confirmLabel: 'Save', signal});
      if (choice == null) return null;
      workspace();
      let leaf = fileName(choice.trim());
      if (leaf.toLowerCase() === extension) throw Error('Enter a file name before the extension.');
      if (!leaf.toLowerCase().endsWith(extension)) leaf += extension;
      return folder ? `${folder}/${leaf}` : leaf;
    },
    async read(raw, expected) {
      const path = filePath(raw);
      if (!isMedia(path) && !path.toLowerCase().endsWith('.align.json')) throw Error('Choose media or an Align result.');
      if (expected !== undefined && !revision.test(expected)) throw Error('Invalid Files revision.');
      const {data, sha256} = await workspace().read(path, {signal});
      workspace();
      if (!revision.test(sha256)) throw Error('Files returned an invalid revision.');
      if (expected !== undefined && expected !== sha256) throw Error(`${path} changed since the result was saved. Restore the linked revision or synchronize the current media.`);
      return {path, sha256, bytes: data};
    },
    write(raw, bytes, expected) {
      const write = pending.then(async () => {
        const path = filePath(raw);
        if (!/\.(align\.json|zip)$/i.test(path) || (expected !== null && !revision.test(expected))) {
          throw Error('Invalid Align output or Files revision.');
        }
        try {
          const {sha256} = await workspace().write(path, new Blob([bytes]), expected, {signal});
          workspace();
          if (!revision.test(sha256)) throw Error('Files did not confirm the save.');
          return sha256;
        } catch (error) {
          if (error?.status === 409) throw Error('This file already exists or changed. Save under a new name to keep both copies.');
          throw error;
        }
      });
      pending = write.catch(() => {});
      return write;
    },
    bind(path, sha256) {
      workspace();
      host.desktop.updateAccountFileBinding(host.w, {owner, path, sha256});
    },
    setState(state) {
      busy = !!state.busy;
      dirty = !!state.dirty;
    },
  };

  const ready = (async () => {
    context = await host.storage.workspaceFileContext();
    if (context.owner !== owner) throw Error('Align belongs to another Files workspace.');
    workspace();
    releaseWriter = context.registerFileWriter?.(async () => {
      await pending;
      if (busy || dirty) throw Error('Save the Align result and finish the current action before transferring Files.');
      transferring = true;
      frame.inert = true;
      return () => {frame.inert = false; transferring = false;};
    });
    frame.src = new URL('./native/index.html', import.meta.url).href;
  })();
  ready.catch(error => {
    if (!signal.aborted) element.replaceChildren(document.createTextNode(error.message));
  });

  return {
    element,
    ready,
    focus: () => frame.focus(),
    async requestClose() {
      await pending;
      if (busy) return host.ui.confirm('Stop the current Align action and close?', {confirmLabel: 'Close', signal});
      return !dirty || host.ui.confirm('Discard the unsaved Align result?', {confirmLabel: 'Discard', signal});
    },
    dispose() {
      abort.abort();
      releaseWriter?.();
    },
  };
}
