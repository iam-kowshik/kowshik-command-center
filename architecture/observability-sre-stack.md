# Observability & SRE — Metrics, Logs, Traces, SLOs

> **Anchored to:** LeaderTools (Prometheus + Grafana + OTel + SLO burn-rate alerting) · Power of 3 (CloudWatch, HPA)

---

## 1. Three Pillars

| Pillar | What | Tools |
|--------|------|-------|
| **Metrics** | Numeric time series: CPU, request rate, error %, latency | Prometheus, Datadog, CloudWatch, Cloud Monitoring, Azure Monitor |
| **Logs** | Structured event records: app, access, audit | Loki, Splunk, ELK, CloudWatch Logs, Cloud Logging, Log Analytics |
| **Traces** | Distributed request path with timing per service | Jaeger, Tempo, X-Ray, Cloud Trace, App Insights, Datadog APM |

---

## 2. Multi-Cloud Mapping

| Feature | AWS | GCP | Azure |
|---------|-----|-----|-------|
| **Metrics** | CloudWatch Metrics | Cloud Monitoring | Azure Monitor |
| **Logs** | CloudWatch Logs | Cloud Logging | Log Analytics (KQL) |
| **Traces** | X-Ray | Cloud Trace | Application Insights |
| **Dashboards** | CloudWatch Dashboards | Monitoring Dashboards | Azure Workbooks |
| **Alerts** | CloudWatch Alarms → SNS | Alerting Policies → Pub/Sub | Azure Alerts → Action Groups |

---

## 3. OpenTelemetry Architecture

```
Application (OTel SDK)
  │ Traces + Metrics + Logs
  ▼ OTLP
OTel Collector
  │ Receivers → Processors → Exporters
  ├──► Prometheus (metrics)
  ├──► Loki (logs)
  └──► Tempo (traces)
         │
         ▼
    Grafana Dashboards
    (golden signals + SLO burn-rate)
```

**OTel is vendor-neutral.** One SDK, export to any backend. Switch Datadog→Dynatrace without re-instrumenting.

---

## 4. Prometheus + Grafana Stack

| Component | Role |
|-----------|------|
| **Prometheus** | Pull-based metrics from /metrics endpoints. PromQL. |
| **Grafana** | Dashboards for metrics (Prometheus), logs (Loki), traces (Tempo) |
| **AlertManager** | Routes alerts to PagerDuty, Slack. Grouping, silencing, dedup. |
| **Thanos/Cortex** | Long-term storage + multi-cluster federation |
| **kube-prometheus-stack** | Helm chart for full K8s monitoring |

---

## 5. SLO Burn-Rate Alerting

**SLI:** `success_requests / total_requests`  
**SLO:** 99.9% over 30-day rolling window  
**Error budget:** 0.1% = 43.2 minutes of downtime/month

| Burn Rate | Window | Action |
|-----------|--------|--------|
| **14x** | 1 hour | **PAGE** — exhausts budget in ~2 hours |
| **6x** | 6 hours | **TICKET** — slow bleed |
| **1x** | 3 days | **INFO** — normal consumption |

> Replaces "latency > 500ms" with business-aligned "we're burning reliability budget too fast."

---

## 6. Vendor Comparison

| Vendor | Strength |
|--------|----------|
| **Datadog** | All-in-one: metrics, logs, traces, APM, RUM, security. 750+ integrations. |
| **Dynatrace** | AI root cause (Davis AI). Auto-discovery, topology mapping. |
| **New Relic** | Full-stack observability. Generous free tier. NRQL. |
| **Splunk** | Log analytics powerhouse. SPL. Enterprise SIEM. |

---

## 7. Methods

**RED Method (services):** Rate, Errors, Duration  
**USE Method (infrastructure):** Utilization, Saturation, Errors

---

## 8. Interview Q&As (10)

**Q1: SLO-based alerting?**
> "SLI: success/total. SLO: 99.9%/30d. Budget: 43.2 min. Burn: 14x/1h → page, 6x/6h → ticket. Business-aligned, not threshold-based."

**Q2: Distributed tracing?**
> "OTel SDK in each service. First service generates trace ID. Each adds spans. Collector → Jaeger/Tempo. See: ALB → order (50ms) → payment (120ms) → DB (30ms)."

**Q3: Prometheus vs Datadog?**
> "Prometheus: OSS, free, K8s-native, PromQL. Datadog: SaaS, unified platform, 750+ integrations, higher cost. Prometheus for K8s core, Datadog for multi-service enterprise."

**Q4: How do you correlate logs and traces?**
> "Structured JSON logs include trace_id and span_id. Grafana links Loki log queries to Tempo traces via trace_id. One click from error log to full distributed trace."

**Q5: OTel vs vendor agents?**
> "OTel is vendor-neutral. One SDK, export to any backend. Switch from Datadog to Dynatrace without re-instrumenting. Industry standard."

**Q6: What's an error budget?**
> "100% - SLO = budget. 99.9% SLO → 0.1% budget → 43.2 min/month. If you burn it all, you stop deploying features and focus on reliability. It balances velocity and stability."

**Q7: AlertManager routing?**
> "Routes by label: severity=critical → PagerDuty. severity=warning → Slack. Grouping: batch related alerts. Silencing: suppress during maintenance. Inhibition: if cluster-down, suppress individual pod alerts."

**Q8: How do you monitor K8s?**
> "kube-prometheus-stack Helm chart. ServiceMonitor CRDs for scrape targets. Grafana dashboards: node CPU/memory, pod restarts, HPA status, PVC usage. AlertManager for PagerDuty."

**Q9: Logs strategy?**
> "Structured JSON with: timestamp, level, service, trace_id, span_id, message. Ship to Loki (label-indexed, cost-efficient) or Splunk (enterprise search). Retention: 30d hot, 90d cold, archive after."

**Q10: What's your observability stack?**
> "Prometheus for metrics, Grafana for dashboards, OTel for traces, Loki for logs, AlertManager for routing. SLO dashboards with burn-rate alerting. 14x burn in 1h → PagerDuty page."

---

## 9. Common Mistakes

1. **No structured logging** — unstructured text is unsearchable at scale
2. **No trace_id in logs** — can't correlate logs to traces
3. **Threshold alerts instead of SLO** — "CPU > 80%" is noisy; "burning error budget" is actionable
4. **No retention policy** — storing everything forever is expensive
5. **Ignoring cardinality** — high-cardinality labels (user_id) explode Prometheus storage

---

*Your story: "In LeaderTools, Prometheus scrapes golden signals. Grafana: rate, error rate, p50/p95/p99 latency, saturation. SLO dashboards — 14x burn in 1h → PagerDuty. OTel propagates traces through 4 microservices to DB."*
