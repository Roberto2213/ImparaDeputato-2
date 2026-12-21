"""Server Flask di ImparaDeputato."""
from __future__ import annotations

import json
import logging
import os
import secrets
import tempfile
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from functools import wraps
from typing import Any, Optional

from flask import Flask, jsonify, render_template, request, send_from_directory, session
from werkzeug.security import check_password_hash

import build_data_cache as bdc

logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"), format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("imparadeputato")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(BASE_DIR, "static")
CACHE_FILE = bdc.DEFAULT_CACHE_FILE
SEGGI_FILE = bdc.DEFAULT_SEGGI_FILE
UPDATE_STATUS_FILE = os.path.join(tempfile.gettempdir(), "imparadeputato_update_status.json")
ND = bdc.ND

app = Flask(__name__, template_folder=os.path.join(BASE_DIR, "templates"), static_folder=STATIC_DIR)
app.config.update(
    MAX_CONTENT_LENGTH=15 * 1024 * 1024,
    PERMANENT_SESSION_LIFETIME=timedelta(hours=12),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.environ.get("SESSION_COOKIE_SECURE", "0") == "1",
)

_secret = os.environ.get("FLASK_SECRET_KEY")
if not _secret:
    logger.warning("FLASK_SECRET_KEY non impostata: uso una chiave casuale (le sessioni GodMode scadono a ogni riavvio).")
    _secret = secrets.token_hex(32)
app.secret_key = _secret

# --------------------------------------------------------------------------
# CREDENZIALI GODMODE: solo da variabili d'ambiente, mai nel codice.
#   GODMODE_USER           nome utente
#   GODMODE_PASSWORD_HASH  hash werkzeug (consigliato), oppure
#   GODMODE_PASSWORD       password in chiaro (solo se l'hash non è disponibile)
# Per generare l'hash:
#   python -c "from werkzeug.security import generate_password_hash as g; print(g('LA_TUA_PASSWORD'))"
# --------------------------------------------------------------------------
GODMODE_USER = os.environ.get("GODMODE_USER", "").strip()
GODMODE_HASH = os.environ.get("GODMODE_PASSWORD_HASH") or os.environ.get("GODMODE_HASH", "")
GODMODE_PLAIN = os.environ.get("GODMODE_PASSWORD", "")
GODMODE_ENABLED = bool(GODMODE_USER and (GODMODE_HASH or GODMODE_PLAIN))
if not GODMODE_ENABLED:
    logger.warning("GodMode disattivata: imposta GODMODE_USER e GODMODE_PASSWORD_HASH (o GODMODE_PASSWORD).")

ALLOWED_OPEN_DATA_EXT = {"json", "csv", "tsv", "txt"}
ALLOWED_EMICICLO_EXT = {"html", "htm", "svg", "json", "txt", "xml"}
MAX_FIELD_LEN = 300


# --------------------------------------------------------------------------
# ACCESSO AI DATI (cache in memoria invalidata dalla data di modifica del file)
# --------------------------------------------------------------------------
def _normalize_deputy(d: dict, idx: int) -> dict:
    """Riporta qualunque formato (anche legacy) ai campi canonici usati dal frontend."""
    cognome = str(d.get("cognome") or "").strip()
    nome = str(d.get("nome") or "").strip()
    name = str(d.get("name") or d.get("full_name") or f"{cognome} {nome}").strip()
    if not cognome and name:
        cognome, _, nome = name.partition(" ")

    group = bdc.clean_group_name(str(d.get("group") or d.get("gruppo") or "MISTO"))
    simple = d.get("simple_group") if d.get("simple_group") in bdc.SIMPLE_GROUPS else bdc.parse_simple_group(group)

    raw_gender = str(d.get("gender") or d.get("genere") or d.get("sesso") or "").strip().lower()
    gender = "female" if raw_gender in ("female", "femmina", "f", "donna") else "male"

    committees = d.get("committees") or d.get("commissioni") or []
    if isinstance(committees, str):
        committees = [c.strip() for c in committees.split(",") if c.strip()]

    seat = str(d.get("seat") or d.get("seggio") or d.get("posto") or "").strip()
    ceased = d.get("status") == "cessato" or d.get("cessato") is True

    return {
        "id": str(d.get("id") or f"dep_{idx}"),
        "name": name,
        "cognome": cognome,
        "nome": nome,
        "photo_url": str(d.get("photo_url") or d.get("foto") or d.get("image_url") or "").replace("http://", "https://"),
        "group": group,
        "simple_group": simple,
        "status": "cessato" if ceased else "in_carica",
        "gender": gender,
        "constituency": str(d.get("constituency") or d.get("circoscrizione") or d.get("collegio") or ND),
        "committees": [str(c) for c in committees],
        "seat": ND if ceased or seat in ("", "None", "null") else seat,
    }


