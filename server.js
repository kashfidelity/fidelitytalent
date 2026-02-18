const express = require('express');
const session = require('express-session');
const passport = require('passport');
const LocalStrategy = require('passport-local').Strategy;
const bcrypt = require('bcrypt');
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware
app.use(helmet({
    contentSecurityPolicy: false // Allow inline scripts for our app
}));

// Rate limiting
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // 5 attempts per window
    message: { error: 'Too many login attempts, please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
});

// Middleware
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(express.static('public'));

// Session configuration
app.use(session({
    secret: process.env.SESSION_SECRET || 'fidelity-talent-super-secret-key-2026',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: process.env.NODE_ENV === 'production', // HTTPS in production
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
}));

app.use(passport.initialize());
app.use(passport.session());

// Database setup
const db = new sqlite3.Database('./fidelity_talent.db', (err) => {
    if (err) {
        console.error('Error opening database:', err);
    } else {
        console.log('🔥 Database connected successfully');
        initDatabase();
    }
});

// Initialize database tables
function initDatabase() {
    // Users table
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT DEFAULT 'user',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        last_login DATETIME,
        active INTEGER DEFAULT 1
    )`);

    // Targets table
    db.run(`CREATE TABLE IF NOT EXISTS targets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        instagram TEXT,
        followers INTEGER,
        current_agency TEXT,
        location TEXT,
        content_type TEXT,
        estimated_revenue INTEGER,
        notes TEXT,
        status TEXT DEFAULT 'new',
        contacted_by INTEGER,
        contact_date DATETIME,
        response_status TEXT,
        celebrity_angle TEXT,
        created_by INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (contacted_by) REFERENCES users (id),
        FOREIGN KEY (created_by) REFERENCES users (id)
    )`);

    // Activity log table
    db.run(`CREATE TABLE IF NOT EXISTS activity_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        action TEXT,
        target_id INTEGER,
        details TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id),
        FOREIGN KEY (target_id) REFERENCES targets (id)
    )`);

    // Create default admin user if none exists
    db.get("SELECT COUNT(*) as count FROM users WHERE role = 'admin'", (err, row) => {
        if (!err && row.count === 0) {
            createDefaultAdmin();
        }
    });
}

// Create default admin user
async function createDefaultAdmin() {
    const hashedPassword = await bcrypt.hash('FidelityAdmin2026!', 10);
    db.run(
        "INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)",
        ['admin', hashedPassword, 'admin'],
        function(err) {
            if (err) {
                console.error('Error creating admin user:', err);
            } else {
                console.log('🔐 Default admin user created');
                console.log('Username: admin');
                console.log('Password: FidelityAdmin2026!');
                console.log('⚠️  CHANGE THIS PASSWORD IMMEDIATELY!');
            }
        }
    );
}

// Passport configuration
passport.use(new LocalStrategy(async (username, password, done) => {
    db.get(
        "SELECT * FROM users WHERE username = ? AND active = 1",
        [username],
        async (err, user) => {
            if (err) return done(err);
            if (!user) return done(null, false, { message: 'Invalid credentials' });

            const validPassword = await bcrypt.compare(password, user.password_hash);
            if (!validPassword) {
                return done(null, false, { message: 'Invalid credentials' });
            }

            // Update last login
            db.run("UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?", [user.id]);

            return done(null, user);
        }
    );
}));

passport.serializeUser((user, done) => {
    done(null, user.id);
});

passport.deserializeUser((id, done) => {
    db.get("SELECT * FROM users WHERE id = ? AND active = 1", [id], (err, user) => {
        done(err, user);
    });
});

// Auth middleware
function requireAuth(req, res, next) {
    if (req.isAuthenticated()) {
        return next();
    }
    res.redirect('/login');
}

function requireAdmin(req, res, next) {
    if (req.isAuthenticated() && req.user.role === 'admin') {
        return next();
    }
    res.status(403).json({ error: 'Admin access required' });
}

// Log activity
function logActivity(userId, action, targetId = null, details = null) {
    db.run(
        "INSERT INTO activity_log (user_id, action, target_id, details) VALUES (?, ?, ?, ?)",
        [userId, action, targetId, details]
    );
}

// Routes

// Login page
app.get('/login', (req, res) => {
    if (req.isAuthenticated()) {
        return res.redirect('/');
    }
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

// Login POST
app.post('/login', loginLimiter, passport.authenticate('local', {
    successRedirect: '/',
    failureRedirect: '/login?error=1'
}));

// Logout
app.post('/logout', (req, res) => {
    req.logout((err) => {
        if (err) return next(err);
        res.redirect('/login');
    });
});

// Main app (protected)
app.get('/', requireAuth, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'app.html'));
});

// API Routes

// Get user info
app.get('/api/user', requireAuth, (req, res) => {
    res.json({
        id: req.user.id,
        username: req.user.username,
        role: req.user.role
    });
});

// Get all targets
app.get('/api/targets', requireAuth, (req, res) => {
    const query = `
        SELECT t.*, 
               u1.username as created_by_username,
               u2.username as contacted_by_username
        FROM targets t
        LEFT JOIN users u1 ON t.created_by = u1.id
        LEFT JOIN users u2 ON t.contacted_by = u2.id
        ORDER BY t.updated_at DESC
    `;
    
    db.all(query, (err, rows) => {
        if (err) {
            res.status(500).json({ error: 'Database error' });
        } else {
            res.json(rows);
        }
    });
});

// Add new target
app.post('/api/targets', requireAuth, (req, res) => {
    const { name, instagram, followers, current_agency, location, content_type, estimated_revenue, notes, celebrity_angle } = req.body;
    
    db.run(
        `INSERT INTO targets 
         (name, instagram, followers, current_agency, location, content_type, estimated_revenue, notes, celebrity_angle, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [name, instagram, followers, current_agency, location, content_type, estimated_revenue, notes, celebrity_angle, req.user.id],
        function(err) {
            if (err) {
                res.status(500).json({ error: 'Failed to add target' });
            } else {
                logActivity(req.user.id, 'ADD_TARGET', this.lastID, `Added ${name}`);
                res.json({ id: this.lastID, message: 'Target added successfully' });
            }
        }
    );
});

