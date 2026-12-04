#!/bin/sh
# Usage: sh scripts/new-service.sh fleet 3002   -> creates services/fleet-service from the template
set -e
name="$1"; port="$2"
[ -n "$name" ] && [ -n "$port" ] || { echo "usage: sh scripts/new-service.sh <name> <port>  (name + port from docs/contracts.md)"; exit 1; }
dest="services/$name-service"
[ -e "$dest" ] && { echo "$dest already exists"; exit 1; }
cp -r services/_template "$dest"
rm -rf "$dest/node_modules" "$dest/dist"
title="$(echo "$name" | sed 's/./\U&/') Service"
sed -i "s/template-service/$name-service/g" "$dest/package.json" "$dest/src/main.ts" "$dest/src/health/health.controller.ts"
sed -i "s/Template Service/$title/; s/3999/$port/" "$dest/src/main.ts"
echo "Created $dest on port $port. Run: npm install, then npm run dev -- gateway auth $name"
