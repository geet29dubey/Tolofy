-- Notifications: events enqueue once, only for the right people; inboxes are private.
\set ON_ERROR_STOP on

insert into auth.users (id, phone) values
  ('e9000000-0000-0000-0000-000000000001', '+919870000001'),  -- organiser (aggregator)
  ('e9000000-0000-0000-0000-000000000002', '+919870000002'),  -- collector who listed stock
  ('e9000000-0000-0000-0000-000000000003', '+919870000003');  -- unrelated

set role authenticated;
select tests.as_user('e9000000-0000-0000-0000-000000000001');
select public.complete_onboarding(gen_random_uuid(), 'N Agg (sample)', '700001', 'Kolkata', array['aggregator']::public.business_role[], array['gatta']);
select tests.as_user('e9000000-0000-0000-0000-000000000002');
select public.complete_onboarding(gen_random_uuid(), 'N Kabadi (sample)', '700002', 'Kolkata', array['collector']::public.business_role[], array['gatta']);
select public.make_offer(gen_random_uuid(), '{"grade_code":"gatta","qty_kg":500,"collection_date":"2030-01-01"}');
select tests.as_user('e9000000-0000-0000-0000-000000000003');
select public.complete_onboarding(gen_random_uuid(), 'N Other (sample)', '700003', 'Kolkata', array['collector']::public.business_role[], array['gatta']);
reset role;
select org_id as n_org from public.memberships where user_id = 'e9000000-0000-0000-0000-000000000001' \gset
select org_id as c_org from public.memberships where user_id = 'e9000000-0000-0000-0000-000000000002' \gset
select private.activate_plan(:'n_org', 'trader', 'sub_n', 'pay_n', 149900, now());

set role authenticated;
select tests.as_user('e9000000-0000-0000-0000-000000000001');
select public.create_pool(gen_random_uuid(), '{"grade_code":"gatta","target_kg":1000,"consolidation_date":"2030-01-05"}');
select public.invite_to_pool(gen_random_uuid(), jsonb_build_object('pool_id', (select id from public.pools), 'org_id', :'c_org', 'invited_kg', 500, 'offered_rate_paise', 1000));
select tests.as_user('e9000000-0000-0000-0000-000000000002');
select tests.eq(jsonb_array_length(public.my_notifications()), 1, 'invited collector gets a pool invitation notification');
select tests.eq(((public.my_notifications() -> 0 ->> 'kind') = 'pool_invitation')::int, 1, 'of the right kind');
select public.mark_notifications_read();
select tests.eq(((public.my_notifications() -> 0 ->> 'read')::boolean)::int, 1, 'and can mark it read');
select tests.as_user('e9000000-0000-0000-0000-000000000003');
select tests.eq(jsonb_array_length(public.my_notifications()), 0, 'others get nothing');
select tests.eq((select count(*) from public.notifications), 0, 'and cannot read anyone else''s notifications');
select public.set_notification_prefs('{"push_enabled":true,"quiet_enabled":true,"quiet_start":22,"quiet_end":7}');
select tests.eq((select quiet_start from public.notification_prefs)::int, 22, 'quiet hours saved for the user');
do $$ begin
  perform public.register_push_token('not a token; drop table x', 'android');
  raise exception 'FAIL: bad token accepted';
exception when sqlstate '22023' then raise notice 'ok - malformed push tokens are refused';
end $$;
select public.register_push_token('ExponentPushToken[abcDEF123_-xyz]', 'android');
do $$ begin
  perform private.enqueue_scheduled_notifications();
  raise exception 'FAIL: app role ran the dispatcher';
exception when insufficient_privilege then raise notice 'ok - only the service runs the scheduler';
end $$;
reset role;

-- Scheduler: runs repeatedly without duplicates.
update public.subscriptions set current_period_end = now() + interval '2 days' where org_id = :'n_org';
select private.enqueue_scheduled_notifications();
select tests.eq((select count(*) from public.notifications where kind = 'subscription_renewal'), 1, 'renewal reminder enqueued for the owner');
select tests.eq((select count(*) from public.notifications where kind = 'dues_reminder'), 1, 'weekly overdue-dues summary enqueued (from the trust tests'' overdue load)');
select tests.eq(private.enqueue_scheduled_notifications(), 0, 'running again adds nothing');

\echo 'ALL NOTIFICATION TESTS PASSED'
