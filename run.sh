#!/bin/bash
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
lsof -ti:3000 | xargs kill -9 2>/dev/null || true
npm run start > server.log 2>&1 &
sleep 2
./cloudflared tunnel --url http://localhost:3000 > tunnel.log 2>&1 &
