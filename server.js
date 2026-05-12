const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2');

const app = express();
const PORT = process.env.PORT || 5000;
const SECRET_KEY = process.env.JWT_SECRET || 'eco_dashboard_secret_key';

app.use(bodyParser.json());
app.use(cors());
app.use(express.static(__dirname));

const db = mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'todo_app'
});

db.connect((err) => {
    if (err) {
        console.error('Error connecting to MySQL:', err);
        return;
    }
    console.log('MySQL connected...');
    ensureSchema();
});

function runQuery(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) reject(err);
            else resolve(results);
        });
    });
}

async function safeQuery(sql, params = []) {
    try {
        await runQuery(sql, params);
    } catch (error) {
        const ignoredCodes = ['ER_DUP_FIELDNAME', 'ER_DUP_KEYNAME', 'ER_CANT_DROP_FIELD_OR_KEY'];
        if (!ignoredCodes.includes(error.code)) {
            console.warn('Schema warning:', error.message);
        }
    }
}

async function ensureSchema() {
    await safeQuery(`CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(255) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        accountType VARCHAR(50) DEFAULT 'personal'
    )`);

    await safeQuery(`CREATE TABLE IF NOT EXISTS categories (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        user_id INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`);

    await safeQuery(`CREATE TABLE IF NOT EXISTS tasks (
        id INT AUTO_INCREMENT PRIMARY KEY,
        text VARCHAR(255) NOT NULL,
        status VARCHAR(50) DEFAULT 'todo',
        priority VARCHAR(20) DEFAULT 'medium',
        due_date DATE NULL,
        category_id INT NULL,
        user_id INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
    )`);

    await safeQuery(`CREATE TABLE IF NOT EXISTS task_history (
        id INT AUTO_INCREMENT PRIMARY KEY,
        task_id INT NULL,
        user_id INT NULL,
        action VARCHAR(255) NOT NULL,
        action_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`);

    await safeQuery(`CREATE TABLE IF NOT EXISTS notifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        task_id INT NULL,
        message VARCHAR(255) NOT NULL,
        notification_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        is_read BOOLEAN DEFAULT FALSE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
    )`);

    await safeQuery(`CREATE TABLE IF NOT EXISTS user_sessions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        login_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        logout_time TIMESTAMP NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`);

    await safeQuery('ALTER TABLE tasks ADD COLUMN priority VARCHAR(20) DEFAULT \'medium\'');
    await safeQuery('ALTER TABLE tasks ADD COLUMN due_date DATE NULL');
    await safeQuery('ALTER TABLE tasks ADD COLUMN category_id INT NULL');
    await safeQuery('ALTER TABLE tasks ADD COLUMN created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP');
    await safeQuery('ALTER TABLE tasks ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP');
    await safeQuery('ALTER TABLE tasks ADD INDEX idx_tasks_user_id (user_id)');
    await safeQuery('ALTER TABLE tasks ADD INDEX idx_tasks_status (status)');
    await safeQuery('ALTER TABLE tasks ADD INDEX idx_tasks_due_date (due_date)');
}

function normalizeTask(task) {
    return {
        id: task.id,
        text: task.text,
        status: task.status || 'todo',
        priority: task.priority || 'medium',
        due_date: task.due_date,
        category_id: task.category_id,
        category_name: task.category_name || 'General',
        user_id: task.user_id,
        created_at: task.created_at,
        updated_at: task.updated_at
    };
}

async function addHistory(taskId, userId, action) {
    await safeQuery('INSERT INTO task_history (task_id, user_id, action) VALUES (?, ?, ?)', [taskId, userId, action]);
}

app.post('/register', async (req, res) => {
    const { username, password, accountType } = req.body;

    if (!username || !password) {
        return res.status(400).json({ message: 'Username and password are required' });
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const query = 'INSERT INTO users (username, password, accountType) VALUES (?, ?, ?)';
        await runQuery(query, [username, hashedPassword, accountType || 'personal']);
        res.status(201).json({ message: 'User registered successfully' });
    } catch (error) {
        console.error('Error registering user:', error);
        const message = error.code === 'ER_DUP_ENTRY' ? 'Username already exists' : 'Error registering user';
        res.status(500).json({ message });
    }
});

app.post('/login', async (req, res) => {
    const { username, password } = req.body;

    try {
        const results = await runQuery('SELECT * FROM users WHERE username = ?', [username]);
        if (results.length === 0) {
            return res.status(401).json({ message: 'Invalid username or password' });
        }

        const user = results[0];
        const isPasswordValid = await bcrypt.compare(password, user.password);

        if (!isPasswordValid) {
            return res.status(401).json({ message: 'Invalid username or password' });
        }

        const token = jwt.sign({ userId: user.id }, SECRET_KEY, { expiresIn: '8h' });
        await safeQuery('INSERT INTO user_sessions (user_id) VALUES (?)', [user.id]);
        res.status(200).json({ token, user_id: user.id, username: user.username });
    } catch (error) {
        console.error('Error logging in:', error);
        res.status(500).json({ message: 'Error logging in' });
    }
});

