# Node.js 22 base (Angular 22 requires Node ^22.22.3 || ^24.15.0; EXTRA_NODE_VERSION below brings it up to the latest 22.x)
ARG VARIANT=22-bookworm
FROM mcr.microsoft.com/devcontainers/javascript-node:1-${VARIANT}

WORKDIR /web-front-end/angular
COPY . .
EXPOSE 18093

# [Optional] Uncomment this section to install additional OS packages.
# RUN apt-get update && export DEBIAN_FRONTEND=noninteractive \
#     && apt-get -y install --no-install-recommends <your-package-list-here>

# The base image ships Node 22.16; install the latest Node 22 (Angular 22 requires ^22.22.3). nvm makes it the current node.
ARG EXTRA_NODE_VERSION=22
RUN su node -c "source /usr/local/share/nvm/nvm.sh && nvm install ${EXTRA_NODE_VERSION}"

# [Optional] Uncomment if you want to install more global node modules
# RUN su node -c "npm install -g <your-package-list-here>"
RUN npm ci --ignore-scripts
ENTRYPOINT npm run start-prod