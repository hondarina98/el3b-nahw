/**
 * Persistence layer for العب نحو.
 * MongoDB is the production source of truth. When MONGODB_URI is not set the
 * server runs an explicit in-memory development store (never used in production).
 */

import { MongoClient } from 'mongodb';

let mongoClient = null;
let mongoDb = null;

const memory = {
  users: new Map(),
  orders: new Map(),
  matches: new Map(),
  rooms: new Map(),
  classes: new Map(),
  otps: new Map(),
  rewardClaims: new Map(),
  queue: new Map(),
};

const lockChains = new Map();

export async function withLock(key, fn) {
  const prev = lockChains.get(key) || Promise.resolve();
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const chain = prev.then(() => gate);
  lockChains.set(key, chain);
  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (lockChains.get(key) === chain) lockChains.delete(key);
  }
}

export function getStoreMode() {
  return mongoDb ? 'mongodb' : 'memory-dev';
}

export function isPersistentStore() {
  return !!mongoDb;
}

export async function initStore() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) {
    console.warn('[DB] MONGODB_URI is not set — using in-memory development store (data resets on restart).');
    return false;
  }
  const dbName = process.env.MONGODB_DB_NAME || 'el3ab_nahw_db';
  mongoClient = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
  await mongoClient.connect();
  mongoDb = mongoClient.db(dbName);
  await mongoDb.collection('users').createIndex({ email: 1 }, { unique: true, sparse: true });
  await mongoDb.collection('users').createIndex({ username: 1 }, { unique: true, sparse: true });
  await mongoDb.collection('users').createIndex({ xp: -1 });
  await mongoDb.collection('users').createIndex({ googleId: 1 }, { unique: true, sparse: true });
  await mongoDb.collection('orders').createIndex({ userId: 1, createdAt: -1 });
  await mongoDb.collection('rooms').createIndex({ expiresAt: 1 });
  await mongoDb.collection('classes').createIndex({ joinCode: 1 }, { unique: true, sparse: true });
  await mongoDb.collection('classes').createIndex({ teacherId: 1 });
  await mongoDb.collection('classes').createIndex({ studentIds: 1 });
  try {
    await mongoDb.collection('otps').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  } catch {
    // TTL index options may conflict with existing index; non fatal.
  }
  console.log(`[DB] Connected to MongoDB database: ${dbName}`);
  return true;
}

export async function closeStore() {
  if (mongoClient) {
    try {
      await mongoClient.close();
    } catch {
      // ignore
    }
    mongoClient = null;
    mongoDb = null;
  }
}

function isDuplicateKeyError(err) {
  return err && (err.code === 11000 || err.code === 11001);
}

/* ----------------------------- Users ----------------------------- */

export async function getUser(userId) {
  if (!userId) return null;
  if (mongoDb) return mongoDb.collection('users').findOne({ userId });
  return memory.users.get(userId) || null;
}

export async function getUserByEmail(email) {
  if (!email) return null;
  const clean = email.trim().toLowerCase();
  if (mongoDb) return mongoDb.collection('users').findOne({ email: clean });
  for (const u of memory.users.values()) if (u.email === clean) return u;
  return null;
}

export async function getUserByUsername(username) {
  if (!username) return null;
  const clean = username.trim().toLowerCase();
  if (mongoDb) return mongoDb.collection('users').findOne({ username: clean });
  for (const u of memory.users.values()) if ((u.username || '').toLowerCase() === clean) return u;
  return null;
}

export async function getUserByGoogleId(googleId) {
  if (!googleId) return null;
  if (mongoDb) return mongoDb.collection('users').findOne({ googleId });
  for (const u of memory.users.values()) if (u.googleId === googleId) return u;
  return null;
}

export async function insertUser(user) {
  const doc = { ...user };
  if (mongoDb) {
    try {
      await mongoDb.collection('users').insertOne(doc);
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        const e = new Error('DUPLICATE_USER');
        e.code = 'DUPLICATE_USER';
        throw e;
      }
      throw err;
    }
    const { _id, ...clean } = doc;
    return clean;
  }
  if (memory.users.has(doc.userId)) {
    const e = new Error('DUPLICATE_USER');
    e.code = 'DUPLICATE_USER';
    throw e;
  }
  for (const u of memory.users.values()) {
    if (doc.email && u.email === doc.email) {
      const e = new Error('DUPLICATE_EMAIL');
      e.code = 'DUPLICATE_EMAIL';
      throw e;
    }
    if (doc.username && u.username === doc.username) {
      const e = new Error('DUPLICATE_USERNAME');
      e.code = 'DUPLICATE_USERNAME';
      throw e;
    }
  }
  memory.users.set(doc.userId, { ...doc });
  return { ...doc };
}

export async function saveUser(user) {
  const { _id, ...doc } = user;
  if (mongoDb) {
    await mongoDb.collection('users').replaceOne({ userId: doc.userId }, doc, { upsert: true });
  }
  memory.users.set(doc.userId, { ...doc });
  return { ...doc };
}

export async function listTopUsers(limit = 50) {
  if (mongoDb) {
    return mongoDb
      .collection('users')
      .find({}, { projection: { _id: 0, passwordHash: 0, email: 0, googleId: 0 } })
      .sort({ xp: -1 })
      .limit(limit)
      .toArray();
  }
  return [...memory.users.values()]
    .sort((a, b) => (b.xp || 0) - (a.xp || 0))
    .slice(0, limit)
    .map(({ passwordHash, email, ...rest }) => rest);
}

/* ----------------------------- OTP ----------------------------- */

