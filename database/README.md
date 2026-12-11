# FINOS | TraderX Sample Trading App | Database

![DEV Only Warning](https://badgen.net/badge/warning/not-for-production/red) ![Local Dev Machine Supported](http://badgen.net/badge/local-dev/supported/green)

## Introduction

This is designed to play the role of a SQL database that runs standalone as part of an example environment. The other processes in this environment interact with this via SQL / JDBC drivers and therefore this component can be swapped out in other iterations of this environment and replaced with a robust and productionizable RDBMS.

This uses H2 Java-based database as a standalone server and initializes with an empty SQL schema every time it is started.

## Credentials
The username comes from `$DATABASE_DBUSER` (default `sa`). The password comes from `$DATABASE_DBPASS`, which has no default: `run.sh` refuses to start if it is unset, shorter than 12 characters, `sa`, or equal to the username. Supply it from a secret (for docker compose, set it in an untracked `.env` file next to `docker-compose.yml`; for Kubernetes, see `gitops/local/traderx/database.env.example`). The services that use the database (account-service, position-service, trade-processor) read the same `$DATABASE_DBPASS`.

## Network exposure
The listeners bind to `$DATABASE_BIND_ADDRESS`, which defaults to `127.0.0.1`, so only local clients can connect. The PostgreSQL listener is not started, and the web console only accepts local connections. In docker compose and Kubernetes `DATABASE_BIND_ADDRESS=0.0.0.0` is set so the other services can reach the TCP listener, and no database port is published on the host's interfaces. Other machines cannot connect, but anything on the container network (including the Docker host via the bridge address, or other pods in the cluster) can reach the TCP listener and must present `$DATABASE_DBPASS`.

## Default Port Numbers
| Protocol | Port Number |
| :--- | :--- |
| TCP | 18082 |
| HTTP | 18084 |
 
## Connecting to this database remotely
The TCP listener binds to `127.0.0.1` by default. To accept clients from other hosts or containers on a private network, set `DATABASE_BIND_ADDRESS` (e.g. `0.0.0.0`; never publish the port on an untrusted network). Connect with `jdbc:h2:tcp://<host>:$DATABASE_TCP_PORT/traderx`.

Log in with `$DATABASE_DBUSER` / `$DATABASE_DBPASS`.

## Connecting to the web console
You can use the `$DATABASE_WEB_PORT` (local connections only) and the database URL in JDBC is `jdbc:h2:traderx` (This is because -baseDir is already set to ./_data) - NOTE you will have to change the default setting in the web console which often uses a home directory path. 

Log in with `$DATABASE_DBUSER` / `$DATABASE_DBPASS`.

The database you want to use in the H2 GUI is `./traderx` (This may not be the default listed in the GUI)

## Web console exposure
The web console only accepts local (same-host) connections; it is not reachable through a proxy, ingress or from another host, and there is no `/db-web` ingress route. To use it, open it from inside the database container/pod (or via `kubectl port-forward`/`docker exec`).

## Output Directory
Data is stored in the local `./_data` directory from where the script is run. This is .gitignore'd 

## Building

This builds in gradle to retrieve H2.

```shell
$> gradle build
```

## Running on Linux

This is desinged to run on Linux but can easily run on Windows as well. It launches a DB Script runner to pre-populate the database schema- delayed by 20 seconds, and then runs the database server in the foreground.

Currently the run script has environment variables defined for versions of H2 and common ports. These should be altered (or made configurable outside the script) as the environment matures.

To launch, set the password and run the script:
```shell
$> export DATABASE_DBPASS='<a strong password>'
$> run.sh
```

## Running from your local Win10 Machine

You CAN run this on windows, with the help of Powershell.  All you need to do is have Java on your path, and then enter bash to run the script.  First launch a Terminal/Command Console in Windows.

```
>bash
>$ . run.sh
```

You will see the following output

```

Runing startup script
Web Console server running at http://127.0.0.1:18084 (only local connections)
finished startup script
TCP server running at tcp://127.0.0.1:18082 (only local connections)
```

On my windows PC, it actually doesn't work with the public IP address. Just change the above URLs/Host Addresses to use `localhost`  and they work fine.

Example: http://localhost:18084 


## Accessing the Web Console

1. Visit http://localhost:18084 or whatever port you run your service on
2. You should see a web console, prompting you for a username, password, and JDBC URL - Values might not be auto-populated correctly
3. Username and password are `$DATABASE_DBUSER` / `$DATABASE_DBPASS`, and the JDBC URL should be `jdbc:h2:./traderx` and the Driver should be `Generic H2 Embedded`
4. Click `Connect`
