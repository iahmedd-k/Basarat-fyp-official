"""
OHLCV Fetcher — fetches daily OHLCV from PSX.

Uses ``psx-data-reader`` as the primary source, with a direct PSX scraper
as fallback (the library is broken since PSX renamed their TIME column to DATE).

Keeps the external library behind our own interface so it can be swapped
without touching calling code.
"""

import logging
from datetime import date, timedelta
from calendar import monthrange
import time
from typing import List, Tuple

import numpy as np
import pandas as pd
import requests
from bs4 import BeautifulSoup
from app.core.config import get_settings

log = logging.getLogger(__name__)

_PSX_HISTORY_URL = "https://dps.psx.com.pk/historical"
_SESSION_HEADERS = {
    "User-Agent": "BasaratMarketData/1.0 (+https://basarat.pk)",
    "Referer": "https://dps.psx.com.pk/",
    "Origin": "https://dps.psx.com.pk",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
}
_PSX_ACCESS_DENIED = False
_PSX_TEMPORARILY_UNAVAILABLE = False


def psx_access_denied() -> bool:
    """Whether PSX denied a request during the current scraper process."""
    return _PSX_ACCESS_DENIED


def psx_requests_paused() -> bool:
    """Whether PSX requests should stop for the remainder of this scrape run."""
    return _PSX_ACCESS_DENIED or _PSX_TEMPORARILY_UNAVAILABLE


def reset_psx_access_denied() -> None:
    global _PSX_ACCESS_DENIED, _PSX_TEMPORARILY_UNAVAILABLE
    _PSX_ACCESS_DENIED = False
    _PSX_TEMPORARILY_UNAVAILABLE = False


def _month_range(start: date, end: date) -> List[Tuple[int, int]]:
    """Return list of (year, month) tuples covering start..end."""
    months = []
    y, m = start.year, start.month
    while (y, m) <= (end.year, end.month):
        months.append((y, m))
        m += 1
        if m > 12:
            m = 1
            y += 1
    return months


def _fetch_month(session: requests.Session, symbol: str, year: int, month: int) -> pd.DataFrame:
    """Fetch one month of daily data for *symbol* from PSX."""
    post = {"month": month, "year": year, "symbol": symbol}
    resp = session.post(_PSX_HISTORY_URL, data=post, timeout=30)
    resp.raise_for_status()

    soup = BeautifulSoup(resp.text, "html.parser")
    headers = [th.get_text(strip=True).upper() for th in soup.select("th")]

    if not headers:
        return pd.DataFrame()

    rows_data = {h: [] for h in headers}
    for row in soup.select("tr"):
        cols = [td.get_text(strip=True) for td in row.select("td")]
        if not cols or len(cols) != len(headers):
            continue
        for key, value in zip(headers, cols):
            rows_data[key].append(value)

    if not rows_data.get(headers[0]):
        return pd.DataFrame()

    df = pd.DataFrame(rows_data, columns=headers)
    return df


def _fetch_symbol_direct(
    symbol: str,
    start: date,
    end: date,
    request_interval_seconds: float = 1.0,
) -> pd.DataFrame:
    """Fetch OHLCV by scraping PSX historical endpoint month-by-month."""
    months = _month_range(start, end)
    all_dfs: List[pd.DataFrame] = []

    session = requests.Session()
    session.headers.update(_SESSION_HEADERS)

    for index, (y, m) in enumerate(months):
        if index:
            # A single sequential request stream avoids burst traffic from a
            # cloud worker's shared IP. Stop on 403/429; never retry a denied
            # request or switch identities/proxies.
            time.sleep(max(0.0, request_interval_seconds))
        try:
            df = _fetch_month(session, symbol, y, m)
            if not df.empty:
                all_dfs.append(df)
        except Exception as exc:
            log.debug("  %s %d-%02d fetch failed: %s", symbol, y, m, exc)
            response = getattr(exc, "response", None)
            status_code = getattr(response, "status_code", None)
            if status_code in (403, 429):
                global _PSX_ACCESS_DENIED
                _PSX_ACCESS_DENIED = True
                log.warning("PSX denied requests for %s (HTTP %d); stopping this symbol", symbol, status_code)
                break
            if (
                status_code in (408, 425)
                or (status_code is not None and status_code >= 500)
                or isinstance(exc, requests.exceptions.RequestException)
            ):
                global _PSX_TEMPORARILY_UNAVAILABLE
                _PSX_TEMPORARILY_UNAVAILABLE = True
                log.warning("PSX history unavailable for %s; stopping requests to this source", symbol)
                break

    if not all_dfs:
        return pd.DataFrame(columns=["date", "open", "high", "low", "close", "volume"])

    combined = pd.concat(all_dfs, ignore_index=True)

    # Map PSX column names to our snake_case names
    col_map = {
        "DATE": "date",
        "OPEN": "open",
        "HIGH": "high",
        "LOW": "low",
        "CLOSE": "close",
        "VOLUME": "volume",
    }
    combined = combined.rename(columns=col_map)
    desired = ["date", "open", "high", "low", "close", "volume"]
    combined = combined[[c for c in desired if c in combined.columns]]

    # Parse date
    combined["date"] = pd.to_datetime(combined["date"], format="%b %d, %Y")

    # Parse numeric columns
    for col in ["open", "high", "low", "close"]:
        if col in combined.columns:
            combined[col] = (
                combined[col]
                .str.replace(",", "", regex=False)
                .astype(np.float64)
            )
    if "volume" in combined.columns:
        combined["volume"] = (
            combined["volume"]
            .str.replace(",", "", regex=False)
            .astype(np.float64)
        )

    combined = combined.dropna(subset=["open", "high", "low", "close"], how="all")
    combined = combined.drop_duplicates(subset=["date"], keep="last")
    combined = combined.sort_values("date").reset_index(drop=True)
    return combined


