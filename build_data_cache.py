"""
Costruzione e manutenzione della cache dati di ImparaDeputato.

Uso da riga di comando:
    python build_data_cache.py                      # scarica i dataset della Camera (dati.camera.it/it/download) e aggiorna
    python build_data_cache.py --dumps-dir cartella # usa dataset già scaricati (zip)
    python build_data_cache.py --open-data q.json --emiciclo pagina.html   # usa file locali
    python build_data_cache.py --sync-seggi         # riallinea solo static/seggi.json alla cache

Il modulo è usato anche da training_app.py (upload manuale e aggiornamento automatico da GodMode).
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import logging
import os
import re
import tempfile
import time
import unicodedata
import zipfile
from datetime import datetime, timezone
from typing import Any, Iterable, Optional

logger = logging.getLogger(__name__)

# --------------------------------------------------------------------------
# CONFIGURAZIONE
# --------------------------------------------------------------------------
LEGISLATURA = 19
SPARQL_ENDPOINT = "https://dati.camera.it/sparql"
URL_EMICICLO = "https://www.camera.it/deputati/"
URL_ELENCO_DEPUTATI = "https://www.camera.it/deputati/ws/elenco_deputati?_format=json&leg=%d" % LEGISLATURA
DUMP_BASE_URL = "https://dati.camera.it/ocd/dump/"
DATASET_DESCRIPTOR_URL = "https://dati.camera.it/dataset/{id}.xml"
# Dataset "in triple" (N-Triples in uno zip) del portale dati.camera.it/it/download:
#   chiave -> (id dataset sul portale, nome del file dump di default)
DUMP_DATASETS = {
    "deputati": (5220, f"deputato-{LEGISLATURA}"),         # anagrafica, sesso, uffici/commissioni
    "mandati": (5221, f"mandatoCamera-{LEGISLATURA}"),     # fine mandato (deputati cessati)
    "elezioni": (5222, f"elezione-{LEGISLATURA}"),         # collegio/circoscrizione
    "organi": (None, f"organo-{LEGISLATURA}"),             # titoli delle commissioni
    "gruppi": (5218, f"gruppoParlamentare-{LEGISLATURA}"), # gruppi parlamentari (informativo)
}
PHOTO_URL_TEMPLATE = (
    "https://documenti.camera.it/_dati/leg{leg}/schededeputatinuovosito/fotoDefinitivo/big/d{pid}.jpg"
)
ND = "N/D"
HTTP_TIMEOUT = 120
RETRY_DELAYS = (10, 30, 60, 120)          # secondi di attesa tra un tentativo e il successivo
RETRY_STATUS = {408, 425, 429, 500, 502, 503, 504}
USER_AGENT = "Mozilla/5.0 (compatible; ImparaDeputato/2.0)"

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_CACHE_FILE = os.path.join(BASE_DIR, "data_cache.json")
DEFAULT_SEGGI_FILE = os.path.join(BASE_DIR, "static", "seggi.json")

SIMPLE_GROUPS = (
    "Fratelli d'Italia",
    "Partito Democratico",
    "Lega - Salvini Premier",
    "Movimento 5 Stelle",
    "Forza Italia",
    "Azione - Italia Viva",
    "Alleanza Verdi e Sinistra",
    "Noi Moderati",
    "Gruppo Misto",
)

_SPARQL_PREFIXES = """PREFIX ocd: <http://dati.camera.it/ocd/>
PREFIX dc: <http://purl.org/dc/elements/1.1/>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>
"""
_LEG_URI = "<http://dati.camera.it/ocd/legislatura.rdf/repubblica_%d>" % LEGISLATURA

# Query 1: anagrafica + collegio + gruppo (leggera, senza OPTIONAL: struttura degli esempi ufficiali di dati.camera.it)
SPARQL_QUERY = _SPARQL_PREFIXES + """SELECT DISTINCT ?persona ?cognome ?nome ?genere ?collegio ?nomeGruppo
WHERE {
  ?persona ocd:rif_mandatoCamera ?mandato; a foaf:Person.
  ?d a ocd:deputato; ocd:aderisce ?aderisce;
     ocd:rif_leg %(leg)s;
     ocd:rif_mandatoCamera ?mandato.
  ?d foaf:surname ?cognome; foaf:gender ?genere; foaf:firstName ?nome.
  ?mandato ocd:rif_elezione ?elezione.
  MINUS { ?mandato ocd:endDate ?fineMandato. }
  ?elezione dc:coverage ?collegio.
  ?aderisce ocd:rif_gruppoParlamentare ?gruppo.
  ?gruppo dc:title ?nomeGruppo.
  MINUS { ?aderisce ocd:endDate ?fineAdesione }
}""" % {"leg": _LEG_URI}

# Query gruppi: solo persona + gruppo di adesione in corso (i dataset in triple non contengono i gruppi dei deputati)
SPARQL_QUERY_GROUPS = _SPARQL_PREFIXES + """SELECT DISTINCT ?persona ?nomeGruppo
WHERE {
  ?persona ocd:rif_mandatoCamera ?mandato; a foaf:Person.
  ?d a ocd:deputato; ocd:aderisce ?aderisce;
     ocd:rif_leg %(leg)s;
     ocd:rif_mandatoCamera ?mandato.
  MINUS { ?mandato ocd:endDate ?fineMandato. }
  ?aderisce ocd:rif_gruppoParlamentare ?gruppo.
  ?gruppo dc:title ?nomeGruppo.
  MINUS { ?aderisce ocd:endDate ?fineAdesione }
}""" % {"leg": _LEG_URI}

# Query 2: commissioni (separata: è la parte più pesante e può fallire senza bloccare l'aggiornamento)
SPARQL_QUERY_COMMITTEES = _SPARQL_PREFIXES + """SELECT DISTINCT ?persona ?commissione
WHERE {
  ?persona ocd:rif_mandatoCamera ?mandato; a foaf:Person.
  ?d a ocd:deputato; ocd:rif_leg %(leg)s;
     ocd:rif_mandatoCamera ?mandato;
     ocd:membro ?membro.
  MINUS { ?mandato ocd:endDate ?fineMandato. }
  ?membro ocd:rif_organo ?organo.
  ?organo dc:title ?commissione.
  MINUS { ?membro ocd:endDate ?fineMembership }
}""" % {"leg": _LEG_URI}


class DataFormatError(ValueError):
    """Il file fornito non è in un formato riconosciuto."""


# --------------------------------------------------------------------------
# UTILITÀ GENERICHE
# --------------------------------------------------------------------------
def read_text_file(path: str) -> str:
    """Legge un file di testo gestendo BOM e codifiche Windows (pagine salvate dal browser)."""
    with open(path, "rb") as f:
        raw = f.read()
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace")


def atomic_write_json(path: str, data: Any, indent: int = 2) -> None:
    """Scrittura atomica: il file non resta mai a metà in caso di crash o richieste concorrenti."""
    fd, tmp_path = tempfile.mkstemp(dir=os.path.dirname(path) or ".", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=indent)
        os.replace(tmp_path, path)
    except BaseException:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
        raise


def fold(text: str) -> str:
    """Maiuscolo, senza accenti, apostrofi tipografici unificati."""
    text = unicodedata.normalize("NFKD", text or "")
    text = "".join(c for c in text if not unicodedata.combining(c))
    return text.replace("’", "'").replace("`", "'").upper()


def name_tokens(text: str) -> list[str]:
    return re.findall(r"[A-Z0-9]+", fold(text))


def nice_case(text: str) -> str:
    """'DE LUCA' -> 'De Luca', "D'ORSO" -> "D'Orso"; i nomi già in maiuscolo/minuscolo misto restano invariati."""
    text = (text or "").strip()
    if not text:
        return ""
    if text != text.upper() and text != text.lower():
        return text  # già in maiuscolo/minuscolo misto: rispettiamo la grafia originale
    return re.sub(r"[^\W\d_]+", lambda m: m.group(0)[0].upper() + m.group(0)[1:].lower(), text)


def clean_group_name(raw: str) -> str:
    """Rimuove la data di adesione: 'MOVIMENTO 5 STELLE (M5S) (18.10.2022' -> 'MOVIMENTO 5 STELLE (M5S)'."""
    g = (raw or "").strip()
    g = re.sub(r"\s*\(\s*\d{1,2}\.\d{1,2}\.\d{4}\s*\)?\s*$", "", g)
    return g.strip() or "MISTO"


def parse_simple_group(gruppo: str) -> str:
    """Mappa il nome ufficiale del gruppo sulle opzioni usate dai filtri del frontend."""
    g = fold(gruppo)
    if "5 STELLE" in g or re.search(r"\bM5S\b", g):
        return "Movimento 5 Stelle"
    if "FRATELLI D'ITALIA" in g or re.search(r"\bFDI\b", g):
        return "Fratelli d'Italia"
    if "PARTITO DEMOCRATICO" in g or re.search(r"\bPD(-IDP)?\b", g):
        return "Partito Democratico"
    if re.search(r"\bLEGA\b", g):
        return "Lega - Salvini Premier"
    if "FORZA ITALIA" in g or re.search(r"\bFI-PPE\b", g):
        return "Forza Italia"
    if "AZIONE" in g or "ITALIA VIVA" in g or "RENEW" in g:
        return "Azione - Italia Viva"
    if ("VERDI" in g and "SINISTRA" in g) or re.search(r"\bAVS\b", g):
        return "Alleanza Verdi e Sinistra"
    if "MODERATI" in g:
        return "Noi Moderati"
    return "Gruppo Misto"


def group_code(group: str, simple_group: Optional[str] = None) -> str:
    """Codice colore usato da templates/emiciclo_moderno.html (classi CSS .c-XXX)."""
    g = fold(group)
    if "AZIONE" in g:
        return "AZ-PER"
    if "ITALIA VIVA" in g:
        return "IVICRE"
    simple = simple_group or parse_simple_group(group)
    return {
        "Fratelli d'Italia": "FDI",
        "Partito Democratico": "PD-IDP",
        "Lega - Salvini Premier": "LEGA",
        "Movimento 5 Stelle": "M5S",
        "Forza Italia": "FI-PPE",
        "Azione - Italia Viva": "AZ-PER",
        "Alleanza Verdi e Sinistra": "AVS",
        "Noi Moderati": "NM-M-C",
    }.get(simple, "Misto")


_ROMAN = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100}


def _roman_to_int(s: str) -> int:
    total, prev = 0, 0
    for ch in reversed(s):
        v = _ROMAN[ch]
        total = total - v if v < prev else total + v
        prev = max(prev, v)
    return total


def sort_committees(names: Iterable[str]) -> list[str]:
    """Commissioni permanenti (I, II, ... XIV in ordine numerico) prima, poi bicamerali, giunte, inchiesta, altro."""
    roman_re = re.compile(r"^([IVXLC]+)\s+COMMISSIONE\b")

    def key(name: str):
        up = fold(name)
        m = roman_re.match(up)
        if m:
            return (0, _roman_to_int(m.group(1)), up)
        if up.startswith("COMMISSIONE BICAMERALE"):
            return (1, 0, up)
        if up.startswith("GIUNTA"):
            return (2, 0, up)
        if "INCHIESTA" in up:
            return (3, 0, up)
        return (4, 0, up)

    unique = {n.strip() for n in names if n and n.strip()}
    return sorted(unique, key=key)


def _extract_person_id(*uris: str) -> str:
    for uri in uris:
        m = re.search(r"[/#][pd](\d{3,})(?:_\d+)?/?$", uri or "")
        if m:
            return m.group(1)
    return ""


# --------------------------------------------------------------------------
# PARSING OPEN DATA (risultato query SPARQL in JSON o CSV)
# --------------------------------------------------------------------------
def _rows_from_open_data(text: str) -> list[dict[str, str]]:
    stripped = text.lstrip("\ufeff \t\r\n")
    if stripped.startswith("{") or stripped.startswith("["):
        try:
            data = json.loads(stripped)
        except json.JSONDecodeError as e:
            raise DataFormatError(f"JSON non valido (riga {e.lineno}, colonna {e.colno}).") from e

        if isinstance(data, dict) and "results" in data:
            bindings = (data.get("results") or {}).get("bindings") or []
        elif isinstance(data, list):
            bindings = data
        else:
            raise DataFormatError("JSON valido ma non è un risultato SPARQL (manca 'results.bindings').")

        rows = []
        for b in bindings:
            if not isinstance(b, dict):
                continue
            row = {}
            for k, v in b.items():
                row[k] = (v.get("value", "") if isinstance(v, dict) else str(v or "")).strip()
            rows.append(row)
        return rows

    # CSV / TSV esportato dall'endpoint SPARQL
    try:
        dialect = csv.Sniffer().sniff(stripped[:4096], delimiters=",;\t")
    except csv.Error:
        dialect = csv.excel
    reader = csv.DictReader(io.StringIO(stripped), dialect=dialect)
    if not reader.fieldnames or not {"cognome", "nome"} <= {f.strip() for f in reader.fieldnames}:
        raise DataFormatError("File non riconosciuto: serve il JSON (o CSV) della query SPARQL con le colonne cognome/nome.")
    return [{(k or "").strip(): (v or "").strip() for k, v in r.items()} for r in reader]


def parse_open_data(text: str, legislatura: int = LEGISLATURA) -> list[dict]:
    """Converte le righe SPARQL (una per commissione) in un deputato per persona."""
    rows = _rows_from_open_data(text)
    deputies: dict[str, dict] = {}

    for row in rows:
        cognome = nice_case(row.get("cognome", ""))
        nome = nice_case(row.get("nome", ""))
        if not cognome and not nome:
            continue
        pid = _extract_person_id(row.get("persona", ""), row.get("d", ""))
        full_name = f"{cognome} {nome}".strip()
        key = pid or fold(full_name)

        dep = deputies.get(key)
        if dep is None:
            genere = row.get("genere", "").strip().lower()
            dep = deputies[key] = {
                "id": pid or key,
                "name": full_name,
                "cognome": cognome,
                "nome": nome,
                "photo_url": PHOTO_URL_TEMPLATE.format(leg=legislatura, pid=pid) if pid else "",
                "group": "",
                "simple_group": "Gruppo Misto",
                "status": "in_carica",
                "gender": "female" if genere.startswith("f") else "male",
                "constituency": row.get("collegio", "") or ND,
                "committees": set(),
                "seat": ND,
            }

        gruppo = row.get("nomeGruppo", "")
        if gruppo and not dep["group"]:
            dep["group"] = clean_group_name(gruppo)
            dep["simple_group"] = parse_simple_group(dep["group"])
        if dep["constituency"] == ND and row.get("collegio"):
            dep["constituency"] = row["collegio"]
        if row.get("commissione"):
            dep["committees"].add(row["commissione"].strip())

    result = []
    for dep in deputies.values():
        dep["group"] = dep["group"] or "MISTO"
        dep["committees"] = sort_committees(dep["committees"])
        result.append(dep)

    if not result:
        raise DataFormatError("Nessun deputato trovato nel file open data.")
    return result


def apply_committees(deputies: list[dict], text: str) -> int:
    """Assegna le commissioni (risultato della query 2: persona, commissione) ai deputati, per ID persona."""
    by_id = {d["id"]: d for d in deputies}
    found: dict[str, set] = {}
    for row in _rows_from_open_data(text):
        pid = _extract_person_id(row.get("persona", ""), row.get("d", ""))
        if pid in by_id and row.get("commissione"):
            found.setdefault(pid, set()).add(row["commissione"].strip())
    for pid, comms in found.items():
        by_id[pid]["committees"] = sort_committees(comms)
    return len(found)


# --------------------------------------------------------------------------
# PARSING DATASET "IN TRIPLE" (dump N-Triples di dati.camera.it/it/download)
# --------------------------------------------------------------------------
_NT_LINE_RE = re.compile(r'^<([^>]*)>\s+<([^>]*)>\s+(<[^>]*>|"(?:[^"\\]|\\.)*"(?:\^\^<[^>]*>|@[\w-]+)?|_:\S+)\s*\.\s*$')
_NT_ESCAPE_RE = re.compile(r"\\(u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|.)")
_NT_SIMPLE_ESCAPES = {"t": "\t", "n": "\n", "r": "\r", "b": "\b", "f": "\f", '"': '"', "'": "'", "\\": "\\"}


def _nt_unescape(value: str) -> str:
    def repl(m: re.Match) -> str:
        e = m.group(1)
        if e[0] in "uU" and len(e) > 1:
            return chr(int(e[1:], 16))
        return _NT_SIMPLE_ESCAPES.get(e, e)
    return _NT_ESCAPE_RE.sub(repl, value) if "\\" in value else value


def iter_triples(text: str) -> Iterable[tuple[str, str, str]]:
    """Genera (soggetto, predicato, oggetto) da un file N-Triples; i nodi anonimi e le righe malformate sono ignorati."""
    for raw in text.splitlines():
        line = raw.strip().lstrip("\ufeff")
        if not line or line.startswith("#"):
            continue
        m = _NT_LINE_RE.match(line)
        if not m:
            continue
        subj, pred, obj = m.groups()
        if obj.startswith("_:"):
            continue
        if obj.startswith("<"):
            obj = obj[1:-1]
        else:
            end = obj.rfind('"')
            obj = _nt_unescape(obj[1:end])
        yield subj, pred, obj


def _local(uri: str) -> str:
    return re.split(r"[/#]", uri.rstrip("/"))[-1]


def _index_triples(text: str) -> dict[str, dict[str, list[str]]]:
    index: dict[str, dict[str, list[str]]] = {}
    for s, p, o in iter_triples(text):
        index.setdefault(s, {}).setdefault(_local(p), []).append(o)
    return index


def _first(props: dict[str, list[str]], key: str) -> str:
    vals = props.get(key)
    return (vals[0] if vals else "").strip()


def dump_text_from_bytes(data: bytes) -> str:
    """Contenuto testuale di un dump: accetta lo zip scaricato dalla Camera oppure un file .rdf/.nt già estratto."""
    if data[:2] == b"PK":
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                names = [n for n in z.namelist() if not n.endswith("/")]
                if not names:
                    raise DataFormatError("Lo zip scaricato è vuoto.")
                return "\n".join(z.read(n).decode("utf-8-sig", errors="replace") for n in names)
        except zipfile.BadZipFile as e:
            raise DataFormatError("File zip non valido.") from e
    return data.decode("utf-8-sig", errors="replace")


def parse_organi_dump(text: str) -> dict[str, str]:
    """{id organo: titolo} per gli organi ancora attivi (senza data di fine)."""
    organs: dict[str, str] = {}
    for subj, props in _index_triples(text).items():
        m = re.search(r"/o\d+_(\d+)$", subj)
        if not m or props.get("endDate"):
            continue
        title = _first(props, "title") or _first(props, "label")
        if title:
            organs[m.group(1)] = title.strip()
    return organs


def parse_mandati_dump(text: str) -> tuple[set[str], set[str]]:
    """(ID con mandato in corso, ID con mandato terminato)."""
    active: set[str] = set()
    ended: set[str] = set()
    for subj, props in _index_triples(text).items():
        m = re.search(r"/mc\d+_(\d+)_\d+$", subj)
        if not m:
            continue
        (ended if props.get("endDate") else active).add(m.group(1))
    return active, ended - active


def parse_elezioni_dump(text: str) -> dict[str, str]:
    """{id persona: collegio/circoscrizione} (per più elezioni vale l'ultima)."""
    found: dict[str, str] = {}
    index = _index_triples(text)
    for subj in sorted(index):
        m = re.search(r"/e\d+_(\d+)_\d+$", subj)
        cov = _first(index[subj], "coverage")
        if m and cov:
            found[m.group(1)] = cov
    return found


def parse_deputati_dump(
    text: str,
    organs: Optional[dict[str, str]] = None,
    active_ids: Optional[set[str]] = None,
    ended_ids: Optional[set[str]] = None,
    constituencies: Optional[dict[str, str]] = None,
    legislatura: int = LEGISLATURA,
) -> list[dict]:
    """
    Costruisce l'elenco dei deputati dal dataset 'Deputati della XIX Legislatura' (+ mandati, elezioni, organi).
    Il gruppo parlamentare NON è nel dump (è in un nodo anonimo): resta vuoto e viene completato dopo.
    """
    organs = organs or {}
    ended_ids = ended_ids or set()
    constituencies = constituencies or {}
    deputies: list[dict] = []
    for subj, props in _index_triples(text).items():
        m = re.search(r"/d(\d+)_(\d+)$", subj)
        if not m or int(m.group(2)) != legislatura:
            continue
        pid = m.group(1)
        cognome = nice_case(_first(props, "surname"))
        nome = nice_case(_first(props, "firstName"))
        if not cognome and not nome:
            continue
        if pid in ended_ids:
            continue
        if active_ids is not None and pid not in active_ids:
            continue
        committees: set[str] = set()
        ended_committees: set[str] = set()
        for uri in props.get("rif_ufficioParlamentare", []):
            um = re.search(r"/up\d+_(\d+)_(\d+)_\d+_\d+_([0-9]+|null)$", uri)
            if um and um.group(1) == pid and um.group(2) in organs:
                (committees if um.group(3) == "null" else ended_committees).add(organs[um.group(2)])
        ended_committees -= committees
        gender = _first(props, "gender").lower()
        deputies.append({
            "id": pid,
            "name": f"{cognome} {nome}".strip(),
            "cognome": cognome,
            "nome": nome,
            "photo_url": PHOTO_URL_TEMPLATE.format(leg=legislatura, pid=pid),
            "group": "",
            "simple_group": "Gruppo Misto",
            "status": "in_carica",
            "gender": "female" if gender.startswith("f") else "male",
            "constituency": constituencies.get(pid, "") or ND,
            "committees": sort_committees(committees),
            "seat": ND,
            "_committees_ended": sorted(ended_committees),
        })
    if not deputies:
        raise DataFormatError("Nessun deputato trovato nel dataset scaricato (file sbagliato?).")
    return deputies


def merge_committees(deputies: list[dict], previous: Optional[dict]) -> None:
    """
    Il dataset contiene solo una parte delle appartenenze (le altre sono in nodi anonimi non esportati).
    Quindi: commissioni = (già in cache + attuali del dataset) - quelle che il dataset indica come concluse.
    """
    old = {str(d.get("id")): d.get("committees", []) for d in (previous or {}).get("deputies", [])}
    for d in deputies:
        ended = set(d.pop("_committees_ended", []))
        merged = (set(old.get(d["id"], [])) | set(d["committees"])) - ended
        d["committees"] = sort_committees(merged)


def parse_gruppi_dump(text: str) -> dict[str, tuple[str, str]]:
    """{codice colore (come sull'emiciclo): (nome ufficiale, gruppo semplificato)} dal dataset 'Gruppi parlamentari'."""
    result: dict[str, tuple[str, str]] = {}
    for subj, props in _index_triples(text).items():
        if not re.search(r"/gr\d+$", subj):
            continue
        title = _first(props, "title") or _first(props, "label")
        if not title:
            continue
        name = clean_group_name(title)
        if not name.count("(") == name.count(")"):
            name += ")"
        if name.upper() == "MISTO (MISTO)":
            name = "MISTO"
        simple = parse_simple_group(name)
        result.setdefault(group_code(name, simple).upper(), (name, simple))
    return result


def apply_groups(deputies: list[dict], text: str) -> int:
    """Assegna il gruppo corrente (risultato di SPARQL_QUERY_GROUPS) ai deputati, per ID persona. Restituisce quanti sono cambiati."""
    by_id = {d["id"]: d for d in deputies}
    changed = 0
    seen: set[str] = set()
    for row in _rows_from_open_data(text):
        pid = _extract_person_id(row.get("persona", ""), row.get("d", ""))
        raw = row.get("nomeGruppo", "")
        if pid not in by_id or pid in seen or not raw:
            continue
        seen.add(pid)
        group = clean_group_name(raw)
        if by_id[pid].get("group") and by_id[pid]["group"] != group:
            changed += 1
        by_id[pid]["group"] = group
        by_id[pid]["simple_group"] = parse_simple_group(group)
    return changed


def _name_keys(cognome: str, nome: str) -> tuple[str, frozenset]:
    full = fold(f"{cognome} {nome}")
    return " ".join(name_tokens(full)), frozenset(name_tokens(full))


def apply_groups_elenco(deputies: list[dict], text: str) -> dict:
    """
    Assegna il gruppo corrente dal servizio 'elenco deputati' di camera.it (JSON: cognome, nome, gruppo, data_cessazione).
    Il servizio non ha l'ID persona: l'abbinamento è per nome (esatto, poi per insieme di parole).
    Restituisce {'abbinati', 'non_abbinati', 'cambiati'}.
    """
    try:
        data = json.loads(text.lstrip("\ufeff \t\r\n"))
    except json.JSONDecodeError as e:
        raise DataFormatError(f"Elenco deputati non valido: {e.msg}.") from e
    if isinstance(data, dict):
        data = data.get("deputati") or data.get("results") or []
    if not isinstance(data, list):
        raise DataFormatError("Elenco deputati in formato inatteso.")

    exact: dict[str, str] = {}
    by_set: dict[frozenset, list[str]] = {}
    rows: list[tuple[frozenset, frozenset, str]] = []      # (parole cognome, parole nome+cognome, gruppo)
    for r in data:
        if not isinstance(r, dict) or r.get("data_cessazione") or not r.get("gruppo"):
            continue
        key, tokens = _name_keys(r.get("cognome", ""), r.get("nome", ""))
        exact[key] = r["gruppo"].strip()
        by_set.setdefault(tokens, []).append(r["gruppo"].strip())
        rows.append((frozenset(name_tokens(fold(r.get("cognome", "")))), tokens, r["gruppo"].strip()))

    def surname_hits(c_tokens: frozenset) -> list[str]:
        return [g for ct, _t, g in rows if c_tokens and (ct == c_tokens or c_tokens <= ct)]

    # quanti deputati condividono lo stesso cognome: il solo cognome basta solo se è univoco da entrambe le parti
    surname_count: dict[frozenset, int] = {}
    for d in deputies:
        ct = frozenset(name_tokens(fold(d.get("cognome", ""))))
        surname_count[ct] = surname_count.get(ct, 0) + 1

    stats = {"abbinati": 0, "non_abbinati": 0, "cambiati": 0}
    for d in deputies:
        key, tokens = _name_keys(d.get("cognome", ""), d.get("nome", ""))
        raw = exact.get(key)
        if raw is None:
            cands = set(by_set.get(tokens, []))
            raw = next(iter(cands)) if len(cands) == 1 else None
        if raw is None:
            # nomi d'uso diversi ('Schlein Elena Ethel' vs 'SCHLEIN ELLY', 'Amich Vincenzo' vs 'AMICH ENZO'):
            # stesso cognome, purché unico tra i deputati e nell'elenco
            c_tokens = frozenset(name_tokens(fold(d.get("cognome", ""))))
            hits = surname_hits(c_tokens)
            if len(hits) == 1 and surname_count.get(c_tokens, 0) == 1:
                raw = hits[0]
        if raw is None:
            stats["non_abbinati"] += 1
            continue
        group = clean_group_name(raw)
        if d.get("group") and group_code(d["group"]) != group_code(group):
            stats["cambiati"] += 1
        d["group"] = group
        d["simple_group"] = parse_simple_group(group)
        stats["abbinati"] += 1
    return stats


def fill_groups(deputies: list[dict], previous: Optional[dict], entries: Optional[list[dict]], official: Optional[dict] = None) -> dict:
    """
    I dataset in triple non contengono il gruppo dei deputati. Ordine di priorità per chi non l'ha già:
      1. gruppo indicato sul seggio della pagina emiciclo (aggiornato), tradotto con i nomi già noti;
      2. gruppo già in cache (può essere vecchio);
      3. MISTO.
    Restituisce i contatori {'da_emiciclo', 'da_cache', 'sconosciuti', 'cambiati'}.
    """
    prev_deps = (previous or {}).get("deputies", [])
    prev_by_id = {str(d.get("id")): d for d in prev_deps if d.get("id")}
    code_to_group: dict[str, tuple[str, str]] = dict(official or {})   # nomi ufficiali dal dataset gruppi
    for d in prev_deps:
        if d.get("group"):
            code_to_group.setdefault(group_code(d["group"], d.get("simple_group")).upper(), (d["group"], d.get("simple_group") or parse_simple_group(d["group"])))
    seat_code = {e["person_id"]: e["code"] for e in (entries or []) if e.get("person_id") and e.get("code")}
    name_code = {fold(e["name"]): e["code"] for e in (entries or []) if e.get("name") and e.get("code")}

    stats = {"da_emiciclo": 0, "da_cache": 0, "sconosciuti": 0, "cambiati": 0}
    for d in deputies:
        if d.get("group"):
            continue
        old = prev_by_id.get(d["id"])
        code = seat_code.get(d["id"]) or name_code.get(fold(d["name"]), "")
        if code:
            if code.upper() in code_to_group:
                d["group"], d["simple_group"] = code_to_group[code.upper()]
            else:
                d["group"], d["simple_group"] = code, parse_simple_group(code)
            stats["da_emiciclo"] += 1
        elif old and old.get("group"):
            d["group"] = old["group"]
            d["simple_group"] = old.get("simple_group") or parse_simple_group(old["group"])
            stats["da_cache"] += 1
        else:
            d["group"], d["simple_group"] = "MISTO", "Gruppo Misto"
            stats["sconosciuti"] += 1
        if old and old.get("group") and old["group"] != d["group"]:
            stats["cambiati"] += 1
    return stats


# --------------------------------------------------------------------------
# PARSING EMICICLO (pagina HTML/SVG della Camera, oppure seggi.json)
# --------------------------------------------------------------------------
SEAT_TITLE_RE = re.compile(r"^\s*(\d{1,3})\s*-\s*(.+?)\s+([A-Za-z][A-Za-z0-9\-\+\(\)]*)\s*$")
ARIA_RE = re.compile(r"scheda\s+del(?:la)?\s+deputat[oa]\s+(.+?)(?:\s*,\s*gruppo\s+(.+))?$", re.IGNORECASE)


def _seat_entry(seat: Any, name: str = "", person_id: str = "", code: str = "") -> Optional[dict]:
    seat_str = str(seat or "").strip()
    m = re.search(r"\d{1,3}", seat_str)
    if not m:
        return None
    return {"seat": str(int(m.group(0))), "name": (name or "").strip(), "person_id": person_id or "", "code": code or ""}


def _entries_from_json(data: Any) -> list[dict]:
    entries = []
    items = data.get("deputati") if isinstance(data, dict) else data
    if not isinstance(items, list):
        return entries
    for item in items:
        if not isinstance(item, dict):
            continue
        if "title" in item and "id" in item:  # formato static/seggi.json
            if item.get("vacante"):
                continue
            m = SEAT_TITLE_RE.match(str(item.get("title", "")))
            if m and "DISABILITATA" not in fold(m.group(2)):
                e = _seat_entry(m.group(1), m.group(2), code=m.group(3))
                if e:
                    entries.append(e)
            continue
        seat = item.get("posto") or item.get("seggio") or item.get("seat")
        pid = str(item.get("idAulDeputato") or item.get("idPersona") or item.get("id_persona") or "").strip()
        name = item.get("name") or f"{item.get('cognome', '')} {item.get('nome', '')}"
        e = _seat_entry(seat, name, person_id=pid if pid.isdigit() else "")
        if e:
            entries.append(e)
    return entries


def _entries_from_js_variable(text: str) -> list[dict]:
    m = re.search(r"var\s+deputati\s*=\s*(\[.*?\])\s*;", text, re.DOTALL)
    if not m:
        return []
    try:
        return _entries_from_json(json.loads(m.group(1)))
    except json.JSONDecodeError:
        logger.warning("Variabile 'deputati' trovata ma non è JSON valido.")
        return []


def _entries_from_markup(text: str) -> list[dict]:
    try:
        from bs4 import BeautifulSoup
    except ImportError as e:  # pragma: no cover
        raise RuntimeError("Installa beautifulsoup4 per leggere i file HTML dell'emiciclo.") from e

    soup = BeautifulSoup(text, "html.parser")
    entries: list[dict] = []

    # 1) <a aria-label="Scheda del deputato/della deputata NOME, gruppo XYZ"> ... <circle id="123"> ...
    for a in soup.find_all(attrs={"aria-label": True}):
        m = ARIA_RE.search(a["aria-label"].strip())
        if not m:
            continue
        seat = None
        for el in [a, *a.find_all(True)]:
            for attr in ("data-posto", "data-seggio", "data-seat", "id"):
                if el.get(attr) and re.search(r"\d", el.get(attr)):
                    seat = el.get(attr)
                    break
            if seat:
                break
        if not seat:
            txt = a.find("text")
            seat = txt.get_text(strip=True) if txt else None
        href = a.get("href") or a.get("xlink:href") or ""
        pid_m = re.search(r"(?:idPersona=|/deputati/|/d)(\d{5,})", href)
        code = group_code(m.group(2)) if m.group(2) else ""
        e = _seat_entry(seat, m.group(1), person_id=pid_m.group(1) if pid_m else "", code=code)
        if e:
            entries.append(e)
    if entries:
        return entries

    # 2) SVG con <title>123 - COGNOME NOME GRUPPO</title> (o attributo title)
    candidates = [t.get_text(" ", strip=True) for t in soup.find_all("title")]
    candidates += [el["title"] for el in soup.find_all(attrs={"title": True})]
    for c in candidates:
        m = SEAT_TITLE_RE.match(c)
        if m and "DISABILITATA" not in fold(m.group(2)):
            e = _seat_entry(m.group(1), m.group(2), code=m.group(3))
            if e:
                entries.append(e)
    return entries


def parse_emiciclo(text: str) -> list[dict]:
    """Restituisce [{'seat', 'name', 'person_id', 'code'}] da qualunque formato supportato."""
    stripped = text.lstrip("\ufeff \t\r\n")
    entries: list[dict] = []
    if stripped.startswith("[") or stripped.startswith("{"):
        try:
            entries = _entries_from_json(json.loads(stripped))
        except json.JSONDecodeError as e:
            raise DataFormatError(f"JSON emiciclo non valido (riga {e.lineno}).") from e
    else:
        entries = _entries_from_js_variable(text) or _entries_from_markup(text)

    # deduplica per seggio
    seen: dict[str, dict] = {}
    for e in entries:
        seen.setdefault(e["seat"], e)
    if not seen:
        raise DataFormatError(
            "Nessun seggio trovato nel file emiciclo. Salva la pagina completa (Ctrl+S, 'Pagina web completa') "
            "da camera.it/deputati oppure carica static/seggi.json."
        )
    return list(seen.values())


# --------------------------------------------------------------------------
# ABBINAMENTO DEPUTATO <-> SEGGIO
# --------------------------------------------------------------------------
def _contains_sequence(haystack: list[str], needle: list[str]) -> bool:
    n = len(needle)
    return n > 0 and any(haystack[i:i + n] == needle for i in range(len(haystack) - n + 1))


def match_seats(deputies: list[dict], entries: list[dict]) -> dict[str, str]:
    """
    Abbina i seggi ai deputati, dal criterio più sicuro al meno sicuro:
      1. ID persona della Camera;
      2. nome completo identico (Cognome Nome o Nome Cognome, senza accenti/apostrofi);
      3. cognome contenuto nel nome del seggio, disambiguato da nome e gruppo
         (copre i nomi d'uso: 'SCHLEIN ELLY' vs 'Schlein Elena Ethel').
    Ogni seggio e ogni deputato vengono usati al massimo una volta.
    """
    result: dict[str, str] = {}
    free_entries = list(entries)
    by_id = {d["id"]: d for d in deputies}

    def assign(dep_id: str, entry: dict) -> None:
        result[dep_id] = entry["seat"]
        free_entries.remove(entry)

    # 1. ID
    for e in list(free_entries):
        if e["person_id"] and e["person_id"] in by_id and e["person_id"] not in result:
            assign(e["person_id"], e)

    # 2. nome esatto
    exact: dict[str, list[dict]] = {}
    for d in deputies:
        c, n = name_tokens(d.get("cognome", "")), name_tokens(d.get("nome", ""))
        if not c and not n:
            c = name_tokens(d.get("name", ""))
        for variant in {" ".join(c + n), " ".join(n + c)}:
            exact.setdefault(variant, []).append(d)
    for e in list(free_entries):
        cands = [d for d in exact.get(" ".join(name_tokens(e["name"])), []) if d["id"] not in result]
        if len(cands) == 1:
            assign(cands[0]["id"], e)

    # 3. cognome + disambiguazione
    proposals: dict[str, list[dict]] = {}
    for e in free_entries:
        tokens = name_tokens(e["name"])
        cands = [
            d for d in deputies
            if d["id"] not in result and _contains_sequence(tokens, name_tokens(d.get("cognome", "")))
        ]
        if len(cands) > 1:
            with_name = [d for d in cands if set(name_tokens(d.get("nome", ""))) & set(tokens)]
            cands = with_name or cands
        if len(cands) > 1 and e["code"]:
            same_group = [d for d in cands if group_code(d.get("group", ""), d.get("simple_group")) == e["code"]]
            cands = same_group or cands
        if len(cands) == 1:
            proposals.setdefault(cands[0]["id"], []).append(e)
    for dep_id, props in proposals.items():
        if len(props) == 1:  # un deputato reclamato da più seggi è ambiguo: meglio N/D che sbagliato
            assign(dep_id, props[0])

    return result


# --------------------------------------------------------------------------
# COSTRUZIONE CACHE
# --------------------------------------------------------------------------
def load_cache(path: str) -> dict:
    if not os.path.exists(path):
        return {"deputies": [], "committees": []}
    with open(path, "r", encoding="utf-8-sig") as f:
        data = json.load(f)
    if not isinstance(data, dict):
        raise DataFormatError(f"{path} non contiene un oggetto JSON valido.")
    return data


def build_cache(new_deputies: list[dict], seat_entries: Optional[list[dict]], previous: Optional[dict] = None) -> dict:
    """
    Unisce anagrafica e seggi.
    - Se i seggi non sono disponibili, mantiene quelli della cache precedente (non azzera tutto).
    - I deputati presenti prima ma non più in carica restano come 'cessato'.
    """
    previous = previous or {"deputies": []}
    prev_deps = previous.get("deputies", [])
    prev_by_id = {str(d.get("id")): d for d in prev_deps if d.get("id")}
    prev_by_name = {fold(d.get("name", "")): d for d in prev_deps}

    if seat_entries:
        seats = match_seats(new_deputies, seat_entries)
        logger.info("Seggi abbinati: %d/%d deputati.", len(seats), len(new_deputies))
    else:
        seats = {}
        logger.warning("Nessun dato emiciclo: mantengo i seggi della cache precedente.")

    for d in new_deputies:
        if seat_entries:
            d["seat"] = seats.get(d["id"], ND)
        else:
            old = prev_by_id.get(d["id"]) or prev_by_name.get(fold(d["name"]))
            d["seat"] = str(old.get("seat") or ND) if old else ND

    new_ids = {d["id"] for d in new_deputies}
    new_names = {fold(d["name"]) for d in new_deputies}
    for old in prev_deps:
        if str(old.get("id")) in new_ids or fold(old.get("name", "")) in new_names:
            continue
        ceased = dict(old)
        ceased.update(status="cessato", seat=ND)
        new_deputies.append(ceased)

    new_deputies.sort(key=lambda d: (d.get("status") == "cessato", fold(d.get("name", ""))))
    committees = sort_committees(c for d in new_deputies for c in d.get("committees", []))
    return {
        "updated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "deputies": new_deputies,
        "committees": committees,
    }


def sync_seggi(deputies: list[dict], seggi_path: str = DEFAULT_SEGGI_FILE) -> int:
    """Riallinea static/seggi.json (colori e nomi della mappa) ai seggi presenti nella cache."""
    if not os.path.exists(seggi_path):
        logger.warning("%s non trovato: sincronizzazione mappa saltata.", seggi_path)
        return 0
    with open(seggi_path, "r", encoding="utf-8-sig") as f:
        seggi = json.load(f)

    by_seat = {
        str(d.get("seat")): d for d in deputies
        if d.get("status") != "cessato" and str(d.get("seat") or ND) != ND
    }
    occupied = 0
    for s in seggi:
        sid = str(s.get("id"))
        dep = by_seat.get(sid)
        if dep:
            code = group_code(dep.get("group", ""), dep.get("simple_group"))
            s.update(vacante=False, gruppo=code, title=f"{sid} - {fold(dep.get('name', ''))} {code}")
            occupied += 1
        else:
            s.update(vacante=True, gruppo="vacante", title=sid)
    atomic_write_json(seggi_path, seggi)
    return occupied


def _finalize(
    deputies: list[dict],
    entries: Optional[list[dict]],
    previous: Optional[dict],
    cache_path: str,
    seggi_path: str,
) -> dict:
    """Parte comune: mantiene le commissioni note se mancano, unisce i seggi, scrive cache e mappa."""
    committees_kept = False
    if not any(d["committees"] for d in deputies) and previous:
        old = {str(d.get("id")): d.get("committees", []) for d in previous.get("deputies", [])}
        for d in deputies:
            if old.get(d["id"]):
                d["committees"] = list(old[d["id"]])
                committees_kept = True

    cache = build_cache(deputies, entries, previous)
    atomic_write_json(cache_path, cache)
    occupied = sync_seggi(cache["deputies"], seggi_path)

    in_carica = [d for d in cache["deputies"] if d.get("status") != "cessato"]
    return {
        "deputati_in_carica": len(in_carica),
        "deputati_cessati": len(cache["deputies"]) - len(in_carica),
        "con_seggio": sum(1 for d in in_carica if d.get("seat") != ND),
        "senza_seggio": [d["name"] for d in in_carica if d.get("seat") == ND],
        "seggi_mappa_occupati": occupied,
        "commissioni": len(cache["committees"]),
        "seggi_aggiornati": entries is not None,
        "commissioni_mantenute": committees_kept,
    }


def _load_previous(cache_path: str) -> Optional[dict]:
    try:
        return load_cache(cache_path)
    except (OSError, ValueError) as e:
        logger.warning("Cache precedente illeggibile (%s): ripartenza da zero.", e)
        return None


def update_from_texts(
    open_data_text: str,
    emiciclo_text: Optional[str],
    cache_path: str = DEFAULT_CACHE_FILE,
    seggi_path: str = DEFAULT_SEGGI_FILE,
    committees_text: Optional[str] = None,
) -> dict:
    """Pipeline da risultati SPARQL: parsing -> merge con cache precedente -> scrittura cache -> sync mappa."""
    deputies = parse_open_data(open_data_text)
    if committees_text:
        apply_committees(deputies, committees_text)
    entries = parse_emiciclo(emiciclo_text) if emiciclo_text else None
    return _finalize(deputies, entries, _load_previous(cache_path), cache_path, seggi_path)


def update_from_dumps(
    dumps: dict[str, str],
    emiciclo_text: Optional[str],
    cache_path: str = DEFAULT_CACHE_FILE,
    seggi_path: str = DEFAULT_SEGGI_FILE,
    groups_text: Optional[str] = None,
    elenco_text: Optional[str] = None,
) -> dict:
    """
    Pipeline dai dataset in triple della Camera. `dumps` usa le chiavi di DUMP_DATASETS;
    sono obbligatori solo 'deputati' (anagrafica); mandati, elezioni e organi migliorano il risultato.
    """
    if not dumps.get("deputati"):
        raise DataFormatError("Manca il dataset dei deputati.")
    organs = parse_organi_dump(dumps["organi"]) if dumps.get("organi") else {}
    active, ended = parse_mandati_dump(dumps["mandati"]) if dumps.get("mandati") else (None, set())
    constituencies = parse_elezioni_dump(dumps["elezioni"]) if dumps.get("elezioni") else {}
    deputies = parse_deputati_dump(dumps["deputati"], organs, active, ended, constituencies)

    entries = parse_emiciclo(emiciclo_text) if emiciclo_text else None
    previous = _load_previous(cache_path)
    # collegio: se il dataset elezioni manca si tiene quello già in cache
    if not constituencies and previous:
        old = {str(d.get("id")): d.get("constituency") for d in previous.get("deputies", [])}
        for d in deputies:
            if old.get(d["id"]):
                d["constituency"] = old[d["id"]]
    groups_changed = apply_groups(deputies, groups_text) if groups_text else 0
    elenco_stats = apply_groups_elenco(deputies, elenco_text) if elenco_text else None
    old_g = {str(d.get("id")): d.get("group") for d in (previous or {}).get("deputies", [])}
    already = {d["id"] for d in deputies if d.get("group")}
    official = parse_gruppi_dump(dumps["gruppi"]) if dumps.get("gruppi") else None
    gstats = fill_groups(deputies, previous, entries, official)
    unknown_groups = gstats["sconosciuti"]
    changes = [
        {"nome": d["name"], "da": parse_simple_group(old_g[d["id"]]), "a": d["simple_group"]}
        for d in deputies
        if old_g.get(d["id"]) and group_code(old_g[d["id"]]) != group_code(d["group"])
    ]
    groups_changed = len(changes)
    merge_committees(deputies, previous)
    summary = _finalize(deputies, entries, previous, cache_path, seggi_path)
    summary["gruppo_sconosciuto"] = unknown_groups
    summary["fonte"] = "dataset in triple"
    summary["gruppi_aggiornati"] = bool(groups_text or elenco_text) or gstats["da_emiciclo"] > 0
    if elenco_stats is not None:
        summary["gruppi_da_elenco_camera"] = elenco_stats["abbinati"]
        summary["gruppi_non_abbinati_elenco"] = elenco_stats["non_abbinati"]
    summary["gruppi_da_emiciclo"] = gstats["da_emiciclo"]
    summary["gruppi_da_cache_vecchia"] = gstats["da_cache"]
    summary["cambi_gruppo"] = groups_changed
    summary["elenco_cambi_gruppo"] = sorted(changes, key=lambda c: fold(c["nome"]))[:100]
    return summary


# --------------------------------------------------------------------------
# DOWNLOAD AUTOMATICO
# --------------------------------------------------------------------------
def _http_session():
    try:
        import cloudscraper  # supera i controlli anti-bot del sito camera.it
        return cloudscraper.create_scraper(browser={"browser": "chrome", "platform": "windows", "desktop": True})
    except ImportError:
        import requests
        s = requests.Session()
        s.headers["User-Agent"] = USER_AGENT
        return s


def _get_with_retry(session, url: str, delays: tuple = RETRY_DELAYS, **kwargs) -> str:
    """GET con tentativi ripetuti e attese crescenti. Gli errori permanenti (404, 403...) non vengono ripetuti."""
    last_error: Optional[Exception] = None
    attempts = len(delays) + 1
    for attempt in range(1, attempts + 1):
        wait = delays[attempt - 1] if attempt <= len(delays) else 0
        try:
            resp = session.get(url, timeout=HTTP_TIMEOUT, **kwargs)
            if resp.status_code in RETRY_STATUS:
                retry_after = resp.headers.get("Retry-After", "")
                if retry_after.isdigit():
                    wait = min(max(wait, int(retry_after)), 300)
                raise ConnectionError(f"HTTP {resp.status_code} ({resp.reason or 'server non disponibile'})")
            resp.raise_for_status()
            resp.encoding = resp.encoding or "utf-8"
            return resp.text
        except ConnectionError as e:        # temporaneo: riprova
            last_error = e
        except Exception as e:              # rete/timeout: riprova; errori HTTP definitivi: stop
            last_error = e
            status = getattr(getattr(e, "response", None), "status_code", None)
            if status is not None and status not in RETRY_STATUS:
                break
        logger.warning("Tentativo %d/%d fallito per %s: %s", attempt, attempts, url.split("?")[0], last_error)
        if attempt < attempts:
            time.sleep(wait)
    raise RuntimeError(f"Impossibile scaricare {url.split('?')[0]}: {last_error}")


def fetch_sparql(query: str, delays: tuple = RETRY_DELAYS) -> str:
    return _get_with_retry(
        _http_session(), SPARQL_ENDPOINT, delays=delays,
        params={"query": query, "format": "application/sparql-results+json"},
        headers={"Accept": "application/sparql-results+json"},
    )


def fetch_open_data_live() -> str:
    return fetch_sparql(SPARQL_QUERY)


def fetch_emiciclo_live() -> Optional[str]:
    try:
        return _get_with_retry(_http_session(), URL_EMICICLO, delays=(10,))
    except RuntimeError as e:
        logger.warning("%s", e)
        return None


def _get_bytes_with_retry(session, url: str, delays: tuple = RETRY_DELAYS) -> bytes:
    """Scarica un file binario. Il WAF della Camera risponde a volte 403 in modo intermittente: anche quello si riprova."""
    last_error: Optional[Exception] = None
    attempts = len(delays) + 1
    for attempt in range(1, attempts + 1):
        try:
            resp = session.get(url, timeout=HTTP_TIMEOUT)
            if resp.status_code in RETRY_STATUS or resp.status_code == 403:
                raise ConnectionError(f"HTTP {resp.status_code}")
            resp.raise_for_status()
            return resp.content
        except Exception as e:
            last_error = e
            status = getattr(getattr(e, "response", None), "status_code", None)
            if status is not None and status not in RETRY_STATUS and status != 403:
                break
        logger.warning("Tentativo %d/%d fallito per %s: %s", attempt, attempts, url, last_error)
        if attempt < attempts:
            time.sleep(min(delays[attempt - 1], 10) if attempt <= len(delays) else 0)
    raise RuntimeError(f"Impossibile scaricare {url}: {last_error}")


def _dump_url_from_descriptor(session, dataset_id: Optional[int]) -> Optional[str]:
    """Legge il descrittore DCAT (dataset/<id>.xml) e ne estrae downloadURL."""
    if not dataset_id:
        return None
    try:
        xml = _get_with_retry(session, DATASET_DESCRIPTOR_URL.format(id=dataset_id), delays=(3, 6))
    except RuntimeError:
        return None
    m = re.search(r"downloadURL[^>]*?rdf:resource=\"([^\"]+)\"", xml)
    return m.group(1).replace("http://", "https://", 1) if m else None


def fetch_dump(key: str, session=None) -> str:
    """Scarica e decomprime uno dei dataset in triple (chiavi di DUMP_DATASETS)."""
    dataset_id, default_name = DUMP_DATASETS[key]
    session = session or _http_session()
    default_url = f"{DUMP_BASE_URL}{default_name}.rdf.zip"
    try:
        data = _get_bytes_with_retry(session, default_url)
    except RuntimeError as first_error:
        url = _dump_url_from_descriptor(session, dataset_id)
        if not url or url == default_url:
            raise first_error
        data = _get_bytes_with_retry(session, url)
    return dump_text_from_bytes(data)


def fetch_dumps(keys: Iterable[str] = ("deputati", "mandati", "elezioni", "organi", "gruppi")) -> tuple[dict[str, str], list[str]]:
    """Scarica i dataset richiesti. Restituisce (testi scaricati, avvisi per quelli falliti)."""
    session = _http_session()
    texts: dict[str, str] = {}
    warnings: list[str] = []
    for key in keys:
        try:
            texts[key] = fetch_dump(key, session)
        except (RuntimeError, DataFormatError) as e:
            if key == "deputati":
                raise
            logger.warning("%s", e)
            warnings.append(f"dataset '{key}' non scaricato")
    return texts, warnings


def auto_update(cache_path: str = DEFAULT_CACHE_FILE, seggi_path: str = DEFAULT_SEGGI_FILE) -> dict:
    """
    Aggiorna cache e mappa dai server della Camera.
    1) dataset in triple (download di file, metodo principale);
    2) se i dataset non sono raggiungibili, query SPARQL come ripiego.
    """
    emiciclo = fetch_emiciclo_live()
    if emiciclo:
        try:
            parse_emiciclo(emiciclo)
        except DataFormatError as e:
            logger.warning("Pagina emiciclo scaricata ma illeggibile (%s): mantengo i seggi attuali.", e)
            emiciclo = None

    warnings: list[str] = []
    try:
        dumps, dump_warnings = fetch_dumps()
        warnings.extend(dump_warnings)
        elenco: Optional[str] = None
        groups: Optional[str] = None
        try:
            elenco = _get_with_retry(_http_session(), URL_ELENCO_DEPUTATI, delays=(5, 15))
            json.loads(elenco.lstrip("\ufeff \t\r\n"))
        except (RuntimeError, ValueError) as e:
            logger.warning("Elenco deputati (gruppi) non scaricato: %s", e)
            elenco = None
            try:
                groups = fetch_sparql(SPARQL_QUERY_GROUPS, delays=(5, 15))
            except RuntimeError as e2:
                logger.warning("Gruppi non scaricati (%s): uso l'emiciclo o la cache.", e2)
        summary = update_from_dumps(dumps, emiciclo, cache_path, seggi_path, groups_text=groups, elenco_text=elenco)
    except (RuntimeError, DataFormatError) as e:
        logger.warning("Dataset in triple non utilizzabili (%s): provo con SPARQL.", e)
        warnings.append("dataset in triple non disponibili: usato SPARQL")
        open_data = fetch_open_data_live()
        committees: Optional[str] = None
        try:
            committees = fetch_sparql(SPARQL_QUERY_COMMITTEES)
        except RuntimeError as e2:
            logger.warning("Commissioni non scaricate (%s): mantengo quelle attuali.", e2)
            warnings.append("Commissioni non scaricate: mantenute quelle precedenti.")
        summary = update_from_texts(open_data, emiciclo, cache_path, seggi_path, committees_text=committees)
        summary["fonte"] = "SPARQL"

    if not summary["seggi_aggiornati"]:
        warnings.append("Seggi non scaricabili in automatico: mantenuti quelli precedenti. Carica la pagina emiciclo manualmente.")
    if summary.get("fonte") == "dataset in triple" and not summary.get("gruppi_aggiornati"):
        warnings.append("Gruppi parlamentari NON aggiornati: i dataset non li contengono e la pagina emiciclo non li ha forniti; restano quelli in cache.")
    if summary.get("gruppo_sconosciuto"):
        warnings.append(f"{summary['gruppo_sconosciuto']} deputati nuovi senza gruppo noto (assegnati a MISTO).")
    if warnings:
        summary["avviso"] = " ".join(warnings)
    return summary


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------
def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Aggiorna data_cache.json e static/seggi.json")
    parser.add_argument("--open-data", help="File JSON/CSV della query SPARQL (se assente: download automatico)")
    parser.add_argument("--committees", help="File JSON/CSV della query commissioni (facoltativo)")
    parser.add_argument("--emiciclo", help="Pagina HTML/SVG dell'emiciclo o seggi.json (se assente: download automatico)")
    parser.add_argument("--dumps-dir", help="Cartella con i dataset già scaricati (deputato-19.rdf.zip, mandatoCamera-19..., elezione-19..., organo-19...)")
    parser.add_argument("--sync-seggi", action="store_true", help="Riallinea solo static/seggi.json alla cache")
    parser.add_argument("--cache", default=DEFAULT_CACHE_FILE)
    parser.add_argument("--seggi", default=DEFAULT_SEGGI_FILE)
    args = parser.parse_args(argv)

    logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"), format="%(levelname)s %(message)s")
    try:
        if args.sync_seggi:
            n = sync_seggi(load_cache(args.cache).get("deputies", []), args.seggi)
            print(f"seggi.json sincronizzato: {n} seggi occupati.")
            return 0
        if args.dumps_dir:
            texts = {}
            for key, (_id, name) in DUMP_DATASETS.items():
                for ext in (".rdf.zip", ".rdf", ".nt"):
                    fp = os.path.join(args.dumps_dir, name + ext)
                    if os.path.exists(fp):
                        with open(fp, "rb") as fh:
                            texts[key] = dump_text_from_bytes(fh.read())
                        break
            emiciclo = read_text_file(args.emiciclo) if args.emiciclo else fetch_emiciclo_live()
            summary = update_from_dumps(texts, emiciclo, args.cache, args.seggi)
        elif args.open_data:
            emiciclo = read_text_file(args.emiciclo) if args.emiciclo else fetch_emiciclo_live()
            committees = read_text_file(args.committees) if args.committees else None
            summary = update_from_texts(read_text_file(args.open_data), emiciclo, args.cache, args.seggi, committees)
        else:
            summary = auto_update(args.cache, args.seggi)
    except (DataFormatError, RuntimeError, OSError) as e:
        logger.error("Aggiornamento fallito: %s", e)
        return 1
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
