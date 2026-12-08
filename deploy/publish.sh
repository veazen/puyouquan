#!/usr/bin/env bash
# 服务器侧产品落位（原子 + 幂等），由 deploy.yml「发布产品文件」步骤调用。
# 参数 $1 = 缓存版本 token（通常取 commit 短 sha）。
# 预置于 /tmp：pyq_pub_index.html、pyq_pub_site/（整目录）、pyq_pub_fmt.md（可选）。
#
# 平台方案期 0（docs/plan-2026-12-admin.md §7.1「发版前自动 DB 快照；site/、api/ 保留 .prev 可回滚」）：
#   0) 落位前先做一份 DB 快照（/var/backups/puyouquan/predeploy/，保留最近 5 份，以 pyq 身份 VACUUM INTO，不碰线上库的属主）；
#   2b) site/ 落位前整目录留一份 site.prev/；api/ 由后面的「发布 API 服务」步骤覆盖，这里先留 /opt/puyouquan/api.prev/；
#   6) 记部署记录 /var/lib/puyouquan/deploy-info.json（时间、commit、编辑器版本号；后台「系统」读它）。
#   这三步任何一步失败只告警、不阻断发版。
# 回滚（手工在服务器上执行，root 或 sudo）：
#   bash /opt/puyouquan/publish.sh --rollback index|site|api|all
#   （发版时本脚本会把自己复制到 /opt/puyouquan/publish.sh；DB 不自动回滚，按 docs/runbook-admin-p0.md §4 用 predeploy 快照人工恢复）
set -euo pipefail
ROOT="${ROOT:-/var/www/puyouquan}"
TMP="${PUBTMP:-/tmp}"
API_DIR="${API_DIR:-/opt/puyouquan/api}"
STATE_DIR="${STATE_DIR:-/var/lib/puyouquan}"
DB="${DB_PATH:-$STATE_DIR/pyq.db}"
SNAP_DIR="${SNAP_DIR:-/var/backups/puyouquan/predeploy}"
NODE="${NODE:-/opt/node/bin/node}"

# 以 pyq 身份跑命令（备份文件归 pyq，库的 -wal / -shm 不会被 root 新建抢走属主）
as_pyq() { if id -u pyq >/dev/null 2>&1 && [ "$(id -u)" = 0 ]; then runuser -u pyq -- "$@"; else "$@"; fi; }

# 追加一条部署记录（保留最近 50 条）。参数：kind rev app note
deploy_note() {
  [ -d "$STATE_DIR" ] && [ -x "$NODE" ] || return 0
  "$NODE" -e '
    const fs=require("fs"), f=process.argv[1];
    let d={deploys:[]}; try{ d=JSON.parse(fs.readFileSync(f,"utf8")); if(!Array.isArray(d.deploys)) d.deploys=[]; }catch(_){}
    d.deploys.push({at:Math.floor(Date.now()/1000), kind:process.argv[2], rev:process.argv[3], app:process.argv[4], note:process.argv[5]||""});
    d.deploys=d.deploys.slice(-50);
    fs.writeFileSync(f+".tmp", JSON.stringify(d,null,1)); fs.renameSync(f+".tmp", f);' \
    "$STATE_DIR/deploy-info.json" "$1" "$2" "$3" "${4:-}" || { echo "::warning::部署记录写入失败（不影响发版）"; return 0; }
  chown pyq:pyq "$STATE_DIR/deploy-info.json" 2>/dev/null || true
  chmod 644 "$STATE_DIR/deploy-info.json" 2>/dev/null || true
}
app_ver() { grep -oE "const APP_VER='v[0-9.]+'" "$1" 2>/dev/null | head -1 | grep -oE "v[0-9.]+" || echo ""; }

