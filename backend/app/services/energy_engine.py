"""
Independent Energy Intelligence Engine (additive module — does not alter physics.py or scheduler.py).

Implements:
- Per-node nonlinear server power estimation: P_node(u) = P_idle + (P_peak - P_idle) * u^alpha
- CPU/GPU workload profiling and capacity-aware bin-packing consolidation
- Safe idle-server power-state recommendations ('active' | 'low-power-idle' | 'standby-candidate')
  with hard protection preventing shutdown of any node carrying active or non-migratable workloads
- Side-by-side reproducible comparison: Unconsolidated Baseline vs Energy-Aware Consolidated Allocation
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class NodeSpec:
    id: str
    zone: str
    kind: str  # "gpu" | "cpu"
    p_idle_kw: float
    p_peak_kw: float
    alpha: float  # sub-linear/super-linear utilization exponent
    max_util_cap_pct: float  # headroom ceiling to preserve SLA latency


def default_cluster_nodes() -> list[NodeSpec]:
    """16 conceptual rack-pod compute nodes matching PRAVAHA Zone A (GPU) and Zone B (CPU)."""
    nodes: list[NodeSpec] = []
    for i in range(1, 9):
        nodes.append(
            NodeSpec(
                id=f"A-{i:02d}",
                zone="A",
                kind="gpu",
                p_idle_kw=12.0,
                p_peak_kw=44.0 if i in (1, 2, 3, 5, 7) else 38.0,
                alpha=1.18,
                max_util_cap_pct=88.0,
            )
        )
    for i in range(1, 9):
        nodes.append(
            NodeSpec(
                id=f"B-{i:02d}",
                zone="B",
                kind="cpu",
                p_idle_kw=5.5,
                p_peak_kw=22.0 if i not in (4, 7, 8) else 18.0,
                alpha=1.10,
                max_util_cap_pct=85.0,
            )
        )
    return nodes


def node_power_kw(spec: NodeSpec, util_pct: float, state: str = "active") -> float:
    """Computes modeled electrical power (kW) for a single compute node."""
    if state == "standby-candidate":
        # Deep C-state / standby parasitic BMC draw (~6% of idle)
        return round(spec.p_idle_kw * 0.08, 2)
    u = max(0.0, min(1.0, util_pct / 100.0))
    if u <= 0.001:
        return round(spec.p_idle_kw * (0.72 if state == "low-power-idle" else 1.0), 2)
    return round(spec.p_idle_kw + (spec.p_peak_kw - spec.p_idle_kw) * (u**spec.alpha), 2)


def analyze_energy_consolidation(
    cpu_util_pct: float,
    gpu_util_pct: float,
    active_non_migratable_gpu_nodes: int = 2,
    active_non_migratable_cpu_nodes: int = 2,
    pue_multiplier: float = 1.32,
) -> dict[str, Any]:
    """
    Compares spread (baseline) allocation against energy-aware bin-packing consolidation.

    Safety rule:
    - Nodes flagged as hosting active non-migratable SLA workloads are ALWAYS pinned 'active'
      and are NEVER marked as standby candidates.
    - Headroom cap (max_util_cap_pct) protects tail latency and burst SLA capacity.
    """
    nodes = default_cluster_nodes()
    gpu_nodes = [n for n in nodes if n.kind == "gpu"]
    cpu_nodes = [n for n in nodes if n.kind == "cpu"]

    non_mig_gpu = max(0, min(len(gpu_nodes), int(active_non_migratable_gpu_nodes)))
    non_mig_cpu = max(0, min(len(cpu_nodes), int(active_non_migratable_cpu_nodes)))

    # --- Baseline: Evenly spread load across all 8 GPU + 8 CPU nodes ---
    baseline_alloc: list[dict[str, Any]] = []
    baseline_it_kw = 0.0
    for idx, n in enumerate(gpu_nodes):
        has_sla = idx < non_mig_gpu
        u = max(0.0, min(100.0, gpu_util_pct))
        pw = node_power_kw(n, u, "active")
        baseline_it_kw += pw
        baseline_alloc.append({"id": n.id, "kind": "gpu", "utilPct": round(u, 1), "powerKw": pw, "nonMigratable": has_sla, "state": "active"})
    for idx, n in enumerate(cpu_nodes):
        has_sla = idx < non_mig_cpu
        u = max(0.0, min(100.0, cpu_util_pct))
        pw = node_power_kw(n, u, "active")
        baseline_it_kw += pw
        baseline_alloc.append({"id": n.id, "kind": "cpu", "utilPct": round(u, 1), "powerKw": pw, "nonMigratable": has_sla, "state": "active"})

    # --- Energy-Aware Consolidated Allocation (First-Fit Decreasing respecting non-migratable SLA pins) ---
    def consolidate_group(
        group: list[NodeSpec], avg_util_pct: float, pinned_count: int
    ) -> list[dict[str, Any]]:
        total_demand = max(0.0, min(100.0, avg_util_pct)) * len(group)
        # Step 1: Allocate minimum baseline share to non-migratable pinned nodes first
        alloc = [0.0] * len(group)
        remaining = total_demand
        for i in range(pinned_count):
            seed_u = min(group[i].max_util_cap_pct, remaining)
            alloc[i] = seed_u
            remaining -= seed_u
        # Step 2: Pack remaining migratable load onto active nodes up to SLA headroom cap
        for i in range(len(group)):
            if remaining <= 1e-6:
                break
            headroom = max(0.0, group[i].max_util_cap_pct - alloc[i])
            take = min(headroom, remaining)
            alloc[i] += take
            remaining -= take
        # Step 3: If demand exceeds all caps (high surge), spill cleanly back up to 100%
        if remaining > 1e-6:
            for i in range(len(group)):
                if remaining <= 1e-6:
                    break
                take = min(100.0 - alloc[i], remaining)
                alloc[i] += take
                remaining -= take

        out: list[dict[str, Any]] = []
        for i, n in enumerate(group):
            is_pinned = i < pinned_count
            u = round(alloc[i], 1)
            if is_pinned or u > 12.0:
                state = "active"
            elif u > 0.1:
                state = "low-power-idle"
            else:
                # Hard safety check: NEVER recommend standby if non-migratable or active load exists
                state = "standby-candidate"
            pw = node_power_kw(n, u, state)
            out.append(
                {
                    "id": n.id,
                    "zone": n.zone,
                    "kind": n.kind,
                    "utilPct": u,
                    "powerKw": pw,
                    "nonMigratable": is_pinned,
                    "state": state,
                }
            )
        return out

    cons_gpu = consolidate_group(gpu_nodes, gpu_util_pct, non_mig_gpu)
    cons_cpu = consolidate_group(cpu_nodes, cpu_util_pct, non_mig_cpu)
    consolidated = cons_gpu + cons_cpu

    baseline_it_kw = round(baseline_it_kw, 1)
    cons_it_kw = round(sum(n["powerKw"] for n in consolidated), 1)
    baseline_total_kw = round(baseline_it_kw * pue_multiplier, 1)
    cons_total_kw = round(cons_it_kw * pue_multiplier, 1)

    it_saved_kw = round(baseline_it_kw - cons_it_kw, 1)
    it_saved_pct = 0.0 if baseline_it_kw <= 0 else round((it_saved_kw / baseline_it_kw) * 100.0, 2)
    standby_nodes = [n["id"] for n in consolidated if n["state"] == "standby-candidate"]
    pinned_safe = all(
        n["state"] == "active" for n in consolidated if n["nonMigratable"]
    )

    return {
        "modelType": "per_node_nonlinear_power_bin_packing",
        "dataSource": "synthetic_model",
        "pueMultiplierAssumed": pue_multiplier,
        "safetyVerified": pinned_safe,
        "baseline": {
            "policy": "Unconsolidated (Uniform Spread)",
            "itPowerKw": baseline_it_kw,
            "totalFacilityKw": baseline_total_kw,
            "activeNodes": len(nodes),
            "standbyNodes": 0,
        },
        "consolidated": {
            "policy": "Energy-Aware Consolidated (SLA-Headroom Capped)",
            "itPowerKw": cons_it_kw,
            "totalFacilityKw": cons_total_kw,
            "activeNodes": sum(1 for n in consolidated if n["state"] == "active"),
            "lowPowerIdleNodes": sum(1 for n in consolidated if n["state"] == "low-power-idle"),
            "standbyNodes": len(standby_nodes),
            "standbyNodeIds": standby_nodes,
        },
        "comparison": {
            "itPowerDeltaKw": round(cons_it_kw - baseline_it_kw, 1),
            "itPowerDeltaPct": round(-it_saved_pct, 2),
            "totalFacilityDeltaKw": round(cons_total_kw - baseline_total_kw, 1),
        },
        "nodes": consolidated,
        "assumptions": [
            "Power curve P(u) = P_idle + (P_peak - P_idle) * u^alpha (GPU alpha=1.18, CPU alpha=1.10).",
            "Active non-migratable SLA nodes are strictly pinned active and never marked standby.",
            "Standby draw assumes 8% of idle power (BMC/management rail retained).",
            "Modeled savings depend on actual workload elasticity; zero physical savings claimed.",
        ],
    }
