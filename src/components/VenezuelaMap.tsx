import { useMemo, useState, useEffect } from "react";
import {
  ComposableMap,
  Geographies,
  Geography,
  ZoomableGroup,
} from "react-simple-maps";
import { geoCentroid } from "d3-geo";

const GEO_URL = "/venezuela-states.json";

/**
 * Normalize a state name for matching: uppercase, trim, strip accents AND spaces.
 * This ensures "DistritoCapital" matches "DISTRITO CAPITAL" etc.
 */
function normEstado(s: string): string {
  return s
    .toUpperCase()
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "");
}

/** Alias map for states that have different names in GeoJSON vs GPON data */
const ESTADO_ALIASES: Record<string, string> = {
  VARGAS: "LAGUAIRA",        // Vargas was renamed to La Guaira in 2019
  LAGUAIRA: "VARGAS",        // reverse lookup
};

interface Props {
  /** Array of { name: string; value: number } from porEstado */
  data: { name: string; value: number }[];
  /** Numeric key that triggers a reset when incremented */
  resetKey?: number;
  /** Optional callback when a state is clicked */
  onStateClick?: (stateName: string) => void;
  /** Optional current selected state for highlighting */
  selectedState?: string;
  /** Optional suffix for the tooltip value (e.g. "% de cumplimiento") */
  tooltipSuffix?: string;
  /** If true, uses a red-yellow-green scale for progress percentage */
  isPercentage?: boolean;
}

const COLOR_RANGE = [
  "#1a1f2e",   // 0 – no data / 0
  "#312e81",   // indigo-900 (low)
  "#4338ca",   // indigo-700 (medium)
  "#a855f7",   // purple-500 (high)
  "#d946ef",   // fuchsia-500 (very high)
];

function getColor(value: number, maxVal: number, isPercentage?: boolean): string {
  if (!value || value === 0) return COLOR_RANGE[0];

  if (isPercentage) {
    if (value < 25) return COLOR_RANGE[1];
    if (value < 50) return COLOR_RANGE[2];
    if (value < 75) return COLOR_RANGE[3];
    return COLOR_RANGE[4];
  }

  if (maxVal === 0) return COLOR_RANGE[0];
  const ratio = value / maxVal;
  const idx = Math.min(
    Math.floor(ratio * (COLOR_RANGE.length - 1)) + 1,
    COLOR_RANGE.length - 1
  );
  return COLOR_RANGE[idx];
}

/**
 * Choropleth map of Venezuela showing data by estado.
 */
