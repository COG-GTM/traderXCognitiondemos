# FINOS | TraderX Sample Trading App | Trade Feed

![DEV Only Warning](https://badgen.net/badge/warning/not-for-production/red) ![Local Dev Machine Supported](http://badgen.net/badge/local-dev/supported/green)

## About

This is a simple pub-sub server, meant to be swapped out by your preferred message bus. This simple example allows for simple subscription/unsubscription activities and events to be dispatched into recipient groups, known in [socket.IO](https://socket.io) as 'rooms'. This particular solution was chosen for this demo because it can be expressed simply in a single line of code and natively supports the UI via websockets as well as the 'server side' components of this demo application.

This is not intended to be secure or extremely-high-performance in this simple implementation, but it does the job.

Publish command sends in a JSON object with {topic:'string', type:'string' (e.g. 'TradeOrder', 'Trade', 'Position'), payload: object}; the topic and type must be allowed for the authenticated service. Subscribe/Unsubscribe comes with a string topic.

NOTE: Connections are authenticated. A client that presents a valid service token (in the Socket.IO handshake `auth.token`) acts as `trade-service` or `trade-processor`; a client with no token is a read-only viewer limited to `/accounts/<id>/trades` and `/accounts/<id>/positions`. Only trade-service may publish orders on `/trades`, and only trade-processor may publish trade/position updates. Connections are only accepted from the origins in `TRADE_FEED_ALLOWED_ORIGINS`.

## Developing Locally

Spin up a local environment to see your changes live (optional, but encouraged)

```shell
cd trade-feed (this directory)
# Default port is 18086 (Controlled with the `TRADE_FEED_PORT` environment variable)
# Two distinct service tokens (>= 32 chars) are required; the server will not start without them:
export TRADE_FEED_TRADE_SERVICE_TOKEN=$(openssl rand -hex 32)
export TRADE_FEED_TRADE_PROCESSOR_TOKEN=$(openssl rand -hex 32)
# Optional: override the default allowed browser origins
# export TRADE_FEED_ALLOWED_ORIGINS=http://localhost:8080,http://localhost:18093,http://localhost:18094
npm install
npm run start
```

Now you can edit the site, commit and merge as normal. If you performed the optional live environment step, you'll see a live-reloading copy of the site open in your browser at <http://localhost:18086/> (or whaterver port you are using)