# ---------- 回滚模式 ----------
if [ "${1:-}" = "--rollback" ]; then
  T="${2:?用法：publish.sh --rollback index|site|api|all}"
  case "$T" in index|site|api|all) ;; *) echo "用法：publish.sh --rollback index|site|api|all"; exit 1;; esac
  if [ "$T" = index ] || [ "$T" = all ]; then
    [ -f "$ROOT/index.html.prev" ] || { echo "没有 index.html.prev，无法回滚编辑器"; exit 1; }
    cp -a "$ROOT/index.html" "$ROOT/index.html.rolledback"
    mv -f "$ROOT/index.html.prev" "$ROOT/index.html"
    cp -f "$ROOT/index.html" "$ROOT/site/kanpu.html" 2>/dev/null || true
    echo "编辑器已回滚到上一版（回滚前的版本留在 index.html.rolledback）"
  fi
  if [ "$T" = site ] || [ "$T" = all ]; then
    [ -d "$ROOT/site.prev" ] || { echo "没有 site.prev/，无法回滚官网"; exit 1; }
    rsync -a --delete "$ROOT/site.prev/" "$ROOT/site/"
    cp -f "$ROOT/index.html" "$ROOT/site/kanpu.html" 2>/dev/null || true
    ln -sfn "$ROOT/sounds" "$ROOT/site/sounds" 2>/dev/null || true
    echo "官网 site/ 已回滚到上一版"
  fi
  if [ "$T" = api ] || [ "$T" = all ]; then
    [ -d "${API_DIR}.prev" ] || { echo "没有 ${API_DIR}.prev/，无法回滚 API"; exit 1; }
    rsync -a --delete "${API_DIR}.prev/" "$API_DIR/"
    systemctl restart pyq-api && sleep 1 && systemctl is-active pyq-api
    echo "API 已回滚到上一版并重启（数据库不动；新版加的表 / 列旧代码会忽略）"
  fi
  deploy_note rollback "" "$(app_ver "$ROOT/index.html")" "$T"
  exit 0
fi

V="${1:?需传缓存版本 token}"
mkdir -p "$ROOT/site" "$ROOT/docs"

# 0) 发版前 DB 快照（失败只告警）：与每日备份同法 VACUUM INTO，一致性快照；保留最近 5 份
if [ -f "$DB" ] && [ -x "$NODE" ]; then
  if install -d -m 700 -o pyq -g pyq "$SNAP_DIR" 2>/dev/null || mkdir -p "$SNAP_DIR"; then
    SNAP="$SNAP_DIR/pyq-predeploy-$(date -u +%Y%m%dT%H%M%SZ)-$V.db"
    if as_pyq "$NODE" -e '
        const {DatabaseSync}=require("node:sqlite"), Q=String.fromCharCode(39), d=new DatabaseSync(process.argv[1]);
        d.exec("PRAGMA busy_timeout=10000"); d.exec("VACUUM INTO "+Q+process.argv[2].split(Q).join(Q+Q)+Q); d.close();' "$DB" "$SNAP" 2>/dev/null; then
      chmod 600 "$SNAP" 2>/dev/null || true
      ls -1t "$SNAP_DIR"/pyq-predeploy-*.db 2>/dev/null | tail -n +6 | xargs -r rm -f
      echo "发版前 DB 快照 → $SNAP"
    else echo "::warning::发版前 DB 快照失败（不阻断发版，请检查 $SNAP_DIR）"; fi
  fi
fi

# 1) 官网静态资源引用追加 ?v=<token> 破缓存——防「新 HTML 配旧 pyq.js/css 打新 API」错乱。
#    每次部署 token 变 → 引用变 → 浏览器强制取新文件；HTML 本身发版即取新（见 nginx no-cache）。
find $TMP/pyq_pub_site -name '*.html' -exec \
  sed -i "s/pyq\.css\"/pyq.css?v=$V\"/g; s/pyq\.js\"/pyq.js?v=$V\"/g" {} +