export default function VenezuelaMap({ 
  data, 
  resetKey, 
  onStateClick, 
  selectedState,
  tooltipSuffix = "puertos certificados",
  isPercentage = false
}: Props) {
  const [center, setCenter] = useState<[number, number]>([-66.5, 7.2]);
  const [zoom, setZoom] = useState(1);
  const [tooltip, setTooltip] = useState<{
    name: string;
    value: number;
    x: number;
    y: number;
  } | null>(null);

  // Reset to initial position and zoom when resetKey changes
  useEffect(() => {
    setCenter([-66.5, 7.2]);
    setZoom(1);
  }, [resetKey]);

  // Build lookup: normalized estado name → exact name and value
  const lookup = useMemo(() => {
    const map = new Map<string, { value: number, originalName: string }>();
    data.forEach((d) => map.set(normEstado(d.name), { value: d.value, originalName: d.name }));
    return map;
  }, [data]);

  // Make map react to external state selection
  const [geographiesData, setGeographiesData] = useState<any[]>([]);

  useEffect(() => {
    if (selectedState && selectedState !== "all" && geographiesData.length > 0) {
      const geo = geographiesData.find((g) => {
        const geoName = g.properties.NAME_1 || g.properties.name || "";
        const sNorm = normEstado(geoName);
        const match = lookup.get(sNorm) || lookup.get(ESTADO_ALIASES[sNorm] || "");
        const exactName = match ? match.originalName : geoName;
        return exactName === selectedState;
      });

      if (geo) {
        try {
          const centroid = geoCentroid(geo);
          setCenter(centroid as [number, number]);
          setZoom(2.0); // Moderate mini-zoom
        } catch (e) {
          setZoom(2.0);
        }
      }
    } else {
      // Return to default if "all" or no selection
      setCenter([-66.5, 7.2]);
      setZoom(1);
    }
  }, [selectedState, geographiesData, lookup]);

  const maxVal = useMemo(
    () => Math.max(...data.map((d) => d.value), 1),
    [data]
  );

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <ComposableMap
        projection="geoMercator"
        projectionConfig={{
          center: [-66.5, 7.2],
          scale: 3000,
        }}
        style={{ width: "100%", height: "100%" }}
      >
        <ZoomableGroup 
          center={center} 
          zoom={zoom} 
          className="rsm-zoomable-group"
          onMoveEnd={({ coordinates, zoom }) => {
            setCenter(coordinates);
            setZoom(zoom);
          }}
        >
          <Geographies geography={GEO_URL}>
            {({ geographies }) => {
              // Cache geographies data safely if not already done
              if (geographies && geographies.length > 0 && geographiesData.length === 0) {
                // We use setTimeout to defer the state update and avoid the 'update during render' warning
                setTimeout(() => setGeographiesData(geographies), 0);
              }
              
              return geographies.map((geo) => {
                const geoName = geo.properties.NAME_1 || geo.properties.name || "";
                const normName = normEstado(geoName);
                const match = 
                  lookup.get(normName) ||
                  lookup.get(ESTADO_ALIASES[normName] || "");
                const value = match ? match.value : 0;
                const exactName = match ? match.originalName : geoName;
                const fill = getColor(value, maxVal, isPercentage);

                const isSelected = selectedState && selectedState !== "all" && exactName === selectedState;
                const opacity = (selectedState && selectedState !== "all" && !isSelected) ? 0.4 : 1;

                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    fill={fill}
                    stroke={isSelected ? "#ffffff" : "rgba(255,255,255,0.3)"}
                    strokeWidth={isSelected ? 1.5 : 0.75}
                    style={{
                      default: { outline: "none", opacity, transition: "opacity 250ms, stroke 250ms" },
                      hover: { outline: "none", fill: "#f59e0b", cursor: "pointer", opacity: 1, transition: "all 250ms" },
                      pressed: { outline: "none" },
                    }}
                    onClick={() => {
                      if (onStateClick && (value > 0 || isPercentage)) {
                        onStateClick(exactName);
                      }
                    }}
                    onMouseEnter={(evt) => {
                      setTooltip({
                        name: geoName,
                        value,
                        x: evt.clientX,
                        y: evt.clientY,
                      });
                    }}
                    onMouseMove={(evt) => {
                      setTooltip((prev) =>
                        prev ? { ...prev, x: evt.clientX, y: evt.clientY } : null
                      );
                    }}
                    onMouseLeave={() => setTooltip(null)}
                  />
                );
              });
            }}
          </Geographies>
        </ZoomableGroup>
      </ComposableMap>

      {/* Tooltip */}
      {tooltip && (
        <div
          style={{
            position: "fixed",
            left: tooltip.x + 12,
            top: tooltip.y - 40,
            pointerEvents: "none",
            zIndex: 50,
            background: "hsl(222 47% 11%)",
            border: "1px solid hsl(215 20% 30%)",
            borderRadius: 8,
            padding: "6px 12px",
            boxShadow: "0 4px 12px rgba(0,0,0,0.4)",
          }}
        >
          <p style={{ fontWeight: 600, fontSize: 13, color: "#e2e8f0", margin: 0 }}>
            {tooltip.name}
          </p>
          <p style={{ fontSize: 12, color: "#94a3b8", margin: 0 }}>
            {isPercentage ? `${tooltip.value.toFixed(1)}${tooltipSuffix}` : `${tooltip.value.toLocaleString()} ${tooltipSuffix}`}
          </p>
        </div>
      )}

      {/* Leyenda Mejorada, Intuitiva y Responsiva */}
      <div className="absolute bottom-3 left-3 right-3 sm:bottom-6 sm:left-6 sm:right-auto flex flex-col bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-3 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl pointer-events-auto z-10">
        <span className="text-[9px] sm:text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2 text-center sm:text-left">
          {isPercentage ? "Nivel de Avance" : "Concentración"}
        </span>
        <div className="flex items-start gap-1 sm:gap-1.5 w-full">
          {COLOR_RANGE.map((c, i) => {
            const formatMax = (val: number) => {
              if (val >= 1000000) return (val / 1000000).toFixed(1) + "M";
              if (val >= 1000) return (val / 1000).toFixed(1) + "k";
              return val.toString();
            };
            const pctLabels = ["0%", "25%", "50%", "75%", "100%"];
            const absLabels = ["0", "Bajo", "Medio", "Alto", formatMax(maxVal)];
            const label = isPercentage ? pctLabels[i] : absLabels[i];
            const isExtreme = i === 0 || i === 4;

            return (
              <div key={i} className="flex flex-col items-center gap-1.5 flex-1 sm:flex-none sm:w-12">
                <div
                  className="w-full h-2.5 sm:h-3 rounded-[3px] shadow-sm transition-transform duration-200 hover:scale-110 active:scale-105 cursor-crosshair"
                  style={{ backgroundColor: c }}
                  title={isPercentage ? label : i === 4 ? maxVal.toLocaleString() : label}
                />
                <span
                  className={`text-[8.5px] sm:text-[10px] whitespace-nowrap ${
                    isExtreme
                      ? "font-bold text-slate-700 dark:text-slate-200"
                      : "font-medium text-slate-400 dark:text-slate-500"
                  }`}
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

