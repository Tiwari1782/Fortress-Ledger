const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');
require('dotenv').config();

const REQUIRED_ENV_VARS = [
    'DB_HOST',
    'DB_USER',
    'DB_PASSWORD',
    'DB_NAME',
    'RESET_ADMIN_EMAIL',
    'RESET_ADMIN_PASSWORD'
];

function validateEnv() {
    const missing = REQUIRED_ENV_VARS.filter((name) => !process.env[name]);
    if (missing.length > 0) {
        console.error(`Missing required environment variables: ${missing.join(', ')}`);
        process.exit(1);
    }

    const newPassword = process.env.RESET_ADMIN_PASSWORD;
    if (newPassword.length < 8) {
        console.error('RESET_ADMIN_PASSWORD must be at least 8 characters long.');
        process.exit(1);
    }
}

async function resetPassword() {
    validateEnv();

    const connection = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME
    });

    try {
        const email = process.env.RESET_ADMIN_EMAIL;
        const hashedPassword = await bcrypt.hash(process.env.RESET_ADMIN_PASSWORD, 10);

        const [result] = await connection.execute(
            'UPDATE users SET password_hash = ? WHERE email = ?',
            [hashedPassword, email]
        );

        if (result.affectedRows === 0) {
            console.error(`No user found for ${email}`);
            process.exitCode = 1;
            return;
        }

        console.log(`Successfully updated password for ${email}`);
    } catch (error) {
        console.error('Error resetting password:', error.message);
        process.exitCode = 1;
    } finally {
        await connection.end();
    }
}

resetPassword();