# 1b) 平台方案期 1a：新后台 /admin/ 的模块脚本与样式（同目录相对引用，如 src="core.js"、href="admin.css"）同样带 ?v=<token>。
#     约定：admin/*.html 引本目录资源一律写成 src="core.js" / href="admin.css"（小写字母、数字、连字符）；引 pyq.css 写 ../pyq.css（已被上一条加 ?v=）。
#     /admin/ 本身 Cache-Control: no-cache 与强制 CSP 在 deploy/pyq-api.conf 的 location ^~ /admin/ 块（部署时刷新 snippet，不经 deploy.yml 改动）。
if [ -d $TMP/pyq_pub_site/admin ]; then
  find $TMP/pyq_pub_site/admin -name '*.html' -exec \
    sed -i -E "s/(src|href)=\"([a-z0-9-]+\.(js|css))\"/\1=\"\2?v=$V\"/g" {} +
fi

# 2) index.html 原子落位：先写同盘 .staging，再 mv -T 原子替换（消除 2MB 拷贝窗口内被读到截断页）；
#    替换前留上一版 index.html.prev —— 回滚即 `mv -f index.html.prev index.html`（秒级）。
cp $TMP/pyq_pub_index.html "$ROOT/index.html.staging"
[ -f "$ROOT/index.html" ] && cp -a "$ROOT/index.html" "$ROOT/index.html.prev" || true
mv -Tf "$ROOT/index.html.staging" "$ROOT/index.html"
rm -f $TMP/pyq_pub_index.html

# 2b) 期 0：site/ 与 api/ 各留上一版（回滚见文件头）
if [ -d "$ROOT/site" ] && [ -n "$(ls -A "$ROOT/site" 2>/dev/null)" ]; then
  rsync -a --delete "$ROOT/site/" "$ROOT/site.prev/" || echo "::warning::site.prev 留存失败（不阻断发版）"
fi
if [ -d "$API_DIR" ] && [ -n "$(ls -A "$API_DIR" 2>/dev/null)" ]; then
  rsync -a --delete "$API_DIR/" "${API_DIR}.prev/" || echo "::warning::api.prev 留存失败（不阻断发版）"
fi

# 3) site 用 rsync --delete 落位——清理已删除的孤儿文件（原 cp -r 会永久残留旧文件）。
rsync -a --delete $TMP/pyq_pub_site/ "$ROOT/site/"
rm -rf $TMP/pyq_pub_site

# 3b) v58.5 观看页驻 puku 域：编辑器单文件复制为 site/kanpu.html ——
#     puku.puyouquan.com/kanpu.html?pub=ID 在谱库域名下直接进观看模式（用户要求分享链路全程 puku，
#     不再跳 zhipu 暴露制谱域名）。注意 rsync --delete 会清掉上一版，故必须放在 rsync 之后。
#     sounds/ 采样音色以符号链接共享（编辑器 fetch 相对路径 sounds/…，跨域走不通；无音色目录时
#     悬空链接 404 → 前端自动回落 CDN/内置采样，行为同今）。
cp -f "$ROOT/index.html" "$ROOT/site/kanpu.html"
ln -sfn "$ROOT/sounds" "$ROOT/site/sounds" 2>/dev/null || true

# 4) 微信域名校验文件同步到 zhipu 根：JS接口安全域名/小程序业务域名校验要求文件在各域名根可访问；
#    www/puku 根=$ROOT/site（rsync 已覆盖），zhipu 根=$ROOT——把 site 下根级 txt（除 robots.txt）复制一份。
for f in "$ROOT/site/"*.txt; do
  [ -f "$f" ] || continue
  b="$(basename "$f")"
  [ "$b" = "robots.txt" ] || cp -f "$f" "$ROOT/$b"
done

# 5) PYQ-FORMAT.md（可选）
[ -f $TMP/pyq_pub_fmt.md ] && mv $TMP/pyq_pub_fmt.md "$ROOT/PYQ-FORMAT.md" || true

# 6) 期 0：部署记录 + 把本脚本留在服务器上供回滚（/opt/puyouquan/publish.sh）
deploy_note publish "$V" "$(app_ver "$ROOT/index.html")" ""
[ -d /opt/puyouquan ] && cp -f "$0" /opt/puyouquan/publish.sh 2>/dev/null && chmod 755 /opt/puyouquan/publish.sh 2>/dev/null || true

echo "产品落位完成（缓存 token=$V；已保留 index.html.prev / site.prev / api.prev 供回滚）"
