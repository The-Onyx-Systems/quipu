from __future__ import annotations

import argparse
import hashlib
import json
import sqlite3
import subprocess
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import numpy as np

ALGORITHM_VERSION = "0.1.0"
MIN_VALUE_COVERAGE = 0.8
MIN_PRIMARY_CORDS = 16
REFERENCE_GROUPS = {
    "state": {
        "lengths": [2, 4, 1],
        "totals": [800, 700, 500],
        "orders": [[1, 2], [3, 4, 5, 6], [25]],
    },
    "local": {
        "lengths": [6, 9, 1],
        "totals": [800, 580, 500],
        "orders": [list(range(7, 13)), list(range(13, 22)), [26]],
    },
}


@dataclass
class SequenceData:
    quipu_id: str
    alias: str | None
    cords: list[dict[str, Any]]
    all_cords: list[dict[str, Any]]
    values: np.ndarray
    colors: np.ndarray
    orders: np.ndarray
    subsidiary_counts: np.ndarray


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def git_revision() -> str | None:
    try:
        return subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"],
            stderr=subprocess.DEVNULL,
            text=True,
        ).strip()
    except (OSError, subprocess.CalledProcessError):
        return None


def read_corpus(path: Path) -> tuple[list[SequenceData], dict[str, Any]]:
    if not path.is_file():
        raise FileNotFoundError(f"Corpus database not found: {path}")

    with sqlite3.connect(path) as connection:
        connection.row_factory = sqlite3.Row
        quipus = connection.execute(
            "SELECT quipu_id, alias FROM quipu ORDER BY quipu_id"
        ).fetchall()
        rows = connection.execute(
            """
            SELECT cord_id, quipu_id, record_index, recorded_order, total_value,
                   color_pattern, value_status, color_status, okr_level,
                   parent_cord_id, okr_group_id
            FROM cord
            ORDER BY quipu_id, COALESCE(recorded_order, record_index),
                     record_index, cord_id
            """
        ).fetchall()

    cords_by_quipu: dict[str, list[dict[str, Any]]] = {
        row["quipu_id"]: [] for row in quipus
    }
    for row in rows:
        cords_by_quipu[row["quipu_id"]].append(dict(row))

    sequences: list[SequenceData] = []
    for quipu in quipus:
        cords = cords_by_quipu[quipu["quipu_id"]]
        primary = [cord for cord in cords if cord["okr_level"] == 1]
        children: dict[str, int] = {}
        for cord in cords:
            if cord["parent_cord_id"]:
                children[cord["parent_cord_id"]] = (
                    children.get(cord["parent_cord_id"], 0) + 1
                )
        primary.sort(
            key=lambda cord: (
                cord["recorded_order"] is None,
                cord["recorded_order"] or cord["record_index"],
                cord["record_index"],
                cord["cord_id"],
            )
        )

        sequences.append(
            SequenceData(
                quipu_id=quipu["quipu_id"],
                alias=quipu["alias"],
                cords=primary,
                all_cords=cords,
                values=np.array(
                    [
                        np.nan if cord["total_value"] is None else cord["total_value"]
                        for cord in primary
                    ],
                    dtype=float,
                ),
                colors=np.array(
                    [cord["color_pattern"] or "" for cord in primary], dtype=object
                ),
                orders=np.array(
                    [
                        cord["recorded_order"]
                        if cord["recorded_order"] is not None
                        else cord["record_index"]
                        for cord in primary
                    ],
                    dtype=float,
                ),
                subsidiary_counts=np.array(
                    [children.get(cord["cord_id"], 0) for cord in primary],
                    dtype=float,
                ),
            )
        )

    value_count = sum(row["total_value"] is not None for row in rows)
    color_count = sum(bool(row["color_pattern"]) for row in rows)
    level_counts: dict[str, int] = {}
    parent_links = 0
    for row in rows:
        level = str(row["okr_level"])
        level_counts[level] = level_counts.get(level, 0) + 1
        parent_links += row["parent_cord_id"] is not None

    profile = {
        "dataset_version": "open-quipu-medium",
        "quipu_count": len(quipus),
        "cord_count": len(rows),
        "primary_cord_count": sum(len(item.cords) for item in sequences),
        "value_coverage": round(value_count / len(rows), 4) if rows else 0,
        "color_coverage": round(color_count / len(rows), 4) if rows else 0,
        "cords_by_level": level_counts,
        "parent_child_links": parent_links,
        "source_sha256": sha256(path),
    }
    return sequences, profile


