/**
 * Host half of the knowledge-base bundle.
 *
 * Owns durable knowledge bases, document extraction, import/export, per-session
 * mounting, and prompt-time retrieval. The browser reaches every operation
 * through one authenticated exact Fetch route; mounted sessions receive their
 * relevant excerpts as durable runtime context and may search for more with a
 * dedicated tool.
 */
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { extractDocument, ExtractionError, MAX_DOCUMENT_CHARS, MAX_FILE_BYTES } from './lib/extract.js'
import {
  buildCombinedKnowledgeContext,
  chunkText,
  ensureChunks,
  extractQueryFromMessages,
  searchKnowledgeBase,
} from './lib/text.js'

export const name = 'knowledge-base'
export const inject = ['connection', 'systemPrompt']

const ROUTE_PATH = '/api/knowledge-base'
const ARCHIVE_ROUTE_PATH = '/api/knowledge-base/archive'
const ARCHIVE_FORMAT = 'dsh-knowledge-base-archive'
const ARCHIVE_VERSION = 1
const MAX_ARCHIVE_BYTES = 512 * 1024 * 1024
const MAX_REQUEST_BYTES = 40 * 1024 * 1024
const MAX_IMPORT_FILE_BYTES = Math.ceil(MAX_FILE_BYTES * 4 / 3) + 4096
const MAX_KNOWLEDGE_BASES = 200
const MAX_DOCUMENTS_PER_BASE = 2000
const MAX_MOUNTED_BASES_PER_SESSION = 10
const MAX_NAME_CHARS = 120
const MAX_DESCRIPTION_CHARS = 1000
const MAX_SESSION_ID_CHARS = 200

const DEFAULT_CONTEXT_CHARS = 6000
const DEFAULT_TOP_K = 6
const DEFAULT_CHUNK_CHARS = 900
const DEFAULT_OVERLAP = 120

/** A failure whose code and message are safe to show to the user. */
class KbError extends Error {
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'KbError'
    this.code = code
    this.status = status
  }
}

/** Clamp one configured integer. */
function integerSetting(value, fallback, min, max, label, ctx) {
  if (value === undefined) return fallback
  if (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max) return value
  ctx?.logger?.warn?.(`knowledge-base: ${label} must be an integer between ${min} and ${max}; using ${fallback}`)
  return fallback
}

/** Resolve plugin row configuration with safe defaults. */
function resolveSettings(config, ctx) {
  const value = config !== null && typeof config === 'object' ? config : {}
  const defaultDir = process.env.DSH_PROFILE_DIR
    ? path.join(process.env.DSH_PROFILE_DIR, 'knowledge-base')
    : path.join(os.homedir(), '.dsh', 'knowledge-base')
  const chunkChars = integerSetting(value.chunkChars, DEFAULT_CHUNK_CHARS, 300, 3000, 'chunkChars', ctx)
  const overlapMax = Math.min(300, Math.floor(chunkChars / 3))
  return {
    dataDir: typeof value.dataDir === 'string' && value.dataDir.trim() !== '' ? path.resolve(value.dataDir.trim()) : defaultDir,
    maxContextChars: integerSetting(value.maxContextChars, DEFAULT_CONTEXT_CHARS, 1200, 30000, 'maxContextChars', ctx),
    topK: integerSetting(value.topK, DEFAULT_TOP_K, 1, 20, 'topK', ctx),
    chunkChars,
    chunkOverlap: integerSetting(value.chunkOverlap, Math.min(DEFAULT_OVERLAP, overlapMax), 0, overlapMax, 'chunkOverlap', ctx),
  }
}

/** The empty durable state. */
function emptyState() {
  return { version: 2, knowledgeBases: [], attachments: {} }
}

/** Validate a persisted or imported timestamp. */
function timestamp(value, fallback = new Date().toISOString()) {
  return typeof value === 'string' && value !== '' ? value : fallback
}

/** Validate and normalize a knowledge base name. */
function cleanName(value) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text === '') throw new KbError('name-required', 'Enter a knowledge base name.')
  if (text.length > MAX_NAME_CHARS) throw new KbError('name-too-long', `The name can be at most ${MAX_NAME_CHARS} characters.`)
  return text
}

