import { app } from '../server.js';
import * as store from '../server/store.js';

let initPromise = null;

function ensureStore() {
  if (!initPromise) {
    initPromise = store.initStore().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export default async function handler(req, res) {
  try {
    await ensureStore();
    return app(req, res);
  } catch (err) {
    console.error('[VERCEL] startup/store error:', err?.message || err);
    return res.status(500).json({
      success: false,
      message: 'تعذر تهيئة الخادم. تأكد من إعداد متغيرات البيئة (MONGODB_URI و JWT_SECRET) على Vercel.',
    });
  }
}
