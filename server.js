// server.js — Smart Community ERP v4: Multi-tenant + Socket.io + Defaulter Middleware
const express    = require('express');
const mongoose   = require('mongoose');
const cors       = require('cors');
const dotenv     = require('dotenv');
const path       = require('path');
const http       = require('http');
const { Server } = require('socket.io');

dotenv.config();

const app    = express();
const server = http.createServer(app);

// ── CORS — allow all localhost in dev ────────────────────────────────────────
const allowedOrigin = (origin, callback) => {
  if (!origin || /localhost|127\.0\.0\.1/.test(origin)) return callback(null, true);
  const allowed = (process.env.CLIENT_URL || 'http://localhost:3000').split(',').map(s => s.trim());
  return allowed.includes(origin) ? callback(null, true) : callback(new Error('CORS: ' + origin));
};
app.use(cors({ origin: allowedOrigin, credentials: true }));
app.options('*', cors({ origin: allowedOrigin, credentials: true }));

// ── Socket.io setup ───────────────────────────────────────────────────────────
const io = new Server(server, {
  cors: { origin: allowedOrigin, credentials: true }
});

app.set('io', io);

io.on('connection', (socket) => {
  socket.on('join:resident', (id) => { if (id) socket.join(`resident_${id}`); });
  socket.on('join:guard',    (id) => { if (id) socket.join(`guard_${id}`);    });
  socket.on('join:society',  (id) => { if (id) socket.join(`society_${id}`);  });
  socket.on('disconnect', () => {});
});

// ── Core middleware ───────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/auth',       require('./routes/auth.routes'));
app.use('/api/admin',      require('./routes/admin.routes'));
app.use('/api/residents',  require('./routes/resident.routes'));
app.use('/api/billing',    require('./routes/billing.routes'));
app.use('/api/complaints', require('./routes/complaint.routes'));
app.use('/api/notices',    require('./routes/notice.routes'));
app.use('/api/polls',      require('./routes/poll.routes'));
app.use('/api/security',   require('./routes/security.routes'));

app.get('/api/health', (_, res) => res.json({
  status: 'OK',
  message: 'SmartCommunity ERP v4 — Multi-Tenant + Socket.io',
  socketRooms: io.sockets.adapter.rooms.size,
  timestamp: new Date()
}));

// ── Global error handler ──────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('[ERR]', err.message);
  res.status(err.status || 500).json({ success: false, message: err.message || 'Internal Server Error' });
});

// ── MongoDB + Index Migration + Start ─────────────────────────────────────────
mongoose.connect(process.env.MONGODB_URI)
  .then(async () => {
    console.log('✅ MongoDB Connected');
    
    try {
      const flatCol = mongoose.connection.db.collection('flats');
      const idxs    = await flatCol.indexes();
      
      // 1. Identify the problematic old index
      // In early versions, 'flatNumber' was marked 'unique: true' in the Schema.
      // This created a global index that prevents Society B from having "A-101" if Society A has it.
      const hasLegacyIndex = idxs.find(i => i.name === 'flatNumber_1');
      
      if (hasLegacyIndex) {
        console.log('🔄 Detected legacy flat index. Dropping for Multi-tenant support...');
        await flatCol.dropIndex('flatNumber_1');
        console.log('✅ Legacy index dropped.');
      }

      // 2. Ensure the NEW Compound Index exists
      // This allows "A-101" to exist once PER societyId.
      await flatCol.createIndex({ flatNumber: 1, societyId: 1 }, { unique: true });
      console.log('✅ Multi-tenant Compound Index verified.');

    } catch (e) {
      console.warn('⚠️ MongoDB Index Management Warning:', e.message);
    }

    const PORT = process.env.PORT || 5000;
    server.listen(PORT, () => {
      console.log(`🚀 Server + Socket.io running on http://localhost:${PORT}`);
    });
  })
  .catch(err => { 
    console.error('❌ MongoDB Connection Failed:', err.message); 
    process.exit(1); 
  });

module.exports = app;