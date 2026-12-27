#!/usr/bin/env bash
# بکاپ خودکار — برای اجرا از cron ساخته شده. idempotent و فقط خواندنی از اپ.
#
#   دیتابیس : روزانه، فشرده، ۱۴ نسخه نگه داشته می‌شود (SQLite اپ + PostgreSQL چت‌بات)
#   فایل‌ها  : اسنپ‌شات روزانه با هارد-لینک (فایل‌های تکراری جا نمی‌گیرند)، ۷ نسخه
#             (به‌علاوهٔ فایل‌های آپلودی چت‌بات در files/<تاریخ>/chatbot-uploads)
#   env     : روزانه، ۱۴ نسخه — شامل راز است، پس دسترسی ۰۶۰۰
#
# هر خروجی اول در پوشهٔ موقت ساخته و بررسی می‌شود و فقط اگر سالم بود جای نسخهٔ همان
# روز می‌نشیند؛ اجرای ناموفق هیچ نسخهٔ سالمی را خراب یا پاک نمی‌کند.
# اگر بخشی ناموفق باشد خط آخر آن را می‌گوید و کد خروج ۱ است.
#
# نصب:  bash scripts/backup.sh --install-cron
set -u
umask 077                 # بکاپ‌ها رمز و دادهٔ شخصی دارند: فقط برای صاحبشان خوانا
APP="${APP_DIR:-/opt/myapp}"
DEST="${BACKUP_DIR:-$HOME/backups}"
KEEP_DB=14; KEEP_FILES=7
DAY=$(date +%F)
MIN_FREE_MB=2048          # اگر فضای آزاد کمتر از این بود، بکاپ فایل‌ها انجام نشود

log(){ echo "[$(date +%FT%T)] $*"; }
FAILED=0
fail(){ log "!! $*"; FAILED=$((FAILED+1)); }

if [ "${1:-}" = "--install-cron" ]; then
  LINE="17 3 * * * bash $APP/scripts/backup.sh >> \$HOME/backup.log 2>&1"
  ( crontab -l 2>/dev/null | grep -v "scripts/backup.sh"; echo "$LINE" ) | crontab -
  log "cron نصب شد:"; crontab -l | grep backup.sh
  exit 0
fi

cd "$APP" || { log "!! $APP یافت نشد"; exit 1; }
mkdir -p "$DEST"/{db,files,env}

# اجرای هم‌زمان دوم (دستی و cron) روی همان فایل‌ها کار نکند
exec 8>"$DEST/.backup.lock"
flock -n 8 || { log "!! یک بکاپ دیگر در حال اجراست — این نوبت رد شد"; exit 1; }

WORK=$(mktemp -d "$DEST/.work.XXXXXX") || { log "!! پوشهٔ موقت ساخته نشد"; exit 1; }
trap 'rm -rf "${WORK:?}"' EXIT

# نسخه‌های قدیمی‌تر از N تای آخر پاک شوند (مرتب بر اساس تاریخِ داخل نام)
prune(){ ls -1 "$DEST/$1"/$2 2>/dev/null | sort -r | tail -n +$((KEEP_DB+1)) | xargs -r rm -f; }

# ── دیتابیس ──────────────────────────────────────────────────────────
# با WAL فعال، cp ساده بکاپ ناقص می‌دهد؛ .backup تنها روش درست است.
if command -v sqlite3 >/dev/null; then
  OUT="$DEST/db/app-$DAY.sqlite.gz"
  if ! sqlite3 -cmd ".timeout 15000" library.sqlite ".backup '$WORK/app.sqlite'"; then
    fail "بکاپ دیتابیس شکست خورد"
  elif [ "$(sqlite3 "$WORK/app.sqlite" 'PRAGMA integrity_check;' 2>&1 | head -n1)" != "ok" ]; then
    fail "بکاپ دیتابیس سالم نیست (integrity_check) — ذخیره نشد؛ نسخه‌های قبلی دست نخوردند"
  elif gzip "$WORK/app.sqlite" && mv -f "$WORK/app.sqlite.gz" "$OUT"; then
    log "دیتابیس ✓ ($(du -h "$OUT" | cut -f1))"
  else
    fail "فشرده‌سازی یا ذخیرهٔ بکاپ دیتابیس شکست خورد"
  fi