/** Validate an optional description. */
function cleanDescription(value) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text.length > MAX_DESCRIPTION_CHARS) {
    throw new KbError('description-too-long', `The description can be at most ${MAX_DESCRIPTION_CHARS} characters.`)
  }
  return text
}

/** Stable short identifier. */
function newId(prefix) {
  return `${prefix}_${randomUUID().replaceAll('-', '').slice(0, 16)}`
}

/** Infer a display kind from an extension when older archives lack one. */
function inferKind(ext) {
  const lower = String(ext ?? '').toLowerCase()
  if (lower === 'pdf') return 'pdf'
  if (lower === 'epub') return 'epub'
  if (lower === 'doc' || lower === 'docx') return lower
  if (lower === 'html' || lower === 'htm' || lower === 'xhtml') return 'html'
  return 'text'
}

/** Normalize a doc record read from disk or one archive. */
function normalizeDocument(raw, settings, now, label, reuseChunks = true) {
  if (raw === null || typeof raw !== 'object') throw new KbError('invalid-archive', `${label} contains an invalid document record.`)
  const docName = typeof raw.name === 'string' ? raw.name.trim() : ''
  const text = typeof raw.text === 'string' ? raw.text : ''
  if (docName === '' || text.trim() === '') throw new KbError('invalid-archive', `${label} contains a document without a name or text.`)
  if (text.length > MAX_DOCUMENT_CHARS) throw new KbError('too-large', `${docName} exceeds the ${MAX_DOCUMENT_CHARS} character limit.`)
  const ext = (typeof raw.ext === 'string' ? raw.ext : path.extname(docName).replace(/^\./, '')).toLowerCase()
  const doc = {
    id: typeof raw.id === 'string' && raw.id.trim() !== '' ? raw.id.trim().slice(0, 120) : newId('doc'),
    name: docName.slice(0, 260),
    ext,
    kind: typeof raw.kind === 'string' && raw.kind !== '' ? raw.kind : inferKind(ext),
    size: Number.isFinite(Number(raw.size)) ? Math.max(0, Math.floor(Number(raw.size))) : Buffer.byteLength(text, 'utf8'),
    chars: text.length,
    text,
    chunks: [],
    addedAt: timestamp(raw.addedAt, now),
    ...(raw.truncated === true ? { truncated: true } : {}),
  }
  doc.chunks = reuseChunks && Array.isArray(raw.chunks) && raw.chunks.every(chunk => typeof chunk === 'string') && raw.chunks.length > 0
    ? raw.chunks
    : chunkText(text, { chunkChars: settings.chunkChars, overlap: settings.chunkOverlap })
  return doc
}

/** Validate the durable store file; rejects rather than serving partial data. */
function normalizeStoredState(raw, settings) {
  if (raw === null || typeof raw !== 'object' || !Array.isArray(raw.knowledgeBases)) {
    throw new KbError('invalid-store', 'The knowledge-base store is malformed.')
  }
  const now = new Date().toISOString()
  const state = emptyState()
  for (const item of raw.knowledgeBases) {
    if (item === null || typeof item !== 'object' || typeof item.id !== 'string' || typeof item.name !== 'string') {
      throw new KbError('invalid-store', 'The knowledge-base store contains an invalid base.')
    }
    const documents = []
    for (const doc of Array.isArray(item.documents) ? item.documents : []) {
      documents.push(normalizeDocument(doc, settings, now, 'The knowledge-base store'))
    }
    state.knowledgeBases.push({
      id: item.id,
      name: item.name,
      description: typeof item.description === 'string' ? item.description : '',
      createdAt: timestamp(item.createdAt, now),
      updatedAt: timestamp(item.updatedAt, timestamp(item.createdAt, now)),
      documents,
    })
  }
  const ids = new Set(state.knowledgeBases.map(kb => kb.id))
  for (const [sessionId, value] of Object.entries(raw.attachments ?? {})) {
    if (typeof sessionId !== 'string') continue
    // Version 1 stored one base id per session; version 2 stores an ordered list.
    const candidates = Array.isArray(value) ? value : typeof value === 'string' ? [value] : []
    const mounted = []
    for (const kbId of candidates) {
      if (typeof kbId === 'string' && ids.has(kbId) && !mounted.includes(kbId)
        && mounted.length < MAX_MOUNTED_BASES_PER_SESSION) mounted.push(kbId)
    }
    if (mounted.length > 0) state.attachments[sessionId] = mounted
  }
  return state
}

