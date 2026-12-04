#!/bin/sh
set -eu
cd "$(dirname "$0")"
make css-prod
server=hiredgun@eringen.com
stage=$(ssh "$server" 'mktemp -d /tmp/talkdom-site.XXXXXXXX')
rsync -azR -- ./index.html ./docs.html ./examples.html ./browser.html ./talkdom.js ./site.js ./animation.js ./partials/ ./dist/tailwind.css "$server:$stage/"
ssh -t "$server" "sudo rsync -rc --chown=www-data:www-data --chmod=D755,F644 '$stage/' /var/www/talkdom.org/"
