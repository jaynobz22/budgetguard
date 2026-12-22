"""Optional real PostgreSQL regression check. LOCAL disposable database only.
Run: python3 tests/payout-concurrency.py (local PostgreSQL, port 5544, user nobody).
Creates and removes only the bg_payout_race_test schema; never use a production DB.
"""
import os,subprocess,time
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
BASE=['psql','-X','-qAt','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p','5544','-U','nobody','postgres']
ENV={**os.environ,'PGOPTIONS':'-c search_path=bg_payout_race_test,public'}
def run(sql,env=ENV):
 p=subprocess.run(BASE,input=sql,text=True,capture_output=True,env=env)
 if p.returncode: raise RuntimeError(p.stderr)
 return p.stdout.strip()
def session(name):
 return subprocess.Popen(BASE,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,env={**ENV,'PGAPPNAME':name},bufsize=1)
run('DROP SCHEMA IF EXISTS bg_payout_race_test CASCADE; CREATE SCHEMA bg_payout_race_test;')
try:
 run('CREATE TABLE bg_users(id SERIAL PRIMARY KEY,full_name TEXT,email TEXT,plan TEXT);')
 run((ROOT/'payments/setup.sql').read_text())
 run((ROOT/'affiliates/setup.sql').read_text())
 run("INSERT INTO bg_users(full_name,plan,pro_until) VALUES ('Sponsor','paid',NOW()+INTERVAL '1 year'),('Buyer','free',NULL); UPDATE bg_users SET sponsor_id=1 WHERE id=2; INSERT INTO bg_payments(id,user_id,reference,paid_on,amount,plan) VALUES ('p1',2,'RACE-ONE',CURRENT_DATE,1500,'premium'); UPDATE bg_payments SET status='approved'; INSERT INTO bg_payments(id,user_id,reference,paid_on,amount,plan) VALUES ('p2',2,'RACE-TWO',CURRENT_DATE,1500,'premium'); UPDATE bg_payments SET status='approved'; INSERT INTO bg_payments(id,user_id,reference,paid_on,amount,plan) VALUES ('p3',2,'RACE-THREE',CURRENT_DATE,150,'pro'); UPDATE bg_payments SET status='approved';")
 assert run('SELECT SUM(amount) FROM bg_affiliate_commissions WHERE beneficiary_id=1')=='510.00'
 locker=session('payout-locker');locker.stdin.write("BEGIN; SELECT id FROM bg_users WHERE id=1 FOR UPDATE; SELECT 'LOCKED';\n");locker.stdin.flush()
 while True:
  line=locker.stdout.readline().strip()
  if line=='LOCKED':break
  if not line and locker.poll() is not None:raise RuntimeError(locker.stderr.read())
 stale=session('payout-stale')
 stale.stdin.write("WITH locked AS MATERIALIZED (SELECT id FROM bg_users WHERE id=1 FOR UPDATE), balance AS (SELECT l.id,COALESCE((SELECT SUM(amount) FROM bg_affiliate_commissions WHERE beneficiary_id=l.id),0)-COALESCE((SELECT SUM(amount) FROM bg_affiliate_payouts WHERE user_id=l.id AND status IN ('pending','paid')),0) AS available FROM locked l) INSERT INTO bg_affiliate_payouts(id,user_id,amount,recipient_name,qr) SELECT 'stale',id,500,'Test','test-only-QR' FROM balance WHERE available>=500 AND NOT EXISTS(SELECT 1 FROM bg_affiliate_payouts WHERE user_id=1 AND status='pending') ON CONFLICT DO NOTHING;\n");stale.stdin.flush()
 deadline=time.monotonic()+10
 while True:
  blocked=run("SELECT COUNT(*) FROM pg_stat_activity WHERE application_name='payout-stale' AND wait_event_type='Lock';")
  if blocked=='1':break
  if time.monotonic()>deadline:raise RuntimeError('Stale request did not reach the account lock')
 locker.stdin.write("INSERT INTO bg_affiliate_payouts(id,user_id,amount,recipient_name,qr) VALUES ('already-paid',1,500,'Test','test-only-QR'); UPDATE bg_affiliate_payouts SET status='paid' WHERE id='already-paid'; COMMIT;\n");locker.stdin.flush();locker.stdin.close();locker.wait(timeout=10)
 stale.wait(timeout=10);err=stale.stderr.read()
 assert stale.returncode!=0 and 'Insufficient available affiliate earnings' in err,err
 assert run("SELECT COUNT(*) FROM bg_affiliate_payouts WHERE id='stale'")=='0'
 assert run("SELECT (SELECT SUM(amount) FROM bg_affiliate_commissions WHERE beneficiary_id=1)-(SELECT SUM(amount) FROM bg_affiliate_payouts WHERE user_id=1 AND status IN ('pending','paid'))")=='10.00'
 print('PASS: real PostgreSQL stale request blocked until after a PHP500 payment; fresh trigger refused the second payout, leaving PHP10.')
finally:
 run('DROP SCHEMA bg_payout_race_test CASCADE;')