// Update target status
app.put('/api/targets/:id', requireAuth, (req, res) => {
    const { status, response_status, notes } = req.body;
    const targetId = req.params.id;
    
    let updateFields = [];
    let values = [];
    
    if (status) {
        updateFields.push('status = ?');
        values.push(status);
        
        if (status === 'contacted') {
            updateFields.push('contacted_by = ?', 'contact_date = CURRENT_TIMESTAMP');
            values.push(req.user.id);
        }
    }
    
    if (response_status) {
        updateFields.push('response_status = ?');
        values.push(response_status);
    }
    
    if (notes !== undefined) {
        updateFields.push('notes = ?');
        values.push(notes);
    }
    
    updateFields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(targetId);
    
    const query = `UPDATE targets SET ${updateFields.join(', ')} WHERE id = ?`;
    
    db.run(query, values, function(err) {
        if (err) {
            res.status(500).json({ error: 'Failed to update target' });
        } else {
            logActivity(req.user.id, 'UPDATE_TARGET', targetId, `Updated status to ${status || response_status}`);
            res.json({ message: 'Target updated successfully' });
        }
    });
});

// Delete target
app.delete('/api/targets/:id', requireAuth, (req, res) => {
    const targetId = req.params.id;
    
    // Get target name for logging
    db.get("SELECT name FROM targets WHERE id = ?", [targetId], (err, target) => {
        if (target) {
            db.run("DELETE FROM targets WHERE id = ?", [targetId], function(err) {
                if (err) {
                    res.status(500).json({ error: 'Failed to delete target' });
                } else {
                    logActivity(req.user.id, 'DELETE_TARGET', targetId, `Deleted ${target.name}`);
                    res.json({ message: 'Target deleted successfully' });
                }
            });
        } else {
            res.status(404).json({ error: 'Target not found' });
        }
    });
});

// Admin routes

