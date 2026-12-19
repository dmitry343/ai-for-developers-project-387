// Web server of the local e2e stack (docs/adr/0005-e2e-local-stack-in-check-docker-in-ci.md).
// Repeats the routing rules of the Docker image's docker/Caddyfile (docs/adr/0004-spa-frontend-single-frankenphp-process.md):
//   1. /api/* and /up are proxied to Laravel (`php artisan serve`);
//   2. an existing file of the SPA build is served as is; /_nuxt/* is immutable;
//   3. any other path gets index.html (no-cache), so nested routes open and reload directly; a directory
//      (/_nuxt/, /owner/) is not a file and gets the root index.html too.
// Keep it in step with the Caddyfile: the CI run of the same tests against the image catches drift.
// No dependencies: plain Node.js.
//
// Environment: PORT (default 3100), BACKEND_URL (default http://127.0.0.1:8100),
// PUBLIC_DIR (default .output/public, the output of `nuxt generate`).

import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { request as httpRequest, createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'

const port = Number(process.env.PORT ?? 3100)
const backend = new URL(process.env.BACKEND_URL ?? 'http://127.0.0.1:8100')
const publicDir = resolve(process.env.PUBLIC_DIR ?? '.output/public')

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
}

const isBackendPath = (pathname) => pathname.startsWith('/api/') || pathname === '/up'

const proxy = (req, res) => {
  const upstream = httpRequest(
    {
      hostname: backend.hostname,
      port: backend.port,
      method: req.method,
      path: req.url,
      headers: { ...req.headers, host: backend.host },
    },
    (upstreamRes) => {
      res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers)
      upstreamRes.pipe(res)
    },
  )
  upstream.on('error', () => {
    res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('Backend is not reachable')
  })
  req.pipe(upstream)
}

const sendFile = (res, file, cacheControl, method) => {
  res.writeHead(200, {
    'content-type': contentTypes[extname(file)] ?? 'application/octet-stream',
    'cache-control': cacheControl,
  })
  if (method === 'HEAD') return res.end()
  createReadStream(file).pipe(res)
}

// The file under publicDir for a request path, or null: missing, a directory, or outside publicDir.
const existingFile = async (pathname) => {
  let decoded
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  const file = join(publicDir, decoded)
  if (!file.startsWith(publicDir + sep)) return null
  try {
    return (await stat(file)).isFile() ? file : null
  } catch {
    return null
  }
}

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost')
  if (isBackendPath(pathname)) return proxy(req, res)

  const file = await existingFile(pathname)
  if (file) {
    const immutable = pathname.startsWith('/_nuxt/')
    return sendFile(
      res,
      file,
      immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      req.method,
    )
  }
  return sendFile(res, join(publicDir, 'index.html'), 'no-cache', req.method)
})

server.listen(port, () => {
  console.log(`e2e web server on http://localhost:${port}: ${publicDir}, API → ${backend.origin}`)
})