/** A metadata-only view of one document. */
function documentMeta(doc) {
  return {
    id: doc.id,
    name: doc.name,
    ext: doc.ext,
    kind: doc.kind,
    size: doc.size,
    chars: doc.chars,
    addedAt: doc.addedAt,
    chunkCount: Array.isArray(doc.chunks) ? doc.chunks.length : 0,
    ...(doc.truncated === true ? { truncated: true } : {}),
  }
}

/** A metadata-only view of one knowledge base. */
function baseSummary(kb) {
  return {
    id: kb.id,
    name: kb.name,
    description: kb.description,
    createdAt: kb.createdAt,
    updatedAt: kb.updatedAt,
    documentCount: kb.documents.length,
    totalChars: kb.documents.reduce((sum, doc) => sum + (doc.chars ?? doc.text?.length ?? 0), 0),
    documents: kb.documents.map(documentMeta),
  }
}

/** Full export record, without derived chunks or session bindings. */
function baseArchive(kb) {
  return {
    id: kb.id,
    name: kb.name,
    description: kb.description,
    createdAt: kb.createdAt,
    updatedAt: kb.updatedAt,
    documents: kb.documents.map(doc => ({
      id: doc.id,
      name: doc.name,
      ext: doc.ext,
      kind: doc.kind,
      size: doc.size,
      chars: doc.chars,
      text: doc.text,
      addedAt: doc.addedAt,
      ...(doc.truncated === true ? { truncated: true } : {}),
    })),
  }
}

