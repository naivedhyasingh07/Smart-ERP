// seedAdmin.js  — Run once: node seedAdmin.js
// Creates the default Super Admin account
const mongoose = require('mongoose');
const dotenv   = require('dotenv');
dotenv.config();

const User = require('./models/User.model');

const seed = async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/smart-community-erp');
  console.log('✅ Connected to MongoDB');

  const existing = await User.findOne({ role: 'super_admin' });
  if (existing) {
    console.log('⚠️  Admin already exists:', existing.email);
    process.exit(0);
  }

  await User.create({
    name:     'Society Admin',
    email:    'admin@society.com',
    password: 'Admin@123',
    role:     'super_admin',
    phone:    '9999999999',
  });

  console.log('🎉 Default Admin created!');
  console.log('   Email   : admin@society.com');
  console.log('   Password: Admin@123');
  console.log('   ⚠️  Please change the password after first login!');
  process.exit(0);
};

seed().catch(err => { console.error(err); process.exit(1); });
