# PRAVAHA Research Methodology

## Research Question
Can an adaptive, constraint-aware framework jointly optimise AI data-centre workload scheduling, server consolidation, and cooling strategy selection to reduce energy consumption, water consumption, and carbon emissions while preserving SLA deadlines and thermal safety?

## Core Mathematical Equations

### 1. Server-Level Power & Consolidation (`energy_engine.py`)
For node $i$ with utilisation $u_i \in [0, 1]$:
$$P_{\text{node}}(u_i) = \begin{cases} 0.08 \cdot P_{\text{idle}} & \text{if standby candidate (BMC rail only)} \\ 0.72 \cdot P_{\text{idle}} & \text{if low-power idle } (u_i \le 0.001) \\ P_{\text{idle}} + (P_{\text{peak}} - P_{\text{idle}}) \cdot u_i^{\alpha} & \text{otherwise} \end{cases}$$

Migration overhead is explicitly accounted for: $E_{\text{mig}} = N_{\text{standby}} \cdot e_{\text{mig}}$ (default `0.45 kWh/node`). Non-migratable SLA nodes are strictly pinned `active`.

### 2. Psychrometric Water-Energy Cooling Balance (`water_engine.py`)
- Wet-bulb temperature $T_{wb}$ via **Stull (2011)** empirical approximation.
- Cooling electrical power: $P_{\text{cool}} = \frac{Q_{\text{heat}}}{\text{COP}(T_{db}, T_{wb}, \text{RH})} \cdot f_{\text{fan/pump}}$.
- Evaporation: $W_{\text{evap}} = Q_{\text{heat}} \cdot f_{\text{latent}} \cdot 1.59\text{ L/kWh}_{\text{th}} \cdot f_{\text{approach}}$.
- Blowdown at Cycles of Concentration ($\text{CoC}$): $W_{\text{blowdown}} = \frac{W_{\text{evap}}}{\text{CoC} - 1}$.
- Make-up water: $W_{\text{makeup}} = W_{\text{evap}} + W_{\text{blowdown}}$.

### 3. Double-Counting-Free Carbon Accounting (`carbon_engine.py`)
For each hour $h \in \{0, \dots, 23\}$:
$$E_{\text{ren}, h} = E_{\text{total}, h} \cdot r_h, \qquad E_{\text{grid}, h} = E_{\text{total}, h} - E_{\text{ren}, h}$$
$$C_h = \frac{E_{\text{grid}, h} \cdot \text{CI}_h}{1000}\quad [\text{kg CO}_2\text{e}]$$

### 4. Joint Multi-Objective Pareto Optimisation (`joint_optimiser.py`)
Evaluates the complete Cartesian product of **16 coupled configurations**:
$$4\text{ cooling strategies} \times 2\text{ scheduling policies} \times 2\text{ consolidation modes}$$
1. **Hard constraint filtering**: $T_{\text{inlet}} \le 32.0\,^\circ\text{C}$, peak water $\le W_{\text{cap}}$, SLA violations $= 0$.
2. **Pareto dominance**: Feasible solution $a$ dominates $b$ iff $a_k \le b_k$ for all $k \in \{\text{Energy}, \text{Water}, \text{Carbon}\}$ and strictly $< $ on at least one objective.
3. **Reference-anchored scoring**: Fixed anchors prevent rank reversal when candidate subsets change:
   $$S_k(v) = \text{clamp}_{[0,100]}\left(\frac{A_k^{\max} - v}{A_k^{\max} - A_k^{\min}} \cdot 100\right)$$

## Experimental Policies (P0–P4)
- **P0**: Existing baseline (`evaporative` + `unshifted` + `spread`)
- **P1**: Energy-aware optimum (minimum feasible 24h `totalEnergyKwh`)
- **P2**: Water-aware optimum (minimum feasible 24h `totalWaterL`)
- **P3**: Carbon-aware optimum (minimum feasible 24h `totalCarbonKg`)
- **P4**: Joint multi-objective PRAVAHA optimum (highest reference-anchored score on the feasible Pareto frontier)
