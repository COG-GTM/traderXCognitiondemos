#!/bin/bash
# Regression tests for the H2 database exposure (sfind-a41eeb36a42e44e1974913ebca197fc7):
# run.sh must refuse default/missing credentials, listen on loopback by default, never start the PG
# listener or allow remote web console clients, and docker-compose must not publish the database ports.
# If DATABASE_H2JAR points to a built jar (or database/build/libs/database.jar exists), it also starts the
# real server and checks that non-loopback and sa/sa connections are refused.
set -u
REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DB_DIR="$REPO_ROOT/database"
STRONG_PASS="Test-$(date +%s%N)-pw"
FAILURES=0
pass() { echo "PASS: $1"; }
fail() { echo "FAIL: $1"; FAILURES=$((FAILURES + 1)); }

WORK="$(mktemp -d)"
trap '[ -n "${SERVER_PID:-}" ] && kill -- -"$SERVER_PID" 2>/dev/null; rm -rf "$WORK"' EXIT
mkdir -p "$WORK/bin"
cat > "$WORK/bin/java" <<'STUB'
#!/bin/bash
echo "$*" >> "$JAVA_ARGS_LOG"
STUB
chmod +x "$WORK/bin/java"

# run_stubbed <log> [VAR=value ...]: runs run.sh with a fake java that records its arguments
run_stubbed() {
  local log="$1"; shift
  : > "$log"
  (cd "$DB_DIR" && env -u DATABASE_DBPASS -u DATABASE_BIND_ADDRESS PATH="$WORK/bin:$PATH" JAVA_ARGS_LOG="$log" \
    DATABASE_DATA_DIR="$WORK/data" "$@" bash ./run.sh >/dev/null 2>&1)
}

### run.sh credential checks
for case in "unset:" "sa:DATABASE_DBPASS=sa" "SA:DATABASE_DBPASS=SA" "short:DATABASE_DBPASS=short" "equals-user:DATABASE_DBUSER=traderxadmin12 DATABASE_DBPASS=traderxadmin12"; do
  name="${case%%:*}"; assignment="${case#*:}"
  if [ -n "$assignment" ]; then run_stubbed "$WORK/args" $assignment; else run_stubbed "$WORK/args"; fi
  status=$?
  if [ $status -ne 0 ] && [ ! -s "$WORK/args" ]; then pass "run.sh refuses to start with password '$name'"; else fail "run.sh started with password '$name'"; fi
done

### run.sh listener flags (default: loopback only)
run_stubbed "$WORK/args" DATABASE_DBPASS="$STRONG_PASS"
server_args="$(grep -- '-tcp' "$WORK/args")"
[ -n "$server_args" ] && pass "run.sh starts the server with a strong password" || fail "run.sh did not start the server with a strong password"
echo "$server_args" | grep -q -- '-Dh2.bindAddress=127.0.0.1' && pass "listeners bind to 127.0.0.1 by default" || fail "listeners do not bind to 127.0.0.1 by default: $server_args"
echo "$server_args" | grep -q -- 'AllowOthers' && fail "AllowOthers flag present by default: $server_args" || pass "no AllowOthers flags by default"
echo "$server_args" | grep -qE -- '(^| )-pg( |$)' && fail "PG listener started" || pass "PG listener not started"
echo "$server_args" | grep -q -- '-properties null' && pass "saved H2 console settings are ignored" || fail "saved H2 console settings (e.g. webAllowOthers=true) are loaded: $server_args"
grep -q -- "-password sa\b" "$WORK/args" && fail "schema script run with sa password" || pass "schema script uses DATABASE_DBPASS"

