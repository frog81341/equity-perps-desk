#!/usr/bin/env bash
# Kill switch for Equity Perps Desk (GitHub Pages).
#   ops/kill-switch.sh pause    "<reason>"  -> trading disabled (config.js tradingEnabled=false); market data stays up
#   ops/kill-switch.sh shutdown "<reason>"  -> every page replaced by a "service discontinued" notice; trading code removed
#   ops/kill-switch.sh unpublish "<reason>" -> shutdown + GitHub Pages site deleted (URL returns 404)
# Note: GitHub Pages cannot return HTTP 410; "shutdown" serves the notice with status 200 (noindex), "unpublish" yields 404.
# Run from the repo root on a machine where `gh` is logged in as the repo owner. Does NOT touch funds, keys or history.
set -euo pipefail
MODE="${1:?pause|shutdown|unpublish}"; REASON="${2:-operator decision}"
cd "$(git rev-parse --show-toplevel)"
TS="$(TZ=Asia/Tokyo date '+%Y-%m-%d %H:%M JST')"
REPO="$(gh repo view --json nameWithOwner -q .nameWithOwner)"
LOG="${EPD_OPS_LOG:-$HOME/epd-ops-log.md}"
echo "- $TS $MODE: $REASON" >> "$LOG"

pause() { sed -i 's/tradingEnabled: *true/tradingEnabled: false/' config.js; }
shutdown_site() {
  NOTICE='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Service discontinued</title></head><body style="font-family:system-ui;max-width:640px;margin:60px auto;padding:0 20px"><h1>Service discontinued</h1><p>This interface has been permanently discontinued. Order placement is disabled.</p><p>Your funds and positions are in your own Hyperliquid account and are unaffected. You can manage or close them at any time directly on Hyperliquid or any other interface. You can revoke this interface&#39;s builder-fee approval and session key from your Hyperliquid account settings.</p><p lang="ja">このインターフェイスは終了しました。注文はできません。資金と建玉はご自身の Hyperliquid 口座にあり、公式アプリなどで管理できます。ビルダー手数料の承認とセッションキーは、Hyperliquid の設定から取り消せます。</p><p>Contact: frog3688@proton.me</p></body></html>'
  find . -name "*.html" -not -path "./.git/*" | while IFS= read -r f; do printf "%s" "$NOTICE" > "$f"; done
  git rm -q -r --cached assets >/dev/null 2>&1 || true; rm -rf assets
  pause
}
case "$MODE" in
  pause) pause ;;
  shutdown) shutdown_site ;;
  unpublish) shutdown_site ;;
  *) echo "unknown mode"; exit 2 ;;
esac
git add -A && git commit -q -m "ops: $MODE ($TS)" && git push -q
[ "$MODE" = unpublish ] && gh api -X DELETE "repos/$REPO/pages" && echo "Pages site deleted."
echo "Done: $MODE at $TS. Logged to $LOG. Next: stop bots/posting, notify 司令塔."
