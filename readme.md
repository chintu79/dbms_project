# 🚀 NexusChat: Intermediate Group Chat System

NexusChat is a high-performance, web-based group messaging application designed to demonstrate advanced **Database Management System (DBMS)** concepts. Unlike typical tutorials, this project avoids ORMs to interact directly with the database engine, ensuring strict data integrity and optimized performance.

---

## 🎯 Key Features
- **Strict Group Limits:** Real-time enforcement of maximum member constraints using SQL Transactions.
- **Relational Messaging:** Messages linked via Foreign Keys with `ON DELETE CASCADE`.
- **Secure Auth:** JWT-based stateless authentication with Bcrypt password hashing.
- **Premium UI:** A "better than WhatsApp" glassmorphism interface built with Tailwind CSS.

---

## 🛠️ Tech Stack
- **Frontend:** HTML5, Tailwind CSS, Vanilla JavaScript (Fetch API).
- **Backend:** Node.js, Express.js.
- **Database:** MySQL (Native `mysql2` driver).
- **Authentication:** JSON Web Tokens (JWT).

---

## 🗃️ DBMS Concepts Implemented

### 1. Database Normalization (3NF)
The schema is normalized to the **3rd Normal Form** to eliminate data redundancy:
- `users`: Stores unique identity data.
- `chat_groups`: Stores group metadata.
- `memberships`: A junction table managing the **Many-to-Many** relationship between Users and Groups.
- `messages`: Linked to both `users` and `groups`.

### 2. ACID Transactions & Concurrency
To prevent "Race Conditions" where two users join a group with only one spot left, we implement a **Database Transaction** with a **Row-Level Lock**:
```sql
SELECT max_members FROM `groups` WHERE id = ? FOR UPDATE;
```

## 🛠️ Database setup
1. Create a `.env` file in `server/` with your MySQL credentials.
2. Run from the project root:
   ```bash
   npm run init-db
   ```
