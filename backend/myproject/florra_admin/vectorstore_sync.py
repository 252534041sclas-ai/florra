import json
import logging
import os
import subprocess
import sys
import threading
import urllib.error
import urllib.request

from django.conf import settings

logger = logging.getLogger(__name__)

# Debounce window (seconds) so bulk edits trigger only one rebuild
DEBOUNCE_SECONDS = 5.0

# Paths relative to backend/
CUSTOMER_AI_DIR = os.path.abspath(os.path.join(settings.BASE_DIR, "..", "customer_ai"))
PRODUCTS_JSON_PATH = os.path.join(CUSTOMER_AI_DIR, "data", "products.json")
INGEST_SCRIPT_PATH = os.path.join(CUSTOMER_AI_DIR, "ingest_products.py")
RELOAD_ENDPOINT = os.environ.get("CHATBOT_RELOAD_URL", "http://127.0.0.1:8000/internal/reload-index")
LOG_FILE_PATH = os.path.join(settings.BASE_DIR, "vectorstore_sync.log")

_sync_lock = threading.Lock()
_debounce_timer = None
_running = False
_rerun_requested = False


def _log(message):
    logger.info(message)
    try:
        with open(LOG_FILE_PATH, "a", encoding="utf-8") as log_file:
            log_file.write(message + "\n")
    except OSError:
        pass


def export_active_products_to_json():
    """Export active products from Django's configured DB into customer_ai/data/products.json."""
    from florra_admin.models import Product

    media_root = os.path.abspath(settings.MEDIA_ROOT)
    product_list = []

    for p in Product.objects.filter(is_active=True).order_by("id"):
        image_rel_path = p.image.name if p.image else None
        full_image_path = (
            os.path.join(media_root, image_rel_path).replace("\\", "/")
            if image_rel_path
            else None
        )
        product_list.append({
            "id": p.id,
            "tile_name": p.tile_name,
            "name": p.tile_name,
            "category": p.category,
            "size": p.size,
            "finish": p.finish,
            "image": image_rel_path,
            "image_path": full_image_path,
            "text_representation": f"A {p.finish} finish {p.category} tile named {p.tile_name}. Size: {p.size}.",
        })

    os.makedirs(os.path.dirname(PRODUCTS_JSON_PATH), exist_ok=True)
    tmp_path = PRODUCTS_JSON_PATH + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(product_list, f, indent=4)
    os.replace(tmp_path, PRODUCTS_JSON_PATH)
    return len(product_list)


def notify_chatbot_reload():
    """Tell the running FastAPI chatbot server to reload products.index from disk."""
    req = urllib.request.Request(RELOAD_ENDPOINT, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            body = resp.read().decode("utf-8", errors="replace")
            _log(f"[vectorstore_sync] Reload notified ({resp.status}): {body}")
            return True
    except urllib.error.URLError as exc:
        _log(f"[vectorstore_sync] Chatbot reload skipped (server unreachable): {exc}")
        return False


def _run_sync():
    global _running, _rerun_requested
    while True:
        try:
            _log("[vectorstore_sync] Starting vectorstore rebuild...")
            count = export_active_products_to_json()
            _log(f"[vectorstore_sync] Exported {count} active products to {PRODUCTS_JSON_PATH}")

            if count == 0:
                _log("[vectorstore_sync] No active products found; skipping ingest.")
            elif not os.path.exists(INGEST_SCRIPT_PATH):
                _log(f"[vectorstore_sync] Ingest script not found: {INGEST_SCRIPT_PATH}")
            else:
                result = subprocess.run(
                    [sys.executable, INGEST_SCRIPT_PATH],
                    cwd=CUSTOMER_AI_DIR,
                    capture_output=True,
                    text=True,
                )
                if result.returncode == 0:
                    _log("[vectorstore_sync] Ingest completed successfully.")
                    notify_chatbot_reload()
                else:
                    _log(
                        f"[vectorstore_sync] Ingest failed (code {result.returncode}): "
                        f"{result.stderr.strip() or result.stdout.strip()}"
                    )
        except Exception as exc:
            _log(f"[vectorstore_sync] Sync error: {exc}")

        with _sync_lock:
            if _rerun_requested:
                _rerun_requested = False
                continue
            _running = False
            break


def _on_debounce_complete():
    global _running, _rerun_requested, _debounce_timer
    with _sync_lock:
        _debounce_timer = None
        if _running:
            _rerun_requested = True
            return
        _running = True

    worker = threading.Thread(target=_run_sync, name="vectorstore-sync", daemon=True)
    worker.start()


def schedule_vectorstore_sync(reason="product_change"):
    """Schedule a debounced background vectorstore rebuild.

    Set env var DISABLE_VECTORSTORE_AUTO_SYNC=1 to disable (useful during bulk imports).
    """
    if os.environ.get("DISABLE_VECTORSTORE_AUTO_SYNC") == "1":
        return

    global _debounce_timer
    with _sync_lock:
        if _debounce_timer is not None:
            _debounce_timer.cancel()
        _debounce_timer = threading.Timer(DEBOUNCE_SECONDS, _on_debounce_complete)
        _debounce_timer.daemon = True
        _debounce_timer.start()

    _log(f"[vectorstore_sync] Scheduled sync ({reason}) in {DEBOUNCE_SECONDS:.1f}s")
