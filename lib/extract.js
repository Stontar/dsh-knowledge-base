/** Document extraction for plain text, Markdown, Word, PDF, and EPUB files. */
import path from 'node:path'
import { normalizeText } from './text.js'

/** Maximum accepted size of one imported source file. */
export const MAX_FILE_BYTES = 20 * 1024 * 1024
/** Maximum normalized characters kept from one source document. */
export const MAX_DOCUMENT_CHARS = 4_000_000

/** A stable, user-presentable extraction failure. */
export class ExtractionError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'ExtractionError'
    this.code = code
  }
}

const TEXT_LIKE = new Set([
  'txt', 'text', 'md', 'markdown', 'mdown', 'mkdn', 'rst', 'log', 'csv', 'tsv', 'json', 'yml', 'yaml', 'xml',
])
const HTML_LIKE = new Set(['html', 'htm', 'xhtml'])
const WORD = new Set(['doc', 'docx'])

/** Lower-case extension without its dot. */
export function extensionOf(name) {
  const base = String(name ?? '').replace(/^.*[\\/]/, '')
  const dot = base.lastIndexOf('.')
  return dot <= 0 ? '' : base.slice(dot + 1).toLowerCase()
}

/** Decode common named and numeric XML/HTML entities. */
function decodeEntities(text) {
  const named = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ensp: ' ', emsp: ' ',
    ndash: '–', mdash: '—', hellip: '…', middot: '·', bull: '•', laquo: '«', raquo: '»',
    ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', copy: '©', reg: '®', trade: '™',
    times: '×', divide: '÷', deg: '°', plusmn: '±', euro: '€', pound: '£', yen: '¥',
  }
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (whole, body) => {
    const key = body.toLowerCase()
    if (key.startsWith('#x')) {
      const code = Number.parseInt(key.slice(2), 16)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
    }
    if (key.startsWith('#')) {
      const code = Number.parseInt(key.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
    }
    return named[key] ?? whole
  })
}