class DataStore:
    def __init__(self, path: str) -> None:
        self.path = path
        self.lock = threading.RLock()
        self._mtime: Optional[float] = None
        self._deputies: list[dict] = []
        self._committees: list[str] = []
        self._updated_at: Optional[str] = None

    def _reload_if_needed(self) -> None:
        try:
            mtime = os.path.getmtime(self.path)
        except OSError:
            self._mtime, self._deputies, self._committees = None, [], []
            return
        if mtime == self._mtime:
            return
        try:
            raw = bdc.load_cache(self.path)
        except (OSError, ValueError) as e:
            logger.error("Cache illeggibile (%s): continuo con i dati in memoria.", e)
            return
        self._deputies = [_normalize_deputy(d, i) for i, d in enumerate(raw.get("deputies", []))]
        self._committees = bdc.sort_committees(
            list(raw.get("committees", [])) + [c for d in self._deputies for c in d["committees"]]
        )
        self._updated_at = raw.get("updated_at")
        self._mtime = mtime
        logger.info("Cache caricata: %d deputati.", len(self._deputies))

    def snapshot(self) -> tuple[list[dict], list[str], Optional[str]]:
        with self.lock:
            self._reload_if_needed()
            return self._deputies, self._committees, self._updated_at

    def save(self, deputies: list[dict]) -> None:
        with self.lock:
            data = {
                "updated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                "deputies": deputies,
                "committees": bdc.sort_committees(c for d in deputies for c in d.get("committees", [])),
            }
            bdc.atomic_write_json(self.path, data)
            bdc.sync_seggi(deputies, SEGGI_FILE)
            self._mtime = None


store = DataStore(CACHE_FILE)


def _valid_seat_ids() -> set[str]:
    try:
        with open(SEGGI_FILE, "r", encoding="utf-8-sig") as f:
            return {str(s.get("id")) for s in json.load(f)}
    except (OSError, ValueError):
        return set()


# --------------------------------------------------------------------------
# HEADER E SICUREZZA
# --------------------------------------------------------------------------
@app.after_request
def add_headers(response):
    if request.path.startswith("/static/") or request.path == "/service-worker.js":
        response.headers["Cache-Control"] = "no-cache"  # rivalidazione via ETag: 304 se invariato
    else:
        response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


def godmode_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if not session.get("godmode_active"):
            return jsonify({"error": "Accesso negato. Attiva prima la GodMode."}), 403
        return f(*args, **kwargs)
    return decorated


_login_attempts: dict[str, deque] = defaultdict(deque)
_LOGIN_WINDOW_S, _LOGIN_MAX_ATTEMPTS = 15 * 60, 8


def _too_many_attempts(ip: str) -> bool:
    now = time.monotonic()
    q = _login_attempts[ip]
    while q and now - q[0] > _LOGIN_WINDOW_S:
        q.popleft()
    return len(q) >= _LOGIN_MAX_ATTEMPTS


def _check_credentials(username: str, password: str) -> bool:
    if not GODMODE_ENABLED or not secrets.compare_digest(username, GODMODE_USER):
        return False
    if GODMODE_HASH:
        return check_password_hash(GODMODE_HASH, password)
    return secrets.compare_digest(password, GODMODE_PLAIN)


