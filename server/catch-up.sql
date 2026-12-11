-- AuraVerse: CATCH-UP script for your EXISTING local database (XAMPP / MariaDB).
-- Safe to run many times: it only creates what is missing.
-- Run it in phpMyAdmin -> auraverse -> SQL tab.
USE auraverse;

-- ---------- tables that may be missing ----------
CREATE TABLE IF NOT EXISTS malls(id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(100),address VARCHAR(255),lat DECIMAL(9,6),lng DECIMAL(9,6),open_time TIME DEFAULT '10:00:00',close_time TIME DEFAULT '21:00:00',rating DECIMAL(2,1) DEFAULT 0);
CREATE TABLE IF NOT EXISTS addresses(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT,label VARCHAR(30),line VARCHAR(255),city VARCHAR(60),phone VARCHAR(20));
CREATE TABLE IF NOT EXISTS coupons(id INT AUTO_INCREMENT PRIMARY KEY,code VARCHAR(30) UNIQUE,kind ENUM('percent','flat') DEFAULT 'flat',value DECIMAL(10,2),expires DATE NULL,usage_limit INT DEFAULT 0,used INT DEFAULT 0);
CREATE TABLE IF NOT EXISTS coupon_uses(user_id INT,coupon_id INT,PRIMARY KEY(user_id,coupon_id));
CREATE TABLE IF NOT EXISTS settings(k VARCHAR(50) PRIMARY KEY,v VARCHAR(255));
CREATE TABLE IF NOT EXISTS wishlist(user_id INT,product_id INT,price_at_save DECIMAL(10,2),was_out TINYINT DEFAULT 0,PRIMARY KEY(user_id,product_id));
CREATE TABLE IF NOT EXISTS product_views(id INT AUTO_INCREMENT PRIMARY KEY,product_id INT,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,user_id INT NULL,INDEX(created_at));
CREATE TABLE IF NOT EXISTS offers(id INT AUTO_INCREMENT PRIMARY KEY,product_id INT,pct INT,starts_at DATETIME,ends_at DATETIME,applied TINYINT DEFAULT 0,done TINYINT DEFAULT 0,orig_price DECIMAL(10,2) NULL,orig_old DECIMAL(10,2) NULL);
CREATE TABLE IF NOT EXISTS store_follows(user_id INT,store_id INT,PRIMARY KEY(user_id,store_id));
CREATE TABLE IF NOT EXISTS notifications(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT,type VARCHAR(20),message VARCHAR(255),link VARCHAR(60) NULL,dedupe VARCHAR(80) NULL,is_read TINYINT DEFAULT 0,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY uq(user_id,dedupe),INDEX(user_id,is_read));
CREATE TABLE IF NOT EXISTS notification_prefs(user_id INT,type VARCHAR(20),enabled TINYINT DEFAULT 1,PRIMARY KEY(user_id,type));
CREATE TABLE IF NOT EXISTS reviews(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT,product_id INT,store_id INT,order_item_id INT UNIQUE,quality TINYINT,delivery TINYINT,store_rating TINYINT,comment TEXT,photos TEXT,hidden TINYINT DEFAULT 0,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS return_requests(id INT AUTO_INCREMENT PRIMARY KEY,sub_order_id INT UNIQUE,user_id INT,reason VARCHAR(30),refund_type ENUM('refund','exchange'),status VARCHAR(20) DEFAULT 'Requested',created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS return_events(id INT AUTO_INCREMENT PRIMARY KEY,return_id INT,status VARCHAR(20),created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS tickets(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT,sub_order_id INT NULL,issue VARCHAR(255),status ENUM('Open','Processing','Resolved') DEFAULT 'Open',resolved_at DATETIME NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS ticket_replies(id INT AUTO_INCREMENT PRIMARY KEY,ticket_id INT,user_id INT,staff TINYINT DEFAULT 0,message TEXT,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS ai_recommendations(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT NULL,type VARCHAR(20),prompt TEXT,result_json MEDIUMTEXT,used_ai TINYINT DEFAULT 0,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);

-- ---------- columns that may be missing ----------
ALTER TABLE stores ADD COLUMN IF NOT EXISTS description VARCHAR(255) NULL, ADD COLUMN IF NOT EXISTS address VARCHAR(255) NULL, ADD COLUMN IF NOT EXISTS whatsapp VARCHAR(20) NULL, ADD COLUMN IF NOT EXISTS status ENUM('pending','approved','rejected') DEFAULT 'pending', ADD COLUMN IF NOT EXISTS note VARCHAR(255) NULL, ADD COLUMN IF NOT EXISTS lat DECIMAL(9,6) NULL, ADD COLUMN IF NOT EXISTS lng DECIMAL(9,6) NULL, ADD COLUMN IF NOT EXISTS category VARCHAR(20) NULL, ADD COLUMN IF NOT EXISTS mall_id INT NULL, ADD COLUMN IF NOT EXISTS open_time TIME DEFAULT '10:00:00', ADD COLUMN IF NOT EXISTS close_time TIME DEFAULT '21:00:00', ADD COLUMN IF NOT EXISTS delivery TINYINT DEFAULT 0, ADD COLUMN IF NOT EXISTS delivery_min INT DEFAULT 45, ADD COLUMN IF NOT EXISTS rating DECIMAL(2,1) DEFAULT 0;
ALTER TABLE products ADD COLUMN IF NOT EXISTS description TEXT NULL, ADD COLUMN IF NOT EXISTS rating DECIMAL(2,1) DEFAULT 0, ADD COLUMN IF NOT EXISTS sold INT DEFAULT 0, ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, ADD COLUMN IF NOT EXISTS notified TINYINT DEFAULT 0, ADD COLUMN IF NOT EXISTS smart_score DECIMAL(5,2) DEFAULT 0, ADD COLUMN IF NOT EXISTS low_flag TINYINT DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS subtotal DECIMAL(10,2) DEFAULT 0, ADD COLUMN IF NOT EXISTS delivery_fee DECIMAL(10,2) DEFAULT 0, ADD COLUMN IF NOT EXISTS discount DECIMAL(10,2) DEFAULT 0, ADD COLUMN IF NOT EXISTS coupon_id INT NULL;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment VARCHAR(10) DEFAULT 'COD', ADD COLUMN IF NOT EXISTS payment_status VARCHAR(12) DEFAULT 'cod', ADD COLUMN IF NOT EXISTS payment_ref VARCHAR(60) NULL, ADD COLUMN IF NOT EXISTS payment_from VARCHAR(20) NULL, ADD COLUMN IF NOT EXISTS paid_at DATETIME NULL;
ALTER TABLE sub_orders ADD COLUMN IF NOT EXISTS cancelled TINYINT DEFAULT 0, ADD COLUMN IF NOT EXISTS cancel_notified TINYINT DEFAULT 0;
ALTER TABLE tracking ADD COLUMN IF NOT EXISTS notified TINYINT DEFAULT 0;
ALTER TABLE wishlist ADD COLUMN IF NOT EXISTS was_out TINYINT DEFAULT 0;
ALTER TABLE product_views ADD COLUMN IF NOT EXISTS user_id INT NULL;

-- the shops that have no owner are the seeded ones: they are approved
UPDATE stores SET status='approved' WHERE owner_id IS NULL;

-- ---------- settings rows ----------
INSERT IGNORE INTO settings(k,v) VALUES('bkash_number',''),('nagad_number',''),('bkash_type','Personal'),('nagad_type','Personal');
INSERT IGNORE INTO settings(k,v) VALUES('whatsapp',''),('delivery_fee','60'),('score_weights','{"rating":30,"sales":25,"stock":10,"price":10,"reviews":15,"pref":10}');
INSERT IGNORE INTO coupons(code,kind,value,expires,usage_limit) VALUES('AURA10','flat',150,'2027-12-31',100);

-- ---------- descriptions for the 7 sample products (the AI reads colours and types from them) ----------
UPDATE products SET description='Elegant pink wrap dress, perfect for birthdays and Eid.' WHERE id=1 AND (description IS NULL OR description='');
UPDATE products SET description='Black satin mini bag for parties and evenings.' WHERE id=2 AND (description IS NULL OR description='');
UPDATE products SET description='Cute white pearl drop earrings with a gold finish.' WHERE id=3 AND (description IS NULL OR description='');
UPDATE products SET description='Long-lasting oud and rose perfume, a lovely gift.' WHERE id=4 AND (description IS NULL OR description='');
UPDATE products SET description='Comfortable beige block heel sandals for everyday wear.' WHERE id=5 AND (description IS NULL OR description='');
UPDATE products SET description='Modest abaya set in black with a soft scarf.' WHERE id=6 AND (description IS NULL OR description='');
UPDATE products SET description='Cute pink lip tint with a natural glow.' WHERE id=7 AND (description IS NULL OR description='');

-- ---------- prettier placeholder pictures for the 7 sample products (only if they still use the old grey ones) ----------
UPDATE products SET image='https://placehold.co/600x600/fbcfe8/7f2763?text=Dress' WHERE id=1 AND image LIKE 'https://placehold.co/300x300%';
UPDATE products SET image='https://placehold.co/600x600/e9d5ff/5b21b6?text=Bag' WHERE id=2 AND image LIKE 'https://placehold.co/300x300%';
UPDATE products SET image='https://placehold.co/600x600/fef3c7/92400e?text=Earrings' WHERE id=3 AND image LIKE 'https://placehold.co/300x300%';
UPDATE products SET image='https://placehold.co/600x600/ffe4e6/9f1239?text=Perfume' WHERE id=4 AND image LIKE 'https://placehold.co/300x300%';
UPDATE products SET image='https://placehold.co/600x600/fed7aa/9a3412?text=Heels' WHERE id=5 AND image LIKE 'https://placehold.co/300x300%';
UPDATE products SET image='https://placehold.co/600x600/e5e7eb/3f1030?text=Abaya' WHERE id=6 AND image LIKE 'https://placehold.co/300x300%';
UPDATE products SET image='https://placehold.co/600x600/fecdd3/9f1239?text=Lip+tint' WHERE id=7 AND image LIKE 'https://placehold.co/300x300%';

-- ---------- a "Care" category for the navbar ----------
INSERT INTO categories(name) SELECT 'Care' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM categories WHERE name='Care');