/** Convert markup to readable plain text while preserving block boundaries. */
export function markupToText(html) {
  let value = String(html ?? '')
  value = value.replace(/<!--[\s\S]*?-->/g, ' ')
  value = value.replace(/<(script|style|noscript|template|svg|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
  value = value.replace(/<(nav|aside)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
  value = value.replace(/<br\s*\/?>/gi, '\n')
  value = value.replace(/<\/(p|div|section|article|li|tr|h[1-6]|blockquote|pre|table|dl|dt|dd|figure|figcaption)\s*>/gi, '\n')
  value = value.replace(/<(li|h[1-6]|tr|p|div|section|article|blockquote|pre)\b[^>]*>/gi, '\n')
  value = value.replace(/<\/(td|th)\s*>/gi, '\t')
  value = value.replace(/<[^>]+>/g, '')
  value = decodeEntities(value)
  value = value.replace(/[\u00a0\u2007\u202f]/g, ' ')
  value = value.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n')
  value = value.replace(/\n{3,}/g, '\n\n')
  return value.trim()
}

/** Decode a text file: BOM-aware Unicode first, then UTF-8, then GB18030. */
export function decodeTextFile(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return normalizeText(new TextDecoder('utf-8').decode(bytes.subarray(3)))
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return normalizeText(new TextDecoder('utf-16le').decode(bytes.subarray(2)))
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return normalizeText(new TextDecoder('utf-16be').decode(bytes.subarray(2)))
  }
  let text
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    try {
      text = new TextDecoder('gb18030').decode(bytes)
    } catch {
      text = new TextDecoder('utf-8').decode(bytes)
    }
  }
  const sample = text.slice(0, 20000)
  const control = (sample.match(/[\u0000-\u0008\u000e-\u001f]/g) ?? []).length
  if (sample.length > 0 && control / sample.length > 0.02) {
    throw new ExtractionError('not-text', 'This file does not look like plain text.')
  }
  return normalizeText(text)
}

/** Recover reading-order lines from PDF.js text items. */
function textFromPdfItems(items) {
  const lines = []
  let line = ''
  let lastY
  const flush = () => {
    if (line.trim() !== '') lines.push(line.trim())
    line = ''
    lastY = undefined
  }
  for (const item of items) {
    if (item === null || typeof item !== 'object' || typeof item.str !== 'string') continue
    const y = Array.isArray(item.transform) ? item.transform[5] : undefined
    if (lastY !== undefined && y !== undefined && Math.abs(y - lastY) > 2) flush()
    const chunk = item.str
    if (chunk === '') {
      if (item.hasEOL) flush()
      continue
    }
    const previous = line.at(-1) ?? ''
    const first = chunk.at(0) ?? ''
    if (/[A-Za-z0-9]/.test(previous) && /[A-Za-z0-9]/.test(first)) line += ' '
    line += chunk
    if (y !== undefined) lastY = y
    if (item.hasEOL) flush()
  }
  flush()
  return lines.join('\n')
}

/** Extract text from a PDF with PDF.js (image-only PDFs have no OCR fallback). */
async function extractPdf(bytes) {
  let pdfjs
  try {
    pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  } catch (error) {
    throw new ExtractionError('parser-unavailable', `The PDF parser could not be loaded: ${error.message}`)
  }
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    useWorkerFetch: false,
    isEvalSupported: false,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  })
  let pdf
  try {
    pdf = await task.promise
    if (pdf.numPages > 5000) throw new ExtractionError('too-many-pages', 'The PDF has more than 5000 pages.')
    const pages = []
    let total = 0
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo += 1) {
      const page = await pdf.getPage(pageNo)
      const content = await page.getTextContent()
      const pageText = textFromPdfItems(content.items).trim()
      if (pageText !== '') {
        pages.push(`--- Page ${pageNo} ---\n${pageText}`)
        total += pageText.length
      }
      page.cleanup()
      if (total > MAX_DOCUMENT_CHARS * 1.5) break
    }
    const text = normalizeText(pages.join('\n\n'))
    if (text === '') {
      throw new ExtractionError('no-text', 'No extractable text was found. Scanned or image-only PDFs are not OCR-supported.')
    }
    return text
  } catch (error) {
    if (error instanceof ExtractionError) throw error
    throw new ExtractionError('invalid-pdf', `The PDF could not be read: ${error.message}`)
  } finally {
    try { await pdf?.destroy() } catch { /* the loading task owned the worker; nothing else to release */ }
    try { await task.destroy() } catch { /* already destroyed */ }
  }
}

/** Extract text from a Word document through the bundled Word extractor. */
async function extractWord(bytes) {
  let WordExtractor
  try {
    const module = await import('word-extractor')
    WordExtractor = module.default ?? module
  } catch (error) {
    throw new ExtractionError('parser-unavailable', `The Word parser could not be loaded: ${error.message}`)
  }
  try {
    const document = await new WordExtractor().extract(Buffer.from(bytes))
    const body = typeof document.getBody === 'function' ? document.getBody() : ''
    const all = typeof document.getText === 'function' ? document.getText() : ''
    const text = normalizeText(body.trim() !== '' ? body : all)
    if (text === '') throw new ExtractionError('no-text', 'The Word document contains no extractable text.')
    return text
  } catch (error) {
    if (error instanceof ExtractionError) throw error
    throw new ExtractionError('invalid-word', `The Word document could not be read: ${error.message}`)
  }
}

