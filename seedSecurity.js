// seedSecurity.js — Creates sample guard accounts for testing
// Run: node seedSecurity.js
require('dotenv').config();
const mongoose = require('mongoose');
const Guard    = require('./models/Guard.model');
const Society  = require('./models/Society.model');

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('✅ Connected to MongoDB');

  const society = await Society.findOne();
  if (!society) {
    console.log('❌ No society found. Run: node seed.js first');
    process.exit(1);
  }

  const guards = [
    { name:'Ramesh Kumar', gateId:'GATE-001', password:'1234', shift:'morning',   gateLocation:'Main Entrance' },
    { name:'Suresh Patil',  gateId:'GATE-002', password:'1234', shift:'afternoon', gateLocation:'Back Gate'    },
    { name:'Dinesh Sharma', gateId:'GATE-003', password:'1234', shift:'night',     gateLocation:'Side Gate'    },
  ];

  for (const g of guards) {
    const exists = await Guard.findOne({ gateId: g.gateId });
    if (exists) { console.log(`⏩ ${g.gateId} already exists`); continue; }
    await Guard.create({ ...g, societyId: society._id, isActive: true });
    console.log(`✅ Created: ${g.name} | ${g.gateId} | ${g.gateLocation}`);
  }

  console.log('\n📋 Guard Login Credentials (all use password: 1234)');
  console.log('   Login URL: http://localhost:3000/guard/login\n');
  process.exit(0);
}

seed().catch(err => { console.error(err); process.exit(1); });