else
  fail "sqlite3 نصب نیست — بکاپ دیتابیس رد شد"
fi
prune db 'app-*.sqlite.gz'

# ── چت‌بات (docker compose): PostgreSQL و فایل‌های آپلودی ─────────────
# کاربر cron معمولاً عضو گروه docker نیست (عضویت یعنی دسترسی root)؛ پس اگر docker
# مستقیم جواب نداد، sudo بدون رمز (sudo -n) امتحان می‌شود. مشکل این بخش جلوی بقیهٔ بکاپ را نمی‌گیرد.
CB_COMPOSE="chatbot/docker-compose.yml"
CB_UPLOADS=""             # پوشهٔ موقتِ فایل‌های چت‌بات، اگر سالم گرفته شد
DOCKER=()
PG_USER=chatbot; PG_DB=chatbot
if [ -f chatbot/.env ]; then
  v=$(grep -E '^POSTGRES_USER=' chatbot/.env | tail -n1 | cut -d= -f2- | tr -d "\"'\r"); [ -n "$v" ] && PG_USER=$v
  v=$(grep -E '^POSTGRES_DB=' chatbot/.env | tail -n1 | cut -d= -f2- | tr -d "\"'\r"); [ -n "$v" ] && PG_DB=$v
fi
if ! command -v docker >/dev/null || [ ! -f "$CB_COMPOSE" ]; then
  fail "docker یا $CB_COMPOSE یافت نشد — بکاپ چت‌بات رد شد"
elif docker ps >/dev/null 2>&1; then
  DOCKER=(docker)
elif sudo -n docker ps >/dev/null 2>&1; then
  DOCKER=(sudo -n docker)
else
  fail "دسترسی به docker نیست (نه مستقیم، نه با sudo -n) — بکاپ چت‌بات انجام نشد"
