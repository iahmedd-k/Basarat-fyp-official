"""Fetch live PSX screener + indices and push snapshot to Basarat ingest API."""

import os
import sys
from bs4 import BeautifulSoup
import requests

PSX_SCREENER_URL = "https://dps.psx.com.pk/screener"
PSX_INDICES_URL = "https://dps.psx.com.pk/indices"
HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}


def _clean_num(val: str) -> float:
    try:
        return float(val.replace(",", "").replace("%", "").strip())
    except Exception:
        return 0.0


def fetch_screener_quotes() -> list[dict]:
    resp = requests.get(PSX_SCREENER_URL, headers=HEADERS, timeout=20)
    resp.raise_for_status()
    soup = BeautifulSoup(resp.text, "html.parser")
    table = soup.find("table")
    if not table:
        return []
    headers = [th.get_text(strip=True).upper() for th in table.find_all("th")]
    sym_idx = headers.index("SYMBOL") if "SYMBOL" in headers else 0
    price_idx = headers.index("PRICE") if "PRICE" in headers else -1
    ch_idx = headers.index("CHANGE (%)") if "CHANGE (%)" in headers else -1
    sector_idx = headers.index("SECTOR") if "SECTOR" in headers else -1
    vol_idx = headers.index("30D VOLUME AVG.") if "30D VOLUME AVG." in headers else -1

    quotes = []
    for tr in table.find_all("tr")[1:]:
        tds = [td.get_text(strip=True) for td in tr.find_all(["th", "td"])]
        if len(tds) <= max(sym_idx, price_idx):
            continue
        sym = tds[sym_idx].upper().strip()
        if not sym or not sym.isalnum():
            continue
        curr = _clean_num(tds[price_idx]) if price_idx >= 0 else 0.0
        if curr <= 0:
            continue
        ch_pct = _clean_num(tds[ch_idx]) if ch_idx >= 0 else 0.0
        vol = int(_clean_num(tds[vol_idx])) if vol_idx >= 0 else 0
        ldcp = round(curr / (1 + ch_pct / 100.0), 2) if ch_pct != -100 else curr
        change = round(curr - ldcp, 2)
        quotes.append({
            "symbol": sym,
            "name": sym,
            "sector": tds[sector_idx].strip() if sector_idx >= 0 else None,
            "ldcp": ldcp,
            "open": None,
            "high": None,
            "low": None,
            "current": curr,
            "change": change,
            "change_pct": ch_pct,
            "volume": vol,
            "market_cap_m": 0.0,
        })
    return quotes


def fetch_indices() -> list[dict]:
    resp = requests.get(PSX_INDICES_URL, headers=HEADERS, timeout=20)
    resp.raise_for_status()
    soup = BeautifulSoup(resp.text, "html.parser")
    table = soup.find("table")
    if not table:
        return []
    headers = [th.get_text(strip=True).upper() for th in table.find_all("th")]
    idx_i = headers.index("INDEX") if "INDEX" in headers else 0
    h_i = headers.index("HIGH") if "HIGH" in headers else -1
    l_i = headers.index("LOW") if "LOW" in headers else -1
    c_i = headers.index("CURRENT") if "CURRENT" in headers else -1
    ch_i = headers.index("CHANGE") if "CHANGE" in headers else -1
    pct_i = headers.index("% CHANGE") if "% CHANGE" in headers else -1

    rows = []
    for tr in table.find_all("tr")[1:]:
        tds = [td.get_text(strip=True) for td in tr.find_all("td")]
        if len(tds) <= max(idx_i, c_i):
            continue
        name = tds[idx_i].strip()
        if not name:
            continue
        rows.append({
            "index": name,
            "code": name.replace("-", "").upper(),
            "current": _clean_num(tds[c_i]) if c_i >= 0 else 0.0,
            "change": _clean_num(tds[ch_i]) if ch_i >= 0 else 0.0,
            "change_pct": _clean_num(tds[pct_i]) if pct_i >= 0 else 0.0,
            "high": _clean_num(tds[h_i]) if h_i >= 0 else 0.0,
            "low": _clean_num(tds[l_i]) if l_i >= 0 else 0.0,
        })
    return rows


def main() -> int:
    token = (os.environ.get("MARKET_INGEST_TOKEN") or "").strip()
    if not token:
        print("ERROR: MARKET_INGEST_TOKEN env var is required", file=sys.stderr)
        return 1
    target_url = os.environ.get("BASARAT_INGEST_URL", "https://api.basarat.live/api/v1/admin/market-snapshot")

    quotes = fetch_screener_quotes()
    try:
        indices = fetch_indices()
    except Exception as exc:
        print(f"Warning: indices fetch failed ({exc}); pushing quotes only")
        indices = []

    if not quotes and not indices:
        print("ERROR: No quotes or indices fetched from PSX", file=sys.stderr)
        return 1

    resp = requests.post(
        target_url,
        json={"quotes": quotes, "indices": indices},
        headers={"X-Ingest-Token": token},
        timeout=20,
    )
    resp.raise_for_status()
    print("Ingest response:", resp.json())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
