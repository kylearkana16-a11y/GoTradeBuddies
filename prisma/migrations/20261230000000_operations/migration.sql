-- P2K.8: background jobs, monitoring figures, alerts and snapshot summaries. Additive: seven tables and their functions. No existing row, column,
-- policy, grant, function or trigger changes. Every job is created disabled, and deleting snapshots stays refused until the database owner
-- allows it. The app before this migration works on it; the app that uses it needs it. docs/backend/operations.md "Background jobs (P2K.8)".

-- CreateTable
CREATE TABLE "app"."snapshot_rollups" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "grain" TEXT NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,
    "zone" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'sync',
    "snapshots" INTEGER NOT NULL,
    "first_at" TIMESTAMPTZ(6) NOT NULL,
    "last_at" TIMESTAMPTZ(6) NOT NULL,
    "balance_first" DECIMAL(20,2) NOT NULL,
    "balance_last" DECIMAL(20,2) NOT NULL,
    "balance_min" DECIMAL(20,2) NOT NULL,
    "balance_max" DECIMAL(20,2) NOT NULL,
    "equity_snapshots" INTEGER NOT NULL,
    "equity_first" DECIMAL(20,2),
    "equity_last" DECIMAL(20,2),
    "equity_min" DECIMAL(20,2),
    "equity_min_at" TIMESTAMPTZ(6),
    "equity_max" DECIMAL(20,2),
    "equity_max_at" TIMESTAMPTZ(6),
    "fall_from" DECIMAL(20,2),
    "fall_to" DECIMAL(20,2),
    "drop_from" DECIMAL(20,2),
    "drop_to" DECIMAL(20,2),
    "floating_min" DECIMAL(20,2),
    "floating_max" DECIMAL(20,2),
    "margin_max" DECIMAL(20,2),
    "margin_level_min" DECIMAL(20,2),
    "credit_last" DECIMAL(20,2),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "snapshot_rollups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."ops_jobs" (
    "job" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "every_seconds" INTEGER NOT NULL,
    "timeout_seconds" INTEGER NOT NULL,
    "max_attempts" INTEGER NOT NULL DEFAULT 4,
    "run_id" UUID,
    "lease_until" TIMESTAMPTZ(6),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_success_at" TIMESTAMPTZ(6),

    CONSTRAINT "ops_jobs_pkey" PRIMARY KEY ("job")
);

-- CreateTable
CREATE TABLE "app"."ops_runs" (
    "id" UUID NOT NULL,
    "job" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "dry_run" BOOLEAN NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'running',
    "attempt" INTEGER NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(6),
    "result" JSONB NOT NULL DEFAULT '{}',
    "error_code" TEXT,

    CONSTRAINT "ops_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."ops_metrics" (
    "metric" TEXT NOT NULL,
    "hour" TIMESTAMPTZ(6) NOT NULL,
    "n" BIGINT NOT NULL,
    "total" DECIMAL(30,3) NOT NULL,
    "peak" DECIMAL(30,3) NOT NULL,

    CONSTRAINT "ops_metrics_pkey" PRIMARY KEY ("metric","hour")
);

-- CreateTable
CREATE TABLE "app"."ops_alerts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "kind" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "details" JSONB NOT NULL DEFAULT '{}',
    "seen" INTEGER NOT NULL DEFAULT 1,
    "first_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMPTZ(6),

    CONSTRAINT "ops_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."ops_settings" (
    "singleton" BOOLEAN NOT NULL DEFAULT true,
    "monthly_budget_usd" DECIMAL(12,2),
    "billed_usd" DECIMAL(12,2),
    "billed_month" DATE,
    "snapshot_deletion" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ops_settings_pkey" PRIMARY KEY ("singleton")
);

