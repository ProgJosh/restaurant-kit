INSERT OR REPLACE INTO branches (id,name,phone,accepting_orders) VALUES ('kapitolyo','Kapitolyo','+63285550126',1),('maginhawa','Maginhawa','+63285550173',1);
INSERT OR REPLACE INTO dishes (id,name,description,section,price,serves,image,allergens,sold_out) VALUES
('sinigang','Sinigang na liempo','Pork belly in sour tamarind broth with radish, okra and kangkong','sabaw',465,'Serves 2 to 3','sinigang.jpg','[]',0),
('karekare','Kare-kare','Oxtail in peanut and annatto sauce, with bagoong on the side','ulam',620,'Serves 3','karekare.jpg','["Peanut","Shrimp"]',0),
('belly','Lechon belly roll','Slow-roasted with lemongrass and garlic, crackling on, toyo-calamansi dip','ulam',740,'Serves 3 to 4','belly.jpg','["Soy"]',0),
('laing','Laing','Taro leaves simmered in coconut milk with chili','ulam',290,'Serves 2',NULL,'[]',0),
('skewers','Pork barbecue','Four sticks, banana ketchup glaze, spiced vinegar','ihaw',320,'4 sticks','skewers.jpg','["Soy"]',0),
('lumpia','Lumpiang prito','Seven crisp rolls of mung bean sprouts and pork','ihaw',240,'7 pieces','lumpia.jpg','["Egg","Soy"]',0),
('itlog','Itlog na maalat at kamatis','Salted duck egg, ripe tomato, red onion','ihaw',185,'Serves 2','itlog.jpg','["Egg"]',0),
('talong','Ensaladang talong','Charred eggplant, tomato, cane vinegar','ihaw',210,'Serves 2',NULL,'[]',0),
('sinangag','Sinangag','Garlic fried rice','kanin',120,'Serves 2','garlicrice.jpg','[]',0),
('kanin','Plain rice','Steamed dinorado','kanin',50,'One cup',NULL,'[]',0),
('flan','Leche flan','Duck egg custard, dark caramel, calamansi','matamis',195,'Serves 2','flan.jpg','["Egg","Milk"]',0),
('juice','Calamansi juice','Pressed to order, half sweet unless you say so','matamis',110,'350 ml','juice.jpg','[]',0),
('gulaman','Sago''t gulaman','Brown sugar syrup, tapioca pearls, jelly','matamis',95,'350 ml',NULL,'[]',0);
INSERT OR REPLACE INTO tables (id,branch_id,label,seats) VALUES ('k1','kapitolyo','T1',2),('k2','kapitolyo','T2',2),('k3','kapitolyo','T3',4),('k4','kapitolyo','T4',4),('k5','kapitolyo','T5',4),('k6','kapitolyo','T6',6),('k7','kapitolyo','T7',6),('k8','kapitolyo','T8',8),('k9','kapitolyo','Long table',12);

INSERT OR REPLACE INTO tables (id,branch_id,label,seats) VALUES ('m1','maginhawa','T1',2),('m2','maginhawa','T2',2),('m3','maginhawa','T3',4),('m4','maginhawa','T4',4),('m5','maginhawa','T5',6),('m6','maginhawa','T6',8);