app.get('/categories', async (req, res) => {
    const userId = req.query.user_id;
    if (!userId) return res.status(400).json({ message: 'user_id is required' });

    try {
        const categories = await runQuery('SELECT * FROM categories WHERE user_id = ? ORDER BY name ASC', [userId]);
        res.status(200).json(categories);
    } catch (error) {
        console.error('Error fetching categories:', error);
        res.status(500).json({ message: 'Error fetching categories' });
    }
});

app.post('/categories', async (req, res) => {
    const { name, user_id } = req.body;
    if (!name || !user_id) return res.status(400).json({ message: 'Category name and user_id are required' });

    try {
        const result = await runQuery('INSERT INTO categories (name, user_id) VALUES (?, ?)', [name.trim(), user_id]);
        res.status(201).json({ id: result.insertId, name: name.trim(), user_id });
    } catch (error) {
        console.error('Error adding category:', error);
        res.status(500).json({ message: 'Error adding category' });
    }
});

app.get('/tasks', async (req, res) => {
    const userId = req.query.user_id;
    if (!userId) return res.status(400).json({ message: 'user_id is required' });

    try {
        const query = `
            SELECT tasks.*, categories.name AS category_name
            FROM tasks
            LEFT JOIN categories ON tasks.category_id = categories.id
            WHERE tasks.user_id = ?
            ORDER BY tasks.created_at DESC, tasks.id DESC
        `;
        const results = await runQuery(query, [userId]);
        res.status(200).json(results.map(normalizeTask));
    } catch (error) {
        console.error('Error fetching tasks:', error);
        res.status(500).json({ message: 'Error fetching tasks' });
    }
});

app.post('/tasks', async (req, res) => {
    const { text, status, user_id, priority, due_date, category_id } = req.body;
    if (!text || !user_id) return res.status(400).json({ message: 'Task text and user_id are required' });

    try {
        const query = `
            INSERT INTO tasks (text, status, user_id, priority, due_date, category_id)
            VALUES (?, ?, ?, ?, ?, ?)
        `;
        const result = await runQuery(query, [
            text.trim(),
            status || 'todo',
            user_id,
            priority || 'medium',
            due_date || null,
            category_id || null
        ]);
        await addHistory(result.insertId, user_id, 'Task created');
        const rows = await runQuery(`
            SELECT tasks.*, categories.name AS category_name
            FROM tasks
            LEFT JOIN categories ON tasks.category_id = categories.id
            WHERE tasks.id = ?
        `, [result.insertId]);
        res.status(201).json(normalizeTask(rows[0]));
    } catch (error) {
        console.error('Error adding task:', error);
        res.status(500).json({ message: 'Error adding task' });
    }
});

app.put('/tasks/:id', async (req, res) => {
    const { id } = req.params;
    const { status, text, priority, due_date, category_id, user_id } = req.body;

    try {
        const existingRows = await runQuery('SELECT * FROM tasks WHERE id = ?', [id]);
        if (existingRows.length === 0) return res.status(404).json({ message: 'Task not found' });
        const existing = existingRows[0];

        const updated = {
            status: status || existing.status,
            text: typeof text === 'string' ? text.trim() : existing.text,
            priority: priority || existing.priority || 'medium',
            due_date: due_date || null,
            category_id: category_id || null,
            user_id: user_id || existing.user_id
        };

        await runQuery(`
            UPDATE tasks
            SET text = ?, status = ?, priority = ?, due_date = ?, category_id = ?
            WHERE id = ?
        `, [updated.text, updated.status, updated.priority, updated.due_date, updated.category_id, id]);

        await addHistory(id, updated.user_id, `Task updated to ${updated.status}`);

        const rows = await runQuery(`
            SELECT tasks.*, categories.name AS category_name
            FROM tasks
            LEFT JOIN categories ON tasks.category_id = categories.id
            WHERE tasks.id = ?
        `, [id]);
        res.status(200).json(normalizeTask(rows[0]));
    } catch (error) {
        console.error('Error updating task:', error);
        res.status(500).json({ message: 'Error updating task' });
    }
});

app.delete('/tasks/:id', async (req, res) => {
    const { id } = req.params;

    try {
        const rows = await runQuery('SELECT user_id FROM tasks WHERE id = ?', [id]);
        const userId = rows[0]?.user_id || null;
        await addHistory(id, userId, 'Task deleted');
        await runQuery('DELETE FROM tasks WHERE id = ?', [id]);
        res.status(200).json({ message: 'Task deleted' });
    } catch (error) {
        console.error('Error deleting task:', error);
        res.status(500).json({ message: 'Error deleting task' });
    }
});

app.get('/history', async (req, res) => {
    const userId = req.query.user_id;
    if (!userId) return res.status(400).json({ message: 'user_id is required' });

    try {
        const history = await runQuery(`
            SELECT task_history.*, tasks.text AS task_text
            FROM task_history
            LEFT JOIN tasks ON task_history.task_id = tasks.id
            WHERE task_history.user_id = ?
            ORDER BY task_history.action_time DESC
            LIMIT 10
        `, [userId]);
        res.status(200).json(history);
    } catch (error) {
        console.error('Error fetching history:', error);
        res.status(500).json({ message: 'Error fetching history' });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
