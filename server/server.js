const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const http = require('http');
const { Server } = require("socket.io");
require('dotenv').config();

// ============================================================================
// Environment Variable Validation
// ============================================================================
const requiredEnvVars = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_SECRET'];
const missingVars = requiredEnvVars.filter(v => !process.env[v]);
if (missingVars.length > 0) {
    console.error(`\n❌ FATAL: Missing required environment variables: ${missingVars.join(', ')}`);
    console.error('   Please copy .env.example to .env and fill in your values.\n');
    process.exit(1);
}

if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) {
    console.warn('⚠️  WARNING: JWT_SECRET is too short. Use at least 32 characters for production security.');
}

// ============================================================================
// Route & Middleware Imports
// ============================================================================
const authRoutes = require('./routes/authRoutes');
const bankingRoutes = require('./routes/bankingRoutes');
const adminRoutes = require('./routes/adminRoutes');
const errorHandler = require('./middleware/errorHandler');
const { apiLimiter } = require('./middleware/rateLimiter');
const pool = require('./config/db');

const app = express();

// ============================================================================
// Core Middleware
// ============================================================================
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));
app.use(express.json({ limit: '10kb' })); // Limit body size to prevent abuse
app.use(cookieParser());

// Request logging (dev mode only)
if (process.env.NODE_ENV !== 'production') {
    app.use(morgan('dev'));
}

// CORS Configuration
app.use(cors({
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    credentials: true
}));

// Global rate limiter
app.use('/api', apiLimiter);

// ============================================================================
// Routes
// ============================================================================
app.use('/api/auth', authRoutes);
app.use('/api/banking', bankingRoutes);
app.use('/api/admin', adminRoutes);

// Health check endpoint
app.get('/health', async (req, res) => {
    try {
        await pool.execute('SELECT 1');
        res.json({
            status: 'UP',
            service: 'FortressLedger API',
            timestamp: new Date().toISOString(),
            uptime: Math.floor(process.uptime()) + 's'
        });
    } catch (err) {
        res.status(503).json({
            status: 'DOWN',
            service: 'FortressLedger API',
            error: 'Database connection failed'
        });
    }
});

// ============================================================================
// Global Error Handler (must be last middleware)
// ============================================================================
app.use(errorHandler);

// ============================================================================
// Server Startup & Graceful Shutdown
// ============================================================================
const PORT = process.env.PORT || 5000;

// Create HTTP server handling Express and Socket.IO
const httpServer = http.createServer(app);
const io = new Server(httpServer, {
    cors: {
        origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
        credentials: true
    }
});

// Make io accessible to our routers/controllers
app.set('io', io);

function parseCookieHeader(cookieHeader = '') {
    const cookies = {};
    for (const part of cookieHeader.split(';')) {
        const idx = part.indexOf('=');
        if (idx === -1) continue;
        const key = part.slice(0, idx).trim();
        const val = part.slice(idx + 1).trim();
        if (key) cookies[key] = decodeURIComponent(val);
    }
    return cookies;
}

// Authenticate every Socket.IO connection using the HttpOnly JWT cookie
io.use((socket, next) => {
    try {
        const cookies = parseCookieHeader(socket.handshake.headers.cookie || '');
        const token = cookies.token;
        if (!token) {
            return next(new Error('Unauthorized: no token provided'));
        }
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        socket.data.user = decoded;
        next();
    } catch (err) {
        next(new Error('Unauthorized: invalid or expired token'));
    }
});

io.on("connection", (socket) => {
    // Authenticated admins receive live contention matrix telemetry
    if (socket.data.user?.role === 'ADMIN') {
        socket.join('admins');
    }

    // Join a specific room only after verifying account ownership (or ADMIN role)
    socket.on("join_account", async (account_no) => {
        if (!account_no || typeof account_no !== 'string') return;
        try {
            if (socket.data.user?.role === 'ADMIN') {
                socket.join(account_no);
                return;
            }
            const [rows] = await pool.execute(
                'SELECT id FROM accounts WHERE account_no = ? AND user_id = ? LIMIT 1',
                [account_no, socket.data.user.id]
            );
            if (rows.length > 0) {
                socket.join(account_no);
            }
        } catch (err) {
            console.error('Socket join_account authorization error:', err.message);
        }
    });

    socket.on("disconnect", () => {
        // Disconnected
    });
});

const server = httpServer.listen(PORT, () => {
    console.log(`\n🏦 FortressLedger Server running on port ${PORT}`);
    console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`   Health check: http://localhost:${PORT}/health`);
    console.log(`   WebSockets: ACTIVE\n`);
});

// Graceful shutdown handler
const gracefulShutdown = async (signal) => {
    console.log(`\n⚡ Received ${signal}. Starting graceful shutdown...`);
    
    server.close(async () => {
        console.log('   ✓ HTTP server closed');
        try {
            await pool.end();
            console.log('   ✓ Database pool drained');
        } catch (err) {
            console.error('   ✗ Error closing database pool:', err.message);
        }
        console.log('   ✓ Shutdown complete.\n');
        process.exit(0);
    });

    // Force shutdown after 10s if graceful shutdown fails
    setTimeout(() => {
        console.error('   ✗ Graceful shutdown timed out. Forcing exit.');
        process.exit(1);
    }, 10000);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));