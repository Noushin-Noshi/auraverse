-- AuraVerse: complete database for a FRESH install (all steps 1-19) + sample data.
-- Local (XAMPP): phpMyAdmin -> Import this file.
-- Cloud MySQL (Aiven): delete the first two lines (CREATE DATABASE / USE) and import into the default database.
CREATE DATABASE IF NOT EXISTS auraverse;
USE auraverse;

CREATE TABLE users(id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(100),email VARCHAR(120) UNIQUE,password VARCHAR(100),role ENUM('customer','seller','admin') DEFAULT 'customer');
CREATE TABLE malls(id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(100),address VARCHAR(255),lat DECIMAL(9,6),lng DECIMAL(9,6),open_time TIME DEFAULT '10:00:00',close_time TIME DEFAULT '21:00:00',rating DECIMAL(2,1) DEFAULT 0);
CREATE TABLE stores(id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(100),owner_id INT NULL,description VARCHAR(255) NULL,address VARCHAR(255) NULL,whatsapp VARCHAR(20) NULL,status ENUM('pending','approved','rejected') DEFAULT 'pending',note VARCHAR(255) NULL,lat DECIMAL(9,6) NULL,lng DECIMAL(9,6) NULL,category VARCHAR(20) NULL,mall_id INT NULL,open_time TIME DEFAULT '10:00:00',close_time TIME DEFAULT '21:00:00',delivery TINYINT DEFAULT 0,delivery_min INT DEFAULT 45,rating DECIMAL(2,1) DEFAULT 0);
CREATE TABLE categories(id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(60));
CREATE TABLE products(id INT AUTO_INCREMENT PRIMARY KEY,store_id INT,category_id INT,name VARCHAR(150),mood VARCHAR(20),price DECIMAL(10,2),old_price DECIMAL(10,2) NULL,stock INT DEFAULT 0,image VARCHAR(255),status ENUM('active','archived') DEFAULT 'active',description TEXT NULL,rating DECIMAL(2,1) DEFAULT 0,sold INT DEFAULT 0,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,notified TINYINT DEFAULT 0,smart_score DECIMAL(5,2) DEFAULT 0,low_flag TINYINT DEFAULT 0,INDEX(name),INDEX(store_id));
CREATE TABLE cart(user_id INT,product_id INT,qty INT,PRIMARY KEY(user_id,product_id));
CREATE TABLE addresses(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT,label VARCHAR(30),line VARCHAR(255),city VARCHAR(60),phone VARCHAR(20));
CREATE TABLE coupons(id INT AUTO_INCREMENT PRIMARY KEY,code VARCHAR(30) UNIQUE,kind ENUM('percent','flat') DEFAULT 'flat',value DECIMAL(10,2),expires DATE NULL,usage_limit INT DEFAULT 0,used INT DEFAULT 0);
CREATE TABLE coupon_uses(user_id INT,coupon_id INT,PRIMARY KEY(user_id,coupon_id));
CREATE TABLE orders(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT,total DECIMAL(10,2),subtotal DECIMAL(10,2) DEFAULT 0,delivery_fee DECIMAL(10,2) DEFAULT 0,discount DECIMAL(10,2) DEFAULT 0,coupon_id INT NULL,address TEXT,payment VARCHAR(10) DEFAULT 'COD',payment_status VARCHAR(12) DEFAULT 'cod',payment_ref VARCHAR(60) NULL,payment_from VARCHAR(20) NULL,paid_at DATETIME NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE sub_orders(id INT AUTO_INCREMENT PRIMARY KEY,order_id INT,store_id INT,status TINYINT DEFAULT 1,cancelled TINYINT DEFAULT 0,cancel_notified TINYINT DEFAULT 0);
CREATE TABLE order_items(id INT AUTO_INCREMENT PRIMARY KEY,sub_order_id INT,product_id INT,qty INT,price DECIMAL(10,2));
CREATE TABLE tracking(id INT AUTO_INCREMENT PRIMARY KEY,sub_order_id INT,stage TINYINT,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,notified TINYINT DEFAULT 0);
CREATE TABLE settings(k VARCHAR(50) PRIMARY KEY,v VARCHAR(255));
CREATE TABLE wishlist(user_id INT,product_id INT,price_at_save DECIMAL(10,2),was_out TINYINT DEFAULT 0,PRIMARY KEY(user_id,product_id));
CREATE TABLE product_views(id INT AUTO_INCREMENT PRIMARY KEY,product_id INT,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,user_id INT NULL,INDEX(created_at));
CREATE TABLE offers(id INT AUTO_INCREMENT PRIMARY KEY,product_id INT,pct INT,starts_at DATETIME,ends_at DATETIME,applied TINYINT DEFAULT 0,done TINYINT DEFAULT 0,orig_price DECIMAL(10,2) NULL,orig_old DECIMAL(10,2) NULL);
CREATE TABLE store_follows(user_id INT,store_id INT,PRIMARY KEY(user_id,store_id));
CREATE TABLE notifications(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT,type VARCHAR(20),message VARCHAR(255),link VARCHAR(60) NULL,dedupe VARCHAR(80) NULL,is_read TINYINT DEFAULT 0,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY uq(user_id,dedupe),INDEX(user_id,is_read));
CREATE TABLE notification_prefs(user_id INT,type VARCHAR(20),enabled TINYINT DEFAULT 1,PRIMARY KEY(user_id,type));
CREATE TABLE reviews(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT,product_id INT,store_id INT,order_item_id INT UNIQUE,quality TINYINT,delivery TINYINT,store_rating TINYINT,comment TEXT,photos TEXT,hidden TINYINT DEFAULT 0,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE return_requests(id INT AUTO_INCREMENT PRIMARY KEY,sub_order_id INT UNIQUE,user_id INT,reason VARCHAR(30),refund_type ENUM('refund','exchange'),status VARCHAR(20) DEFAULT 'Requested',created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE return_events(id INT AUTO_INCREMENT PRIMARY KEY,return_id INT,status VARCHAR(20),created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE tickets(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT,sub_order_id INT NULL,issue VARCHAR(255),status ENUM('Open','Processing','Resolved') DEFAULT 'Open',resolved_at DATETIME NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE ticket_replies(id INT AUTO_INCREMENT PRIMARY KEY,ticket_id INT,user_id INT,staff TINYINT DEFAULT 0,message TEXT,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE ai_recommendations(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT NULL,type VARCHAR(20),prompt TEXT,result_json MEDIUMTEXT,used_ai TINYINT DEFAULT 0,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);

-- ---------- sample data ----------
INSERT INTO malls(name,address,lat,lng,open_time,close_time,rating) VALUES('City Centre Mall','Main road',24.9050,91.8800,'10:00:00','22:00:00',4.6);
INSERT INTO stores(name,description,address,status,lat,lng,category,mall_id,delivery,delivery_min,rating) VALUES
('AuraVerse','AuraVerse own products','AuraVerse pickup point','approved',24.8963,91.8706,NULL,NULL,1,45,4.9),
('Rosewood Boutique','Fashion boutique',NULL,'approved',24.9010,91.8650,'Fashion',NULL,1,45,4.8),
('Glow Beauty Corner','Beauty and care',NULL,'approved',24.8900,91.8720,'Beauty',NULL,1,45,4.7),
('Pearl House','Jewellery',NULL,'approved',24.8830,91.8600,'Jewellery',NULL,0,45,4.5),
('Gift Corner','Gifts and flowers',NULL,'approved',24.8990,91.8780,'Gifts',1,1,45,4.4),
('Mall Fashion Hub','Fashion in the mall',NULL,'approved',24.9051,91.8801,'Fashion',1,0,45,4.3);
INSERT INTO categories(name) VALUES('Fashion'),('Beauty'),('Lifestyle'),('Care');
INSERT INTO products(store_id,category_id,name,mood,price,old_price,stock,image,description,rating,sold,created_at) VALUES
(1,1,'Rosewood wrap dress','Elegant',800,1050,10,'https://placehold.co/600x600/fbcfe8/7f2763?text=Dress','Elegant pink wrap dress, perfect for birthdays and Eid.',4.7,156,'2026-08-01 10:00:00'),
(1,1,'Satin mini bag','Party',450,600,3,'https://placehold.co/600x600/e9d5ff/5b21b6?text=Bag','Black satin mini bag for parties and evenings.',4.5,194,'2026-08-01 10:00:00'),
(1,1,'Pearl drop earrings','Cute',250,NULL,20,'https://placehold.co/600x600/fef3c7/92400e?text=Earrings','Cute white pearl drop earrings with a gold finish.',4.6,157,NOW()),
(1,2,'Oud rose perfume','Elegant',350,NULL,15,'https://placehold.co/600x600/ffe4e6/9f1239?text=Perfume','Long-lasting oud and rose perfume, a lovely gift.',4.7,221,'2026-08-01 10:00:00'),
(2,1,'Block heel sandals','Casual',1150,NULL,8,'https://placehold.co/600x600/fed7aa/9a3412?text=Heels','Comfortable beige block heel sandals for everyday wear.',4.4,88,'2026-08-01 10:00:00'),
(2,1,'Modest abaya set','Modest',1900,2200,5,'https://placehold.co/600x600/e5e7eb/3f1030?text=Abaya','Modest black abaya set with a soft scarf.',4.6,60,'2026-08-01 10:00:00'),
(3,2,'Glow lip tint','Cute',300,NULL,30,'https://placehold.co/600x600/fecdd3/9f1239?text=Lip+tint','Cute pink lip tint with a natural glow.',4.8,120,NOW());
INSERT INTO settings(k,v) VALUES('whatsapp',''),('bkash_number',''),('nagad_number',''),('bkash_type','Personal'),('nagad_type','Personal'),('delivery_fee','60'),('score_weights','{"rating":30,"sales":25,"stock":10,"price":10,"reviews":15,"pref":10}');
INSERT INTO coupons(code,kind,value,expires,usage_limit) VALUES('AURA10','flat',150,'2027-12-31',100);
