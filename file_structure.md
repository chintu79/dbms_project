nexus-chat/
├── client/                 # Frontend (Vercel/Netlify)
│   ├── css/
│   │   └── style.css       # Tailwind & Custom Animations
│   ├── js/
│   │   ├── auth.js
│   │   ├── dashboard.js
│   │   └── chat.js
│   ├── index.html          # Login
│   ├── register.html
│   ├── dashboard.html      # Group List
│   └── chat.html           # Active Chat UI
├── server/                 # Backend (Render/Railway)
│   ├── config/
│   │   └── db.js           # MySQL Pool Connection
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── groupController.js
│   │   └── messageController.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── groupRoutes.js
│   │   └── messageRoutes.js
│   ├── schema.sql          # DB Initialization Script
│   └── server.js           # Entry Point
├── .env                    # Environment Variables
└── readme.md