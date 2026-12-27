"""
Independent Energy Intelligence Engine (additive module — does not alter physics.py or scheduler.py).

Implements:
- Configurable per-node nonlinear server power estimation:
    P_node(u) = P_idle + (P_peak - P_idle) * u^alpha
- Workload-aware consolidation (bin-packing) with migration overhead accounting
- Safe idle-server power-state recommendations ('active' | 'low-power-idle' | 'standby-candidate')
  with hard protection preventing shutdown of any node carrying active or non-migratable SLA workloads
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
    alpha: float  # utilization power exponent
    max_util_cap_pct: float  # headroom ceiling to protect SLA tail latency


def default_cluster_nodes(
    gpu_idle_kw: float = 12.0,
    gpu_peak_kw: float = 44.0,
    cpu_idle_kw: float = 5.5,
    cpu_peak_kw: float = 22.0,
    gpu_alpha: float = 1.18,
    cpu_alpha: float = 1.10,
) -> list[NodeSpec]:
    """16 conceptual rack-pod compute nodes matching PRAVAHA Zone A (GPU) and Zone B (CPU)."""
    nodes: list[NodeSpec] = []
    for i in range(1, 9):
        peak = gpu_peak_kw if i in (1, 2, 3, 5, 7) else round(gpu_peak_kw * 0.864, 1)
        nodes.append(
            NodeSpec(
                id=f"A-{i:02d}",
                zone="A",
                kind="gpu",
                p_idle_kw=gpu_idle_kw,
                p_peak_kw=peak,
                alpha=gpu_alpha,
                max_util_cap_pct=88.0,
            )
        )
    for i in range(1, 9):
        peak = cpu_peak_kw if i not in (4, 7, 8) else round(cpu_peak_kw * 0.818, 1)
        nodes.append(
            NodeSpec(
                id=f"B-{i:02d}",
                zone="B",
                kind="cpu",
                p_idle_kw=cpu_idle_kw,
                p_peak_kw=peak,
                alpha=cpu_alpha,
                max_util_cap_pct=85.0,
            )
        )
    return nodes


def node_power_kw(spec: NodeSpec, util_pct: float, state: str = "active") -> float:
    """Computes modeled electrical power (kW) for a single compute node."""
    if state == "standby-candidate":
        # Deep C-state / standby parasitic BMC management rail (~8% of idle)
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
    workload_type: str = "mixed-ai",
    migration_energy_kwh_per_node: float = 0.45,
    gpu_idle_kw: float = 12.0,
    gpu_peak_kw: float = 44.0,
    cpu_idle_kw: float = 5.5,
    cpu_peak_kw: float = 22.0,
) -> dict[str, Any]:
    """
    Compares uniform spread (baseline) allocation against energy-aware bin-packing consolidation.

    Safety rule:
    - Nodes hosting active non-migratable SLA workloads are ALWAYS pinned 'active'
      and are NEVER marked as standby candidates.
    - Migration overhead (kWh) is explicitly charged for every node consolidated away.
    """
    alpha_map = {
        "training-heavy": (1.24, 1.12),
        "inference-bursty": (1.10, 1.08),
        "mixed-ai": (1.18, 1.10),
    }
    gpu_alpha, cpu_alpha = alpha_map.get(workload_type, (1.18, 1.10))
    nodes = default_cluster_nodes(
        gpu_idle_kw=gpu_idle_kw,
        gpu_peak_kw=gpu_peak_kw,
        cpu_idle_kw=cpu_idle_kw,
        cpu_peak_kw=cpu_peak_kw,
        gpu_alpha=gpu_alpha,
        cpu_alpha=cpu_alpha,
    )
    gpu_nodes = [n for n in nodes if n.kind == "gpu"]
    cpu_nodes = [n for n in nodes if n.kind == "cpu"]

    non_mig_gpu = max(0, min(len(gpu_nodes), int(active_non_migratable_gpu_nodes)))
    non_mig_cpu = max(0, min(len(cpu_nodes), int(active_non_migratable_cpu_nodes)))

    # --- Baseline: Uniform spread across all 16 nodes ---
    baseline_it_kw = 0.0
    for n in gpu_nodes:
        baseline_it_kw += node_power_kw(n, max(0.0, min(100.0, gpu_util_pct)), "active")
    for n in cpu_nodes:
        baseline_it_kw += node_power_kw(n, max(0.0, min(100.0, cpu_util_pct)), "active")

    # --- Energy-Aware Consolidated Allocation (SLA-pinned First-Fit Decreasing) ---
    def consolidate_group(
        group: list[NodeSpec], avg_util_pct: float, pinned_count: int
    ) -> list[dict[str, Any]]:
        total_demand = max(0.0, min(100.0, avg_util_pct)) * len(group)
        alloc = [0.0] * len(group)
        remaining = total_demand
        # Step 1: Pin non-migratable SLA nodes first
        for i in range(pinned_count):
            seed_u = min(group[i].max_util_cap_pct, remaining)
            alloc[i] = seed_u
            remaining -= seed_u
        # Step 2: Consolidate remaining migratable load up to SLA headroom cap
        for i in range(len(group)):
            if remaining <= 1e-6:
                break
            headroom = max(0.0, group[i].max_util_cap_pct - alloc[i])
            take = min(headroom, remaining)
            alloc[i] += take
            remaining -= take
        # Step 3: Spill beyond headroom only if surge exceeds all caps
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
                    "powerStateFactor": 0.08 if state == "standby-candidate" else 0.72 if state == "low-power-idle" else 1.0,
                }
            )
        return out

    consolidated = consolidate_group(gpu_nodes, gpu_util_pct, non_mig_gpu) + consolidate_group(
        cpu_nodes, cpu_util_pct, non_mig_cpu
    )

    baseline_it_kw = round(baseline_it_kw, 1)
    cons_it_kw = round(sum(n["powerKw"] for n in consolidated), 1)
    baseline_total_kw = round(baseline_it_kw * pue_multiplier, 1)
    cons_total_kw = round(cons_it_kw * pue_multiplier, 1)

    standby_nodes = [n["id"] for n in consolidated if n["state"] == "standby-candidate"]
    migrations_count = len(standby_nodes)
    migration_overhead_kwh = round(migrations_count * max(0.0, migration_energy_kwh_per_node), 2)

    it_saved_kw = round(baseline_it_kw - cons_it_kw, 1)
    it_saved_pct = 0.0 if baseline_it_kw <= 0 else round((it_saved_kw / baseline_it_kw) * 100.0, 2)
    net_1h_saved_kwh = round((baseline_total_kw - cons_total_kw) - migration_overhead_kwh, 2)
    pinned_safe = all(n["state"] == "active" for n in consolidated if n["nonMigratable"])
    avg_active_util = round(
        sum(n["utilPct"] for n in consolidated if n["state"] == "active")
        / max(1, sum(1 for n in consolidated if n["state"] == "active")),
        1,
    )

    return {
        "modelType": "per_node_nonlinear_power_bin_packing",
        "dataSource": "synthetic_model",
        "workloadType": workload_type,
        "pueMultiplierAssumed": pue_multiplier,
        "safetyVerified": pinned_safe,
        "baseline": {
            "policy": "Unconsolidated (Uniform Spread)",
            "itPowerKw": baseline_it_kw,
            "totalFacilityKw": baseline_total_kw,
            "activeNodes": len(nodes),
            "standbyNodes": 0,
            "avgActiveUtilPct": round((cpu_util_pct + gpu_util_pct) / 2.0, 1),
        },
        "consolidated": {
            "policy": "Energy-Aware Consolidated (SLA-Headroom Capped)",
            "itPowerKw": cons_it_kw,
            "totalFacilityKw": cons_total_kw,
            "activeNodes": sum(1 for n in consolidated if n["state"] == "active"),
            "lowPowerIdleNodes": sum(1 for n in consolidated if n["state"] == "low-power-idle"),
            "standbyNodes": migrations_count,
            "standbyNodeIds": standby_nodes,
            "avgActiveUtilPct": avg_active_util,
            "migrationOverheadKwh": migration_overhead_kwh,
        },
        "comparison": {
            "itPowerDeltaKw": round(cons_it_kw - baseline_it_kw, 1),
            "itPowerDeltaPct": round(-it_saved_pct, 2),
            "totalFacilityDeltaKw": round(cons_total_kw - baseline_total_kw, 1),
            "netFirstHourSavedKwh": net_1h_saved_kwh,
        },
        "nodes": consolidated,
        "assumptions": [
            f"Power curve P_node = P_idle + (P_peak - P_idle) * u^alpha (GPU alpha={gpu_alpha}, CPU alpha={cpu_alpha}).",
            "Active non-migratable SLA nodes are strictly pinned active and never marked standby.",
            f"Migration overhead charged at {migration_energy_kwh_per_node:.2f} kWh per transitioned standby node.",
            "Standby draw assumes 8% of idle power (BMC/management rail retained).",
            "Modeled estimates only — zero physical hardware savings claimed.",
        ],
    }