fi
if [ ${#DOCKER[@]} -gt 0 ]; then
  CB_OUT="$DEST/db/chatbot-$DAY.sql.gz"
  # pipefail فقط داخل subshell فعال است تا خطای pg_dump هم شناخته شود
  if ! ( set -o pipefail; "${DOCKER[@]}" compose -f "$CB_COMPOSE" exec -T db pg_dump -U "$PG_USER" "$PG_DB" </dev/null | gzip > "$WORK/chatbot.sql.gz" ); then
    fail "بکاپ دیتابیس چت‌بات شکست خورد (کانتینر db روشن است؟)"
  elif ! gunzip -c "$WORK/chatbot.sql.gz" | tail -n 20 | grep -q 'PostgreSQL database dump complete'; then
    fail "بکاپ دیتابیس چت‌بات ناقص است — ذخیره نشد"
  elif mv -f "$WORK/chatbot.sql.gz" "$CB_OUT"; then
    log "دیتابیس چت‌بات ✓ ($(du -h "$CB_OUT" | cut -f1))"
  else
    fail "ذخیرهٔ بکاپ دیتابیس چت‌بات شکست خورد"
  fi
fi
prune db 'chatbot-*.sql.gz'

# ── متغیرهای محیطی ───────────────────────────────────────────────────
ENVS=(); for f in .env chatbot/.env; do [ -f "$f" ] && ENVS+=("$f"); done
if [ ${#ENVS[@]} -gt 0 ] && tar czf "$WORK/env.tgz" "${ENVS[@]}" && mv -f "$WORK/env.tgz" "$DEST/env/env-$DAY.tgz"; then
  log "env ✓ (${ENVS[*]})"
else
  fail "بکاپ env شکست خورد"
fi
prune env 'env-*.tgz'

# ── فایل‌های آپلودشده ────────────────────────────────────────────────
FREE_MB=$(df -Pm "$DEST" | awk 'NR==2{print $4}')
if [ "${FREE_MB:-0}" -lt "$MIN_FREE_MB" ]; then
  fail "فضای آزاد ${FREE_MB}MB کمتر از ${MIN_FREE_MB}MB — بکاپ فایل‌ها رد شد"
else
  SRC_DIRS=(books public/gallery public/covers public/content public/audio public/ticket-files public/icons public/banners public/sliders public/logos public/img)
  EXISTING=(); for d in "${SRC_DIRS[@]}"; do [ -d "$d" ] && EXISTING+=("$d"); done
  if command -v rsync >/dev/null && [ ${#EXISTING[@]} -gt 0 ]; then
    if [ ${#DOCKER[@]} -gt 0 ]; then
      mkdir "$WORK/uploads"
      if ( set -o pipefail; "${DOCKER[@]}" compose -f "$CB_COMPOSE" exec -T api tar cf - -C /data/uploads . </dev/null | tar xf - -C "$WORK/uploads" ); then
        CB_UPLOADS="$WORK/uploads"
      else
        fail "بکاپ فایل‌های آپلودی چت‌بات شکست خورد (کانتینر api روشن است؟)"
      fi
    fi
    LINK=""; [ -d "$DEST/files/latest" ] && LINK="--link-dest=$DEST/files/latest"
    rm -rf "$DEST/files/$DAY.tmp"
    # هارد-لینک: فایل‌های تغییرنکرده فضای اضافه نمی‌گیرند
    if rsync -a --relative $LINK "${EXISTING[@]}" "$DEST/files/$DAY.tmp/"; then
      PREV_CB="$DEST/files/latest/chatbot-uploads"
      if [ -n "$CB_UPLOADS" ]; then
        CBLINK=(); [ -d "$PREV_CB" ] && CBLINK=("--link-dest=$PREV_CB")
        if rsync -a ${CBLINK[@]+"${CBLINK[@]}"} "$CB_UPLOADS/" "$DEST/files/$DAY.tmp/chatbot-uploads/"; then
          log "فایل‌های چت‌بات ✓ ($(find "$CB_UPLOADS" -type f | wc -l) فایل)"
        else
          fail "ذخیرهٔ فایل‌های چت‌بات شکست خورد"; rm -rf "$DEST/files/$DAY.tmp/chatbot-uploads"; CB_UPLOADS=""
        fi
      fi
      # این نوبت گرفته نشد: نسخهٔ قبلی منتقل شود، وگرنه آینهٔ ابری (rclone sync) آن را پاک می‌کند
      if [ -z "$CB_UPLOADS" ] && [ -d "$PREV_CB" ]; then
        cp -al "$PREV_CB/" "$DEST/files/$DAY.tmp/chatbot-uploads" && log "فایل‌های چت‌بات: نسخهٔ قبلی نگه داشته شد"
      fi
      rm -rf "$DEST/files/$DAY"; mv "$DEST/files/$DAY.tmp" "$DEST/files/$DAY"
      ln -sfn "$DEST/files/$DAY" "$DEST/files/latest"
      log "فایل‌ها ✓ (مجموع روی دیسک: $(du -sh "$DEST/files" | cut -f1))"
    else
      rm -rf "$DEST/files/$DAY.tmp"; fail "rsync شکست خورد"
    fi
  else
    fail "rsync نصب نیست — بکاپ فایل‌ها رد شد (sudo apt install rsync)"
  fi
  ls -1d "$DEST/files"/20* 2>/dev/null | sort -r | tail -n +$((KEEP_FILES+1)) | xargs -r rm -rf
fi

log "پایان — $(du -sh "$DEST" 2>/dev/null | cut -f1) در $DEST"

# ── ارسال به فضای ابری (اگر پیکربندی شده باشد) ───────────────────────
# بکاپ روی همان دیسکِ داده، بکاپ نیست: اگر سرور از بین برود هر دو می‌روند.
# اگر rclone پیکربندی نشده باشد، این مرحله بی‌صدا رد می‌شود.
REMOTE_SH="$(dirname "$0")/backup-remote.sh"
if [ -x "$REMOTE_SH" ]; then bash "$REMOTE_SH" || fail "آپلود به فضای ابری شکست خورد"; fi

[ "$FAILED" -eq 0 ] || { log "!! $FAILED بخش ناموفق بود — خط‌های «!!» بالا را ببینید"; exit 1; }
