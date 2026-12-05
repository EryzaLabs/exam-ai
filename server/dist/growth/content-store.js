"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setGrowthFilesForTesting = setGrowthFilesForTesting;
exports.computeDedupeHash = computeDedupeHash;
exports.loadGrowthDb = loadGrowthDb;
exports.saveGrowthDb = saveGrowthDb;
exports.appendGrowthAudit = appendGrowthAudit;
exports.loadWhatsAppConsents = loadWhatsAppConsents;
exports.saveWhatsAppConsents = saveWhatsAppConsents;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
const DEFAULT_DB_FILE = path_1.default.resolve(process.cwd(), 'data/growth_content_db.json');
const DEFAULT_AUDIT_FILE = path_1.default.resolve(process.cwd(), 'data/growth_audit_log.jsonl');
const DEFAULT_CONSENT_FILE = path_1.default.resolve(process.cwd(), 'data/whatsapp_consents.json');
let dbFileOverride = null;
let auditFileOverride = null;
let consentFileOverride = null;
function setGrowthFilesForTesting(paths) {
    dbFileOverride = paths.dbFile ?? null;
    auditFileOverride = paths.auditFile ?? null;
    consentFileOverride = paths.consentFile ?? null;
}
function ensureDir(filePath) {
    const dir = path_1.default.dirname(filePath);
    if (!fs_1.default.existsSync(dir))
        fs_1.default.mkdirSync(dir, { recursive: true });
}
function computeDedupeHash(platform, paperFilename, questionId, format) {
    return crypto_1.default
        .createHash('sha256')
        .update(`${platform}::${paperFilename}::${questionId}::${format}`)
        .digest('hex')
        .slice(0, 20);
}
function loadGrowthDb() {
    const file = dbFileOverride || DEFAULT_DB_FILE;
    try {
        if (fs_1.default.existsSync(file)) {
            const parsed = JSON.parse(fs_1.default.readFileSync(file, 'utf8'));
            return {
                assets: Array.isArray(parsed.assets) ? parsed.assets : [],
                updatedAt: parsed.updatedAt || new Date().toISOString(),
            };
        }
    }
    catch (err) {
        console.error('[GrowthDB] Read error:', err);
    }
    return { assets: [], updatedAt: new Date().toISOString() };
}
function saveGrowthDb(db) {
    const file = dbFileOverride || DEFAULT_DB_FILE;
    ensureDir(file);
    db.updatedAt = new Date().toISOString();
    const tmp = `${file}.tmp.${process.pid}`;
    fs_1.default.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
    fs_1.default.renameSync(tmp, file);
}
function appendGrowthAudit(action, details) {
    const file = auditFileOverride || DEFAULT_AUDIT_FILE;
    ensureDir(file);
    const entry = {
        timestamp: new Date().toISOString(),
        action,
        ...details,
    };
    fs_1.default.appendFileSync(file, JSON.stringify(entry) + '\n', 'utf8');
}
function loadWhatsAppConsents() {
    const file = consentFileOverride || DEFAULT_CONSENT_FILE;
    try {
        if (fs_1.default.existsSync(file)) {
            return JSON.parse(fs_1.default.readFileSync(file, 'utf8'));
        }
    }
    catch { }
    return {};
}
function saveWhatsAppConsents(records) {
    const file = consentFileOverride || DEFAULT_CONSENT_FILE;
    ensureDir(file);
    const tmp = `${file}.tmp.${process.pid}`;
    fs_1.default.writeFileSync(tmp, JSON.stringify(records, null, 2), 'utf8');
    fs_1.default.renameSync(tmp, file);
}
//# sourceMappingURL=content-store.js.map