def reference_color_signatures(path: Path) -> dict[str, list[list[bool]]]:
    with sqlite3.connect(path) as connection:
        rows = connection.execute(
            """
            SELECT recorded_order, color_pattern
            FROM cord
            WHERE quipu_id = 'QU1001' AND okr_level = 1
            ORDER BY recorded_order, record_index, cord_id
            """
        ).fetchall()

    colors = {order: color or "" for order, color in rows}
    signatures: dict[str, list[list[bool]]] = {}
    for name, model in REFERENCE_GROUPS.items():
        signatures[name] = []
        for group_orders in model["orders"]:
            sequence = [colors.get(order, "") for order in group_orders]
            signatures[name].append(
                [
                    bool(left and right and left == right)
                    for left, right in zip(sequence, sequence[1:])
                ]
            )
    return signatures


def _window_components(
    values: np.ndarray,
    colors: np.ndarray,
    orders: np.ndarray,
    subsidiary_counts: np.ndarray,
    model_name: str,
    model: dict[str, Any],
    color_signatures: dict[str, list[list[bool]]],
) -> tuple[np.ndarray, dict[str, np.ndarray]]:
    lengths = model["lengths"]
    window_length = sum(lengths)
    starts = np.arange(max(0, len(values) - window_length + 1))
    if not len(starts):
        return np.array([], dtype=float), {}

    valid = np.isfinite(values)
    numeric = np.where(valid, values, 0)
    value_sums = np.concatenate(([0.0], np.cumsum(numeric)))
    missing_sums = np.concatenate(([0], np.cumsum(~valid)))
    child_sums = np.concatenate(([0.0], np.cumsum(subsidiary_counts)))

    numeric_scores: list[np.ndarray] = []
    group_coverages: list[np.ndarray] = []
    color_matches: list[np.ndarray] = []
    position_matches: list[np.ndarray] = []
    offset = 0
    for group_index, (length, expected) in enumerate(
        zip(lengths, model["totals"], strict=True)
    ):
        end = starts + offset + length
        begin = starts + offset
        group_values = value_sums[end] - value_sums[begin]
        missing = missing_sums[end] - missing_sums[begin]
        coverage = 1 - missing / length
        group_coverages.append(coverage)
        numeric_scores.append(
            np.exp(-5 * np.abs(group_values - expected) / max(abs(expected), 1))
        )

        expected_transitions = color_signatures[model_name][group_index]
        if expected_transitions:
            observed_equal: list[np.ndarray] = []
            for relative in range(length - 1):
                left = colors[starts + offset + relative]
                right = colors[starts + offset + relative + 1]
                observed_equal.append((left != "") & (left == right))
            observed = np.stack(observed_equal, axis=1)
            expected_array = np.array(expected_transitions, dtype=bool)
            color_matches.append(np.mean(observed == expected_array, axis=1))

            actual_orders = np.stack(
                [orders[starts + offset + relative] for relative in range(length)],
                axis=1,
            )
            deltas = np.diff(actual_orders, axis=1)
            position_matches.append(np.mean(deltas == 1, axis=1))
        else:
            color_matches.append(np.full(len(starts), 0.5))
            position_matches.append(np.ones(len(starts)))
        offset += length

    coverage_matrix = np.stack(group_coverages, axis=1)
    coverage = np.mean(coverage_matrix, axis=1)
    complete = np.all(coverage_matrix >= MIN_VALUE_COVERAGE, axis=1)
    numeric_score = np.mean(np.stack(numeric_scores, axis=1), axis=1)
    color_score = np.mean(np.stack(color_matches, axis=1), axis=1)
    position_score = np.mean(np.stack(position_matches, axis=1), axis=1)
    child_rate = (
        child_sums[starts + window_length] - child_sums[starts]
    ) / window_length
    structure_score = np.exp(-3 * np.abs(child_rate - 2 / 28))
    total_score = (
        0.55 * numeric_score
        + 0.20 * position_score
        + 0.15 * color_score
        + 0.10 * structure_score
    )
    total_score[~complete] = -1
    components = {
        "score_num": numeric_score,
        "score_pos": position_score,
        "score_color": color_score,
        "score_structure": structure_score,
        "coverage": coverage,
        "group_coverage": coverage_matrix,
        "group_totals": np.stack(
            [
                value_sums[starts + sum(lengths[:index + 1])]
                - value_sums[starts + sum(lengths[:index])]
                for index in range(len(lengths))
            ],
            axis=1,
        ),
    }
    return total_score, components


