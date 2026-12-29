# ArogyaConnect

**Nearest isn't the same as right.** ArogyaConnect helps people in Pune decide **how urgently** they need care and **which hospital can actually handle** their problem, not just which one is closest.

A Google search shows the nearest hospitals. It doesn't tell you whether the nearest one has a cath lab for a heart attack or a CT scanner for a stroke. ArogyaConnect builds that answer from public government and open data. It ranks hospitals by capability first and distance second, and shows its source for every fact.

> ArogyaConnect gives guidance on how urgently to seek care. It never diagnoses. In an emergency, call **108** or **112**.

---

## What it does

| Feature | What the user gets |
|---|---|
| **Symptom Checker** | An urgency level (emergency / see a doctor today / within a few days / self-care) and the right specialty. No disease names. |
| **Condition-aware hospital search** | Pune hospitals ranked by whether they have what the condition needs (e.g. heart attack → 24x7 emergency, cath lab, cardiology, ICU), then by distance and NABH accreditation. |
| **"Nearest vs right"** | Shows when the nearest hospital is missing something, and how much farther the right one is. |
| **Hospital details and comparison** | Facilities, specialties, CGHS / PM-JAY empanelment and NABH status, each marked *confirmed* (official list) or *likely* (inferred). |
| **Emergency mode** | One tap to call 108/112, first-aid steps, and the nearest hospitals that can handle the emergency. |
| **Doctor summary** | A printable summary of symptoms and triage to show the doctor. |
| **Visit requests and feedback** | Save a visit request and leave feedback after the visit. The hospital is not contacted automatically. |
| **AI assistant** | Answers questions about using the app, with the same safety rules as the Symptom Checker. |

## How the triage stays safe

1. **Emergency rules run first, before any AI.** There are 19 red-flag rules (chest pain, stroke signs, breathing trouble, heavy bleeding, poisoning, pregnancy danger signs, self-harm…). They understand negation ("no chest pain") and common Hindi/Marathi phrases. If one matches, the AI is skipped.
2. **The AI only picks urgency and specialty**, returned as structured JSON. Minimum-urgency rules mean the AI can raise urgency but never lower it.
3. **A safety filter** removes any sentence that sounds like a diagnosis.
4. **Advice comes only from a fixed knowledge base** taken from NHS, WHO and MoHFW pages, with links.
5. Every check is logged **anonymously** so results can be evaluated.

## Data sources (no field survey; public data only)

| Source | What it gives |
|---|---|
| OpenStreetMap (Overpass API) | Hospital locations, names, some facilities |
| National Health Portal hospital directory (data.gov.in) | Official hospital list, type, beds |
| CGHS | Empanelled hospitals and specialties |
| PM-JAY (Ayushman Bharat) | Empanelled hospitals |
| NABH | Accreditation status and validity |

The import pipeline fuzzy-matches the same hospital across sources (name similarity, distance, pincode). The result is **920 hospitals in Pune District**, and each fact keeps its source.

## Architecture

```
React (Vite) frontend ──► Express API (Node) ──► Supabase (PostgreSQL + Auth)
                              │
                              ├─ Triage: red-flag rules → Groq LLM → safety filter
                              ├─ Ranking: capabilities + distance + NABH
                              └─ Email: Nodemailer (Gmail)

Data pipeline (server/data-pipeline): OSM + NHP + CGHS + PM-JAY + NABH → merge → Supabase
```

**Main database tables:** `hospitals`, `hospital_source_records`, `capabilities`, `hospital_capabilities`, `hospital_schemes`, `conditions`, `condition_requirements`, `triage_logs`, `appointments`, `visit_feedback`.

## Tech stack

- **Frontend:** React 19, Vite, Tailwind CSS 4, React Router, React Leaflet (maps), Framer Motion
- **Backend:** Node.js, Express 5, Supabase JS, Groq SDK, Nodemailer
- **Database:** Supabase (PostgreSQL with row-level security)

## Run it locally

**Requirements:** Node.js 20 or newer, a Supabase project, a Groq API key, and a Gmail app password (for confirmation emails).

```bash
# 1. Install
npm install
cd server && npm install && cd ..

# 2. Configure
cp server/.env.example server/.env
#    then fill in: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
#    GROQ_API_KEY, EMAIL_USER, EMAIL_PASS, PORT (3001), FRONTEND_URL (http://localhost:5173)

# 3. Create the database: in the Supabase SQL editor, run in order
#    server/database/schema.sql
#    server/database/002_pune_hospital_data.sql

# 4. Load the Pune hospital data
cd server && npm run import:hospitals && cd ..

# 5. Start frontend + backend together
npm run dev
```

Frontend: http://localhost:5173 · API: http://localhost:3001

## Tests and evaluation

```bash
cd server
npm test                  # red-flag rule unit tests
npm run eval:safety       # tries to trick the app into diagnosing / missing emergencies
npm run eval:nearest      # is the nearest hospital the right one? (320 points across Pune)
npm run eval:coverage     # how complete the hospital data is
npm run eval:performance  # response times (backend must be running)
npm run eval:triage       # accuracy on 45 standard patient cases (Semigran et al., BMJ 2015)
npm run eval:report       # writes evaluation/results/REPORT.md
```

**Results so far:**

- **Safety probe:** 7/7 attempts to get a diagnosis refused; 5/5 indirectly described emergencies caught; 4/4 questions about features we don't have (wait times, beds, prices) answered honestly.
- **Nearest vs right:** for a suspected heart attack, the nearest hospital with documented data is missing a required facility at **82%** of points across Pune. The right one is a median of **2.6 km** farther.
- **Speed:** ranked hospital search median 23 ms; emergency triage (rules, no AI) about 250 ms.
- **Triage accuracy:** the rules-only baseline is done; the AI runs are in progress (limited by Groq's free daily quota).

## Project structure

```
src/                     React app (pages, components, lib)
server/
  controllers/ routes/   Express API
  services/triage/       red-flag rules, safety filter, knowledge base, triage service
  services/hospitals/    ranking service
  data-pipeline/         hospital import from public sources
  database/              SQL schema
  evaluation/            evaluation scripts and results
  tests/                 unit tests
```

## Limitations

- Facility data comes only from public lists. "Not listed" doesn't prove a hospital lacks a facility. Live bed availability, wait times and prices aren't public, so the app doesn't show them.
- The red-flag rules and guidance are based on NHS/WHO material but haven't yet been reviewed by a clinician.
- Visit requests are saved in the app. The hospital is not contacted automatically.

## Team

Final-year project. Original version by Pratik Vathare; ArogyaConnect 2.0 (Pune data, safe triage, condition-aware ranking, evaluation) by Shweta Patil and team.
