import os
import json
import uuid
import pymongo
from pymongo import MongoClient

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/")
DB_NAME = "movie_booking_db"

class JSONCursor:
    def __init__(self, data):
        self._data = list(data)
        
    def __iter__(self):
        return iter(self._data)
        
    def sort(self, key_or_list, direction=None):
        if not self._data:
            return self
            
        if isinstance(key_or_list, str):
            key = key_or_list
            reverse = (direction == -1)
            self._data = sorted(self._data, key=lambda x: x.get(key, ""), reverse=reverse)
        elif isinstance(key_or_list, list):
            for key, direct in reversed(key_or_list):
                reverse = (direct == -1)
                self._data = sorted(self._data, key=lambda x: x.get(key, ""), reverse=reverse)
        return self
        
    def limit(self, num):
        self._data = self._data[:num]
        return self
        
    def __getitem__(self, index):
        return self._data[index]
        
    def __len__(self):
        return len(self._data)

class JSONCollection:
    def __init__(self, name, data_dir):
        self.name = name
        self.file_path = os.path.join(data_dir, f"{name}.json")
        if not os.path.exists(self.file_path):
            with open(self.file_path, "w") as f:
                json.dump([], f)
                
    def _load(self):
        try:
            with open(self.file_path, "r") as f:
                return json.load(f)
        except Exception:
            return []
            
    def _save(self, data):
        with open(self.file_path, "w") as f:
            json.dump(data, f, indent=4, default=str)
            
    def find_one(self, filter_dict=None):
        data = self._load()
        if filter_dict is None:
            filter_dict = {}
        for doc in data:
            if self._matches(doc, filter_dict):
                return doc
        return None
        
    def find(self, filter_dict=None):
        data = self._load()
        if filter_dict is None:
            filter_dict = {}
        matched = []
        for doc in data:
            if self._matches(doc, filter_dict):
                matched.append(doc)
        return JSONCursor(matched)
        
    def insert_one(self, document):
        data = self._load()
        if "_id" not in document:
            document["_id"] = uuid.uuid4().hex
        data.append(document)
        self._save(data)
        
        class InsertOneResult:
            def __init__(self, inserted_id):
                self.inserted_id = inserted_id
        return InsertOneResult(document["_id"])
        
    def update_one(self, filter_dict, update_dict, upsert=False):
        data = self._load()
        found = False
        for i, doc in enumerate(data):
            if self._matches(doc, filter_dict):
                found = True
                self._apply_update(data[i], update_dict)
                break
        if not found and upsert:
            new_doc = dict(filter_dict)
            self._apply_update(new_doc, update_dict)
            if "_id" not in new_doc:
                new_doc["_id"] = uuid.uuid4().hex
            data.append(new_doc)
            found = True
        self._save(data)
        
        class UpdateResult:
            def __init__(self, matched_count, modified_count):
                self.matched_count = matched_count
                self.modified_count = modified_count
        return UpdateResult(1 if found else 0, 1 if found else 0)

    def update_many(self, filter_dict, update_dict):
        data = self._load()
        modified_count = 0
        for i, doc in enumerate(data):
            if self._matches(doc, filter_dict):
                self._apply_update(data[i], update_dict)
                modified_count += 1
        self._save(data)
        
        class UpdateResult:
            def __init__(self, matched_count, modified_count):
                self.matched_count = matched_count
                self.modified_count = modified_count
        return UpdateResult(modified_count, modified_count)
        
    def delete_one(self, filter_dict):
        data = self._load()
        deleted_count = 0
        for i, doc in enumerate(data):
            if self._matches(doc, filter_dict):
                data.pop(i)
                deleted_count = 1
                break
        self._save(data)
        
        class DeleteResult:
            def __init__(self, deleted_count):
                self.deleted_count = deleted_count
        return DeleteResult(deleted_count)
        
    def delete_many(self, filter_dict):
        data = self._load()
        original_len = len(data)
        data = [doc for doc in data if not self._matches(doc, filter_dict)]
        deleted_count = original_len - len(data)
        self._save(data)
        
        class DeleteResult:
            def __init__(self, deleted_count):
                self.deleted_count = deleted_count
        return DeleteResult(deleted_count)
        
    def count_documents(self, filter_dict=None):
        if filter_dict is None:
            filter_dict = {}
        data = self._load()
        count = 0
        for doc in data:
            if self._matches(doc, filter_dict):
                count += 1
        return count
        
    def _matches(self, doc, filter_dict):
        if not filter_dict:
            return True
        for k, v in filter_dict.items():
            if k == "$or":
                if not any(self._matches(doc, sub) for sub in v):
                    return False
                continue
            if k not in doc:
                return False
            doc_val = doc[k]
            if isinstance(v, dict):
                for op, op_val in v.items():
                    if op == "$gt":
                        if not (doc_val > op_val): return False
                    elif op == "$gte":
                        if not (doc_val >= op_val): return False
                    elif op == "$lt":
                        if not (doc_val < op_val): return False
                    elif op == "$lte":
                        if not (doc_val <= op_val): return False
                    elif op == "$in":
                        if doc_val not in op_val: return False
                    elif op == "$nin":
                        if doc_val in op_val: return False
                    elif op == "$regex":
                        import re
                        ignore_case = False
                        if "$options" in v and "i" in v["$options"]:
                            ignore_case = True
                        pattern = re.compile(op_val, re.IGNORECASE if ignore_case else 0)
                        if not pattern.search(str(doc_val)):
                            return False
            else:
                if doc_val != v:
                    return False
        return True
        
    def _apply_update(self, doc, update_dict):
        for op, val in update_dict.items():
            if op == "$set":
                for k, v in val.items():
                    doc[k] = v
            elif op == "$push":
                for k, v in val.items():
                    if k not in doc:
                        doc[k] = []
                    doc[k].append(v)
            elif op == "$pull":
                for k, v in val.items():
                    if k in doc and isinstance(doc[k], list):
                        if isinstance(v, dict):
                            doc[k] = [item for item in doc[k] if not self._matches(item, v)]
                        else:
                            doc[k] = [item for item in doc[k] if item != v]
            elif op == "$inc":
                for k, v in val.items():
                    doc[k] = doc.get(k, 0) + v