def _ext(filename: str) -> str:
    return filename.rsplit(".", 1)[-1].lower() if "." in filename else ""


# --------------------------------------------------------------------------
# ROUTE PUBBLICHE
# --------------------------------------------------------------------------
@app.route("/")
def index():
    return render_template(
        "training.html", sparql_query=bdc.SPARQL_QUERY, sparql_query_committees=bdc.SPARQL_QUERY_COMMITTEES
    )


@app.route("/emiciclo")
def mappa_moderna():
    return render_template("emiciclo_moderno.html")


@app.route("/service-worker.js")
def service_worker():
    resp = send_from_directory(BASE_DIR, "service-worker.js", mimetype="application/javascript")
    resp.headers["Service-Worker-Allowed"] = "/"
    return resp


@app.route("/manifest.json")
def manifest():
    return send_from_directory(STATIC_DIR, "manifest.json")


@app.route("/data_cache.json")
def serve_data_cache():
    deputies, committees, updated_at = store.snapshot()
    return jsonify({"updated_at": updated_at, "deputies": deputies, "committees": committees})


@app.route("/api/deputies")
def get_deputies():
    return jsonify(store.snapshot()[0])


@app.route("/api/groups")
def get_groups():
    present = {d["simple_group"] for d in store.snapshot()[0]}
    return jsonify(["Tutti"] + [g for g in bdc.SIMPLE_GROUPS if g in present])


@app.route("/api/meta")
def get_meta():
    """Dati riassuntivi per l'area di amministrazione e la schermata iniziale."""
    deputies, committees, updated_at = store.snapshot()
    in_carica = [d for d in deputies if d.get("status") != "cessato"]
    return jsonify({
        "updated_at": updated_at,
        "deputati_in_carica": len(in_carica),
        "con_seggio": sum(1 for d in in_carica if str(d.get("seat") or bdc.ND) != bdc.ND),
        "gruppi": len({d.get("group") for d in in_carica if d.get("group")}),
        "commissioni": len(committees),
    })


@app.route("/api/committees")
def get_committees():
    return jsonify(["Tutte"] + store.snapshot()[1])


# --------------------------------------------------------------------------
# GODMODE: AUTENTICAZIONE
# --------------------------------------------------------------------------
@app.route("/api/godmode/status", methods=["GET"])
def godmode_status():
    return jsonify({"authenticated": bool(session.get("godmode_active")), "enabled": GODMODE_ENABLED})


@app.route("/api/godmode/login", methods=["POST"])
def godmode_login():
    if not GODMODE_ENABLED:
        return jsonify({"error": "GodMode non configurata sul server (variabili d'ambiente mancanti)."}), 503
    ip = request.headers.get("X-Forwarded-For", request.remote_addr or "?").split(",")[0].strip()
    if _too_many_attempts(ip):
        return jsonify({"error": "Troppi tentativi. Riprova tra qualche minuto."}), 429

    payload = request.get_json(silent=True) or {}
    username = str(payload.get("username", "")).strip()
    password = str(payload.get("password", ""))
    if _check_credentials(username, password):
        _login_attempts.pop(ip, None)
        session.clear()
        session["godmode_active"] = True
        session.permanent = True
        return jsonify({"success": True, "message": "GodMode attivata con successo."})

    _login_attempts[ip].append(time.monotonic())
    return jsonify({"error": "Credenziali non valide."}), 403


@app.route("/api/godmode/logout", methods=["POST"])
def godmode_logout():
    session.pop("godmode_active", None)
    return jsonify({"success": True})


# --------------------------------------------------------------------------
# GODMODE: MODIFICA SINGOLO DEPUTATO
# --------------------------------------------------------------------------
def _text(payload: dict, key: str, default: str = "") -> str:
    return str(payload.get(key, default) if payload.get(key) is not None else default).strip()[:MAX_FIELD_LEN]


