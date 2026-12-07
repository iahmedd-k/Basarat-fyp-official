from pathlib import Path

import scripts.prepare_feature_assets as pfa


def test_prepare_features_preserves_updated_existing_dataset(tmp_path, monkeypatch):
    parts_dir = tmp_path / "deploy_assets"
    parts_dir.mkdir()
    (parts_dir / "features_daily.parquet.part-00").write_bytes(b"seed-chunk")

    target = tmp_path / "data" / "features" / "features_daily.parquet"
    target.parent.mkdir(parents=True)
    updated_bytes = b"freshly-updated-daily-features-parquet-bytes"
    target.write_bytes(updated_bytes)

    monkeypatch.setattr(pfa, "PARTS_DIR", parts_dir)
    monkeypatch.setattr(pfa, "TARGET", target)

    result = pfa.prepare_features(force=False)

    assert result == target
    assert target.read_bytes() == updated_bytes