export async function saveOtpRecord(id, record) {
  if (mongoDb) {
    await mongoDb.collection('otps').replaceOne({ _id: id }, { _id: id, ...record }, { upsert: true });
    return;
  }
  memory.otps.set(id, { ...record });
}

export async function getOtpRecord(id) {
  if (mongoDb) return mongoDb.collection('otps').findOne({ _id: id });
  return memory.otps.get(id) || null;
}

export async function deleteOtpRecord(id) {
  if (mongoDb) {
    await mongoDb.collection('otps').deleteOne({ _id: id });
    return;
  }
  memory.otps.delete(id);
}

/* ----------------------------- Misc collections ----------------------------- */

function genericCollection(name, memoryMap) {
  return {
    async get(key) {
      if (mongoDb) return mongoDb.collection(name).findOne({ _id: key });
      return memoryMap.get(key) || null;
    },
    async save(key, doc) {
      const stored = { ...doc, _id: key };
      if (mongoDb) {
        await mongoDb.collection(name).replaceOne({ _id: key }, stored, { upsert: true });
      }
      memoryMap.set(key, { ...doc });
      return { ...doc };
    },
    async remove(key) {
      if (mongoDb) await mongoDb.collection(name).deleteOne({ _id: key });
      memoryMap.delete(key);
    },
  };
}

const ordersStore = genericCollection('orders', memory.orders);
const matchesStore = genericCollection('matches', memory.matches);
const roomsStore = genericCollection('rooms', memory.rooms);
const classesStore = genericCollection('classes', memory.classes);
const queueStore = genericCollection('matchmaking_queue', memory.queue);

/* Orders */
export const getOrder = (orderId) => ordersStore.get(orderId);
export const saveOrder = (orderId, order) => ordersStore.save(orderId, order);

export async function listOrdersByUser(userId) {
  if (mongoDb) return mongoDb.collection('orders').find({ userId }).sort({ createdAt: -1 }).toArray();
  return [...memory.orders.values()].filter((o) => o.userId === userId).sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * Atomically transitions an order from pending/processing to paid.
 * Returns the pre-transition order when this caller won the transition,
 * or null when the order was missing / already processed.
 */
export async function claimOrderForPayment(orderId, fields = {}) {
  if (mongoDb) {
    const before = await mongoDb.collection('orders').findOneAndUpdate(
      { _id: orderId, status: { $in: ['pending', 'processing'] } },
      { $set: { status: 'paid', ...fields } },
      { returnDocument: 'before' }
    );
    if (!before) return null;
    return before;
  }
  const current = memory.orders.get(orderId);
  if (!current || !['pending', 'processing'].includes(current.status)) return null;
  const before = { ...current };
  memory.orders.set(orderId, { ...current, status: 'paid', ...fields });
  return before;
}

/* Matches */
export const getMatch = (matchId) => matchesStore.get(matchId);
export const saveMatch = (state) => matchesStore.save(state.id, state);

/* Rooms */
export const getRoom = (code) => roomsStore.get(`room_${code}`);
export const saveRoom = (room) => roomsStore.save(`room_${room.code}`, room);

/* Classes */
export const getClass = (classId) => classesStore.get(classId);
export const saveClass = (cls) => classesStore.save(cls.id, cls);

export async function findClassByJoinCode(joinCode) {
  const code = (joinCode || '').trim().toUpperCase();
  if (!code) return null;
  if (mongoDb) return mongoDb.collection('classes').findOne({ joinCode: code });
  for (const cls of memory.classes.values()) if (cls.joinCode === code) return cls;
  return null;
}

export async function listClassesByTeacher(teacherId) {
  if (mongoDb) return mongoDb.collection('classes').find({ teacherId }).sort({ createdAt: -1 }).toArray();
  return [...memory.classes.values()].filter((c) => c.teacherId === teacherId).sort((a, b) => b.createdAt - a.createdAt);
}

export async function listClassesByStudent(studentId) {
  if (mongoDb) return mongoDb.collection('classes').find({ studentIds: studentId }).toArray();
  return [...memory.classes.values()].filter((c) => (c.studentIds || []).includes(studentId));
}

/* Reward claims */
export async function insertRewardClaim(claimId, meta) {
  if (mongoDb) {
    try {
      await mongoDb.collection('reward_claims').insertOne({ _id: claimId, ...meta });
      return true;
    } catch (err) {
      if (isDuplicateKeyError(err)) return false;
      throw err;
    }
  }
  if (memory.rewardClaims.has(claimId)) return false;
  memory.rewardClaims.set(claimId, { ...meta });
  return true;
}

export async function deleteRewardClaim(claimId) {
  if (mongoDb) {
    await mongoDb.collection('reward_claims').deleteOne({ _id: claimId });
    return;
  }
  memory.rewardClaims.delete(claimId);
}

/* Matchmaking queue */
export const getQueueEntry = (userId) => queueStore.get(`queue_${userId}`);
export const saveQueueEntry = (entry) => queueStore.save(`queue_${entry.userId}`, entry);
export const deleteQueueEntry = (userId) => queueStore.remove(`queue_${userId}`);

export async function listQueueEntries() {
  if (mongoDb) return mongoDb.collection('matchmaking_queue').find({}).toArray();
  return [...memory.queue.values()].map((e) => ({ ...e }));
}

/* Test helper: wipe in-memory state between test suites */
export function __resetMemoryStore() {
  if (mongoDb) throw new Error('Cannot reset MongoDB store from tests');
  for (const key of Object.keys(memory)) {
    if (memory[key] instanceof Map) memory[key].clear();
  }
  lockChains.clear();
}
