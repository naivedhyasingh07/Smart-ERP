// migrate_flat_numbers.js
// ─────────────────────────────────────────────────────────────────────
// Run ONCE after upgrading to the multi-society flat system.
// Fixes old flat records that stored flatNumber as just "101" (no wing
// prefix) so they become "A-101" to match the new naming convention.
//
//   node migrate_flat_numbers.js
// ─────────────────────────────────────────────────────────────────────
const mongoose = require('mongoose');
const dotenv   = require('dotenv');
dotenv.config();

const Flat    = require('./models/Flat.model');
const Society = require('./models/Society.model');

async function migrate() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');

  // 1. Find all flats whose flatNumber does NOT already contain a dash
  //    (old format = "101", new format = "A-101")
  const oldFlats = await Flat.find({ flatNumber: { $not: /-/ } });
  console.log(`Found ${oldFlats.length} old-format flat(s) to migrate.\n`);

  if (oldFlats.length === 0) {
    console.log('✅ Nothing to migrate — all flat numbers are already in the new format.');
    await mongoose.disconnect();
    process.exit(0);
  }

  // 2. Ensure a default Society exists so we can link these orphaned flats
  let defaultSociety = await Society.findOne();
  if (!defaultSociety) {
    defaultSociety = await Society.create({
      name              : 'Default Society',
      address           : '',
      wings             : [],
      monthlyMaintenance: 2500,
      flatsGenerated    : true,
    });
    console.log(`Created default society: "${defaultSociety.name}" (${defaultSociety._id})\n`);
  } else {
    console.log(`Using existing society: "${defaultSociety.name}" (${defaultSociety._id})\n`);
  }

  let migrated = 0, skipped = 0, errors = 0;

  for (const flat of oldFlats) {
    const oldNumber = flat.flatNumber;          // e.g. "101"
    const wing      = flat.wing?.toUpperCase(); // e.g. "A"
    const newNumber = `${wing}-${oldNumber}`;   // e.g. "A-101"

    // Check if target already exists (avoid duplicate key)
    const conflict = await Flat.findOne({ flatNumber: newNumber, _id: { $ne: flat._id } });
    if (conflict) {
      console.log(`  ⚠️  SKIP  ${oldNumber} → ${newNumber}  (already exists, _id: ${conflict._id})`);
      skipped++;
      continue;
    }

    try {
      await Flat.updateOne(
        { _id: flat._id },
        {
          $set: {
            flatNumber: newNumber,
            societyId : flat.societyId || defaultSociety._id,
          }
        }
      );
      console.log(`  ✅  Renamed  ${oldNumber}  →  ${newNumber}`);
      migrated++;
    } catch (err) {
      console.error(`  ❌  ERROR on flat ${oldNumber}: ${err.message}`);
      errors++;
    }
  }

  console.log(`\n─────────────────────────────────────────`);
  console.log(`Migrated : ${migrated}`);
  console.log(`Skipped  : ${skipped}`);
  console.log(`Errors   : ${errors}`);
  console.log(`─────────────────────────────────────────`);

  if (migrated > 0) {
    console.log('\n✅ Migration complete!');
    console.log('   Residents will now see flat numbers like A-101 instead of A-A-101.');
    console.log('   Restart your backend server to clear any cached data.');
  }

  await mongoose.disconnect();
  process.exit(errors > 0 ? 1 : 0);
}

migrate().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
