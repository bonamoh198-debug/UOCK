# UOCK – United Oromo Community in Kenya

A React + Supabase starter application for a community membership platform.

## Included
- Four-language interface: English, Afaan Oromo, Amharic and Swahili
- Registration and email/password login
- Membership application submission
- Member profile view
- Admin dashboard with application review, announcements and contribution records
- Supabase PostgreSQL migration with Row Level Security
- Admin-only database functions for review and role assignment

## Important before real-world use
This is a deployable starter, not a legal compliance certification or a security audit. Before collecting real personal data:
1. Confirm the association's lawful authority and governance arrangements.
2. Obtain Kenyan privacy/data-protection advice and determine ODPC registration obligations.
3. Publish a privacy notice, retention schedule, complaints/contact process and consent language.
4. Conduct security testing, backup/restore testing and a review of Supabase RLS policies.
5. Do not collect passport scans, refugee documents, house numbers or sensitive identity documents in this first release.
6. Do not use the platform to publish member lists, telephone numbers, addresses or contributions.

## 1. Create Supabase
1. Create a project at https://supabase.com/dashboard.
2. Open SQL Editor.
3. Run `supabase/migrations/001_initial.sql` in full.
4. In Authentication > URL Configuration, set the Site URL to your eventual website URL.
5. Add redirect URLs for your local development URL (`http://localhost:5173/**`) and your deployed domain.
6. In Authentication > Providers, enable Email. Keep email confirmation enabled for production.
7. In Project Settings > API, copy the Project URL and publishable/anon key. Never use a `service_role` key in this frontend.

## 2. Configure local project
1. Install Node.js LTS from https://nodejs.org.
2. Extract this ZIP.
3. Copy `.env.example` to `.env`.
4. Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
5. Open a terminal in this folder and run:
   ```bash
   npm install
   npm run dev
   ```
6. Open the local URL shown by Vite.

## 3. Create the first Super Admin
1. Register your own account through the website.
2. Confirm your email.
3. In Supabase > Authentication > Users, copy your account UUID.
4. In SQL Editor run:
   ```sql
   select public.bootstrap_first_super_admin('PASTE-YOUR-USER-UUID-HERE');
   ```
5. The function only works when there are no existing super administrators. Keep this account secure and enable MFA in Supabase Auth where available.
6. Add other administrator accounts through the Admin > Administrator access page. Only a super admin can assign roles.

Suggested initial roles:
- Chairperson: `super_admin`
- Registration officer: `registration_officer`
- Finance officer: `finance_officer`
- Communications officer: `communications_officer`
- County coordinator: `county_coordinator`

## 4. Deploy
Recommended: Vercel.
1. Push the extracted project to a private GitHub repository.
2. Import the repository at https://vercel.com.
3. Add the two environment variables from `.env` in Vercel project settings.
4. Deploy.
5. Add your domain in Vercel > Settings > Domains and follow the DNS records shown there.
6. Set the same final domain in Supabase Authentication > URL Configuration and add it to Redirect URLs.
7. Never share your `.env` file or Supabase service-role key.

## 5. Limitations / next integrations
- Email confirmation and password reset use Supabase's configured email service. Configure custom SMTP before launch for reliable delivery.
- This release records contributions; it does not initiate or verify M-Pesa payments. Add an approved Daraja integration via a trusted server/Edge Function before accepting payments.
- Admin audit events are recorded for application decisions, contribution changes and role assignment. Review logs periodically.
- County coordinator scope is global in this initial release; add an approved county-scoping model before granting this role to real users.
- Profile photos and exact building/house numbers are intentionally not collected in this release.
- Translation strings are included for the primary interface; some system emails and validation messages may remain in English.

## Data protection
The platform handles membership and contact information. Eligibility questions about ethnicity/nationality may involve sensitive personal data. Collect only what is necessary, explain the purpose, limit access, establish retention/deletion rules, and get appropriate legal advice before launch.
