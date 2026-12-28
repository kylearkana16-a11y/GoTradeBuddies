-- Takes 20261231000000_disclaimer_consent back. Not part of Prisma's history and never run by a tool: only with the owner's approval, as the
-- content of a new migration (docs/backend/operations.md, "Disclaimer consent migration"). It deletes nothing: while one acknowledgment of the
-- Trading Disclaimer exists it stops, and the constraint stays as it is.

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM "app"."user_consents" WHERE document = 'disclaimer') THEN
        RAISE EXCEPTION 'Trading Disclaimer acknowledgments exist. They are consent history and are kept: nothing was changed.' USING ERRCODE = 'check_violation';
    END IF;
END $$;
ALTER TABLE "app"."user_consents"
    DROP CONSTRAINT "user_consents_document_check",
    ADD CONSTRAINT "user_consents_document_check" CHECK (document IN ('terms', 'privacy', 'processing', 'mt5_sync', 'screenshots', 'marketing'));