-- CreateTable
CREATE TABLE "app"."ops_operators" (
    "user_id" UUID NOT NULL,
    "added_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ops_operators_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE INDEX "snapshot_rollups_workspace_id_account_id_idx" ON "app"."snapshot_rollups"("workspace_id", "account_id");

-- CreateIndex
CREATE UNIQUE INDEX "snapshot_rollups_account_id_grain_starts_at_key" ON "app"."snapshot_rollups"("account_id", "grain", "starts_at");

-- CreateIndex
CREATE INDEX "ops_runs_job_started_at_idx" ON "app"."ops_runs"("job", "started_at" DESC);

-- CreateIndex
CREATE INDEX "ops_runs_started_at_idx" ON "app"."ops_runs"("started_at");

-- CreateIndex
CREATE INDEX "ops_metrics_hour_idx" ON "app"."ops_metrics"("hour");

-- CreateIndex
CREATE INDEX "ops_alerts_last_at_idx" ON "app"."ops_alerts"("last_at");

-- AddForeignKey
ALTER TABLE "app"."snapshot_rollups" ADD CONSTRAINT "snapshot_rollups_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspaces"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "app"."snapshot_rollups" ADD CONSTRAINT "snapshot_rollups_workspace_id_account_id_fkey" FOREIGN KEY ("workspace_id", "account_id") REFERENCES "app"."accounts"("workspace_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "app"."ops_operators" ADD CONSTRAINT "ops_operators_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app"."user_profiles"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

ALTER TABLE "app"."snapshot_rollups"
    ADD CONSTRAINT "snapshot_rollups_grain_check" CHECK (grain IN ('hour', 'day') AND (grain = 'day' OR zone = 'UTC')),
    ADD CONSTRAINT "snapshot_rollups_source_check" CHECK (source = 'sync'),
    ADD CONSTRAINT "snapshot_rollups_time_check" CHECK (first_at >= starts_at AND last_at >= first_at AND last_at < ends_at),
    ADD CONSTRAINT "snapshot_rollups_count_check" CHECK (snapshots > 0 AND equity_snapshots BETWEEN 0 AND snapshots AND (equity_snapshots = 0) = (equity_first IS NULL));
ALTER TABLE "app"."ops_jobs" ADD CONSTRAINT "ops_jobs_values_check"
    CHECK (every_seconds BETWEEN 60 AND 2678400 AND timeout_seconds BETWEEN 10 AND 21600 AND max_attempts BETWEEN 1 AND 10 AND (run_id IS NULL) = (lease_until IS NULL));
ALTER TABLE "app"."ops_runs"
    ADD CONSTRAINT "ops_runs_trigger_check" CHECK (trigger IN ('schedule', 'manual')),
    ADD CONSTRAINT "ops_runs_status_check" CHECK (status IN ('running', 'succeeded', 'failed', 'abandoned')),
    ADD CONSTRAINT "ops_runs_error_check" CHECK (COALESCE(error_code ~ '^[A-Za-z0-9_.:-]{1,60}$', true)),
    ADD CONSTRAINT "ops_runs_result_check" CHECK (jsonb_typeof(result) = 'object' AND octet_length(result::text) <= 8000);
ALTER TABLE "app"."ops_metrics" ADD CONSTRAINT "ops_metrics_name_check" CHECK (metric ~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+){1,3}$' AND char_length(metric) <= 60);
ALTER TABLE "app"."ops_alerts"
    ADD CONSTRAINT "ops_alerts_severity_check" CHECK (severity IN ('info', 'warning', 'critical')),
    ADD CONSTRAINT "ops_alerts_name_check" CHECK (kind ~ '^[a-z][a-z0-9_]{1,40}$' AND subject ~ '^[a-z0-9][a-z0-9_.:-]{0,60}$'),
    ADD CONSTRAINT "ops_alerts_details_check" CHECK (jsonb_typeof(details) = 'object' AND octet_length(details::text) <= 2000);
ALTER TABLE "app"."ops_settings"
    ADD CONSTRAINT "ops_settings_singleton_check" CHECK (singleton),
    ADD CONSTRAINT "ops_settings_amounts_check" CHECK (COALESCE(monthly_budget_usd > 0, true) AND COALESCE(billed_usd >= 0, true) AND (billed_usd IS NULL) = (billed_month IS NULL));
CREATE UNIQUE INDEX "ops_alerts_open_key" ON "app"."ops_alerts" ("kind", "subject") WHERE resolved_at IS NULL;
ALTER TABLE "app"."ops_metrics" SET (fillfactor = 70);

-- Nothing runs until the database owner sets `enabled`, and nothing of the snapshot history can be deleted until they set `snapshot_deletion`.
INSERT INTO "app"."ops_jobs" (job, every_seconds, timeout_seconds) VALUES
    ('monitor', 900, 60), ('expire', 900, 120), ('rollup', 3600, 240), ('retention', 86400, 240), ('storage_cleanup', 3600, 900), ('backup', 86400, 7200);
INSERT INTO "app"."ops_settings" (singleton) VALUES (true);

ALTER TABLE "app"."snapshot_rollups" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."ops_jobs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."ops_runs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."ops_metrics" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."ops_alerts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."ops_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."ops_operators" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "app"."snapshot_rollups", "app"."ops_jobs", "app"."ops_runs", "app"."ops_metrics", "app"."ops_alerts", "app"."ops_settings", "app"."ops_operators"
    FROM PUBLIC, tradeaxis_app;
GRANT SELECT ON "app"."snapshot_rollups" TO tradeaxis_app;
CREATE POLICY "workspace_select" ON "app"."snapshot_rollups" FOR SELECT TO tradeaxis_app
    USING (workspace_id = ANY (ARRAY(SELECT w.id FROM app.workspaces w WHERE w.owner_id = (SELECT app.current_user_id()))));
-- The ops_ tables have no policy and no grant: they are reached only through the functions below.

-- ---- Jobs. One row per job is the lock: whoever starts a run holds the job until it ends or its time is over, on any number of servers.

-- outcome: started (run is its id); busy (another run holds the job); disabled or waiting (a schedule that is off or not due); unknown.
CREATE FUNCTION "app"."ops_begin"(job_name text, started_by text, dry boolean, OUT outcome text, OUT run uuid, OUT seconds integer)
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    j app.ops_jobs;
    at timestamptz := clock_timestamp();
BEGIN
    IF started_by NOT IN ('schedule', 'manual') OR started_by IS NULL OR dry IS NULL THEN
        RAISE EXCEPTION 'invalid job request' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO j FROM app.ops_jobs x WHERE x.job = job_name FOR UPDATE;
    IF NOT FOUND THEN
        outcome := 'unknown';
    ELSIF j.lease_until > at THEN
        outcome := 'busy';
    ELSIF started_by = 'schedule' AND NOT j.enabled THEN
        outcome := 'disabled';
    ELSIF started_by = 'schedule' AND j.next_at > at THEN
        outcome := 'waiting';
    ELSE
        -- The run before never reported back: its server stopped. It counts as a failed attempt.
        IF j.run_id IS NOT NULL THEN
            UPDATE app.ops_runs r SET status = 'abandoned', finished_at = at, error_code = 'timeout' WHERE r.id = j.run_id AND r.status = 'running';
            j.attempts := least(j.attempts + 1, j.max_attempts);
        END IF;
        run := gen_random_uuid(); seconds := j.timeout_seconds; outcome := 'started';
        INSERT INTO app.ops_runs (id, job, trigger, dry_run, attempt, started_at) VALUES (run, j.job, started_by, dry, j.attempts + 1, at);
        UPDATE app.ops_jobs x SET run_id = run, lease_until = at + make_interval(secs => j.timeout_seconds), attempts = j.attempts WHERE x.job = j.job;
    END IF;
END $$;

-- Ends a run. False when it no longer holds the job (its time was over): the run stays recorded as abandoned. A failure is tried again after
-- 1, 2, 4 ... minutes, each up to half longer at random; after `max_attempts` the job waits for its next regular time and an alert opens.
CREATE FUNCTION "app"."ops_end"(run uuid, succeeded boolean, answer jsonb, error text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    j app.ops_jobs;
    dry boolean;
    at timestamptz := clock_timestamp();
    failures integer;
BEGIN
    SELECT * INTO j FROM app.ops_jobs x WHERE x.run_id = run FOR UPDATE;
    IF NOT FOUND THEN
        RETURN false;
    END IF;
    UPDATE app.ops_runs r SET status = CASE WHEN succeeded THEN 'succeeded' ELSE 'failed' END, finished_at = at, result = coalesce(answer, '{}'), error_code = CASE WHEN succeeded THEN NULL ELSE coalesce(error, 'unknown') END
        WHERE r.id = run RETURNING r.dry_run INTO dry;
    IF dry THEN
        UPDATE app.ops_jobs x SET run_id = NULL, lease_until = NULL WHERE x.job = j.job;
    ELSIF succeeded THEN
        UPDATE app.ops_jobs x SET run_id = NULL, lease_until = NULL, attempts = 0, last_success_at = at, next_at = at + make_interval(secs => j.every_seconds) WHERE x.job = j.job;
        PERFORM app.ops_resolve('job_failed', j.job);
    ELSE
        failures := j.attempts + 1;
        UPDATE app.ops_jobs x SET run_id = NULL, lease_until = NULL, attempts = CASE WHEN failures >= j.max_attempts THEN 0 ELSE failures END,
            next_at = at + CASE WHEN failures >= j.max_attempts THEN make_interval(secs => j.every_seconds)
                ELSE make_interval(secs => least(j.every_seconds, 60 * 2 ^ (failures - 1)) * (1 + random() / 2)) END WHERE x.job = j.job;
        IF failures >= j.max_attempts THEN
            PERFORM app.ops_alert('job_failed', j.job, 'critical', jsonb_build_object('attempts', failures, 'code', coalesce(error, 'unknown')));
        END IF;
    END IF;
    DELETE FROM app.ops_runs r WHERE r.id IN (SELECT o.id FROM app.ops_runs o WHERE o.started_at < at - interval '180 days' ORDER BY o.started_at LIMIT 200);
    RETURN true;
END $$;

-- ---- Alerts

-- True when the alert is new. An open one only counts on.
CREATE FUNCTION "app"."ops_alert"(what text, about text, level text, facts jsonb) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    times integer;
BEGIN
    INSERT INTO app.ops_alerts AS a (kind, subject, severity, details) VALUES (what, about, level, coalesce(facts, '{}'))
    ON CONFLICT (kind, subject) WHERE resolved_at IS NULL DO UPDATE SET seen = a.seen + 1, last_at = clock_timestamp(), severity = EXCLUDED.severity, details = EXCLUDED.details
    RETURNING a.seen INTO times;
    RETURN times = 1;
END $$;

CREATE FUNCTION "app"."ops_resolve"(what text, about text) RETURNS void
    LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$ UPDATE app.ops_alerts a SET resolved_at = clock_timestamp() WHERE a.kind = what AND a.subject = about AND a.resolved_at IS NULL $$;

-- What the monitor found, in one statement: [{"kind", "subject", "severity", "details"}], at most 200. Without a severity all is well and an open
-- alert closes. Returns the new alerts.
CREATE FUNCTION "app"."ops_check"(checks jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    c record;
    fresh jsonb := '[]';
BEGIN
    IF jsonb_typeof(checks) <> 'array' OR jsonb_array_length(checks) > 200 THEN
        RAISE EXCEPTION 'invalid checks' USING ERRCODE = '22023';
    END IF;
    FOR c IN SELECT * FROM jsonb_to_recordset(checks) x(kind text, subject text, severity text, details jsonb) LOOP
        IF c.severity IS NULL THEN
            PERFORM app.ops_resolve(c.kind, c.subject);
        ELSIF app.ops_alert(c.kind, c.subject, c.severity, c.details) THEN
            fresh := fresh || jsonb_build_object('kind', c.kind, 'subject', c.subject, 'severity', c.severity);
        END IF;
    END LOOP;
    RETURN fresh;
END $$;

-- ---- Measurements

-- Adds what a server process counted since its last report: [{"m": name, "n": times, "t": total, "p": highest}], at most 200 names.
CREATE FUNCTION "app"."ops_count"(counts jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF jsonb_typeof(counts) <> 'array' OR jsonb_array_length(counts) > 200 THEN
        RAISE EXCEPTION 'invalid counts' USING ERRCODE = '22023';
    END IF;
    INSERT INTO app.ops_metrics AS o (metric, hour, n, total, peak)
        SELECT c.m, date_trunc('hour', clock_timestamp(), 'UTC'), sum(c.n), sum(c.t), max(c.p) FROM jsonb_to_recordset(counts) c(m text, n bigint, t numeric, p numeric)
        WHERE c.n > 0 GROUP BY c.m ORDER BY c.m
    ON CONFLICT (metric, hour) DO UPDATE SET n = o.n + EXCLUDED.n, total = o.total + EXCLUDED.total, peak = greatest(o.peak, EXCLUDED.peak);
END $$;

-- Measures the installation, keeps the figures of this hour, and returns them with what was counted: {now, hour (this and the last), month,
-- jobs, settings}. Counts and sizes of everything together; no user, workspace, address or amount.
CREATE FUNCTION "app"."ops_sample"() RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    at timestamptz := clock_timestamp();
    this_hour timestamptz := date_trunc('hour', at, 'UTC');
    gauges jsonb;
BEGIN
    WITH d AS (SELECT count(*) FILTER (WHERE x.paused_at IS NULL AND x.last_seen_at > at - interval '3 minutes') AS connected,
            count(*) FILTER (WHERE x.paused_at IS NULL AND x.last_seen_at <= at - interval '3 minutes' AND x.last_seen_at > at - interval '1 hour') AS stale,
            count(*) FILTER (WHERE x.paused_at IS NULL AND coalesce(x.last_seen_at, '-infinity') <= at - interval '1 hour') AS offline,
            count(*) FILTER (WHERE x.paused_at IS NOT NULL) AS paused, count(*) FILTER (WHERE x.last_error IS NOT NULL) AS failing,
            count(DISTINCT x.account_id) AS accounts
        FROM app.connector_devices x WHERE x.status = 'active'),
    f AS (SELECT count(*) FILTER (WHERE x.status = 'ready') AS files, coalesce(sum(x.byte_size) FILTER (WHERE x.status IN ('ready', 'failed', 'deleting')), 0) AS bytes,
            count(*) FILTER (WHERE x.status IN ('rejected', 'failed', 'expired', 'deleting')) AS cleanup,
            count(*) FILTER (WHERE x.status IN ('rejected', 'failed', 'expired', 'deleting') AND x.updated_at < at - interval '1 day') AS cleanup_late
        FROM app.files x),
    s AS (SELECT * FROM pg_stat_database x WHERE x.datname = current_database()),
    full_ones AS (SELECT count(*) AS n FROM (SELECT x.workspace_id, sum(x.byte_size) AS used FROM app.files x WHERE x.status IN ('ready', 'failed', 'deleting') GROUP BY 1) u,
        LATERAL app.usage_limits_of(u.workspace_id) l WHERE u.used >= l.storage_bytes * 0.9)
    SELECT jsonb_build_object(
        'db.bytes', pg_database_size(current_database()), 'db.snapshot_bytes', pg_total_relation_size('app.account_snapshots'),
        'db.snapshots', (SELECT greatest(c.reltuples, 0)::bigint FROM pg_class c WHERE c.oid = 'app.account_snapshots'::regclass),
        'db.connections', s.numbackends, 'db.transactions', s.xact_commit + s.xact_rollback, 'db.rows_written', s.tup_inserted + s.tup_updated + s.tup_deleted,
        'db.deadlocks', s.deadlocks,
        'devices.connected', d.connected, 'devices.stale', d.stale, 'devices.offline', d.offline, 'devices.paused', d.paused, 'devices.failing', d.failing, 'accounts.connected', d.accounts,
        'storage.files', f.files, 'storage.bytes', f.bytes, 'storage.cleanup', f.cleanup, 'storage.cleanup_late', f.cleanup_late, 'storage.nearly_full', full_ones.n,
        'captures.waiting', (SELECT count(*) FROM app.trade_captures c WHERE c.status IN ('authorized', 'received', 'publishing')),
        'users.total', (SELECT count(*) FROM app.user_profiles),
        'users.active_day', (SELECT count(DISTINCT u.user_id) FROM app.user_sessions u WHERE u.last_seen_at > at - interval '1 day'),
        'users.active_month', (SELECT count(DISTINCT u.user_id) FROM app.user_sessions u WHERE u.last_seen_at > at - interval '30 days'))
    INTO gauges FROM d, f, s, full_ones;
    INSERT INTO app.ops_metrics AS o (metric, hour, n, total, peak) SELECT g.key, this_hour, 1, g.value::numeric, g.value::numeric FROM jsonb_each_text(gauges) g ORDER BY 1
        ON CONFLICT (metric, hour) DO UPDATE SET n = 1, total = EXCLUDED.total, peak = greatest(o.peak, EXCLUDED.peak);
    DELETE FROM app.ops_metrics o WHERE o.hour < at - interval '400 days';
    DELETE FROM app.ops_alerts a WHERE a.resolved_at < at - interval '180 days';
    RETURN jsonb_build_object('at', at, 'now', gauges,
        'hour', (SELECT coalesce(jsonb_object_agg(m.metric, jsonb_build_object('n', m.n, 't', m.t, 'p', m.p)), '{}') FROM (
            SELECT o.metric, sum(o.n) n, sum(o.total) t, max(o.peak) p FROM app.ops_metrics o WHERE o.hour >= this_hour - interval '1 hour' AND NOT gauges ? o.metric GROUP BY 1) m),
        'month', (SELECT coalesce(jsonb_object_agg(m.metric, jsonb_build_object('n', m.n, 't', m.t, 'p', m.p)), '{}') FROM (
            SELECT o.metric, sum(o.n) n, sum(o.total) t, max(o.peak) p FROM app.ops_metrics o WHERE o.hour >= date_trunc('month', at, 'UTC') AND NOT gauges ? o.metric GROUP BY 1) m),
        'jobs', (SELECT jsonb_agg(jsonb_build_object('job', j.job, 'enabled', j.enabled, 'every', j.every_seconds, 'attempts', j.attempts, 'lastSuccess', j.last_success_at,
            'overdue', j.enabled AND coalesce(j.last_success_at, '-infinity') < at - make_interval(secs => 2 * j.every_seconds) AND j.next_at < at,
            'stuck', j.lease_until IS NOT NULL AND j.lease_until < at) ORDER BY j.job) FROM app.ops_jobs j),
        'settings', (SELECT to_jsonb(x) - 'singleton' FROM app.ops_settings x));
END $$;

-- What an operator may read (the later Founder Dashboard): jobs, runs, alerts, figures by hour. Refused for everybody else, whatever the server asks.
CREATE FUNCTION "app"."ops_report"(hours integer) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM app.ops_operators o WHERE o.user_id = app.current_user_id()) THEN
        RAISE EXCEPTION 'not an operator' USING ERRCODE = '42501';
    END IF;
    IF hours NOT BETWEEN 1 AND 744 OR hours IS NULL THEN
        RAISE EXCEPTION 'invalid period' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object(
        'jobs', (SELECT jsonb_agg(to_jsonb(j) - 'run_id' ORDER BY j.job) FROM app.ops_jobs j),
        'runs', (SELECT coalesce(jsonb_agg(to_jsonb(r) - 'id' ORDER BY r.started_at DESC), '[]') FROM (SELECT * FROM app.ops_runs x ORDER BY x.started_at DESC LIMIT 100) r),
        'alerts', (SELECT coalesce(jsonb_agg(to_jsonb(a) - 'id' ORDER BY a.resolved_at NULLS FIRST, a.last_at DESC), '[]') FROM (
            SELECT * FROM app.ops_alerts x ORDER BY x.resolved_at NULLS FIRST, x.last_at DESC LIMIT 100) a),
        'metrics', (SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY m.hour, m.metric), '[]') FROM app.ops_metrics m WHERE m.hour > now() - make_interval(hours => hours)),
        'settings', (SELECT to_jsonb(x) - 'singleton' FROM app.ops_settings x));
END $$;

-- ---- Records whose time is over, in every workspace, a bounded number at a time. The same rules as the app's own expiry when a user returns:
-- a reservation nobody finished for 60 minutes, a validation past its deadline, a screenshot held too long, and passing technical rows.
-- Never a ready file. Objects are not touched here: only the Storage API removes them (scripts/ops/cleanup.mjs, or the user's next visit).
CREATE FUNCTION "app"."ops_expire"(batch integer, dry boolean) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    stale uuid[];
    captures uuid[];
    pairings uuid[];
    rates integer := 0;
    slots integer := 0;
    watchers integer := 0;
BEGIN
    IF batch NOT BETWEEN 1 AND 1000 OR batch IS NULL OR dry IS NULL THEN
        RAISE EXCEPTION 'invalid batch' USING ERRCODE = '22023';
    END IF;
    SELECT coalesce(array_agg(x.id), '{}') INTO stale FROM (SELECT f.id FROM app.files f
        WHERE (f.status = 'pending' AND f.created_at < now() - interval '60 minutes') OR (f.status = 'validating' AND f.upload_deadline < now())
        ORDER BY f.created_at LIMIT batch FOR UPDATE SKIP LOCKED) x;
    SELECT coalesce(array_agg(x.id), '{}') INTO captures FROM (SELECT c.id FROM app.trade_captures c
        WHERE c.status IN ('authorized', 'received') AND c.expires_at < now() ORDER BY c.expires_at LIMIT batch FOR UPDATE SKIP LOCKED) x;
    SELECT coalesce(array_agg(x.id), '{}') INTO pairings FROM (SELECT d.id FROM app.connector_devices d
        WHERE d.status = 'pairing' AND d.pairing_expires_at < now() ORDER BY d.pairing_expires_at LIMIT batch FOR UPDATE SKIP LOCKED) x;
    IF dry THEN
        SELECT count(*) INTO rates FROM (SELECT 1 FROM app.rate_limits r WHERE r.expires_at < now() LIMIT batch) x;
        SELECT count(*) INTO slots FROM (SELECT 1 FROM app.usage_slots u WHERE u.expires_at < now() LIMIT batch) x;
        SELECT count(*) INTO watchers FROM (SELECT 1 FROM app.live_watchers w WHERE w.expires_at < now() LIMIT batch) x;
    ELSE
        INSERT INTO app.audit_events (workspace_id, actor_type, action, entity_type, entity_id, changes)
            SELECT f.workspace_id, 'system', 'file.expired', 'file', f.id, jsonb_build_object('reason', CASE f.status WHEN 'pending' THEN 'abandoned' ELSE 'interrupted' END)
            FROM app.files f WHERE f.id = ANY (stale);
        UPDATE app.files f SET failure_reason = CASE f.status WHEN 'pending' THEN 'abandoned' ELSE 'interrupted' END, status = 'expired',
            write_token_sha256 = NULL, client_key = NULL, updated_at = now() WHERE f.id = ANY (stale) AND f.status IN ('pending', 'validating');
        DELETE FROM app.journal_images i WHERE i.file_id = ANY (stale);
        DELETE FROM app.strategy_images i WHERE i.file_id = ANY (stale);
        DELETE FROM app.certificates c WHERE c.file_id = ANY (stale);
        UPDATE app.trade_captures c SET status = 'expired', failure_reason = 'expired', upload_token_sha256 = NULL, content = NULL, updated_at = now() WHERE c.id = ANY (captures);
        DELETE FROM app.connector_devices d WHERE d.id = ANY (pairings);
        DELETE FROM app.rate_limits d WHERE d.key IN (SELECT r.key FROM app.rate_limits r WHERE r.expires_at < now() LIMIT batch FOR UPDATE SKIP LOCKED);
        GET DIAGNOSTICS rates = ROW_COUNT;
        DELETE FROM app.usage_slots d WHERE (d.key, d.slot) IN (SELECT u.key, u.slot FROM app.usage_slots u WHERE u.expires_at < now() LIMIT batch FOR UPDATE SKIP LOCKED);
        GET DIAGNOSTICS slots = ROW_COUNT;
        DELETE FROM app.live_watchers d WHERE (d.workspace_id, d.instance) IN (SELECT w.workspace_id, w.instance FROM app.live_watchers w WHERE w.expires_at < now() LIMIT batch FOR UPDATE SKIP LOCKED);
        GET DIAGNOSTICS watchers = ROW_COUNT;
    END IF;
    RETURN jsonb_build_object('files', cardinality(stale), 'captures', cardinality(captures), 'pairings', cardinality(pairings), 'rates', rates, 'slots', slots, 'watchers', watchers,
        'more', greatest(cardinality(stale), cardinality(captures), cardinality(pairings), rates, slots, watchers) >= batch);
END $$;

-- ---- Snapshot summaries

-- Makes or completes the summaries of one account between two moments, which must be limits of the period. A summary is replaced only by one
-- made from more snapshots, so running it again changes nothing and a period whose details are gone keeps its summary.
CREATE FUNCTION "app"."ops_rollup_account"(ws uuid, acc uuid, period text, tz text, since timestamptz, until timestamptz) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    made integer;
BEGIN
    INSERT INTO app.snapshot_rollups AS r (workspace_id, account_id, grain, zone, starts_at, ends_at, snapshots, first_at, last_at, balance_first, balance_last, balance_min, balance_max,
        equity_snapshots, equity_first, equity_last, equity_min, equity_min_at, equity_max, equity_max_at, fall_from, fall_to, drop_from, drop_to,
        floating_min, floating_max, margin_max, margin_level_min, credit_last)
    SELECT ws, acc, period, tz, h.b, CASE period WHEN 'hour' THEN h.b + interval '1 hour' ELSE ((h.b AT TIME ZONE tz) + interval '1 day') AT TIME ZONE tz END,
        count(*), min(h.observed_at), max(h.observed_at),
        (array_agg(h.balance ORDER BY h.observed_at))[1], (array_agg(h.balance ORDER BY h.observed_at DESC))[1], min(h.balance), max(h.balance), count(h.equity),
        (array_agg(h.equity ORDER BY h.observed_at) FILTER (WHERE h.equity IS NOT NULL))[1], (array_agg(h.equity ORDER BY h.observed_at DESC) FILTER (WHERE h.equity IS NOT NULL))[1],
        min(h.equity), (array_agg(h.observed_at ORDER BY h.equity, h.observed_at) FILTER (WHERE h.equity IS NOT NULL))[1],
        max(h.equity), (array_agg(h.observed_at ORDER BY h.equity DESC, h.observed_at) FILTER (WHERE h.equity IS NOT NULL))[1],
        (array_agg(h.high ORDER BY h.high - h.equity DESC, h.observed_at) FILTER (WHERE h.equity IS NOT NULL))[1],
        (array_agg(h.equity ORDER BY h.high - h.equity DESC, h.observed_at) FILTER (WHERE h.equity IS NOT NULL))[1],
        (array_agg(h.high ORDER BY (h.high - h.equity) / h.high DESC, h.observed_at) FILTER (WHERE h.equity IS NOT NULL AND h.high > 0))[1],
        (array_agg(h.equity ORDER BY (h.high - h.equity) / h.high DESC, h.observed_at) FILTER (WHERE h.equity IS NOT NULL AND h.high > 0))[1],
        min(h.floating_pl), max(h.floating_pl), max(h.margin), min(h.margin_level), (array_agg(h.credit ORDER BY h.observed_at DESC))[1]
    FROM (SELECT s.*, x.b, max(s.equity) OVER (PARTITION BY x.b ORDER BY s.observed_at) AS high
        FROM app.account_snapshots s, LATERAL (SELECT date_trunc(period, s.observed_at, tz) AS b) x
        WHERE s.account_id = acc AND s.workspace_id = ws AND s.source = 'sync' AND s.observed_at >= since AND s.observed_at < until) h
    GROUP BY h.b
    ON CONFLICT (account_id, grain, starts_at) DO UPDATE SET zone = EXCLUDED.zone, ends_at = EXCLUDED.ends_at, snapshots = EXCLUDED.snapshots, first_at = EXCLUDED.first_at, last_at = EXCLUDED.last_at,
        balance_first = EXCLUDED.balance_first, balance_last = EXCLUDED.balance_last, balance_min = EXCLUDED.balance_min, balance_max = EXCLUDED.balance_max,
        equity_snapshots = EXCLUDED.equity_snapshots, equity_first = EXCLUDED.equity_first, equity_last = EXCLUDED.equity_last, equity_min = EXCLUDED.equity_min,
        equity_min_at = EXCLUDED.equity_min_at, equity_max = EXCLUDED.equity_max, equity_max_at = EXCLUDED.equity_max_at, fall_from = EXCLUDED.fall_from, fall_to = EXCLUDED.fall_to,
        drop_from = EXCLUDED.drop_from, drop_to = EXCLUDED.drop_to, floating_min = EXCLUDED.floating_min, floating_max = EXCLUDED.floating_max, margin_max = EXCLUDED.margin_max,
        margin_level_min = EXCLUDED.margin_level_min, credit_last = EXCLUDED.credit_last, updated_at = now()
        WHERE EXCLUDED.snapshots > r.snapshots;
    GET DIAGNOSTICS made = ROW_COUNT;
    RETURN made;
END $$;

-- Summaries of finished hours (UTC) and days (reporting time zone) for up to `batch` accounts, the longest waiting first. Deletes nothing.
CREATE FUNCTION "app"."ops_rollup_snapshots"(batch integer) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    a record;
    at timestamptz := now() - interval '5 minutes';
    hours_end timestamptz := date_trunc('hour', at, 'UTC');
    n integer := 0;
    hours integer := 0;
    days integer := 0;
BEGIN
    IF batch NOT BETWEEN 1 AND 1000 OR batch IS NULL THEN
        RAISE EXCEPTION 'invalid batch' USING ERRCODE = '22023';
    END IF;
    FOR a IN SELECT x.id, x.workspace_id, w.reporting_timezone AS tz, h.starts_at AS hour_from, d.starts_at AS day_from, d.ends_at AS day_to
        FROM app.accounts x JOIN app.workspaces w ON w.id = x.workspace_id
        LEFT JOIN LATERAL (SELECT r.starts_at, r.ends_at FROM app.snapshot_rollups r WHERE r.account_id = x.id AND r.grain = 'hour' ORDER BY r.starts_at DESC LIMIT 1) h ON true
        LEFT JOIN LATERAL (SELECT r.starts_at, r.ends_at FROM app.snapshot_rollups r WHERE r.account_id = x.id AND r.grain = 'day' ORDER BY r.starts_at DESC LIMIT 1) d ON true
        WHERE EXISTS (SELECT 1 FROM app.account_snapshots s WHERE s.account_id = x.id AND s.source = 'sync'
            AND ((s.observed_at >= coalesce(h.ends_at, '-infinity') AND s.observed_at < hours_end)
                OR (s.observed_at >= coalesce(d.ends_at, '-infinity') AND s.observed_at < date_trunc('day', at, w.reporting_timezone))))
        ORDER BY h.ends_at NULLS FIRST, x.id LIMIT batch
    LOOP
        n := n + 1;
        hours := hours + app.ops_rollup_account(a.workspace_id, a.id, 'hour', 'UTC', coalesce(a.hour_from, '-infinity'), hours_end);
        -- Only when another day has ended. One day earlier: after a change of the time zone the first new day is made from all its snapshots.
        CONTINUE WHEN a.day_to >= date_trunc('day', at, a.tz);
        days := days + app.ops_rollup_account(a.workspace_id, a.id, 'day', a.tz, coalesce(date_trunc('day', a.day_from - interval '1 day', a.tz), '-infinity'), date_trunc('day', at, a.tz));
    END LOOP;
    RETURN jsonb_build_object('accounts', n, 'hours', hours, 'days', days, 'more', n >= batch);
END $$;

-- The retention rules: details older than 7 days go, whole days at a time, and only when both summaries hold every one of them; hourly summaries
-- older than 90 days go when the days that cover them exist. Kept: the day of an account's newest snapshot, every `manual` and `import` snapshot, and
-- daily summaries. A dry run only counts. A real one is refused (TX010) until the database owner has set ops_settings.snapshot_deletion.
CREATE FUNCTION "app"."ops_prune_snapshots"(batch integer, dry boolean) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    d record;
    cutoff timestamptz := now() - interval '7 days';
    n integer := 0;
    rows bigint := 0;
    blocked integer := 0;
    hourly integer := 0;
    gone integer;
BEGIN
    IF batch NOT BETWEEN 1 AND 5000 OR batch IS NULL OR dry IS NULL THEN
        RAISE EXCEPTION 'invalid batch' USING ERRCODE = '22023';
    END IF;
    IF NOT dry AND NOT EXISTS (SELECT 1 FROM app.ops_settings s WHERE s.snapshot_deletion) THEN
        RAISE EXCEPTION 'deleting snapshots is not approved' USING ERRCODE = 'TX010';
    END IF;
    FOR d IN SELECT g.*, (((g.b AT TIME ZONE g.tz) + interval '1 day') AT TIME ZONE g.tz) AS e FROM (
            SELECT s.account_id, s.workspace_id, w.reporting_timezone AS tz, date_trunc('day', s.observed_at, w.reporting_timezone) AS b, count(*) AS n
            FROM app.account_snapshots s JOIN app.workspaces w ON w.id = s.workspace_id WHERE s.source = 'sync' AND s.observed_at < cutoff GROUP BY 1, 2, 3, 4) g
        WHERE (((g.b AT TIME ZONE g.tz) + interval '1 day') AT TIME ZONE g.tz) <= cutoff
            AND EXISTS (SELECT 1 FROM app.account_snapshots l WHERE l.account_id = g.account_id AND l.source = 'sync' AND l.observed_at >= (((g.b AT TIME ZONE g.tz) + interval '1 day') AT TIME ZONE g.tz))
        ORDER BY g.b, g.account_id LIMIT batch
    LOOP
        IF NOT dry THEN
            PERFORM app.ops_rollup_account(d.workspace_id, d.account_id, 'hour', 'UTC', date_trunc('hour', d.b, 'UTC'), date_trunc('hour', d.e + interval '59 minutes', 'UTC'));
            PERFORM app.ops_rollup_account(d.workspace_id, d.account_id, 'day', d.tz, d.b, d.e);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM app.snapshot_rollups r WHERE r.account_id = d.account_id AND r.grain = 'day' AND r.starts_at = d.b AND r.ends_at = d.e AND r.snapshots >= d.n)
            OR EXISTS (SELECT 1 FROM (SELECT date_trunc('hour', s.observed_at, 'UTC') AS b, count(*) AS n FROM app.account_snapshots s
                    WHERE s.account_id = d.account_id AND s.source = 'sync' AND s.observed_at >= d.b AND s.observed_at < d.e GROUP BY 1) h
                WHERE NOT EXISTS (SELECT 1 FROM app.snapshot_rollups r WHERE r.account_id = d.account_id AND r.grain = 'hour' AND r.starts_at = h.b AND r.snapshots >= h.n)) THEN
            blocked := blocked + 1;
            CONTINUE;
        END IF;
        n := n + 1;
        rows := rows + d.n;
        IF NOT dry THEN
            DELETE FROM app.account_snapshots s WHERE s.account_id = d.account_id AND s.source = 'sync' AND s.observed_at >= d.b AND s.observed_at < d.e;
        END IF;
    END LOOP;
    IF dry THEN
        SELECT count(*) INTO hourly FROM app.snapshot_rollups h WHERE h.grain = 'hour' AND h.ends_at < now() - interval '90 days';
    ELSE
        DELETE FROM app.snapshot_rollups h WHERE h.id IN (SELECT x.id FROM app.snapshot_rollups x WHERE x.grain = 'hour' AND x.ends_at < now() - interval '90 days'
            AND EXISTS (SELECT 1 FROM app.snapshot_rollups r WHERE r.account_id = x.account_id AND r.grain = 'day' AND r.starts_at <= x.first_at AND r.ends_at > x.first_at)
            AND EXISTS (SELECT 1 FROM app.snapshot_rollups r WHERE r.account_id = x.account_id AND r.grain = 'day' AND r.starts_at <= x.last_at AND r.ends_at > x.last_at)
            AND NOT EXISTS (SELECT 1 FROM app.account_snapshots s WHERE s.account_id = x.account_id AND s.source = 'sync' AND s.observed_at >= x.starts_at AND s.observed_at < x.ends_at)
            ORDER BY x.starts_at LIMIT batch);
        GET DIAGNOSTICS hourly = ROW_COUNT;
    END IF;
    RETURN jsonb_build_object('days', n, 'snapshots', rows, 'blocked', blocked, 'hourly', hourly, 'dry', dry,
        -- Days that stay blocked must not keep the job busy.
        'more', CASE WHEN dry THEN n + blocked >= batch ELSE (n > 0 AND n + blocked >= batch) OR hourly >= batch END);
END $$;

REVOKE ALL ON FUNCTION "app"."ops_begin"(text, text, boolean), "app"."ops_end"(uuid, boolean, jsonb, text), "app"."ops_alert"(text, text, text, jsonb), "app"."ops_resolve"(text, text),
    "app"."ops_check"(jsonb), "app"."ops_count"(jsonb), "app"."ops_sample"(), "app"."ops_report"(integer), "app"."ops_expire"(integer, boolean),
    "app"."ops_rollup_account"(uuid, uuid, text, text, timestamptz, timestamptz), "app"."ops_rollup_snapshots"(integer), "app"."ops_prune_snapshots"(integer, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION "app"."ops_begin"(text, text, boolean), "app"."ops_end"(uuid, boolean, jsonb, text), "app"."ops_check"(jsonb),
    "app"."ops_count"(jsonb), "app"."ops_sample"(), "app"."ops_report"(integer), "app"."ops_expire"(integer, boolean),
    "app"."ops_rollup_snapshots"(integer), "app"."ops_prune_snapshots"(integer, boolean) TO tradeaxis_app;
