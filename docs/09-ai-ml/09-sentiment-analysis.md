# Financial News Sentiment Analysis Documentation

## 1. Overview & Architecture

The **Basarat Sentiment Intelligence Subsystem** (`backend/app/services/sentiment_service.py` & `backend/app/tasks/sentiment_tasks.py`) provides automated NLP market sentiment scoring for Pakistan Stock Exchange (PSX) equities by processing daily news and corporate disclosures.

```mermaid
flowchart TD
    subgraph IngestionTier ["1. Multi-Source Financial News Ingestion"]
        RSS_DAWN["Dawn Business News RSS"]
        RSS_BR["Business Recorder Financial RSS"]
        RSS_PROFIT["Profit Pakistan Magazine Feeds"]
        PSX_DISC["PSX Company Disclosures Portal"]
    end

    subgraph ProcessingPipeline ["2. Cleaning, Deduplication & Named Entity Recognition"]
        COLLECT["Parallel RSS Collector Tasks (Every 30m)"]
        DEDUP["SHA-256 Title & Content Deduplication"]
        NER["PSX Ticker Extraction (e.g., OGDC, SYS, MEBL, ENGRO)"]
    end

    subgraph NLPInference ["3. FinBERT Transformer Inference"]
        LOCAL_FINBERT["Primary: Local Fine-Tuned PSX FinBERT<br/>(models/production/finbert_psx_finetuned, CPU PyTorch)"]
        HF_API["Fallback 1: Hugging Face Inference API<br/>(ProsusAI/finbert)"]
        TOKENIZER["BERT WordPiece Financial Tokenizer"]
        TRANSFORMER["FinBERT 12-Layer Transformer Core"]
        PROBA["Softmax Probabilities: P(Positive), P(Neutral), P(Negative)"]
        FALLBACK["Fallback 2: Lexical Heuristic Engine<br/>(Negation-Aware Financial Dictionary Fallback)"]
    end

    subgraph AggregationLayer ["4. Temporal Decay & Stock Aggregation"]
        POLARITY["Article Polarity: S_article = P(Pos) - P(Neg) ∈ [-1, +1]"]
        DECAY["3-Day Exponential Half-Life Time Decay Aggregation"]
        STOCK_SENT["Stock Sentiment Score S_stock(t) ∈ [-1, +1]"]
    end

    subgraph DownstreamConsumers ["5. Platform Integration"]
        REC_ENGINE["Quantitative Recommendation Engine (20% Weight)"]
        COPILOT["RAG AI Investment Copilot Context"]
        ALERTS["Sentiment Spike Mobile Push Alerts"]
    end

    IngestionTier --> COLLECT
    COLLECT --> DEDUP
    DEDUP --> NER
    NER --> LOCAL_FINBERT
    LOCAL_FINBERT --> TOKENIZER
    LOCAL_FINBERT -.->|If Local Unavailable| HF_API
    HF_API --> TOKENIZER
    TOKENIZER --> TRANSFORMER
    TRANSFORMER --> PROBA
    PROBA --> POLARITY
    HF_API -.->|If API Unavailable| FALLBACK
    FALLBACK --> POLARITY
    POLARITY --> DECAY
    DECAY --> STOCK_SENT
    STOCK_SENT --> DownstreamConsumers
```

---

## 2. FinBERT Transformer Architecture & Domain Fine-Tuning

* **Primary Production Model (`finbert_local`):** Fine-tuned PSX FinBERT checkpoint (`models/production/finbert_psx_finetuned`, loaded via `app/services/local_finbert.py` on CPU PyTorch + Transformers + Safetensors).
* **Base Architecture:** `ProsusAI/finbert` (BERT-base architecture with 12 transformer encoder layers, 768 hidden units, 12 attention heads, and 110M parameters).
* **Domain Adaptation:** Initially pretrained on **Financial PhraseBank**, then fine-tuned on labeled PSX financial news and corporate announcements (`gold_labeled.csv`).
* **Inference Fallback Chain (`app/services/sentiment_service.py`):**
  1. **Primary:** Local fine-tuned PSX FinBERT (`finbert_local`, max 96 tokens, batch size 16, CPU inference).
  2. **Fallback 1:** Hugging Face Inference API (`ProsusAI/finbert`) if local inference is unavailable or fails.
  3. **Fallback 2:** Negation-aware financial lexical heuristic if both local and API inference are unavailable.
* **Output Vector:** 3-class probability distribution:
  $$\vec{p} = [P(\text{Positive}), P(\text{Neutral}), P(\text{Negative})], \quad \text{where } \sum p_i = 1.0$$

---

## 3. Mathematical Sentiment Polarity Formulation

### 3.1 Single Article Polarity Score ($S_{\text{article}}$):
$$S_{\text{article}} = P(\text{Positive}) - P(\text{Negative}) \in [-1.0, +1.0]$$

* **Strong Positive:** $S_{\text{article}} \ge +0.15$
* **Neutral / Mixed:** $-0.15 < S_{\text{article}} < +0.15$
* **Strong Negative:** $S_{\text{article}} \le -0.15$

### 3.2 Exponential Time Decay Aggregation ($S_{\text{stock}}(t)$):
Financial news loses relevance rapidly. Our Celery sentiment task applies an **exponential half-life decay function** ($t_{1/2} = 3\text{ days}$), giving higher weight to fresh breaking news while gracefully depreciating older articles:

$$w_i = \exp\left(-\frac{\ln(2) \cdot (t - t_i)}{3}\right)$$

$$S_{\text{stock}}(t) = \frac{\sum_{i=1}^N w_i \cdot S_{\text{article}, i}}{\sum_{i=1}^N w_i}$$

---

## 4. Algorithmic Lexical Fallback Engine

If both local FinBERT inference and the external Hugging Face API are unavailable (or experience rate limiting / network downtime), `sentiment_service.py` activates an internal **negation-aware financial lexical analyzer**:
1. Scans text against a curated financial lexicon (e.g., *profit surge, dividend declared, revenue growth* vs. *loss, default, penalty, downgrade*).
2. Uses a **3-word preceding negation window** (e.g., "did *not* report *growth*" properly inverts to negative).
3. Assigns baseline bounded polarity to ensure downstream recommendation pipelines never experience runtime outages.

---

## 5. API Endpoints

* **`GET /api/v1/sentiment/market`:** Returns overall PSX market mood (Bullish, Neutral, Bearish distribution).
* **`GET /api/v1/sentiment/{symbol}`:** Returns the 30-day time-decayed score, article volume, and latest news headlines for a specific stock.