// Get all users (admin only)
app.get('/api/admin/users', requireAdmin, (req, res) => {
    db.all(
        "SELECT id, username, role, created_at, last_login, active FROM users ORDER BY created_at DESC",
        (err, rows) => {
            if (err) {
                res.status(500).json({ error: 'Database error' });
            } else {
                res.json(rows);
            }
        }
    );
});

// Create new user (admin only)
app.post('/api/admin/users', requireAdmin, async (req, res) => {
    const { username, password, role = 'user' } = req.body;
    
    if (!username || !password) {
        return res.status(400).json({ error: 'Username and password required' });
    }
    
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        
        db.run(
            "INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)",
            [username, hashedPassword, role],
            function(err) {
                if (err) {
                    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
                        res.status(400).json({ error: 'Username already exists' });
                    } else {
                        res.status(500).json({ error: 'Failed to create user' });
                    }
                } else {
                    logActivity(req.user.id, 'CREATE_USER', null, `Created user: ${username}`);
                    res.json({ id: this.lastID, message: 'User created successfully' });
                }
            }
        );
    } catch (error) {
        res.status(500).json({ error: 'Failed to hash password' });
    }
});

// Delete user (admin only)
app.delete('/api/admin/users/:id', requireAdmin, (req, res) => {
    const userId = req.params.id;
    
    if (userId == req.user.id) {
        return res.status(400).json({ error: 'Cannot delete yourself' });
    }
    
    db.get("SELECT username FROM users WHERE id = ?", [userId], (err, user) => {
        if (user) {
            db.run("UPDATE users SET active = 0 WHERE id = ?", [userId], function(err) {
                if (err) {
                    res.status(500).json({ error: 'Failed to delete user' });
                } else {
                    logActivity(req.user.id, 'DELETE_USER', null, `Deleted user: ${user.username}`);
                    res.json({ message: 'User deleted successfully' });
                }
            });
        } else {
            res.status(404).json({ error: 'User not found' });
        }
    });
});

// Get activity log (admin only)
app.get('/api/admin/activity', requireAdmin, (req, res) => {
    const query = `
        SELECT a.*, u.username, t.name as target_name
        FROM activity_log a
        LEFT JOIN users u ON a.user_id = u.id
        LEFT JOIN targets t ON a.target_id = t.id
        ORDER BY a.timestamp DESC
        LIMIT 100
    `;
    
    db.all(query, (err, rows) => {
        if (err) {
            res.status(500).json({ error: 'Database error' });
        } else {
            res.json(rows);
        }
    });
});

// Get analytics data
app.get('/api/analytics', requireAuth, (req, res) => {
    const queries = {
        totalTargets: "SELECT COUNT(*) as count FROM targets",
        contactedTargets: "SELECT COUNT(*) as count FROM targets WHERE status = 'contacted'",
        respondedTargets: "SELECT COUNT(*) as count FROM targets WHERE response_status = 'responded'",
        convertedTargets: "SELECT COUNT(*) as count FROM targets WHERE response_status = 'converted'",
        userStats: `
            SELECT u.username, 
                   COUNT(t.id) as targets_added,
                   COUNT(CASE WHEN t.contacted_by = u.id THEN 1 END) as targets_contacted
            FROM users u
            LEFT JOIN targets t ON t.created_by = u.id
            WHERE u.active = 1
            GROUP BY u.id, u.username
        `
    };
    
    const results = {};
    let completed = 0;
    const total = Object.keys(queries).length;
    
    Object.entries(queries).forEach(([key, query]) => {
        db.all(query, (err, rows) => {
            if (!err) {
                results[key] = rows;
            }
            completed++;
            if (completed === total) {
                res.json(results);
            }
        });
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 Fidelity Talent Platform running on port ${PORT}`);
    console.log(`🔐 Admin login: http://localhost:${PORT}/login`);
    console.log(`📊 Main app: http://localhost:${PORT}/`);
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down gracefully...');
    db.close((err) => {
        if (err) {
            console.error('Error closing database:', err);
        } else {
            console.log('🔐 Database connection closed');
        }
        process.exit(0);
    });
});