def _apply_edit(target: dict, payload: dict, deputies: list[dict]) -> Optional[str]:
    """Applica il payload al deputato. Restituisce un messaggio d'errore o None."""
    if "cognome" in payload or "nome" in payload:
        cognome = _text(payload, "cognome", target["cognome"])
        nome = _text(payload, "nome", target["nome"])
        if not cognome:
            return "Il cognome è obbligatorio."
        target.update(cognome=cognome, nome=nome, name=f"{cognome} {nome}".strip())

    if "gender" in payload:
        target["gender"] = "female" if _text(payload, "gender").lower() in ("female", "f", "donna") else "male"

    if "group" in payload or "simple_group" in payload:
        simple = _text(payload, "simple_group")
        group = _text(payload, "group") or simple or target["group"]
        target["group"] = bdc.clean_group_name(group)
        target["simple_group"] = simple if simple in bdc.SIMPLE_GROUPS else bdc.parse_simple_group(target["group"])

    if "status" in payload:
        target["status"] = "cessato" if _text(payload, "status") == "cessato" else "in_carica"

    if "seat" in payload:
        seat = _text(payload, "seat").upper()
        if seat in ("", "N/D", "ND", "NONE", "NULL"):
            seat = ND
        else:
            if not seat.isdigit():
                return "Il seggio deve essere un numero (o N/D)."
            seat = str(int(seat))
            valid = _valid_seat_ids()
            if valid and seat not in valid:
                return f"Il seggio {seat} non esiste nella mappa dell'emiciclo."
        target["seat"] = seat
    if target["status"] == "cessato":
        target["seat"] = ND
    if target["seat"] != ND:  # libera il seggio se occupato da un altro deputato
        for other in deputies:
            if other is not target and other.get("seat") == target["seat"]:
                other["seat"] = ND

    if "committees" in payload:
        raw = payload["committees"]
        items = raw.replace(";", ",").split(",") if isinstance(raw, str) else raw if isinstance(raw, list) else []
        target["committees"] = bdc.sort_committees(str(c)[:MAX_FIELD_LEN] for c in items)

    if "constituency" in payload:
        target["constituency"] = _text(payload, "constituency") or ND

    if "photo_url" in payload:
        url = _text(payload, "photo_url").replace("http://", "https://")
        if url and not url.startswith("https://"):
            return "L'URL della foto deve iniziare con https://"
        target["photo_url"] = url
    return None


@app.route("/api/godmode/deputy", methods=["PUT"])
@godmode_required
def godmode_update_deputy():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "Payload JSON mancante."}), 400
    lookup_key = _text(payload, "lookup_key")
    if not lookup_key:
        return jsonify({"error": "Identificativo deputato (lookup_key) mancante."}), 400

    with store.lock:
        deputies = [dict(d) for d in store.snapshot()[0]]
        target = next((d for d in deputies if d["id"] == lookup_key), None) \
            or next((d for d in deputies if d["name"] == lookup_key), None)
        if target is None:
            return jsonify({"error": "Deputato non trovato nel database."}), 404

        error = _apply_edit(target, payload, deputies)
        if error:
            return jsonify({"error": error}), 400
        try:
            store.save(deputies)
        except OSError:
            logger.exception("Errore salvataggio GodMode")
            return jsonify({"error": "Errore durante il salvataggio su disco."}), 500

    return jsonify({
        "success": True,
        "message": f"Attributi di {target['name']} salvati con successo!",
        "deputy": target,
    })