/** JSON response helper. */
function reply(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

/** A response for one failed route call; unexpected details stay in the Host log. */
function failureReply(service, error) {
  if (error instanceof KbError) {
    return reply({ ok: false, code: error.code, message: error.message }, error.status)
  }
  const detail = error instanceof Error ? error.message : String(error)
  service.ctx.logger?.error?.(`knowledge-base: ${detail}`)
  return reply({ ok: false, code: 'internal', message: `The knowledge-base operation failed: ${detail}` }, 500)
}

/** Pick a name not used by another base; ID replacements use this too. */
function uniqueBaseName(state, name, exceptId) {
  const taken = new Set(
    state.knowledgeBases
      .filter(kb => kb.id !== exceptId)
      .map(kb => kb.name.trim().toLocaleLowerCase()),
  )
  let candidate = name
  let counter = 2
  while (taken.has(candidate.trim().toLocaleLowerCase())) {
    candidate = `${name} (${counter})`
    counter += 1
  }
  return candidate
}

/** Durable, serialized knowledge-base service shared by HTTP and model callers. */
class KnowledgeBaseService {
  constructor(ctx, settings) {
    this.ctx = ctx
    this.settings = settings
    this.dataDir = settings.dataDir
    this.storeFile = path.join(this.dataDir, 'store.json')
    this.state = emptyState()
    this.queue = Promise.resolve()
    this.ready = this.load()
  }

  async load() {
    await fs.mkdir(this.dataDir, { recursive: true })
    let rawText
    try {
      rawText = await fs.readFile(this.storeFile, 'utf8')
    } catch (error) {
      if (error?.code === 'ENOENT') return
      throw error
    }
    try {
      this.state = normalizeStoredState(JSON.parse(rawText), this.settings)
    } catch (error) {
      const backup = `${this.storeFile}.invalid-${Date.now()}`
      await fs.rename(this.storeFile, backup).catch(() => {})
      this.ctx.logger?.warn?.(`knowledge-base: store was unreadable and was moved to ${backup}: ${error.message}`)
      this.state = emptyState()
    }
  }

  async write(next) {
    await fs.mkdir(this.dataDir, { recursive: true })
    const temporary = `${this.storeFile}.${process.pid}.${Date.now()}.tmp`
    await fs.writeFile(temporary, JSON.stringify(next), 'utf8')
    await fs.rename(temporary, this.storeFile)
  }

  /** Serialize a mutation, persist it, then publish it to readers. */
  async mutate(change) {
    await this.ready
    const run = async () => {
      const draft = structuredClone(this.state)
      const result = await change(draft)
      await this.write(draft)
      this.state = draft
      return result
    }
    const operation = this.queue.then(run, run)
    this.queue = operation.then(() => undefined, () => undefined)
    return operation
  }

  /** Client-safe snapshot: metadata plus current session bindings. */
  snapshot() {
    return {
      knowledgeBases: this.state.knowledgeBases.map(baseSummary),
      attachments: Object.fromEntries(
        Object.entries(this.state.attachments).map(([sessionId, kbIds]) => [sessionId, [...kbIds]]),
      ),
    }
  }

  /** Find a base by id, or throw a stable not-found failure. */
  requireBase(state, id) {
    const kb = state.knowledgeBases.find(item => item.id === id)
    if (kb === undefined) throw new KbError('not-found', 'This knowledge base no longer exists.', 404)
    return kb
  }

  /** Reject a duplicate name against a different base. */
  assertNameAvailable(state, name, exceptId) {
    const lower = name.toLocaleLowerCase()
    if (state.knowledgeBases.some(kb => kb.id !== exceptId && kb.name.trim().toLocaleLowerCase() === lower)) {
      throw new KbError('name-taken', 'A knowledge base with that name already exists.', 409)
    }
  }

  async create({ name, description }) {
    const clean = cleanName(name)
    const desc = cleanDescription(description)
    const now = new Date().toISOString()
    return this.mutate((state) => {
      this.assertNameAvailable(state, clean, undefined)
      if (state.knowledgeBases.length >= MAX_KNOWLEDGE_BASES) {
        throw new KbError('too-many-bases', `At most ${MAX_KNOWLEDGE_BASES} knowledge bases are supported.`)
      }
      const kb = { id: newId('kb'), name: clean, description: desc, createdAt: now, updatedAt: now, documents: [] }
      state.knowledgeBases.push(kb)
      return baseSummary(kb)
    })
  }

  async update({ id, name, description }) {
    const clean = cleanName(name)
    const desc = cleanDescription(description)
    return this.mutate((state) => {
      const kb = this.requireBase(state, id)
      this.assertNameAvailable(state, clean, id)
      kb.name = clean
      kb.description = desc
      kb.updatedAt = new Date().toISOString()
      return baseSummary(kb)
    })
  }

  async remove(id) {
    return this.mutate((state) => {
      const index = state.knowledgeBases.findIndex(kb => kb.id === id)
      if (index < 0) throw new KbError('not-found', 'This knowledge base no longer exists.', 404)
      const [removed] = state.knowledgeBases.splice(index, 1)
      for (const [sessionId, kbIds] of Object.entries(state.attachments)) {
        const remaining = kbIds.filter(kbId => kbId !== id)
        if (remaining.length === 0) delete state.attachments[sessionId]
        else state.attachments[sessionId] = remaining
      }
      return { id, name: removed.name, documents: removed.documents.length }
    })
  }

  async addDocument(kbId, name, buffer, declaredName) {
    await this.ready
    const fileName = String(declaredName || name || '').trim().slice(0, 260)
    if (fileName === '') throw new KbError('file-name-required', 'The uploaded file has no name.')
    try {
      const extracted = await extractDocument(fileName, buffer)
      const now = new Date().toISOString()
      return await this.mutate((state) => {
        const kb = this.requireBase(state, kbId)
        const ext = path.extname(fileName).replace(/^\./, '').toLowerCase()
        const chunks = chunkText(extracted.text, { chunkChars: this.settings.chunkChars, overlap: this.settings.chunkOverlap })
        const previous = kb.documents.find(doc => doc.name === fileName)
        if (previous !== undefined) {
          Object.assign(previous, {
            ext,
            kind: extracted.kind,
            size: buffer.length,
            chars: extracted.text.length,
            text: extracted.text,
            chunks,
            addedAt: now,
            ...(extracted.truncated ? { truncated: true } : {}),
          })
          if (!extracted.truncated) delete previous.truncated
          kb.updatedAt = now
          return { document: { ...documentMeta(previous), name: fileName }, replaced: true }
        }
        if (kb.documents.length >= MAX_DOCUMENTS_PER_BASE) {
          throw new KbError('too-many-documents', `A knowledge base can contain at most ${MAX_DOCUMENTS_PER_BASE} documents.`)
        }
        const doc = {
          id: newId('doc'),
          name: fileName,
          ext,
          kind: extracted.kind,
          size: buffer.length,
          chars: extracted.text.length,
          text: extracted.text,
          chunks,
          addedAt: now,
          ...(extracted.truncated ? { truncated: true } : {}),
        }
        kb.documents.push(doc)
        kb.updatedAt = now
        return { document: { ...documentMeta(doc), name: fileName }, replaced: false }
      })
    } catch (error) {
      if (error instanceof ExtractionError) throw new KbError(error.code, error.message, error.code === 'too-large' ? 413 : 400)
      throw error
    }
  }

  async removeDocument(kbId, docId) {
    return this.mutate((state) => {
      const kb = this.requireBase(state, kbId)
      const index = kb.documents.findIndex(doc => doc.id === docId)
      if (index < 0) throw new KbError('not-found', 'This document no longer exists.', 404)
      const [removed] = kb.documents.splice(index, 1)
      kb.updatedAt = new Date().toISOString()
      return { kbId, documentId: docId, name: removed.name }
    })
  }

  async attach(sessionId, kbId) {
    const session = typeof sessionId === 'string' ? sessionId.trim() : ''
    if (session === '' || session.length > MAX_SESSION_ID_CHARS) throw new KbError('invalid-session', 'The session identifier is missing or invalid.')
    return this.mutate((state) => {
      if (typeof kbId !== 'string' || kbId === '') throw new KbError('not-found', 'A knowledge base id is required.', 400)
      const kb = this.requireBase(state, kbId)
      const mounted = state.attachments[session] ?? []
      if (!mounted.includes(kb.id)) {
        if (mounted.length >= MAX_MOUNTED_BASES_PER_SESSION) {
          throw new KbError('too-many-mounted', `A session can mount at most ${MAX_MOUNTED_BASES_PER_SESSION} knowledge bases.`, 409)
        }
        state.attachments[session] = [...mounted, kb.id]
      }
      return { sessionId: session, kbId: kb.id, name: kb.name, kbIds: [...state.attachments[session]] }
    })
  }

  async detach(sessionId, kbId) {
    const session = typeof sessionId === 'string' ? sessionId.trim() : ''
    if (session === '' || session.length > MAX_SESSION_ID_CHARS) throw new KbError('invalid-session', 'The session identifier is missing or invalid.')
    return this.mutate((state) => {
      const mounted = state.attachments[session] ?? []
      if (kbId === null || kbId === undefined || kbId === '') {
        delete state.attachments[session]
        return { sessionId: session, kbIds: [] }
      }
      const remaining = mounted.filter(id => id !== kbId)
      if (remaining.length === 0) delete state.attachments[session]
      else state.attachments[session] = remaining
      return { sessionId: session, kbIds: remaining }
    })
  }

  /** Synchronous lookup used by prompt assembly and the model tool. */
  attachedBases(sessionId) {
    if (typeof sessionId !== 'string') return []
    const kbIds = this.state.attachments[sessionId]
    if (!Array.isArray(kbIds) || kbIds.length === 0) return []
    const byId = new Map(this.state.knowledgeBases.map(kb => [kb.id, kb]))
    return kbIds.map(kbId => byId.get(kbId)).filter(Boolean)
  }

  exportArchive() {
    return {
      format: ARCHIVE_FORMAT,
      version: ARCHIVE_VERSION,
      exportedAt: new Date().toISOString(),
      knowledgeBases: this.state.knowledgeBases.map(baseArchive),
    }
  }

  async importArchive(archive) {
    if (archive === null || typeof archive !== 'object' || Array.isArray(archive)) {
      throw new KbError('invalid-archive', 'The selected file is not a knowledge-base archive.')
    }
    if (archive.format !== ARCHIVE_FORMAT || archive.version !== ARCHIVE_VERSION) {
      throw new KbError('invalid-archive', 'The selected file is not a supported DSH knowledge-base archive.')
    }
    if (!Array.isArray(archive.knowledgeBases)) throw new KbError('invalid-archive', 'The archive has no knowledge bases list.')
    if (archive.knowledgeBases.length > MAX_KNOWLEDGE_BASES) throw new KbError('too-many-bases', 'The archive contains too many knowledge bases.')
    const now = new Date().toISOString()
    const incoming = []
    for (const raw of archive.knowledgeBases) {
      if (raw === null || typeof raw !== 'object') throw new KbError('invalid-archive', 'The archive contains an invalid knowledge base.')
      const kbName = cleanName(raw.name)
      const docs = Array.isArray(raw.documents) ? raw.documents : []
      if (docs.length > MAX_DOCUMENTS_PER_BASE) throw new KbError('too-many-documents', `${kbName} contains too many documents.`)
      incoming.push({
        id: typeof raw.id === 'string' && raw.id.trim() !== '' ? raw.id.trim().slice(0, 120) : undefined,
        name: kbName,
        description: cleanDescription(raw.description),
        createdAt: timestamp(raw.createdAt, now),
        updatedAt: timestamp(raw.updatedAt, now),
        documents: docs.map(doc => normalizeDocument(doc, this.settings, now, `Archive base "${kbName}"`, false)),
      })
    }
    return this.mutate((state) => {
      let added = 0
      let replaced = 0
      let documents = 0
      for (const item of incoming) {
        const existingIndex = item.id === undefined ? -1 : state.knowledgeBases.findIndex(kb => kb.id === item.id)
        if (existingIndex >= 0) {
          const existing = state.knowledgeBases[existingIndex]
          existing.name = uniqueBaseName(state, item.name, existing.id)
          existing.description = item.description
          existing.createdAt = item.createdAt
          existing.updatedAt = item.updatedAt
          existing.documents = item.documents
          replaced += 1
        } else {
          if (state.knowledgeBases.length >= MAX_KNOWLEDGE_BASES) {
            throw new KbError('too-many-bases', `Importing would exceed the limit of ${MAX_KNOWLEDGE_BASES} knowledge bases.`)
          }
          const name = uniqueBaseName(state, item.name, undefined)
          let id = item.id
          if (id === undefined) id = newId('kb')
          state.knowledgeBases.push({
            id,
            name,
            description: item.description,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
            documents: item.documents,
          })
          added += 1
        }
        documents += item.documents.length
      }
      return { added, replaced, documents, imported: added + replaced }
    })
  }
}

/** Decode and size-check one uploaded base64 file. */
function decodeUpload(body) {
  if (typeof body?.dataBase64 !== 'string' || body.dataBase64 === '') {
    throw new KbError('missing-file', 'The upload did not include file data.')
  }
  if (body.dataBase64.length > MAX_IMPORT_FILE_BYTES) {
    throw new KbError('too-large', `The file is larger than the ${Math.round(MAX_FILE_BYTES / 1024 / 1024)} MB limit.`, 413)
  }
  const buffer = Buffer.from(body.dataBase64, 'base64')
  if (buffer.length === 0) throw new KbError('empty-file', 'The uploaded file is empty.')
  if (buffer.length > MAX_FILE_BYTES) {
    throw new KbError('too-large', `The file is larger than the ${Math.round(MAX_FILE_BYTES / 1024 / 1024)} MB limit.`, 413)
  }
  return buffer
}

/** Dispatch one authenticated HTTP action. */
async function handleRequest(service, request) {
  const length = Number(request.headers.get('content-length') ?? '0')
  if (Number.isFinite(length) && length > MAX_REQUEST_BYTES) {
    return reply({ ok: false, code: 'too-large', message: 'The request body is too large.' }, 413)
  }
  let body
  try {
    body = await request.json()
  } catch {
    return reply({ ok: false, code: 'bad-request', message: 'Expected a JSON request body.' }, 400)
  }
  try {
    let result
    switch (body?.action) {
      case 'list':
        await service.ready
        return reply({ ok: true, snapshot: service.snapshot() })
      case 'create':
        result = await service.create(body)
        break
      case 'update':
        result = await service.update(body)
        break
      case 'delete':
        result = await service.remove(body.id)
        break
      case 'importFile': {
        const buffer = decodeUpload(body)
        result = await service.addDocument(body.kbId, typeof body.name === 'string' ? body.name : '', buffer, body.name)
        break
      }
      case 'deleteDocument':
        result = await service.removeDocument(body.kbId, body.docId)
        break
      case 'attach':
        result = await service.attach(body.sessionId, body.kbId)
        break
      case 'detach':
        result = await service.detach(body.sessionId, body.kbId ?? null)
        break
      case 'export':
        await service.ready
        await service.queue
        {
          const archive = service.exportArchive()
          if (Buffer.byteLength(JSON.stringify(archive), 'utf8') > MAX_ARCHIVE_BYTES) {
            throw new KbError('archive-too-large', 'The combined knowledge bases exceed the 512 MB archive limit; remove some documents before exporting.', 413)
          }
          return reply({ ok: true, archive, filename: `dsh-knowledge-bases-${new Date().toISOString().slice(0, 10)}.json` })
        }
      case 'importArchive':
        result = await service.importArchive(body.archive)
        break
      case 'search': {
        await service.ready
        const kb = body.kbId === undefined ? undefined : service.state.knowledgeBases.find(item => item.id === body.kbId)
        if (kb === undefined) throw new KbError('not-found', 'This knowledge base no longer exists.', 404)
        result = searchKnowledgeBase(kb, String(body.query ?? ''), { limit: body.limit, chunkChars: service.settings.chunkChars, overlap: service.settings.chunkOverlap })
        break
      }
      default:
        return reply({ ok: false, code: 'unknown-action', message: 'Unknown knowledge-base action.' }, 400)
    }
    return reply({ ok: true, result, snapshot: service.snapshot() })
  } catch (error) {
    return failureReply(service, error)
  }
}

/**
 * Streaming archive import: a raw JSON archive can be larger than the buffered
 * JSON route while staying within the shared 512 MB archive budget. The route
 * still receives the same authenticated browser peer.
 */
async function handleArchiveUpload(service, request) {
  const length = Number(request.headers.get('content-length') ?? '0')
  if (Number.isFinite(length) && length > MAX_ARCHIVE_BYTES) {
    return reply({ ok: false, code: 'archive-too-large', message: 'The archive exceeds the 512 MB limit.' }, 413)
  }
  try {
    if (request.body === null) throw new KbError('invalid-archive', 'The request carried no archive data.')
    const reader = request.body.getReader()
    const chunks = []
    let total = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > MAX_ARCHIVE_BYTES) {
        await reader.cancel().catch(() => {})
        throw new KbError('archive-too-large', 'The archive exceeds the 512 MB limit.', 413)
      }
      chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength))
    }
    if (total === 0) throw new KbError('invalid-archive', 'The request carried no archive data.')
    let archive
    try {
      archive = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch {
      throw new KbError('invalid-archive', 'The archive is not valid JSON.', 400)
    }
    const result = await service.importArchive(archive)
    return reply({ ok: true, result, snapshot: service.snapshot() })
  } catch (error) {
    return failureReply(service, error)
  }
}

