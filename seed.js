// seed.js — Complete seed: Admin + Society + Flats + Residents + Guard + Bills
// Run: node seed.js
const mongoose = require('mongoose');
const dotenv   = require('dotenv');
dotenv.config();

const User    = require('./models/User.model');
const Flat    = require('./models/Flat.model');
const Society = require('./models/Society.model');
const Guard   = require('./models/Guard.model');
const Bill    = require('./models/Bill.model');

const ADMIN = {
  name: 'Society Admin', email: 'admin@smartcommunity.com',
  password: 'Admin@123', role: 'super_admin', phone: '9000000000',
};

const SOCIETY = {
  name: 'Sunrise Apartments', address: '12, MG Road, Pune, Maharashtra',
  monthlyMaintenance: 2500,
  wings: [
    { name: 'A', totalFloors: 2, flatsPerFloor: 2 },
    { name: 'B', totalFloors: 2, flatsPerFloor: 2 },
  ],
};

function makeFlatNumber(wing, floor, unit) {
  return `${wing.toUpperCase()}-${floor}${String(unit).padStart(2, '0')}`;
}

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB\n');

  // 1. Admin
  let admin = await User.findOne({ email: ADMIN.email });
  if (!admin) {
    admin = await User.create(ADMIN);
    console.log('Admin created:', ADMIN.email, '/', ADMIN.password);
  } else {
    console.log('Admin exists:', ADMIN.email);
  }

  // 2. Society
  let society = await Society.findOne({ name: SOCIETY.name });
  if (!society) {
    society = await Society.create({
      name: SOCIETY.name, address: SOCIETY.address,
      monthlyMaintenance: SOCIETY.monthlyMaintenance,
      wings: SOCIETY.wings.map(w => ({ ...w, name: w.name.toUpperCase() })),
      flatsGenerated: false,
    });
    console.log('Society created:', society.name, '— ID:', society._id.toString());
  } else {
    console.log('Society exists:', society.name, '— ID:', society._id.toString());
  }

  // 3. Flats
  const flatMap = {};
  for (const wing of SOCIETY.wings) {
    const w = wing.name.toUpperCase();
    for (let floor = 1; floor <= wing.totalFloors; floor++) {
      for (let unit = 1; unit <= wing.flatsPerFloor; unit++) {
        const flatNumber = makeFlatNumber(w, floor, unit);
        let flat = await Flat.findOne({ flatNumber, societyId: society._id });
        if (!flat) {
          flat = await Flat.create({
            societyId: society._id, flatNumber, wing: w,
            floor: Number(floor), monthlyMaintenance: SOCIETY.monthlyMaintenance,
          });
        }
        flatMap[flatNumber] = flat;
      }
    }
  }
  console.log('Flats ready:', Object.keys(flatMap).join(', '));

  // 4. Guard linked to society
  let guard = await Guard.findOne({ gateId: 'GATE-001' });
  if (!guard) {
    guard = await Guard.create({
      name: 'Ramesh Kumar', gateId: 'GATE-001', password: '1234',
      phone: '9111111111', shift: 'all', gateLocation: 'Main Entrance',
      societyId: society._id, isActive: true,
    });
    console.log('Guard created: GATE-001 / 1234');
  } else {
    console.log('Guard exists: GATE-001');
  }

  // 5. Residents
  const RESIDENTS = [
    { name:'Priya Sharma',  email:'resident@gmail.com',  password:'Resident@123', flatNumber:'A-101', residentType:'owner',  isDefaulter: false },
    { name:'Amit Joshi',    email:'defaulter@gmail.com',  password:'Resident@123', flatNumber:'A-102', residentType:'owner',  isDefaulter: true  },
    { name:'Sunita Mehta',  email:'resident2@gmail.com', password:'Resident@123', flatNumber:'B-101', residentType:'tenant', isDefaulter: false },
    { name:'Rajan Verma',   email:'resident3@gmail.com', password:'Resident@123', flatNumber:'B-102', residentType:'owner',  isDefaulter: false },
  ];

  for (const r of RESIDENTS) {
    const flat = flatMap[r.flatNumber];
    if (!flat) { console.warn('Flat not found:', r.flatNumber); continue; }

    let resident = await User.findOne({ email: r.email });
    if (!resident) {
      resident = await User.create({
        name: r.name, email: r.email, password: r.password,
        role: 'resident', phone: '9' + Math.floor(100000000 + Math.random() * 900000000),
        flatId: flat._id, residentType: r.residentType, isActive: true,
      });
    } else {
      await User.findByIdAndUpdate(resident._id, { flatId: flat._id });
    }

    // Link flat to resident
    const flatUpdate = { isOccupied: true };
    flatUpdate[r.residentType === 'owner' ? 'owner' : 'tenant'] = resident._id;
    await Flat.findByIdAndUpdate(flat._id, flatUpdate);

    const now = new Date();
    if (r.isDefaulter) {
      // 4 overdue bills (clearly defaulter — more than 90 days)
      for (let i = 4; i >= 1; i--) {
        const billDate = new Date(now);
        billDate.setMonth(billDate.getMonth() - i);
        const dueDate  = new Date(billDate.getFullYear(), billDate.getMonth(), 10);
        const month    = billDate.getMonth() + 1;
        const year     = billDate.getFullYear();
        try {
          await Bill.create({
            flatId: flat._id, residentId: resident._id, month, year,
            maintenanceAmount: 2500, penaltyAmount: 50, otherCharges: 0,
            totalAmount: 2550, dueDate, status: 'overdue',
          });
        } catch (_) { /* duplicate — skip */ }
      }
      await User.findByIdAndUpdate(resident._id, {
        'financialStatus.isDefaulter':   true,
        'financialStatus.unpaidMonths':  4,
        'financialStatus.lastPaymentDate': new Date(now.getFullYear(), now.getMonth() - 5, 1),
        'financialStatus.lastChecked':   now,
      });
      await Flat.findByIdAndUpdate(flat._id, {
        isDefaulter: true, defaulterMonths: 4,
        maintenanceBalance: 10200,
        lastPaymentDate: new Date(now.getFullYear(), now.getMonth() - 5, 1),
      });
      console.log('Resident (DEFAULTER):', r.email, '→ Flat', r.flatNumber, '| 4 months overdue');
    } else {
      // 1 paid bill this month
      try {
        await Bill.create({
          flatId: flat._id, residentId: resident._id,
          month: now.getMonth() + 1, year: now.getFullYear(),
          maintenanceAmount: 2500, penaltyAmount: 0, otherCharges: 0,
          totalAmount: 2500,
          dueDate: new Date(now.getFullYear(), now.getMonth(), 10),
          status: 'paid', paidDate: now, paidAmount: 2500, paymentMethod: 'upi',
        });
      } catch (_) { /* duplicate — skip */ }
      await User.findByIdAndUpdate(resident._id, {
        'financialStatus.isDefaulter':   false,
        'financialStatus.unpaidMonths':  0,
        'financialStatus.lastPaymentDate': now,
        'financialStatus.lastChecked':   now,
      });
      console.log('Resident (Good):', r.email, '→ Flat', r.flatNumber);
    }
  }

  console.log(`
╔══════════════════════════════════════════════════════════════╗
║           SmartCommunity ERP — Seed Complete                 ║
╠══════════════════════════════════════════════════════════════╣
║  Admin     admin@smartcommunity.com       Admin@123          ║
║  Resident  resident@gmail.com             Resident@123 A-101 ║
║  Defaulter defaulter@gmail.com            Resident@123 A-102 ║
║  Resident2 resident2@gmail.com            Resident@123 B-101 ║
║  Guard     GATE-001                       1234               ║
╠══════════════════════════════════════════════════════════════╣
║  TEST: Guard types "A-102" → RED DEFAULTER BANNER            ║
║  TEST: Guard checks in visitor → Resident sees in 3s polling ║
╚══════════════════════════════════════════════════════════════╝
`);
  await mongoose.disconnect();
}

seed().catch(err => { console.error('Seed failed:', err.message); process.exit(1); });