def score_sequence(
    sequence: SequenceData,
    color_signatures: dict[str, list[list[bool]]],
) -> dict[str, Any] | None:
    best: dict[str, Any] | None = None
    for name, model in REFERENCE_GROUPS.items():
        scores, components = _window_components(
            sequence.values,
            sequence.colors,
            sequence.orders,
            sequence.subsidiary_counts,
            name,
            model,
            color_signatures,
        )
        if not len(scores) or np.max(scores) < 0:
            continue
        index = int(np.argmax(scores))
        if best is not None and scores[index] <= best["combined_score"]:
            continue
        length = sum(model["lengths"])
        start = index
        best = {
            "combined_score": float(scores[index]),
            "pattern": name,
            "start_index": start,
            "end_index": start + length - 1,
            "start_order": int(sequence.orders[start]),
            "end_order": int(sequence.orders[start + length - 1]),
            "scores": {
                key: float(value[index])
                for key, value in components.items()
                if key in {"score_num", "score_pos", "score_color", "score_structure", "coverage"}
            },
            "group_coverage": [
                round(float(value), 4)
                for value in components["group_coverage"][index]
            ],
            "group_totals": [
                None
                if coverage < MIN_VALUE_COVERAGE
                else round(float(total), 2)
                for total, coverage in zip(
                    components["group_totals"][index],
                    components["group_coverage"][index],
                    strict=True,
                )
            ],
            "cord_ids": [
                cord["cord_id"]
                for cord in sequence.cords[start : start + length]
            ],
        }
    return best


def cord_record(cord: dict[str, Any]) -> dict[str, Any]:
    return {
        "cord_id": cord["cord_id"],
        "recorded_order": cord["recorded_order"],
        "record_index": cord["record_index"],
        "total_value": cord["total_value"],
        "color_pattern": cord["color_pattern"],
        "value_status": cord["value_status"],
        "color_status": cord["color_status"],
        "okr_level": cord["okr_level"],
        "parent_cord_id": cord["parent_cord_id"],
        "okr_group_id": cord.get("okr_group_id"),
    }


def build_cord_index(
    sequences: list[SequenceData],
    reference_cords: list[dict[str, Any]],
    dataset_version: str,
) -> dict[str, Any]:
    return {
        "schema_version": "1.0",
        "dataset_version": dataset_version,
        "reference": {
            "quipu_id": "QU1001",
            "cords": [cord_record(cord) for cord in reference_cords],
        },
        "quipus": [
            {
                "quipu_id": sequence.quipu_id,
                "alias": sequence.alias,
                "cords": [cord_record(cord) for cord in sequence.all_cords],
            }
            for sequence in sequences
        ],
    }


def read_reference_cords(path: Path) -> list[dict[str, Any]]:
    with sqlite3.connect(path) as connection:
        connection.row_factory = sqlite3.Row
        rows = connection.execute(
            """
            SELECT cord_id, record_index, recorded_order, total_value,
                   color_pattern, value_status, color_status, okr_level,
                   parent_cord_id
            FROM cord
            WHERE quipu_id = 'QU1001'
            ORDER BY COALESCE(recorded_order, record_index), record_index, cord_id
            """
        ).fetchall()
    return [dict(row) for row in rows]


def empirical_p(observed: float, null: np.ndarray) -> float:
    return float((1 + np.count_nonzero(null >= observed)) / (len(null) + 1))


def benjamini_hochberg(items: list[dict[str, Any]]) -> None:
    ordered = sorted(items, key=lambda item: item["p_empirical"])
    count = len(ordered)
    adjusted = 1.0
    for index in range(count - 1, -1, -1):
        adjusted = min(
            adjusted,
            ordered[index]["p_empirical"] * count / (index + 1),
        )
        ordered[index]["p_adjusted"] = min(1.0, adjusted)