def fetch_ohlcv(
    symbol: str,
    start: date | None = None,
    end: date | None = None,
) -> pd.DataFrame:
    """Fetch daily OHLCV for *symbol* between *start* and *end* (inclusive).

    Returns a DataFrame with columns ``[date, open, high, low, close, volume]``
    sorted by date ascending.  Returns an empty DataFrame if no data is found.
    """
    global _PSX_ACCESS_DENIED
    if end is None:
        end = date.today()
    if start is None:
        start = end - timedelta(days=5 * 365)

    log.info("Fetching OHLCV for %s  %s -> %s", symbol, start, end)

    if not psx_requests_paused():
        try:
            from psx import stocks
            df = stocks(symbol, start=start, end=end)
            if df is not None and not (hasattr(df, "empty") and df.empty):
                col_map = {"Date": "date", "Open": "open", "High": "high",
                           "Low": "low", "Close": "close", "Volume": "volume"}
                df = df.rename(columns=col_map)
                desired = ["date", "open", "high", "low", "close", "volume"]
                df = df[[c for c in desired if c in df.columns]]
                if not pd.api.types.is_datetime64_any_dtype(df["date"]):
                    df["date"] = pd.to_datetime(df["date"])
                df = df.dropna(subset=["open", "high", "low", "close"], how="all")
                df = df.sort_values("date").reset_index(drop=True)
                log.info("  %s: %d rows (%s to %s) [psx-data-reader]", symbol, len(df), df["date"].min(), df["date"].max())
                return df
        except Exception as exc:
            response = getattr(exc, "response", None)
            status_code = getattr(response, "status_code", None) or getattr(exc, "status_code", None)
            if status_code in (403, 429):
                _PSX_ACCESS_DENIED = True
                log.warning(
                    "PSX denied historical data for %s (HTTP %s); switching to Yahoo Finance",
                    symbol,
                    status_code,
                )
            elif isinstance(exc, requests.exceptions.RequestException):
                _PSX_TEMPORARILY_UNAVAILABLE = True
                log.warning("PSX history unavailable for %s; switching to Yahoo Finance", symbol)
            else:
                log.info("  psx-data-reader failed (%s), using direct scraper", exc)

    if not psx_requests_paused():
        settings = get_settings()
        interval = max(2.0, float(getattr(settings, "PSX_MIN_REQUEST_INTERVAL_SECONDS", 2)))
        df = _fetch_symbol_direct(symbol, start, end, request_interval_seconds=interval)
        if not df.empty:
            log.info("  %s: %d rows (%s to %s) [direct]", symbol, len(df), df["date"].min(), df["date"].max())
            return df
    else:
        log.info("PSX requests are paused for this scrape; skipping PSX for %s", symbol)

    # Yahoo is a separate upstream; do not retry PSX after a 403/429.
    yf_df = fetch_yahoo_ohlcv(symbol, range_str="5y")
    if not yf_df.empty:
        mask = (yf_df["date"].dt.date >= start) & (yf_df["date"].dt.date <= end)
        yf_df = yf_df.loc[mask].reset_index(drop=True)
        if not yf_df.empty:
            log.info("  %s: %d rows (%s to %s) [yahoo]", symbol, len(yf_df), yf_df["date"].min(), yf_df["date"].max())
            return yf_df

    log.warning("No data returned for %s", symbol)
    return pd.DataFrame(columns=["date", "open", "high", "low", "close", "volume"])


