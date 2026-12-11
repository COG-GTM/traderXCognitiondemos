#!/bin/bash

### Fetch variables
set -a
: ${DATABASE_TCP_PORT:=18082}
: ${DATABASE_WEB_PORT:=18084}
: ${DATABASE_DBUSER:=sa}
: ${DATABASE_H2JAR:=./build/libs/database.jar}
: ${DATABASE_DATA_DIR:=./_data}
: ${DATABASE_DBNAME:=traderx}
: ${DATABASE_HOSTNAME:=$HOSTNAME}
: ${DATABASE_JDBC_URL:="jdbc:h2:tcp://$HOSTNAME:$DATABASE_TCP_PORT/$DATABASE_DBNAME"}
: ${DATABASE_WEB_HOSTNAMES:=$HOSTNAME}
# Listen on loopback only unless explicitly told otherwise (e.g. 0.0.0.0 on a private container network).
: ${DATABASE_BIND_ADDRESS:=127.0.0.1}
set +a

### Validate credentials: the password must come from the environment (e.g. a secret) and must not be a default
if [ -z "$DATABASE_DBPASS" ]; then
  echo 'ERROR: DATABASE_DBPASS is not set. Provide the database password via environment configuration (e.g. a secret).' >&2
  exit 1
fi
if [ "$(echo "$DATABASE_DBPASS" | tr '[:upper:]' '[:lower:]')" = "sa" ] || [ "$DATABASE_DBPASS" = "$DATABASE_DBUSER" ] || [ ${#DATABASE_DBPASS} -lt 12 ]; then
  echo 'ERROR: DATABASE_DBPASS must be at least 12 characters and must not be "sa" or equal to DATABASE_DBUSER.' >&2
  exit 1
fi

### Only the TCP listener may accept non-loopback clients, and only when bound to a non-loopback address.
### The PG listener is not used by any service and is not started; the web console is always local-only.
TCP_REMOTE_FLAGS=()
case "$DATABASE_BIND_ADDRESS" in
  127.*|localhost|::1) ;;
  *) TCP_REMOTE_FLAGS=(-tcpAllowOthers) ;;
esac

### Start the DB
echo "Data will be located in $DATABASE_DATA_DIR"
echo "Database name is $DATABASE_DBNAME"
echo "Database listeners bound to $DATABASE_BIND_ADDRESS"
echo 'Running schema setup script with log output to stdout below'
echo '---------------------------------------------------------------------------'
java -cp "$DATABASE_H2JAR" org.h2.tools.RunScript -url "jdbc:h2:$DATABASE_DATA_DIR/$DATABASE_DBNAME;DATABASE_TO_UPPER=TRUE;TRACE_LEVEL_SYSTEM_OUT=3" -user "$DATABASE_DBUSER" -password "$DATABASE_DBPASS" -script initialSchema.sql || exit 1
echo 'Starting Database Server - DB logs below'
echo '---------------------------------------------------------------------------'
exec java "-Dh2.bindAddress=$DATABASE_BIND_ADDRESS" -jar "$DATABASE_H2JAR" -baseDir "$DATABASE_DATA_DIR" -tcp -tcpPort "$DATABASE_TCP_PORT" "${TCP_REMOTE_FLAGS[@]}" -web -webPort "$DATABASE_WEB_PORT" -properties null -webExternalNames "$DATABASE_WEB_HOSTNAMES"