### run.sh listener flags (internal container network)
run_stubbed "$WORK/args" DATABASE_DBPASS="$STRONG_PASS" DATABASE_BIND_ADDRESS=0.0.0.0
server_args="$(grep -- '-tcp' "$WORK/args")"
echo "$server_args" | grep -q -- '-tcpAllowOthers' && pass "TCP accepts container-network clients when DATABASE_BIND_ADDRESS=0.0.0.0" || fail "TCP not reachable with DATABASE_BIND_ADDRESS=0.0.0.0: $server_args"
echo "$server_args" | grep -qE -- '-(pg|web)AllowOthers' && fail "PG/web AllowOthers present: $server_args" || pass "web console stays local-only, no PG listener"

### docker-compose.yml: database must not publish host ports and must require a password
db_block="$(awk '/^  database:/{f=1; next} /^  [a-zA-Z]/{f=0} f' "$REPO_ROOT/docker-compose.yml")"
echo "$db_block" | grep -qE '^    ports:' && fail "docker-compose publishes database ports on the host" || pass "docker-compose does not publish database ports"
echo "$db_block" | grep -qE 'DATABASE_DBPASS=\$\{DATABASE_DBPASS:\?' && pass "docker-compose requires DATABASE_DBPASS" || fail "docker-compose does not require DATABASE_DBPASS"

### Services must not fall back to the sa password
for svc in account-service position-service trade-processor; do
  grep -q 'DATABASE_DBPASS:sa' "$REPO_ROOT/$svc/src/main/resources/application.properties" && fail "$svc defaults DATABASE_DBPASS to sa" || pass "$svc has no default database password"
  awk -v s="  $svc:" '$0==s{f=1; next} /^  [a-zA-Z]/{f=0} f' "$REPO_ROOT/docker-compose.yml" | grep -qE 'DATABASE_DBPASS=\$\{DATABASE_DBPASS:\?' && pass "docker-compose passes DATABASE_DBPASS to $svc" || fail "docker-compose does not pass DATABASE_DBPASS to $svc"
done

