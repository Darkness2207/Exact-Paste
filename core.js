'use strict';
const crypto = require('node:crypto');
function normalizeEol(text, eol) { return text.replace(/\r\n|\r|\n/g, eol); }
function splitUnits(text, mode) {
    if (mode === 'character') return text.match(/\r\n|[\s\S]/gu) || [];
    if (mode === 'word') return text.match(/\r\n|[\r\n]|[\p{L}\p{M}\p{N}_]+[ \t]*|[^\s\p{L}\p{M}\p{N}_]+[ \t]*|[^\S\r\n]+/gu) || [];
    return text.match(/[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+/g) || [];
}
const hash = text => crypto.createHash('sha256').update(text, 'utf16le').digest('hex');
function validRecord(r) { return !!r && r.schema === 1 && typeof r.uri === 'string' && Number.isSafeInteger(r.offset) && r.offset >= 0 && Number.isSafeInteger(r.done) && r.done >= 0 && Number.isSafeInteger(r.total) && r.total <= 20000 && Array.isArray(r.remaining) && r.remaining.length > 0 && r.remaining.every(s => typeof s === 'string' && s.length > 0) && r.done + r.remaining.length === r.total && r.remaining.join('').length <= 500000 && /^[a-f0-9]{64}$/.test(r.hash); }
function matchesRecord(r, uri, text) { return validRecord(r) && r.uri === uri && r.offset <= text.length && hash(text) === r.hash; }
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
module.exports = {normalizeEol, splitUnits, hash, validRecord, matchesRecord, escapeHtml};