/** Read XML attributes from one tag's source text. */
function readAttrs(tag) {
  const attrs = {}
  for (const match of tag.matchAll(/([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attrs[match[1]] = decodeEntities(match[2] ?? match[3] ?? '')
  }
  return attrs
}

/** Extract reading-order text from an EPUB archive. */
async function extractEpub(bytes) {
  let JSZip
  try {
    const module = await import('jszip')
    JSZip = module.default ?? module
  } catch (error) {
    throw new ExtractionError('parser-unavailable', `The EPUB parser could not be loaded: ${error.message}`)
  }
  let zip
  try {
    zip = await JSZip.loadAsync(bytes)
  } catch (error) {
    throw new ExtractionError('invalid-epub', `The EPUB archive could not be opened: ${error.message}`)
  }
  const container = zip.file('META-INF/container.xml')
  if (container === null) throw new ExtractionError('invalid-epub', 'The EPUB container is missing META-INF/container.xml.')
  const containerXml = await container.async('string')
  const rootfile = containerXml.match(/<rootfile\b[^>]*>/i)
  const opfPath = rootfile ? readAttrs(rootfile[0])['full-path'] : undefined
  if (!opfPath) throw new ExtractionError('invalid-epub', 'The EPUB package document could not be located.')
  const opfFile = zip.file(opfPath.replace(/\\/g, '/'))
  if (opfFile === null) throw new ExtractionError('invalid-epub', `The EPUB package document is missing: ${opfPath}`)
  const opf = await opfFile.async('string')
  const opfDir = path.posix.dirname(opfPath.replace(/\\/g, '/'))
  const manifest = new Map()
  for (const match of opf.matchAll(/<item\b[^>]*>/gi)) {
    const attrs = readAttrs(match[0])
    if (attrs.id && attrs.href) manifest.set(attrs.id, attrs)
  }
  const order = []
  for (const match of opf.matchAll(/<itemref\b[^>]*>/gi)) {
    const idref = readAttrs(match[0]).idref
    if (idref && manifest.has(idref)) order.push(manifest.get(idref))
  }
  if (order.length === 0) {
    for (const item of manifest.values()) {
      if (/html|xml/i.test(item['media-type'] ?? '') || /\.x?html?$/i.test(item.href)) order.push(item)
    }
  }
  const chapters = []
  for (const item of order) {
    let relative
    try { relative = decodeURIComponent(item.href.replace(/#.*$/, '')) } catch { relative = item.href.replace(/#.*$/, '') }
    const resolved = path.posix.normalize(path.posix.join(opfDir, relative))
    if (resolved.startsWith('../') || resolved === '..') continue
    const file = zip.file(resolved) ?? zip.file(resolved.replace(/^\.\//, ''))
    if (file === null) continue
    const markup = await file.async('string')
    const title = markup.match(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/i)
    const chapterTitle = title ? markupToText(title[1]).trim() : ''
    const body = markupToText(markup)
    if (body === '') continue
    chapters.push(chapterTitle !== '' && !body.startsWith(chapterTitle) ? `${chapterTitle}\n\n${body}` : body)
    if (chapters.join('\n\n').length > MAX_DOCUMENT_CHARS * 1.5) break
  }
  const text = normalizeText(chapters.join('\n\n'))
  if (text === '') throw new ExtractionError('no-text', 'The EPUB contains no extractable text.')
  return text
}

/**
 * Extract normalized text from one uploaded document.
 * @returns {Promise<{ kind: string, text: string, truncated: boolean }>}
 */
export async function extractDocument(name, buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  if (bytes.length === 0) throw new ExtractionError('empty-file', 'The file is empty.')
  if (bytes.length > MAX_FILE_BYTES) {
    throw new ExtractionError('too-large', `The file is larger than the ${Math.round(MAX_FILE_BYTES / 1024 / 1024)} MB limit.`)
  }
  const ext = extensionOf(name)
  let kind
  let text
  if (TEXT_LIKE.has(ext)) {
    kind = 'text'
    text = decodeTextFile(bytes)
  } else if (HTML_LIKE.has(ext)) {
    kind = 'html'
    text = normalizeText(markupToText(decodeTextFile(bytes)))
  } else if (WORD.has(ext)) {
    kind = ext
    text = await extractWord(bytes)
  } else if (ext === 'pdf') {
    kind = 'pdf'
    text = await extractPdf(bytes)
  } else if (ext === 'epub') {
    kind = 'epub'
    text = await extractEpub(bytes)
  } else {
    throw new ExtractionError(
      'unsupported-type',
      `Unsupported file format${ext ? ` ".${ext}"` : ''}. Supported formats: TXT, Markdown, HTML, DOCX, DOC, PDF, and EPUB.`,
    )
  }
  let truncated = false
  if (text.length > MAX_DOCUMENT_CHARS) {
    text = text.slice(0, MAX_DOCUMENT_CHARS)
    truncated = true
  }
  if (text.trim() === '') throw new ExtractionError('no-text', 'No extractable text was found in this document.')
  return { kind, text: normalizeText(text), truncated }
}
