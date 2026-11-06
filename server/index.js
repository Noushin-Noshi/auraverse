require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors(), express.json());

app.get('/api/health', (req, res) => {
  res.json({ server: 'ok' });
});

app.listen(process.env.PORT || 5000, () => console.log('API running'));