/** Description of the optional deeper-search tool. */
const SEARCH_TOOL_DESCRIPTION = 'Search every knowledge base mounted on this session for passages matching a focused query. Use this when the provided knowledge-base excerpts are insufficient or when exact details are needed. Returns matched passages with the knowledge-base name, document name, and chunk number.'

/** The JSON schema of the search tool output. */
const SEARCH_OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    attached: { type: 'boolean' },
    knowledgeBases: { type: 'array', items: { type: 'string' } },
    matches: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          knowledgeBase: { type: 'string' },
          document: { type: 'string' },
          chunk: { type: 'integer' },
          text: { type: 'string' },
          score: { type: 'number' },
        },
        required: ['knowledgeBase', 'document', 'chunk', 'text'],
      },
    },
    note: { type: 'string' },
  },
  required: ['attached', 'knowledgeBases', 'matches'],
}

/** Render the search tool value for the model. */
function renderSearchValue(value) {
  if (value.attached !== true) return 'No knowledge base is mounted on this session. Ask the user to mount one from the composer "+" menu.'
  const lines = [`Mounted knowledge bases: ${value.knowledgeBases.join(', ')}`]
  if (typeof value.note === 'string') lines.push(value.note)
  if (value.matches.length === 0) lines.push('No matching passages were found.')
  for (let index = 0; index < value.matches.length; index += 1) {
    const match = value.matches[index]
    lines.push(`\n[${index + 1}] ${match.knowledgeBase} / ${match.document} — part ${match.chunk + 1}\n${match.text}`)
  }
  return lines.join('\n')
}

