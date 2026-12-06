"""Serve the current dist build for collaborative editing, without the offline player cache."""
import json
import os
import sys
from pathlib import Path

import uvicorn
from starlette.responses import Response
from starlette.staticfiles import StaticFiles

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'assignments-portal'))
from app import app as api

dist = root / 'dist'
files = StaticFiles(directory=dist, html=True)
retire_worker = """
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  await self.clients.claim();
  for (const name of await caches.keys()) {
    if (/^(seemaths-browser-|seemaths-static-|seemaths-shell-|quode-offline-|quode-arcade-)/.test(name)) await caches.delete(name);
  }
  await self.registration.unregister();
})()));
"""
watch = """
if (window.top === window) {
  window.seeMathsLivePreview = true;
  document.documentElement.dataset.previewBuild = BUILD;
  const currentUrl = new URL(location.href);
  if (currentUrl.searchParams.has('build')) {
    currentUrl.searchParams.delete('build');
    history.replaceState(history.state, '', currentUrl);
  }
  async function clearPreviousOfflineBuild() {
    if (!('serviceWorker' in navigator)) return;
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map(registration => registration.unregister()));
    const names = await caches.keys();
    await Promise.all(names.filter(name => /^(seemaths-browser-|seemaths-static-|seemaths-shell-|quode-offline-|quode-arcade-)/.test(name)).map(name => caches.delete(name)));
    if (registrations.length && navigator.serviceWorker.controller) location.reload();
  }
  clearPreviousOfflineBuild().catch(console.warn);
  let checking = false;
  const refresh = async () => {
    if (checking) return;
    checking = true;
    try {
      const response = await fetch('/__preview_release', {cache:'no-store'});
      if (response.ok && (await response.text()) !== BUILD) {
        window.dispatchEvent(new Event('preview-before-reload'));
        location.reload();
      }
    } catch {} finally { checking = false; }
  };
  setInterval(refresh, 2000);
  window.addEventListener('focus', refresh);
}
"""


async def preview(scope, receive, send):
    path = scope.get('path', '')
    if path.startswith(('/api/assignments', '/api/config', '/manage/', '/exercises', '/a/')):
        return await api(scope, receive, send)
    if path.strip('/').isdigit():
        scope = dict(scope, path='/exercise-player.html')

    async def no_cache(message):
        if message['type'] == 'http.response.start':
            headers = [(k, v) for k, v in message['headers'] if k.lower() not in (b'cache-control', b'etag', b'last-modified')]
            message = dict(message, headers=headers + [(b'cache-control', b'no-store')])
        await send(message)

    if path.endswith(('/sw.js', '/service-worker.js')):
        target = Response(retire_worker, media_type='text/javascript')
    elif path in ('/__preview_release', '/pwa.js', '/runtime/pwa-register.js'):
        release = json.loads((dist / 'static-release.json').read_text())['release']
        target = (Response(release) if path == '/__preview_release' else
                  Response(watch.replace('BUILD', json.dumps(release)), media_type='text/javascript'))
    else:
        target = files
    # Old validators can accompany the first refresh after switching preview servers.
    scope = dict(scope, headers=[(k, v) for k, v in scope['headers'] if k.lower() not in (b'if-none-match', b'if-modified-since')])
    await target(scope, receive, no_cache)


if __name__ == '__main__':
    uvicorn.run(preview, host='127.0.0.1', port=int(os.environ.get('PREVIEW_PORT', '18953')), lifespan='off')