# --------------------------------------------------------------------------
# GODMODE: AGGIORNAMENTO DATABASE (upload manuale o download automatico)
# --------------------------------------------------------------------------
@app.route("/api/update_cache", methods=["POST"])
@godmode_required
def update_cache():
    open_data_file = request.files.get("open_data")
    emiciclo_file = request.files.get("emiciclo_data")
    committees_file = request.files.get("committees_data")
    if not open_data_file or not open_data_file.filename:
        return jsonify({"error": "Seleziona il file Open Data (JSON/CSV della query SPARQL)."}), 400
    if _ext(open_data_file.filename) not in ALLOWED_OPEN_DATA_EXT:
        return jsonify({"error": "Il file Open Data deve essere .json o .csv."}), 415
    has_committees = bool(committees_file and committees_file.filename)
    if has_committees and _ext(committees_file.filename) not in ALLOWED_OPEN_DATA_EXT:
        return jsonify({"error": "Il file Commissioni deve essere .json o .csv."}), 415
    has_emiciclo = bool(emiciclo_file and emiciclo_file.filename)
    if has_emiciclo and _ext(emiciclo_file.filename) not in ALLOWED_EMICICLO_EXT:
        return jsonify({"error": "Il file Emiciclo deve essere .html, .htm, .svg o .json."}), 415

    with tempfile.TemporaryDirectory() as tmp:
        od_path = os.path.join(tmp, "open_data")
        open_data_file.save(od_path)
        em_text = None
        committees_text = None
        if has_committees:
            c_path = os.path.join(tmp, "committees")
            committees_file.save(c_path)
            committees_text = bdc.read_text_file(c_path)
        if has_emiciclo:
            em_path = os.path.join(tmp, "emiciclo")
            emiciclo_file.save(em_path)
            em_text = bdc.read_text_file(em_path)
        try:
            with store.lock:
                summary = bdc.update_from_texts(
                    bdc.read_text_file(od_path), em_text, CACHE_FILE, SEGGI_FILE, committees_text
                )
        except bdc.DataFormatError as e:
            return jsonify({"error": str(e)}), 422
        except Exception:
            logger.exception("Errore generazione cache")
            return jsonify({"error": "Errore interno nell'elaborazione dei file."}), 500

    return jsonify({"success": True, "message": _summary_message(summary), "summary": summary})


def _summary_message(summary: dict) -> str:
    msg = (f"Cache aggiornata: {summary['deputati_in_carica']} deputati in carica, "
           f"{summary['con_seggio']} con seggio.")
    if summary["senza_seggio"]:
        msg += f" Senza seggio: {', '.join(summary['senza_seggio'][:10])}"
        if len(summary["senza_seggio"]) > 10:
            msg += f" e altri {len(summary['senza_seggio']) - 10}"
        msg += "."
    if summary.get("commissioni_mantenute"):
        msg += " Commissioni non presenti nei nuovi dati: mantenute quelle precedenti."
    if summary.get("avviso"):
        msg += " " + summary["avviso"]
    return msg


def _write_status(status: dict) -> None:
    status["timestamp"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    bdc.atomic_write_json(UPDATE_STATUS_FILE, status)


def _read_status() -> dict:
    try:
        with open(UPDATE_STATUS_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {"state": "idle"}


_auto_update_lock = threading.Lock()


def _update_running_elsewhere() -> bool:
    """Con più worker gunicorn il lock in memoria non basta: controlliamo anche il file di stato (max 10 min)."""
    if _read_status().get("state") != "running":
        return False
    try:
        return time.time() - os.path.getmtime(UPDATE_STATUS_FILE) < 600
    except OSError:
        return False


def _run_auto_update() -> None:
    try:
        with store.lock:
            summary = bdc.auto_update(CACHE_FILE, SEGGI_FILE)
        _write_status({"state": "done", "message": _summary_message(summary), "summary": summary})
    except Exception as e:
        logger.exception("Aggiornamento automatico fallito")
        _write_status({"state": "error", "message": f"Aggiornamento automatico fallito: {e}"})
    finally:
        _auto_update_lock.release()


@app.route("/api/godmode/auto_update", methods=["GET", "POST"])
@godmode_required
def godmode_auto_update():
    if request.method == "GET":
        return jsonify(_read_status())
    if _update_running_elsewhere() or not _auto_update_lock.acquire(blocking=False):
        return jsonify({"error": "Aggiornamento già in corso."}), 409
    _write_status({"state": "running", "message": "Download dai server della Camera in corso..."})
    threading.Thread(target=_run_auto_update, daemon=True).start()
    return jsonify({"success": True, "state": "running"}), 202


@app.errorhandler(413)
def too_large(_e):
    return jsonify({"error": "File troppo grande (massimo 15 MB)."}), 413


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=os.environ.get("FLASK_DEBUG") == "1")
