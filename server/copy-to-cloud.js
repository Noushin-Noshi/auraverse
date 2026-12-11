// Copies ALL data (products, offers, shops, users, settings, orders...) from your laptop database (XAMPP)
// into the cloud database (Aiven), in one go.
//
// 1. Add these lines to server/.env (the DB_* lines stay as they are, they point to your laptop):
//      CLOUD_DB_HOST=...      CLOUD_DB_PORT=...      CLOUD_DB_USER=avnadmin
//      CLOUD_DB_PASS=...      CLOUD_DB_NAME=defaultdb
// 2. Start XAMPP MySQL, then in the server folder run:   node copy-to-cloud.js
//
// WARNING: it REPLACES the data in the cloud database with the data from your laptop.
require('dotenv').config({ quiet: true });
const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const E = process.env;
const local = { host: E.DB_HOST || 'localhost', port: +E.DB_PORT || 3306, user: E.DB_USER || 'root', password: E.DB_PASS || '', database: E.DB_NAME || 'auraverse', dateStrings: true };
const cloud = { host: E.CLOUD_DB_HOST, port: +E.CLOUD_DB_PORT || 3306, user: E.CLOUD_DB_USER, password: E.CLOUD_DB_PASS, database: E.CLOUD_DB_NAME || 'defaultdb', dateStrings: true, ssl: E.CLOUD_DB_SSL === 'false' ? undefined : { rejectUnauthorized: false } };

const ask = q => new Promise(res => { const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); rl.question(q, a => { rl.close(); res(a.trim()); }); });

(async () => {
  if (!cloud.host || !cloud.user || !cloud.password) {
    console.log('\nThe cloud database details are missing. Add these lines to server/.env and run again:\n\n  CLOUD_DB_HOST=your-aiven-host\n  CLOUD_DB_PORT=your-aiven-port\n  CLOUD_DB_USER=avnadmin\n  CLOUD_DB_PASS=your-aiven-password\n  CLOUD_DB_NAME=defaultdb\n');
    process.exit(1);
  }
  let src, dst;
  try { src = await mysql.createConnection(local); } catch (e) { console.log('\nCannot open your laptop database:', e.message, '\nStart MySQL in XAMPP and check DB_* in server/.env.'); process.exit(1); }
  try { dst = await mysql.createConnection(cloud); } catch (e) { console.log('\nCannot open the cloud database:', e.message, '\nCheck the CLOUD_DB_* lines in server/.env (copy them again from Aiven).'); process.exit(1); }

  console.log(`\nFrom: ${local.database} on ${local.host}   ->   To: ${cloud.database} on ${cloud.host}`);
  console.log('The data in the cloud database will be REPLACED by the data from your laptop.');
  if (!process.argv.includes('--yes') && (await ask('Type YES to continue: ')) !== 'YES') { console.log('Cancelled. Nothing was changed.'); process.exit(0); }

  // 1) make sure every table exists in the cloud database
  const schema = path.join(__dirname, 'schema.sql');
  if (fs.existsSync(schema)) {
    for (const raw of fs.readFileSync(schema, 'utf8').split(/;\s*\n/)) {
      const st = raw.replace(/--.*$/gm, '').trim();
      if (/^CREATE TABLE/i.test(st)) await dst.query(st.replace(/^CREATE TABLE\s+/i, 'CREATE TABLE IF NOT EXISTS '));
    }
  }

  // 2) copy table by table (only the columns both sides have)
  await dst.query('SET FOREIGN_KEY_CHECKS=0');
  const [tabs] = await src.query('SHOW TABLES');
  const report = [];
  for (const row of tabs) {
    const t = Object.values(row)[0];
    const cols = async (c, db) => (await c.query('SELECT COLUMN_NAME n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME=? ORDER BY ORDINAL_POSITION', [db, t]))[0].map(x => x.n);
    const [sc, dc] = [await cols(src, local.database), await cols(dst, cloud.database)];
    if (!dc.length) { report.push([t, '-', 'skipped (not in cloud)']); continue; }
    const use = sc.filter(c => dc.includes(c));
    await dst.query('DELETE FROM ??', [t]);
    const [rows] = await src.query('SELECT ?? FROM ??', [use, t]);
    for (let i = 0; i < rows.length; i += 400) await dst.query('INSERT INTO ?? (??) VALUES ?', [t, use, rows.slice(i, i + 400).map(r => use.map(c => r[c]))]);
    const [[n]] = await dst.query('SELECT COUNT(*) n FROM ??', [t]);
    report.push([t, rows.length, n.n]);
  }
  await dst.query('SET FOREIGN_KEY_CHECKS=1');

  console.log('\nTable'.padEnd(26) + 'laptop'.padEnd(10) + 'cloud');
  report.forEach(([t, a, b]) => console.log(String(t).padEnd(25) + String(a).padEnd(10) + b));
  console.log('\nDone ✓ Restart the Render service (or just open the site) and refresh.');
  await src.end(); await dst.end();
})().catch(e => { console.error('\nCopy failed:', e.message); process.exit(1); });
