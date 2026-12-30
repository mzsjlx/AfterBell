-- Bootstrap runs once per new cluster. Application tables belong to Prisma migrations.
BEGIN;
DO $bootstrap$
DECLARE
    credentials jsonb := pg_read_file('/run/secrets/roles')::jsonb;
    role_name text;
BEGIN
    FOREACH role_name IN ARRAY ARRAY['afterbell_migrator', 'afterbell_app', 'afterbell_auditor']
    LOOP
        IF length(coalesce(credentials ->> role_name, '')) < 32 THEN
            RAISE EXCEPTION 'Missing local role secret for %', role_name;
        END IF;
        EXECUTE format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD %L',
                       role_name, credentials ->> role_name);
    END LOOP;
    EXECUTE format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database());
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO afterbell_migrator, afterbell_app, afterbell_auditor', current_database());
END
$bootstrap$;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO afterbell_migrator;
GRANT USAGE ON SCHEMA public TO afterbell_app, afterbell_auditor;
COMMIT;
