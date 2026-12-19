-- Tam Otonom outreach: metin kapısını tam geçen taslağın motorsuz onayı
-- `outreach_auto_approve` eylemiyle mühürlenir.
-- Kısıt, `SUPER_ADMIN_AUDIT_ACTIONS` ile birebir kalır.

ALTER TABLE "super_admin_audit_logs" DROP CONSTRAINT IF EXISTS "super_admin_audit_logs_action_known";

ALTER TABLE "super_admin_audit_logs"
  ADD CONSTRAINT "super_admin_audit_logs_action_known"
  CHECK ("action" IN (
    'catalog_publish',
    'catalog_price',
    'license_grant',
    'license_gap_heal',
    'manual_refund',
    'certificate_revoke',
    'room_flag',
    'b2b_switch',
    'b2b_send',
    'ai_model_bind',
    'employer_verify',
    'offer_request_status',
    'outreach_switch',
    'outreach_draft',
    'outreach_send',
    'outreach_import',
    'outreach_auto_approve',
    'social.publish',
    'social.publish.auto',
    'social.edit',
    'social.archive',
    'social.settings',
    'social.reply.auto',
    'social.reply.admin',
    'support.draft',
    'support.send',
    'support.close',
    'support.ignore',
    'tezgah.hosting.publish',
    'tezgah.hosting.domain',
    'tezgah.hosting.revise'
  ));
