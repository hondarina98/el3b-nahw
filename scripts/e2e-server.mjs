process.env.NODE_ENV = 'development';
process.env.PORT = process.env.E2E_PORT || '3100';
process.env.ENABLE_TEST_FIXTURES = 'true';
process.env.DISABLE_HMR = 'true';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'e2e-local-test-secret-not-for-production';
delete process.env.MONGODB_URI;
delete process.env.MONGO_URI;

const { startServer } = await import('../server.js');
await startServer();