class LocalJSONDatabase:
    def __init__(self, data_dir="db_json"):
        self.data_dir = data_dir
        if not os.path.exists(data_dir):
            os.makedirs(data_dir)
            
    def __getattr__(self, name):
        return JSONCollection(name, self.data_dir)

class DatabaseWrapper:
    def __init__(self):
        self.use_mongo = False
        try:
            self.client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=1000)
            self.client.admin.command("ping")
            self.db = self.client[DB_NAME]
            self.use_mongo = True
            print(">>> Connected to MongoDB database.")
        except Exception:
            print(">>> MongoDB connection unavailable. Falling back to local JSON database.")
            self.db = LocalJSONDatabase()
        
        self.seed_database_if_empty()
            
    def __getattr__(self, name):
        return getattr(self.db, name)
        
    def seed_database_if_empty(self):
        if self.db.movies.count_documents({}) == 0:
            print(">>> Seeding database with sample movie, theatre, show, user, and booking data...")
            
            # 1. Seed Movies
            movies_data = [
                {
                    "title": "Leo",
                    "genre": "Action",
                    "language": "Tamil",
                    "duration": "2h 44m",
                    "rating": "8.2",
                    "releaseDate": "2023-10-19",
                    "poster": "https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=400&q=80",
                    "banner": "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1200&q=80",
                    "trailer": "https://www.youtube.com/embed/CoYorK0dJkU",
                    "description": "An action thriller movie directed by Lokesh Kanagaraj, starring Vijay, Sanjay Dutt, and Trisha."
                },
                {
                    "title": "Pushpa 2",
                    "genre": "Action",
                    "language": "Telugu",
                    "duration": "3h 10m",
                    "rating": "8.5",
                    "releaseDate": "2024-12-05",
                    "poster": "https://images.unsplash.com/photo-1626814026160-2237a95fc5a0?auto=format&fit=crop&w=400&q=80",
                    "banner": "https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?auto=format&fit=crop&w=1200&q=80",
                    "trailer": "https://www.youtube.com/embed/1kVPz2xU36E",
                    "description": "The highly anticipated sequel to Pushpa: The Rise, depicting the clash between Pushpa Raj and Bhanwar Singh Shekhawat."
                },
                {
                    "title": "Kalki 2898 AD",
                    "genre": "Sci-Fi",
                    "language": "Telugu",
                    "duration": "3h",
                    "rating": "8.9",
                    "releaseDate": "2024-06-27",
                    "poster": "https://images.unsplash.com/photo-1478760329108-5c3ed9d495a0?auto=format&fit=crop&w=400&q=80",
                    "banner": "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1200&q=80",
                    "trailer": "https://www.youtube.com/embed/kQDd1AhGIHk",
                    "description": "A modern mythology-inspired sci-fi epic tracking the journey of Bhairava and the protector of the womb."
                },
                {
                    "title": "Jawan",
                    "genre": "Action",
                    "language": "Hindi",
                    "duration": "2h 50m",
                    "rating": "8.3",
                    "releaseDate": "2023-09-07",
                    "poster": "https://images.unsplash.com/photo-1509281373149-e957c6296406?auto=format&fit=crop&w=400&q=80",
                    "banner": "https://images.unsplash.com/photo-1440404653325-ab127d49abc1?auto=format&fit=crop&w=1200&q=80",
                    "trailer": "https://www.youtube.com/embed/MWOlnHrskpY",
                    "description": "A high-octane action thriller highlighting a man's emotional journey to rectify the wrongs in society."
                },
                {
                    "title": "Avatar: The Way of Water",
                    "genre": "Sci-Fi",
                    "language": "English",
                    "duration": "3h 12m",
                    "rating": "8.7",
                    "releaseDate": "2022-12-16",
                    "poster": "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=400&q=80",
                    "banner": "https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=1200&q=80",
                    "trailer": "https://www.youtube.com/embed/d9MyW72ELq0",
                    "description": "Jake Sully lives with his newfound family formed on the extrasolar moon Pandora. Once a familiar threat returns, Jake must work with Neytiri."
                }
            ]
            movie_map = {}
            for movie in movies_data:
                res = self.db.movies.insert_one(movie)
                movie_id = res.inserted_id if hasattr(res, "inserted_id") else movie["_id"]
                movie_map[movie["title"]] = movie_id
                
            # 2. Seed Theatres & Screens
            theatres_data = [
                {
                    "theatreName": "PVR Cinemas",
                    "city": "Hyderabad",
                    "address": "Cyber City Mall, Madhapur, Hyderabad",
                    "screens": 5
                },
                {
                    "theatreName": "INOX",
                    "city": "Bengaluru",
                    "address": "Mall of Mysore, MG Road, Bengaluru",
                    "screens": 4
                },
                {
                    "theatreName": "Cinepolis",
                    "city": "Chennai",
                    "address": "Season Mall, Velachery, Chennai",
                    "screens": 6
                }
            ]
            
            theatre_map = {}
            screen_map = {} # key: (theatre_name, screen_name) -> screen_id
            
            for theatre in theatres_data:
                num_screens = theatre["screens"]
                res = self.db.theatres.insert_one(theatre)
                t_id = res.inserted_id if hasattr(res, "inserted_id") else theatre["_id"]
                theatre_map[theatre["theatreName"]] = t_id
                
                # Add screens for this theatre
                for i in range(1, num_screens + 1):
                    screen_name = f"Screen {i}"
                    scr_data = {
                        "theatreId": t_id,
                        "screenName": screen_name,
                        "totalSeats": 120
                    }
                    scr_res = self.db.screens.insert_one(scr_data)
                    scr_id = scr_res.inserted_id if hasattr(scr_res, "inserted_id") else scr_data["_id"]
                    screen_map[(theatre["theatreName"], screen_name)] = scr_id

            # 3. Seed Shows
            shows_data = [
                {
                    "movie": "Leo",
                    "theatre": "PVR Cinemas",
                    "screen": "Screen 1",
                    "showDate": "2026-07-15",
                    "showTime": "10:00 AM",
                    "ticketPrice": 250
                },
                {
                    "movie": "Pushpa 2",
                    "theatre": "INOX",
                    "screen": "Screen 2",
                    "showDate": "2026-07-15",
                    "showTime": "2:00 PM",
                    "ticketPrice": 300
                },
                {
                    "movie": "Kalki 2898 AD",
                    "theatre": "Cinepolis",
                    "screen": "Screen 3",
                    "showDate": "2026-07-15",
                    "showTime": "7:30 PM",
                    "ticketPrice": 350
                }
            ]
            
            show_map = {} # (movie, time) -> show_id
            
            for show in shows_data:
                m_id = movie_map.get(show["movie"])
                t_id = theatre_map.get(show["theatre"])
                s_id = screen_map.get((show["theatre"], show["screen"]))
                
                if m_id and t_id and s_id:
                    show_doc = {
                        "movieId": m_id,
                        "theatreId": t_id,
                        "screenId": s_id,
                        "showDate": show["showDate"],
                        "showTime": show["showTime"],
                        "ticketPrice": show["ticketPrice"]
                    }
                    show_res = self.db.shows.insert_one(show_doc)
                    show_id = show_res.inserted_id if hasattr(show_res, "inserted_id") else show_doc["_id"]
                    show_map[(show["movie"], show["showTime"])] = show_id

            # 4. Seed Users
            users_data = [
                {
                    "name": "Admin",
                    "email": "admin@movies.com",
                    "phone": "9999999999",
                    "password": "admin123",
                    "role": "admin"
                },
                {
                    "name": "Rahul Sharma",
                    "email": "rahul@gmail.com",
                    "phone": "9876543210",
                    "password": "rahul123",
                    "role": "customer"
                },
                {
                    "name": "Priya Verma",
                    "email": "priya@gmail.com",
                    "phone": "8765432109",
                    "password": "priya123",
                    "role": "customer"
                }
            ]
            
            user_map = {}
            for user in users_data:
                res = self.db.users.insert_one(user)
                u_id = res.inserted_id if hasattr(res, "inserted_id") else user["_id"]
                user_map[user["name"]] = u_id

            # 5. Seed Bookings
            bookings_data = [
                {
                    "user": "Rahul Sharma",
                    "movie": "Leo",
                    "showTime": "10:00 AM",
                    "seats": ["A1", "A2"],
                    "amount": 500,
                    "paymentMethod": "UPI",
                    "status": "Confirmed"
                },
                {
                    "user": "Priya Verma",
                    "movie": "Pushpa 2",
                    "showTime": "2:00 PM",
                    "seats": ["C5", "C6", "C7"],
                    "amount": 900,
                    "paymentMethod": "UPI",
                    "status": "Confirmed"
                }
            ]
            
            for b in bookings_data:
                u_id = user_map.get(b["user"])
                sh_id = show_map.get((b["movie"], b["showTime"]))
                if u_id and sh_id:
                    booking_doc = {
                        "userId": u_id,
                        "showId": sh_id,
                        "seats": b["seats"],
                        "totalAmount": b["amount"],
                        "paymentMethod": b["paymentMethod"],
                        "status": b["status"]
                    }
                    self.db.bookings.insert_one(booking_doc)
            
            print(">>> Seeding completed successfully.")

db = DatabaseWrapper()
