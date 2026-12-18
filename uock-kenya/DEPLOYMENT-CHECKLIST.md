# UOCK launch checklist

## Before inviting members
- [ ] Run the migration on a new Supabase project and confirm no SQL errors.
- [ ] Create the first account and verify email.
- [ ] Bootstrap first super admin from SQL Editor using the function instructions in README.
- [ ] Add 2–4 administrators with individual accounts and least-privilege roles.
- [ ] Enable MFA for administrators if supported by the configured authentication method.
- [ ] Configure SMTP and test confirmation, reset and notification emails.
- [ ] Set Site URL and redirect allowlist to the real domain.
- [ ] Add environment variables to hosting; never expose service-role secret.
- [ ] Test signup, duplicate application prevention, member isolation and each admin role.
- [ ] Confirm non-admin users cannot read other profiles, applications, memberships or contributions.
- [ ] Confirm members cannot alter application status, role, nationality or membership number.
- [ ] Confirm only finance officers/admin can record and verify contributions.
- [ ] Confirm communications officer can publish announcements but cannot access private member data.
- [ ] Test backup and restore.
- [ ] Publish privacy notice and contact point; establish retention/deletion and complaint handling.
- [ ] Obtain Kenyan privacy/legal review and check ODPC obligations.
- [ ] Conduct independent security review before real data collection.

## Known initial release limitations
- County coordinator permissions are not yet limited to a specific county. Do not assign this role until county-level scoping is added.
- M-Pesa is not integrated. Contribution entries are manual records and are not proof of payment.
- The interface does not yet include profile photo uploads or exact house/building numbers.
- The application form includes a consent statement but the organization must publish the actual privacy notice and lawful basis.
- This project is a foundation requiring testing and operational configuration; no source-code package can complete external account/domain setup on the user's behalf.