### Integration: start the real H2 server and attempt the exploit
JAR="${DATABASE_H2JAR:-$DB_DIR/build/libs/database.jar}"
if [ -f "$JAR" ] && command -v java >/dev/null; then
  JAR="$(cd "$(dirname "$JAR")" && pwd)/$(basename "$JAR")"
  PORT=$((20000 + RANDOM % 20000))
  (cd "$DB_DIR" && DATABASE_H2JAR="$JAR" DATABASE_DBPASS="$STRONG_PASS" DATABASE_DATA_DIR="$WORK/real" \
    DATABASE_TCP_PORT=$PORT DATABASE_WEB_PORT=$((PORT + 1)) exec setsid bash ./run.sh > "$WORK/server.log" 2>&1) &
  SERVER_PID=$!
  shell() { timeout 20 java -cp "$JAR" org.h2.tools.Shell -url "jdbc:h2:tcp://$1:$PORT/traderx" -user sa -password "$2" -sql "SELECT COUNT(*) FROM ACCOUNTS" 2>&1; }
  for _ in $(seq 1 60); do shell 127.0.0.1 "$STRONG_PASS" >/dev/null && break; sleep 1; done
  shell 127.0.0.1 "$STRONG_PASS" | grep -q '^[0-9]' && pass "loopback client with the configured password connects" || fail "loopback client with the configured password cannot connect: $(tail -5 "$WORK/server.log")"
  shell 127.0.0.1 sa | grep -qi 'Wrong user name or password' && pass "sa/sa login is rejected" || fail "sa/sa login was not rejected"
  HOST_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
  if [ -n "$HOST_IP" ]; then
    out="$(shell "$HOST_IP" "$STRONG_PASS")"
    echo "$out" | grep -q '^[0-9]' && fail "non-loopback client ($HOST_IP) connected" || pass "non-loopback client ($HOST_IP) is refused"
  fi
  kill -- -"$SERVER_PID" 2>/dev/null; SERVER_PID=

  # Compose/Kubernetes mode: other containers on the private network must still connect with the configured password
  if [ -n "$HOST_IP" ]; then
    PORT=$((PORT + 2))
    WEB_IPS="$(hostname -I | tr ' ' '\n' | grep -E '^[0-9]+(\.[0-9]+){3}$')"
    WEB_NAMES="$(echo $WEB_IPS | tr ' ' ',')"
    mkdir -p "$WORK/home" && echo 'webAllowOthers=true' > "$WORK/home/.h2.server.properties"
    (cd "$DB_DIR" && JAVA_TOOL_OPTIONS="-Duser.home=$WORK/home" DATABASE_WEB_HOSTNAMES="$WEB_NAMES" DATABASE_H2JAR="$JAR" DATABASE_DBPASS="$STRONG_PASS" DATABASE_DATA_DIR="$WORK/real-net" DATABASE_BIND_ADDRESS=0.0.0.0 \
      DATABASE_TCP_PORT=$PORT DATABASE_WEB_PORT=$((PORT + 1)) exec setsid bash ./run.sh > "$WORK/server-net.log" 2>&1) &
    SERVER_PID=$!
    for _ in $(seq 1 60); do shell "$HOST_IP" "$STRONG_PASS" | grep -q '^[0-9]' && break; sleep 1; done
    shell "$HOST_IP" "$STRONG_PASS" | grep -q '^[0-9]' && pass "network client ($HOST_IP) with the configured password connects when DATABASE_BIND_ADDRESS=0.0.0.0" || fail "network client cannot connect when DATABASE_BIND_ADDRESS=0.0.0.0: $(tail -5 "$WORK/server-net.log")"
    shell "$HOST_IP" sa | grep -qi 'Wrong user name or password' && pass "sa/sa login from the network is rejected" || fail "sa/sa login from the network was not rejected"
    web_get() {
      local w=""
      for _ in $(seq 1 30); do w="$(curl -s -m 5 "http://$1:$2/" | tr -s '\n' ' ')"; [ -n "$w" ] && break; sleep 1; done
      echo "$w"
    }
    # H2 treats clients from the address the hostname resolves to as local; use a host address a plain console sees as remote
    (exec setsid java -Dh2.bindAddress=0.0.0.0 -jar "$JAR" -web -webPort $((PORT + 3)) -webExternalNames "$WEB_NAMES" -properties null > /dev/null 2>&1) &
    CTL_PID=$!
    WEB_IP=""
    for ip in $WEB_IPS; do web_get "$ip" $((PORT + 3)) | grep -qi "remote connections.*disabled" && { WEB_IP="$ip"; break; }; done
    kill -- -"$CTL_PID" 2>/dev/null
    if [ -n "$WEB_IP" ]; then
      web="$(web_get "$WEB_IP" $((PORT + 1)))"
      echo "$web" | grep -qi "remote connections.*disabled" && pass "web console refuses network clients ($WEB_IP) even with saved webAllowOthers=true" || fail "web console did not refuse a network client ($WEB_IP): $(echo "$web" | sed 's/<[^>]*>//g' | head -c 300)"
    else
      msg="web console network check (H2 treats every host address as local: $(echo $WEB_IPS))"
      [ -n "${REQUIRE_WEB_NETWORK_CHECK:-}" ] && fail "$msg" || echo "SKIP: $msg"
    fi
    kill -- -"$SERVER_PID" 2>/dev/null; SERVER_PID=
  else
    [ -n "${REQUIRE_WEB_NETWORK_CHECK:-}" ] && fail "network checks (no non-loopback host address)" || echo "SKIP: network checks (no non-loopback host address)"
  fi
else
  msg="integration checks (no H2 jar at $JAR or no java; run ./gradlew build in database/)"
  [ -n "${REQUIRE_WEB_NETWORK_CHECK:-}" ] && fail "$msg" || echo "SKIP: $msg"
fi

if [ $FAILURES -ne 0 ]; then echo "$FAILURES database security test(s) failed"; exit 1; fi
echo "All database security tests passed"
