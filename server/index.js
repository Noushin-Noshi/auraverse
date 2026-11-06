require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');

const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: 'auraverse',
});

const app = express();
app.use(cors(), express.json());

app.get('/api/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ server: 'ok', database: 'ok' });
  } catch (e) {
    res.status(500).json({ server: 'ok', database: e.message });
  }
});

app.get('/api/products', async (req, res) => {
  const [rows] = await db.query("SELECT * FROM products WHERE status='active'");
  res.json(rows);
});

app.listen(process.env.PORT || 5000, () => console.log('API running'));