def fetch_yahoo_ohlcv(
    symbol: str,
    range_str: str = "3mo",
    session: requests.Session | None = None,
) -> pd.DataFrame:
    """Fetch daily OHLCV bars for a PSX ticker from Yahoo Finance (.KA suffix)."""
    clean = str(symbol or "").strip().upper()
    if not clean:
        return pd.DataFrame(columns=["date", "open", "high", "low", "close", "volume"])
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{clean}.KA?range={range_str}&interval=1d"
    client = session or requests
    try:
        resp = client.get(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=12)
        if resp.status_code != 200:
            return pd.DataFrame(columns=["date", "open", "high", "low", "close", "volume"])
        payload = resp.json()
        results = (payload.get("chart") or {}).get("result") or []
        if not results:
            return pd.DataFrame(columns=["date", "open", "high", "low", "close", "volume"])
        item = results[0]
        timestamps = item.get("timestamp") or []
        quotes = ((item.get("indicators") or {}).get("quote") or [{}])[0]
        opens = quotes.get("open") or []
        highs = quotes.get("high") or []
        lows = quotes.get("low") or []
        closes = quotes.get("close") or []
        volumes = quotes.get("volume") or []

        rows = []
        for idx, ts in enumerate(timestamps):
            c_val = closes[idx] if idx < len(closes) else None
            o_val = opens[idx] if idx < len(opens) else None
            h_val = highs[idx] if idx < len(highs) else None
            l_val = lows[idx] if idx < len(lows) else None
            v_val = volumes[idx] if idx < len(volumes) else None
            if c_val is None or float(c_val) <= 0:
                continue
            bar_date = pd.Timestamp.fromtimestamp(int(ts), tz="Asia/Karachi").tz_localize(None).normalize()
            rows.append(
                {
                    "date": bar_date,
                    "open": round(float(o_val), 4) if o_val is not None and float(o_val) > 0 else np.nan,
                    "high": round(float(h_val), 4) if h_val is not None and float(h_val) > 0 else np.nan,
                    "low": round(float(l_val), 4) if l_val is not None and float(l_val) > 0 else np.nan,
                    "close": round(float(c_val), 4),
                    "volume": int(v_val or 0),
                }
            )
        if not rows:
            return pd.DataFrame(columns=["date", "open", "high", "low", "close", "volume"])
        df = pd.DataFrame(rows)
        df = df.drop_duplicates(subset=["date"], keep="last").sort_values("date").reset_index(drop=True)
        return df
    except Exception as exc:
        log.debug("Yahoo OHLCV fetch failed for %s: %s", clean, exc)
        return pd.DataFrame(columns=["date", "open", "high", "low", "close", "volume"])


def fetch_psx_company_ohlcv(
    symbol: str,
    session: requests.Session | None = None,
) -> dict | None:
    """Fetch current-session Open/High/Low/Volume from the PSX company page."""
    clean = str(symbol or "").strip().upper()
    if not clean:
        return None
    url = f"https://dps.psx.com.pk/company/{clean}"
    client = session or requests
    try:
        resp = client.get(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=12)
        if resp.status_code != 200:
            return None
        soup = BeautifulSoup(resp.text, "html.parser")
        parsed: dict[str, float] = {}
        for item in soup.select(".stats_item"):
            label_el = item.select_one(".stats_label")
            value_el = item.select_one(".stats_value")
            if not label_el or not value_el:
                continue
            label = label_el.get_text(strip=True).lower()
            raw_val = value_el.get_text(strip=True).replace(",", "")
            if label in {"open", "high", "low", "volume"}:
                try:
                    parsed[label] = float(raw_val)
                except ValueError:
                    continue
        if not parsed:
            return None
        return {
            "open": parsed.get("open") if parsed.get("open", 0) > 0 else None,
            "high": parsed.get("high") if parsed.get("high", 0) > 0 else None,
            "low": parsed.get("low") if parsed.get("low", 0) > 0 else None,
            "volume": int(parsed["volume"]) if parsed.get("volume") is not None else None,
        }
    except Exception as exc:
        log.debug("PSX company page OHLCV fetch failed for %s: %s", clean, exc)
        return None
