"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isAllowedNotificationRoute = isAllowedNotificationRoute;
exports.loadNotificationsStore = loadNotificationsStore;
exports.saveNotificationsStore = saveNotificationsStore;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const FILE = path_1.default.resolve(process.cwd(), 'data/notifications_store.json');
function isAllowedNotificationRoute(route) {
    if (!route || typeof route !== 'string')
        return false;
    const r = route.trim();
    if (!r.startsWith('/') || r.startsWith('//') || r.includes('..') || r.includes(':'))
        return false;
    const allowPrefixes = ['/', '/practice', '/test-list', '/daily-notes', '/books', '/progress', '/profile', '/settings', '/exam/', '/mock-test'];
    return allowPrefixes.some((p) => (p === '/' ? r === '/' : r === p || r.startsWith(p)));
}
function loadNotificationsStore() {
    try {
        if (fs_1.default.existsSync(FILE)) {
            const parsed = JSON.parse(fs_1.default.readFileSync(FILE, 'utf8'));
            return {
                tokens: parsed?.tokens && typeof parsed.tokens === 'object' ? parsed.tokens : {},
                campaigns: Array.isArray(parsed?.campaigns) ? parsed.campaigns : [],
            };
        }
    }
    catch { }
    return { tokens: {}, campaigns: [] };
}
function saveNotificationsStore(store) {
    fs_1.default.mkdirSync(path_1.default.dirname(FILE), { recursive: true });
    const tmp = `${FILE}.tmp.${process.pid}.${Date.now()}`;
    fs_1.default.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
    fs_1.default.renameSync(tmp, FILE);
}
//# sourceMappingURL=notifications-store.js.map