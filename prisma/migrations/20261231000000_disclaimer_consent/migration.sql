-- P2L-LEGAL-DRAFT-R: a consent record may name the Trading Disclaimer. One CHECK gets one more value. No row, column, index, grant, policy,
-- trigger or function changes, and the app before this migration works on it. Rollback: prisma/rollback/20261231000000_disclaimer_consent.sql.

ALTER TABLE "app"."user_consents"
    DROP CONSTRAINT "user_consents_document_check",
    ADD CONSTRAINT "user_consents_document_check" CHECK (document IN ('terms', 'privacy', 'processing', 'disclaimer', 'mt5_sync', 'screenshots', 'marketing'));