/**
 * Activate the knowledge-base Host plugin.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {object} config
 */
export function apply(ctx, config) {
  const settings = resolveSettings(config, ctx)
  const service = new KnowledgeBaseService(ctx, settings)
  // A rejected load is observed by every route through `ready`; the prompt
  // provider below reads whatever state has been published and never throws.
  service.ready.catch((error) => {
    ctx.logger?.error?.(`knowledge-base: could not open the store at ${service.storeFile}: ${error.message}`)
  })

  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTE_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: request => handleRequest(service, request),
  }), 'knowledge-base: authenticated CRUD route')

  ctx.effect(() => ctx.connection.fetch.register({
    path: ARCHIVE_ROUTE_PATH,
    methods: ['POST'],
    requestBody: 'streaming',
    fetch: request => handleArchiveUpload(service, request),
  }), 'knowledge-base: streaming archive import route')

  // Remember the current prompt for retrieval. Context providers are evaluated
  // before and then refreshed after pre-step, so the map is updated before next()
  // and the refreshed runtime context sees the current human input.
  const queries = new Map()
  ctx.on('agent/pre-step', async (payload, next) => {
    const id = payload?.agent?.id
    if (typeof id === 'string') {
      const query = extractQueryFromMessages(payload.messages)
      if (query !== '') queries.set(id, query)
    }
    return next()
  })
  ctx.on('agent/disposed', (payload) => {
    const id = payload?.agent?.id ?? payload?.agentId ?? payload?.id
    if (typeof id === 'string') queries.delete(id)
  })

  ctx.effect(() => ctx.systemPrompt.context({
    name: 'dsh-knowledge-base',
    order: 230,
    required: true,
    text: (assembly) => {
      const sessionId = assembly?.session?.id
      if (typeof sessionId !== 'string') return ''
      const kbs = service.attachedBases(sessionId)
      if (kbs.length === 0) return ''
      return buildCombinedKnowledgeContext(kbs, queries.get(sessionId) ?? '', {
        maxContextChars: settings.maxContextChars,
        topK: settings.topK,
        chunkChars: settings.chunkChars,
        overlap: settings.chunkOverlap,
      })
    },
  }), 'knowledge-base: attached-base runtime context')

  ctx.inject(['tools'], (scope) => {
    scope.effect(() => scope.tools.register({
      name: 'knowledge_base_search',
      host: 'independent',
      description: SEARCH_TOOL_DESCRIPTION,
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          query: { type: 'string', description: 'A focused natural-language or keyword query.' },
          limit: { type: 'integer', minimum: 1, maximum: 10, description: 'Maximum passages to return. Defaults to 6.' },
        },
        required: ['query'],
      },
      output: {
        schema: SEARCH_OUTPUT_SCHEMA,
        render: (_args, value) => [{ type: 'text', text: renderSearchValue(value) }],
      },
      async execute(args, exec) {
        if (typeof args?.query !== 'string' || args.query.trim() === '') {
          throw new Error('query must be a non-empty string')
        }
        const limit = Number.isInteger(args.limit) ? Math.max(1, Math.min(10, args.limit)) : 6
        const sessionId = exec?.agent?.id
        const kbs = typeof sessionId === 'string' ? service.attachedBases(sessionId) : []
        if (kbs.length === 0) return { attached: false, knowledgeBases: [], matches: [] }
        const combined = []
        let fallbackCount = 0
        for (const kb of kbs) {
          const found = searchKnowledgeBase(kb, args.query.trim(), {
            limit,
            chunkChars: settings.chunkChars,
            overlap: settings.chunkOverlap,
          })
          if (found.fallback) fallbackCount += 1
          for (const match of found.matches) {
            combined.push({
              knowledgeBase: kb.name,
              document: match.docName,
              chunk: match.chunkIndex,
              text: match.text,
              ...(match.score > 0 ? { score: match.score } : {}),
            })
          }
        }
        combined.sort((left, right) => (right.score ?? 0) - (left.score ?? 0)
          || left.knowledgeBase.localeCompare(right.knowledgeBase)
          || left.chunk - right.chunk)
        const matches = combined.slice(0, limit)
        return {
          attached: true,
          knowledgeBases: kbs.map(kb => kb.name),
          matches,
          ...(fallbackCount > 0
            ? { note: `No keyword match in ${fallbackCount} mounted knowledge base(s); opening passages may be included.` }
            : {}),
        }
      },
    }), 'knowledge-base: deeper search tool')
  })
}
