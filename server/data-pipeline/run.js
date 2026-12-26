#!/usr/bin/env node
// Pune hospital data pipeline: fetch -> parse -> merge -> load.
//
//   npm run import:hospitals                 fetch everything, merge, write to Supabase
//   npm run import:hospitals -- --no-fetch   reuse the saved snapshots in data-pipeline/raw/
//   npm run import:hospitals -- --dry-run    merge only; write output/ files, not the database
//   npm run import:hospitals -- --only=osm,cghs   re-fetch just these sources
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const { OUTPUT_DIR } = require('./config');
const { merge } = require('./merge');
const SOURCES = ['osm', 'cghs', 'nhp', 'nabh', 'pmjay'].map((s) => require(`./sources/${s}`));

const args = process.argv.slice(2);
const noFetch = args.includes('--no-fetch');
const dryRun = args.includes('--dry-run');
const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);

async function main() {
  // 1. Fetch
  if (!noFetch) {
    for (const src of SOURCES) {
      if (only.length && !only.includes(src.name)) continue;
      process.stdout.write(`Fetching ${src.name}... `);
      try {
        console.log(`${await src.fetchSource()} records`);
      } catch (err) {
        console.log(`FAILED (${err.message}) - using the saved snapshot if there is one`);
      }
    }
  }

  // 2. Parse
  const recordsBySource = {};
  for (const src of SOURCES) {
    recordsBySource[src.name] = src.parse();
    console.log(`Parsed ${src.name}: ${recordsBySource[src.name].length} usable records`);
  }

  // 3. Merge
  const { hospitals, report } = merge(recordsBySource);
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const serialisable = hospitals.map((h) => ({
    ...h,
    records: h.records.map(({ raw, ...r }) => r),
    capabilities: [...h.capabilities.values()],
    schemes: [...h.schemes.values()],
  }));
  fs.writeFileSync(path.join(OUTPUT_DIR, 'merged_hospitals.json'), JSON.stringify(serialisable, null, 1));
  fs.writeFileSync(path.join(OUTPUT_DIR, 'report.json'), JSON.stringify({ generated_at: new Date().toISOString(), ...report }, null, 1));

  console.log('\nMatching per source:');
  console.table(report.sources);
  const { capability_counts, ...totals } = report.totals;
  console.log('Totals:');
  console.table(totals);
  console.log('Hospitals per capability:');
  console.table(capability_counts);

  // 4. Load
  if (dryRun) {
    console.log(`\nDry run: nothing written to the database. See ${OUTPUT_DIR}`);
    return;
  }
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in server/.env');
  }
  console.log('\nWriting to Supabase...');
  const result = await require('./load').load(hospitals);
  console.table(result);
}

main().catch((err) => {
  console.error('\nPipeline failed:', err.message);
  process.exit(1);
});
