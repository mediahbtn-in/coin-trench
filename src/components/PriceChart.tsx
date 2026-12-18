"use client";

import { CandlestickSeries, ColorType, createChart, HistogramSeries, type IChartApi, type ISeriesApi, type UTCTimestamp } from "lightweight-charts";
import { useEffect, useRef } from "react";
import { price as fmtPrice, usd } from "@/lib/format";
import type { Candle } from "@/lib/types";

export function PriceChart({ candles, mode, supply }: { candles: Candle[]; mode: "price" | "mc"; supply: number | null }) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const cs = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const vs = useRef<ISeriesApi<"Histogram"> | null>(null);
  const lastKey = useRef("");

  useEffect(() => {
    if (!el.current) return;
    const c = createChart(el.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: "#8b9098", fontSize: 11, attributionLogo: false },
      grid: { vertLines: { color: "rgba(255,255,255,0.04)" }, horzLines: { color: "rgba(255,255,255,0.04)" } },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.08)" },
      timeScale: { borderColor: "rgba(255,255,255,0.08)", timeVisible: true, secondsVisible: false },
      crosshair: { mode: 0 },
    });
    cs.current = c.addSeries(CandlestickSeries, {
      upColor: "#3fe0a0",
      downColor: "#ff5c7a",
      wickUpColor: "#3fe0a0",
      wickDownColor: "#ff5c7a",
      borderVisible: false,
    });
    vs.current = c.addSeries(HistogramSeries, { priceScaleId: "", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
    vs.current.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    cs.current.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.22 } });
    chart.current = c;
    return () => {
      c.remove();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    if (!cs.current || !vs.current) return;
    const k = mode === "mc" && supply ? supply : 1;
    const min = Math.min(...candles.map((c) => c.low * k).filter((x) => x > 0), 1);
    cs.current.applyOptions({
      priceFormat: {
        type: "custom",
        minMove: Math.pow(10, Math.max(-15, Math.floor(Math.log10(min)) - 4)),
        formatter: (p: number) => (mode === "mc" ? usd(p) : fmtPrice(p)),
      },
    });
    cs.current.setData(
      candles.map((c) => ({ time: c.time as UTCTimestamp, open: c.open * k, high: c.high * k, low: c.low * k, close: c.close * k })),
    );
    vs.current.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color: c.close >= c.open ? "rgba(63,224,160,0.45)" : "rgba(255,92,122,0.45)",
      })),
    );
    const key = `${mode}:${candles[0]?.time}`;
    if (key !== lastKey.current) {
      lastKey.current = key;
      chart.current?.timeScale().fitContent();
    }
  }, [candles, mode, supply]);

  return <div ref={el} className="chart" />;
}
