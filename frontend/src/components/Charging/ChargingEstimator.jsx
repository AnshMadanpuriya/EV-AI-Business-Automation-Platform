import React, { useState } from "react";
import { Clock3, Info } from "lucide-react";
import { estimateCharge, duration } from "./chargingMath";
export default function ChargingEstimator({ connection }) {
  const [form, setForm] = useState({
    batteryKwh: "40",
    fromPercent: "20",
    toPercent: "80",
    vehicleLimitKw: "50",
  });
  const [manualPower, setManualPower] = useState("50"),
    [manualMode, setManualMode] = useState("DC");
  const power = connection?.powerKw || manualPower,
    mode = connection?.mode || manualMode;
  const result = estimateCharge({ ...form, chargerKw: power, mode });
  const set = (key) => (event) =>
    setForm((p) => ({ ...p, [key]: event.target.value }));
  return (
    <details className="charging-estimator" open>
      <summary>
        <Clock3 size={18} /> Plan your charging time <span>Estimate</span>
      </summary>
      <p>
        Enter your vehicle’s usable battery capacity and charge limit. Defaults
        are examples.
      </p>
      <div className="charging-estimator-fields">
        <label>
          Battery capacity (kWh)
          <input
            type="number"
            min="1"
            max="250"
            step="0.1"
            value={form.batteryKwh}
            onChange={set("batteryKwh")}
          />
        </label>
        <label>
          Vehicle {mode} limit (kW)
          <input
            type="number"
            min="0.1"
            max="1000"
            step="0.1"
            value={form.vehicleLimitKw}
            onChange={set("vehicleLimitKw")}
          />
        </label>
        <label>
          From (%)
          <input
            type="number"
            min="0"
            max="99"
            value={form.fromPercent}
            onChange={set("fromPercent")}
          />
        </label>
        <label>
          To (%)
          <input
            type="number"
            min="1"
            max="100"
            value={form.toPercent}
            onChange={set("toPercent")}
          />
        </label>
        {!connection?.powerKw && (
          <label>
            Charger power (kW)
            <input
              type="number"
              min="0.1"
              max="1000"
              step="0.1"
              value={manualPower}
              onChange={(e) => setManualPower(e.target.value)}
            />
          </label>
        )}
        {!connection?.mode && (
          <label>
            Charging type
            <select
              value={manualMode}
              onChange={(e) => setManualMode(e.target.value)}
            >
              <option>DC</option>
              <option>AC</option>
            </select>
          </label>
        )}
      </div>
      {result ? (
        <div className="charging-time-result" role="status">
          <span>Estimated charging time</span>
          <strong>
            {duration(result.minMinutes)} – {duration(result.maxMinutes)}
          </strong>
          <small>
            {result.batteryEnergyKwh.toFixed(1)} kWh into the battery · capped
            at {result.effectiveKw} kW
          </small>
        </div>
      ) : (
        <p role="alert" className="charging-error">
          Enter valid values, with target charge higher than starting charge.
        </p>
      )}
      <p className="charging-estimate-note">
        <Info size={15} /> Planning estimate, not a charging guarantee. Includes
        a loss/taper allowance; temperature, shared power and the vehicle
        charging curve change actual time. Queue time is excluded.
      </p>
    </details>
  );
}
