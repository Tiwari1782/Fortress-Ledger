const assert = require('assert');
const path = require('path');
const { spawnSync } = require('child_process');

const serverRoot = path.resolve(__dirname, '..');
const dbPath = path.join(serverRoot, 'config', 'db.js');

function stubDb(mockDb) {
    require.cache[require.resolve(dbPath)] = {
        id: require.resolve(dbPath),
        filename: require.resolve(dbPath),
        loaded: true,
        exports: mockDb,
    };
}

function makeRes() {
    return {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(obj) { this.body = obj; return this; },
    };
}

async function runTests() {
    // 1. Public registration must ignore client-supplied role='ADMIN'
    const queries = [];
    stubDb({
        getConnection: async () => ({
            beginTransaction: async () => {},
            commit: async () => {},
            rollback: async () => {},
            release: () => {},
            execute: async (sql, params) => {
                queries.push({ sql, params });
                return [[]];
            },
        }),
    });
    delete require.cache[require.resolve(path.join(serverRoot, 'controllers', 'authController.js'))];
    const authCtrl = require(path.join(serverRoot, 'controllers', 'authController.js'));
    const res1 = makeRes();
    await authCtrl.register(
        { body: { email: 'test@example.com', password: 'StrongPassword1!', role: 'ADMIN' } },
        res1
    );
    assert.strictEqual(res1.statusCode, 201, `Expected 201, got ${res1.statusCode}`);
    const userInsert = queries.find((q) => q.sql.includes('INSERT INTO users'));
    assert.ok(userInsert, 'Expected INSERT INTO users query');
    assert.strictEqual(userInsert.params[3], 'CUSTOMER', `Role must be CUSTOMER, got ${userInsert.params[3]}`);
    assert.ok(queries.find((q) => q.sql.includes('INSERT INTO accounts')), 'Expected default customer account');
    console.log('PASS [1] register ignores role=ADMIN and creates CUSTOMER + default account');

    // 2. Admin password reset enforces 8+ char complexity policy
    stubDb({
        execute: async (sql) => {
            if (sql.includes('SELECT id, email, role FROM users')) {
                return [[{ id: 'u1', email: 'u1@example.com', role: 'CUSTOMER' }]];
            }
            return [{ affectedRows: 1 }];
        },
    });
    delete require.cache[require.resolve(path.join(serverRoot, 'controllers', 'adminController.js'))];
    const adminCtrl = require(path.join(serverRoot, 'controllers', 'adminController.js'));
    for (const weak of ['', '123456', 'password', 'Password1', 'password1!']) {
        const r = makeRes();
        await adminCtrl.resetUserPassword(
            { params: { id: 'u1' }, body: { new_password: weak }, user: { id: 'admin1' } },
            r
        );
        assert.strictEqual(r.statusCode, 400, `Weak password "${weak}" should return 400, got ${r.statusCode}`);
    }
    const rOk = makeRes();
    await adminCtrl.resetUserPassword(
        { params: { id: 'u1' }, body: { new_password: 'StrongPassword1!' }, user: { id: 'admin1' } },
        rOk
    );
    assert.strictEqual(rOk.statusCode, 200, `Strong password should return 200, got ${rOk.statusCode}`);
    console.log('PASS [2] resetUserPassword rejects weak passwords and accepts strong password');

    // 3. Transfer impossible-travel catch block logs senderId without ReferenceError
    const spatialLogs = [];
    stubDb({
        getConnection: async () => ({
            beginTransaction: async () => {},
            commit: async () => {},
            rollback: async () => {},
            release: () => {},
            execute: async (sql) => {
                if (sql.includes('SELECT id FROM accounts WHERE user_id')) return [[{ id: 'acc-sender-1' }]];
                if (sql.includes('SELECT id FROM accounts WHERE account_no')) return [[{ id: 'acc-recv-2' }]];
                if (sql.includes('SELECT id, balance, status FROM accounts')) return [[{ id: 'acc-sender-1', balance: '5000.00', status: 'ACTIVE' }]];
                if (sql.includes('SELECT id, status FROM accounts')) return [[{ id: 'acc-recv-2', status: 'ACTIVE' }]];
                if (sql.includes('INSERT INTO transactions')) throw new Error('IMPOSSIBLE_TRAVEL|4500.50');
                return [[]];
            },
        }),
        execute: async (sql, params) => {
            if (sql.includes('INSERT INTO spatial_fraud_logs')) spatialLogs.push(params);
            return [[]];
        },
    });
    delete require.cache[require.resolve(path.join(serverRoot, 'controllers', 'bankingController.js'))];
    const bankingCtrl = require(path.join(serverRoot, 'controllers', 'bankingController.js'));
    const rTransfer = makeRes();
    await bankingCtrl.transfer(
        {
            user: { id: 'user-1' },
            body: { receiver_account_no: 'FL1234567890', amount: '50', lat: 12.97, lng: 77.59 },
            app: { get: () => null },
        },
        rTransfer
    );
    assert.strictEqual(rTransfer.statusCode, 400, `Expected 400 Fraud Alert, got ${rTransfer.statusCode}`);
    assert.ok(rTransfer.body.error.includes('Impossible Travel'), 'Expected Impossible Travel error message');
    assert.strictEqual(spatialLogs.length, 1, 'Expected spatial_fraud_logs insert');
    assert.strictEqual(spatialLogs[0][3], 'acc-sender-1', 'Expected senderId to be logged');
    console.log('PASS [3] transfer impossible-travel catch logs senderId cleanly');

    // 4. scratch_reset.js fails fast when required env vars are missing
    const proc = spawnSync('node', [path.join(serverRoot, 'scratch_reset.js')], {
        env: { PATH: process.env.PATH },
        encoding: 'utf8',
        cwd: serverRoot,
    });
    assert.notStrictEqual(proc.status, 0, 'scratch_reset.js must exit non-zero when env vars are missing');
    assert.ok(
        proc.stderr.includes('Missing required environment variables'),
        `Expected missing env var error, got: ${proc.stderr}`
    );
    console.log('PASS [4] scratch_reset.js rejects missing required env vars');

    // 5. authRoutes enforces authLimiter first on /register and /login
    delete require.cache[require.resolve(path.join(serverRoot, 'routes', 'authRoutes.js'))];
    const authRoutes = require(path.join(serverRoot, 'routes', 'authRoutes.js'));
    const { authLimiter } = require(path.join(serverRoot, 'middleware', 'rateLimiter.js'));
    const registerLayer = authRoutes.stack.find((l) => l.route && l.route.path === '/register');
    const loginLayer = authRoutes.stack.find((l) => l.route && l.route.path === '/login');
    assert.strictEqual(registerLayer.route.stack[0].handle, authLimiter, 'authLimiter must run first on /register');
    assert.strictEqual(loginLayer.route.stack[0].handle, authLimiter, 'authLimiter must run first on /login');
    console.log('PASS [5] authRoutes enforces authLimiter first on /register and /login');

    console.log('\nALL 5 PHASE 1 SECURITY TESTS PASSED');
}

runTests().catch((err) => {
    console.error('TEST FAILED:', err);
    process.exit(1);
});
