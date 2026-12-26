# Pune hospital data pipeline

Builds ArogyaConnect's Pune hospital database from public sources:
**fetch → parse → merge → load into Supabase**.

## Run it

From the `server/` folder (needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `server/.env`,
and `database/002_pune_hospital_data.sql` already run in Supabase):

```bash
npm run import:hospitals                         # fetch all sources, merge, write to Supabase
npm run import:hospitals -- --dry-run            # merge only; see output/report.json
npm run import:hospitals -- --no-fetch           # reuse the snapshots saved in raw/
npm run import:hospitals -- --only=osm,cghs      # re-fetch just these sources
```

Re-running is safe: hospitals are recognised by their source records, and the
pipeline replaces only its own capability and scheme rows.

## Sources

| Source | What it adds | Role | Licence / terms |
| --- | --- | --- | --- |
| OpenStreetMap (Overpass) | Base list: name, location, address, emergency, ownership, specialty tags | Creates hospitals | ODbL – credit "© OpenStreetMap contributors" |
| CGHS empanelment (cghs.mohfw.gov.in) | Specialties, national HFR id, CGHS scheme with validity | Creates + enriches | Government portal |
| National Hospital Directory (data.gov.in) | Extra specialties/facilities, ownership, phone. **Old one-time dataset** | Enriches only | Government Open Data License – India |
| NABH (nabh.co) | Accreditation status and number | Enriches only | Public search |
| PM-JAY (hospitals.pmjay.gov.in) | PM-JAY empanelment flag (names list only) | Enriches only | Public name list; the captcha-protected search is **not** used |

Not used: MJPJAY (site unreachable at time of writing — PM-JAY's list largely overlaps in
Maharashtra) and NABH's map coordinates (unreliable).

`raw/` holds the dated snapshots the database was built from, so results can be reproduced.

## How matching works (`merge.js`)

1. **OSM** — every named hospital becomes a hospital. The same hospital mapped twice
   (a point and a building outline) is merged when the names match and they are close.
2. **CGHS / NHP** (have coordinates) — matched when the names are similar and the places are
   near, or one name is contained in the other ("Ruby Hall" ⊂ "Grant Medical Foundation Ruby Hall Clinic").
3. **NABH / PM-JAY** (no usable coordinates) — matched on a very similar name, the same pincode
   when both have one, and only when the best match is clearly better than the next. A one-word
   name shared by several hospitals ("Samarth") needs a pincode match.
4. **Hospital names** — words like "ICU", "Accident", "Children's" add *inferred* capabilities.

Unmatched records are listed in `output/report.json`.

## Confidence levels

Every capability row records its `source` and a `confidence`:

- `listed` – an official list states it (e.g. CGHS empanelled for Neurology)
- `inferred` – derived indirectly (OSM tags, hospital name, or e.g. CGHS cardiology → likely cath lab)
- `verified` – confirmed by a team member (add these by hand with source `manual`)

The app must show this to the user, e.g. "Cath lab — inferred from CGHS cardiology empanelment".