def analyze(
    corpus_path: Path,
    reference_path: Path,
    permutations: int,
    seed: int,
) -> dict[str, Any]:
    sequences, profile = read_corpus(corpus_path)
    color_signatures = reference_color_signatures(reference_path)
    rng = np.random.default_rng(seed)
    results: list[dict[str, Any]] = []
    null_distributions: dict[str, list[float]] = {}

    for sequence in sequences:
        cord_count = len(sequence.cords)
        coverage = (
            float(np.count_nonzero(np.isfinite(sequence.values)) / cord_count)
            if cord_count
            else 0
        )
        eligible = cord_count >= MIN_PRIMARY_CORDS and coverage >= MIN_VALUE_COVERAGE
        observed = score_sequence(sequence, color_signatures) if eligible else None
        result: dict[str, Any] = {
            "quipu_id": sequence.quipu_id,
            "alias": sequence.alias,
            "eligible": bool(eligible and observed is not None),
            "primary_cord_count": cord_count,
            "coverage": round(coverage, 4),
            "sub_score": observed["scores"] if observed else None,
            "structural_score": round(observed["combined_score"], 6) if observed else None,
            "pattern": observed["pattern"] if observed else None,
            "matched_segment": (
                {
                    "start_order": observed["start_order"],
                    "end_order": observed["end_order"],
                    "cord_ids": observed["cord_ids"],
                    "group_totals": observed["group_totals"],
                    "group_coverage": observed["group_coverage"],
                }
                if observed
                else None
            ),
            "p_empirical": None,
            "p_adjusted": None,
            "effect_size": None,
            "robustness": None,
            "explanation": [],
        }
        if observed is None:
            result["explanation"] = [
                "No hay un segmento evaluable con cobertura suficiente."
            ]
            results.append(result)
            continue

        null_scores = np.empty(permutations, dtype=float)
        for iteration in range(permutations):
            order = rng.permutation(cord_count)
            permuted = SequenceData(
                quipu_id=sequence.quipu_id,
                alias=sequence.alias,
                cords=sequence.cords,
                all_cords=sequence.all_cords,
                values=sequence.values[order],
                colors=sequence.colors[order],
                orders=sequence.orders,
                subsidiary_counts=sequence.subsidiary_counts[order],
            )
            shuffled = score_sequence(permuted, color_signatures)
            null_scores[iteration] = (
                shuffled["combined_score"] if shuffled else -1.0
            )
        result["p_empirical"] = empirical_p(observed["combined_score"], null_scores)
        result["effect_size"] = round(
            float(observed["combined_score"] - np.mean(null_scores)), 6
        )
        result["explanation"] = [
            f"Mejor ajuste al bloque {observed['pattern']} entre los segmentos evaluables.",
            f"Cobertura del quipu: {coverage:.0%}; cobertura por grupo: "
            + ", ".join(f"{value:.0%}" for value in observed["group_coverage"])
            + ".",
            "El valor p contrasta el orden observado con permutaciones dentro de esta ficha; no demuestra equivalencia histórica.",
        ]
        null_distributions[sequence.quipu_id] = null_scores.tolist()
        results.append(result)

    tested = [item for item in results if item["p_empirical"] is not None]
    benjamini_hochberg(tested)
    robust_counts = {item["quipu_id"]: 0 for item in tested}
    for _weights in (
        (0.55, 0.20, 0.15, 0.10),
        (0.45, 0.25, 0.15, 0.15),
        (0.65, 0.15, 0.10, 0.10),
    ):
        # These scenarios rerank the observed component scores without
        # changing the prespecified permutation statistic.
        scenario_scores = []
        for item in tested:
            scores = item["sub_score"] or {}
            value = sum(
                weight * scores.get(key, 0)
                for weight, key in zip(
                    _weights,
                    ("score_num", "score_pos", "score_color", "score_structure"),
                    strict=True,
                )
            )
            scenario_scores.append((value, item))
        for _, item in sorted(scenario_scores, key=lambda pair: pair[0], reverse=True)[:10]:
            robust_counts[item["quipu_id"]] += 1

    for item in tested:
        item["robustness"] = round(robust_counts[item["quipu_id"]] / 3, 4)
        item["ranking_score"] = round(
            0.60 * item["structural_score"]
            + 0.30 * (1 - item["p_adjusted"])
            + 0.10 * item["robustness"],
            6,
        )
    for item in results:
        item.setdefault("ranking_score", None)

    ranking = sorted(
        tested,
        key=lambda item: (
            item["ranking_score"],
            item["structural_score"],
            -(item["p_adjusted"] or 1),
        ),
        reverse=True,
    )
    for rank, item in enumerate(ranking, start=1):
        item["rank"] = rank

    detail_ids = {item["quipu_id"] for item in ranking[:6]}
    details: dict[str, Any] = {}
    for sequence in sequences:
        if sequence.quipu_id not in detail_ids:
            continue
        details[sequence.quipu_id] = {
            "quipu_id": sequence.quipu_id,
            "alias": sequence.alias,
            "cords": [
                {
                    "cord_id": cord["cord_id"],
                    "recorded_order": cord["recorded_order"],
                    "record_index": cord["record_index"],
                    "total_value": cord["total_value"],
                    "color_pattern": cord["color_pattern"],
                    "value_status": cord["value_status"],
                    "color_status": cord["color_status"],
                    "okr_level": cord["okr_level"],
                    "parent_cord_id": cord["parent_cord_id"],
                }
                for cord in sequence.all_cords
            ],
        }

    top_nulls = {
        item["quipu_id"]: null_distributions[item["quipu_id"]]
        for item in ranking[:6]
    }
    for item in ranking:
        item["null_summary"] = (
            {
                "mean": round(float(np.mean(null_distributions[item["quipu_id"]])), 6),
                "sd": round(float(np.std(null_distributions[item["quipu_id"]])), 6),
                "permutations": permutations,
            }
            if item["quipu_id"] in top_nulls
            else None
        )

    reference_cords = read_reference_cords(reference_path)
    artifact = {
        "schema_version": "1.0",
        "dataset_version": profile["dataset_version"],
        "run_id": f"{profile['source_sha256'][:10]}-{seed}-{permutations}",
        "generated_at": datetime.now(UTC).isoformat(),
        "algorithm_version": ALGORITHM_VERSION,
        "source": {
            "corpus_sha256": profile.pop("source_sha256"),
            "reference_id": "QU1001",
        },
        "summary": profile,
        "parameters": {
            "permutations": permutations,
            "random_seed": seed,
            "null_model": "within_quipu_primary_cord_bundle_permutation",
            "permutation_unit": "level_1_cord_with_its_descendants",
            "min_primary_cords": MIN_PRIMARY_CORDS,
            "min_value_coverage": MIN_VALUE_COVERAGE,
            "score_weights": {
                "numeric": 0.55,
                "positional": 0.20,
                "color_pattern": 0.15,
                "structure": 0.10,
            },
            "ranking_weights": {
                "structural_similarity": 0.60,
                "adjusted_evidence": 0.30,
                "robustness": 0.10,
            },
            "multiple_testing": "Benjamini-Hochberg FDR",
        },
        "huanuco_reference": {
            "reference_id": "QU1001",
            "cords": reference_cords,
            "blocks": {
                name: {
                    "groups": model["orders"],
                    "expected_group_totals": model["totals"],
                    "expected_total": sum(model["totals"]),
                }
                for name, model in REFERENCE_GROUPS.items()
            },
            "notes": [
                "The reference is excluded from the archaeological corpus.",
                "Missing values remain missing and are never converted to zero.",
                "Color comparison uses within-group equality patterns, not semantic color meanings.",
                "Spacing measurements are not used as archaeological comparators.",
            ],
        },
        "ranking": ranking,
        "candidates": results,
        "details": details,
        "validation": {
            quipu_id: {
                "observed_score": next(
                    item["structural_score"]
                    for item in ranking
                    if item["quipu_id"] == quipu_id
                ),
                "null_distribution": values,
                "permutations": permutations,
            }
            for quipu_id, values in top_nulls.items()
        },
    }
    cord_index = build_cord_index(
        sequences,
        reference_cords,
        profile["dataset_version"],
    )
    return artifact, cord_index


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate QuipuRank artifacts.")
    parser.add_argument(
        "--corpus",
        type=Path,
        default=Path("data/open-quipu/quipus/medium/quipus.sqlite"),
    )
    parser.add_argument(
        "--reference",
        type=Path,
        default=Path("data/huanuco/huanuco.sqlite"),
    )
    parser.add_argument("--permutations", type=int, default=1000)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--output", type=Path, default=Path("artifacts/analysis.json"))
    parser.add_argument(
        "--public-copy",
        type=Path,
        default=Path("frontend/public/data/analysis.json"),
    )
    parser.add_argument(
        "--cords-output",
        type=Path,
        default=Path("artifacts/cords.json"),
    )
    parser.add_argument(
        "--cords-public-copy",
        type=Path,
        default=Path("frontend/public/data/cords.json"),
    )
    args = parser.parse_args()

    if args.permutations < 1:
        parser.error("--permutations must be a positive integer")
    output, cord_index = analyze(args.corpus, args.reference, args.permutations, args.seed)
    revision = git_revision()
    if revision:
        output["source"]["git_revision"] = revision
    text = json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n"
    for destination in (args.output, args.public_copy):
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_text(text, encoding="utf-8")
        print(f"Wrote {destination} ({destination.stat().st_size:,} bytes)")
    cords_text = json.dumps(cord_index, ensure_ascii=False, separators=(",", ":")) + "\n"
    for destination in (args.cords_output, args.cords_public_copy):
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_text(cords_text, encoding="utf-8")
        print(f"Wrote {destination} ({destination.stat().st_size:,} bytes)")
    print(
        f"Analyzed {output['summary']['quipu_count']} quipus; "
        f"{len(output['ranking'])} eligible; top result "
        f"{output['ranking'][0]['quipu_id'] if output['ranking'] else 'none'}."
    )


if __name__ == "__main__":
    main()
