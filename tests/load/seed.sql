-- P2K.10 load test, synthetic, disposable local stack only. psql variables: users, trades (per account), big (1: the four large workspaces instead)
\set ON_ERROR_STOP on
SET timezone = 'UTC';
CREATE TEMP TABLE w AS SELECT n, md5('u'||n)::uuid u, md5('w'||n)::uuid ws,
  CASE WHEN :big = 1 THEN 5 ELSE (ARRAY[1,1,1,1,1,1,1,3,3,8])[1+(n-1)%10] END k,
  CASE WHEN :big = 1 THEN (ARRAY[1000,10000,50000,100000])[n] / 5 ELSE :trades END t
FROM generate_series(1, CASE WHEN :big = 1 THEN 4 ELSE :users END) n;
INSERT INTO auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
 SELECT '00000000-0000-0000-0000-000000000000',u,'authenticated','authenticated','load'||n||'@example.com',h,now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','',''
 FROM w, (SELECT extensions.crypt('violet harbor 12 lamp', extensions.gen_salt('bf',10)) h) x;
INSERT INTO auth.identities(id,provider_id,user_id,identity_data,provider,created_at,updated_at,last_sign_in_at)
 SELECT gen_random_uuid(),u::text,u,jsonb_build_object('sub',u::text,'email','load'||n||'@example.com','email_verified',true),'email',now(),now(),now() FROM w;
INSERT INTO app.user_profiles(id,onboarding) SELECT u,'done' FROM w;
INSERT INTO app.workspaces(id,owner_id,name) SELECT ws,u,'Synthetic' FROM w;
INSERT INTO app.user_consents(user_id,document,version,granted) SELECT u,d,:'version',true FROM w, unnest(ARRAY['terms','privacy','processing','mt5_sync']) d;
CREATE TEMP TABLE a AS SELECT row_number() OVER (ORDER BY n,g)::int i, n, ws, t, g FROM w, generate_series(1,k) g;
INSERT INTO app.accounts(id,workspace_id,provider_name,label,type,status,login,server,server_key,environment)
 SELECT md5('acc'||i)::uuid,ws,'Synthetic','A'||g,'Personal Live','Active',(100000+i)::text,'Syn-Demo','syn-demo','real' FROM a;
-- one account per user for report imports, without a connector
INSERT INTO app.accounts(id,workspace_id,provider_name,label,type,status,login,server,server_key,environment)
 SELECT md5('imp'||n)::uuid,ws,'Synthetic','Import','Personal Live','Active',(9000000+n)::text,'Syn-Demo','syn-demo','real' FROM w;
INSERT INTO app.account_connections(workspace_id,account_id,method,status,broker_timezone) SELECT ws,md5('acc'||i)::uuid,'agent','current','UTC' FROM a;
INSERT INTO app.connector_devices(workspace_id,account_id,status,token_hash,mt5_login,mt5_server,mt5_server_key,mt5_currency,mt5_trade_mode,mt5_margin_mode,paired_at,approved_at,last_seen_at,backfill_done)
 SELECT ws,md5('acc'||i)::uuid,'active',encode(sha256(convert_to('tax1_'||rpad(md5('t'||i),43,'x'),'UTF8')),'hex'),(100000+i)::text,'Syn-Demo','syndemo','USD','real','hedging',now(),now(),now(),true FROM a;
INSERT INTO app.trades(id,workspace_id,account_id,external_key,ticket,trading_day,opened_at,closed_at,source_timezone,symbol,direction,entry_price,exit_price,lots,commission,swap,fees,recorded_net,stop_loss,original_risk)
 SELECT md5('t'||i||'-'||g)::uuid,ws,md5('acc'||i)::uuid,'POSITION:'||(i::bigint*1000000+g),(i::bigint*1000000+g)::text,d::date,d+interval '1 hour',d+interval '2 hours','UTC',
  (ARRAY['XAUUSD','EURUSD','GBPUSD','USDJPY'])[1+g%4],CASE WHEN g%2=0 THEN 'Buy' ELSE 'Sell' END,1900+g%50,1901+g%50,0.10,-0.70,0,0,((g*37+i)%20001-9000)/100.0,1890,50.00
 FROM (SELECT a.i,a.ws,s.g,timestamptz '2026-12-20Z'-(s.g%LEAST(1000,GREATEST(t/2,20)))*interval '1 day' d FROM a, LATERAL generate_series(1,a.t) s(g)) x;
-- a recorded balance (50,000 before the first trade): without one the balance and return calculations have nothing to do
INSERT INTO app.account_snapshots(workspace_id,account_id,observed_at,balance,equity,source)
 SELECT workspace_id,account_id,now(),50000+sum(recorded_net),50000+sum(recorded_net),'sync' FROM app.trades GROUP BY 1,2;
ANALYZE;
