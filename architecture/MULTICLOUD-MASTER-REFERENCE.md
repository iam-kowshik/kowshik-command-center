# Multicloud Master Reference — Organization → Production (AWS · GCP · Azure)

> **Purpose:** One place to compare **organization → landing zone → workload → event-driven → AI/GPU** across three clouds.  
> **Scenario:** *“OrderFlow”* — global retail platform: web/API, orders, payments webhook, inventory, analytics, **AI assistant** for support, **SRE** automation. Uses **events everywhere** so you can explain **Kafka, queues, functions, Bedrock/Vertex/Azure OpenAI, GPU inference**, and **governance** in interviews.

**Companion visual (high-level stack across three clouds):** same folder — `multicloud-master-reference-hero.png`

**Slide deck (this content as a picture-style presentation):** open in a browser — [`MULTICLOUD-MASTER-PRESENTATION.html`](./MULTICLOUD-MASTER-PRESENTATION.html) — use **← →** or **space** to navigate; includes colored AWS/GCP/Azure columns, comparison tables, flow diagrams, and Mermaid charts.

**One-page visual atlas (everything on a single scroll + full meta tags for sharing):** [`MULTICLOUD-MASTER-ONEPAGE.html`](./MULTICLOUD-MASTER-ONEPAGE.html) — sticky section nav, flow “ribbon,” spine timeline, comparison tables, and embedded Mermaid; includes Open Graph / Twitter / SEO metadata (set absolute `og:url` and `og:image` when hosted).

**Single giant poster (Terraform → end-to-end, readable):** [`MULTICLOUD-MASTER-BIG-IMAGE.html`](./MULTICLOUD-MASTER-BIG-IMAGE.html) — **Fill width** by default (poster uses full window width; scroll down); story starts with **Terraform / CI**, then org/LZ, platform, **runtime** diagram, name table, 10-step checklist; **Fit all** shrinks to see everything; **⌘/Ctrl + wheel** zooms.

**How to view diagrams in the .md file:** Paste into [mermaid.live](https://mermaid.live), or use VS Code Mermaid extension, or GitHub.

---

## Part A — The project (what interviewers/JDs imply)

| Capability | Why JDs ask | In OrderFlow |
|------------|-------------|----------------|
| Org governance | SCPs / org policies / policy sets | Prod vs nonprod isolation, audit, least privilege |
| Network | VPC, private workloads, ingress | API gateway, private GKE/EKS/AKS, NAT |
| Identity | IAM, SSO, workload identity | Human SSO + pod→cloud IAM |
| Containers / K8s | EKS, GKE, AKS | Core order & payment services |
| Serverless | Lambda, Cloud Run, Functions | Webhooks, transforms, fan-out |
| Event-driven | Event bus, pub/sub, streams | Order placed → inventory → analytics → AI queue |
| Data | Warehouse, lake, cache | Orders in DB + lake + Redis |
| AI / LLM | Bedrock, Vertex, Azure OpenAI | Support draft + classification (GPU optional for embedding/LLM) |
| Observability | Metrics, logs, traces | SLOs, incident hooks |
| Security | WAF, KMS, secrets, posture | Perimeter + encryption + scanning |
| IaC | Terraform / Bicep / Deployment Manager | One mental model, three providers |

---

## Part B — Organization structure (compare three clouds)

### B1. Conceptual hierarchy (same idea, different names)

```mermaid
flowchart TB
  subgraph AWS["AWS"]
    A_ORG[Organizations]
    A_OU[Organizational Units OUs]
    A_ACCT[Accounts]
    A_RES[Resources in account]
    A_ORG --> A_OU --> A_ACCT --> A_RES
  end
  subgraph GCP["GCP"]
    G_ORG[Organization]
    G_FOLD[Folders nested]
    G_PROJ[Projects]
    G_RES[Resources in project]
    G_ORG --> G_FOLD --> G_PROJ --> G_RES
  end
  subgraph AZURE["Azure"]
    Z_TENANT[Entra ID Tenant]
    Z_MG[Management Groups]
    Z_SUB[Subscriptions]
    Z_RG[Resource Groups]
    Z_RES[Resources]
    Z_TENANT --> Z_MG --> Z_SUB --> Z_RG --> Z_RES
  end
```

### B2. “Control Tower–class” mapping (guardrails + landing zone)

| Concern | AWS | GCP | Azure |
|---------|-----|-----|-------|
| **Top structure** | Org → OU → Account | Org → Folder → Project | Tenant → Mgmt Group → Subscription → RG |
| **Opinionated landing zone** | **Control Tower** (+ Account Factory) | **Cloud Foundation Toolkit** / Terraform blueprints / partner LZ | **Azure Landing Zone** (CAF) |
| **Preventive policies** | **SCPs** on OU/account | **Organization policies** + **IAM Deny policies** | **Azure Policy** at MG/sub/RG + **RBAC** |
| **Audit log pipeline** | CloudTrail org trail | Cloud Audit Logs + **sinks** | **Activity Log** + **Diagnostic settings** → Log Analytics |
| **Central security view** | Security Hub | **Security Command Center** | **Defender for Cloud** |
| **Network hub pattern** | Shared VPC / Transit Gateway | **Shared VPC** host project | **Hub-spoke** + **vWAN** / peered VNets |

---

## Part C — End-to-end architecture (logical, cloud-agnostic)

*This is the **story** you draw on a whiteboard; next section maps to concrete services.*

```mermaid
flowchart LR
  U[Users / Mobile] --> EDGE[CDN + WAF + API Gateway]
  EDGE --> API[Order API K8s or App Service]
  API --> DB[(Transactional DB)]
  API --> EB[Event Backbone]
  EB --> INV[Inventory service]
  EB --> AN[Analytics pipeline]
  EB --> AIQ[AI job queue]
  AIQ --> LLM[LLM inference Bedrock / Vertex / Azure OpenAI]
  AN --> WH[(Data warehouse / lake)]
  API & EB --> OBS[Metrics Logs Traces]
  OBS --> SRE[SRE alerts automation]
```

**Event-driven spine:** every important action emits an **event**; consumers scale independently (classic **event-driven microservices** + **CQRS-ish** read models).

---

## Part D — Service mapping: OrderFlow on AWS vs GCP vs Azure

### D1. Edge, API, compute

| Layer | AWS | GCP | Azure |
|-------|-----|-----|-------|
| **DNS** | Route 53 | Cloud DNS | Azure DNS |
| **CDN** | CloudFront | Cloud CDN | Front Door / CDN |
| **WAF / DDoS** | WAF + Shield | **Cloud Armor** | WAF + DDoS Protection |
| **API gateway** | API Gateway / **ALB** / AppSync | **Apigee** / API Gateway / LB | **APIM** / App Gateway |
| **Containers orchestration** | **EKS** | **GKE** | **AKS** |
| **Serverless HTTP** | **Lambda** + API GW | **Cloud Run** / Cloud Functions | **Functions** + App Service / Container Apps |
| **Batch / jobs** | Batch / ECS | Cloud Run jobs / GKE Job | Container Apps jobs / ACI |
| **VMs** | EC2 | Compute Engine | Virtual Machines |

### D2. Data & messaging (includes event-driven)

| Pattern | AWS | GCP | Azure |
|---------|-----|-----|-------|
| **Managed Kafka** | **MSK** | Managed Kafka / **Pub/Sub** (often primary) | **Event Hubs** (Kafka API) |
| **Pub/Sub messaging** | **SNS + SQS** | **Pub/Sub** | **Service Bus** / Event Grid |
| **Event router (SaaS + cloud)** | **EventBridge** | **Eventarc** | **Event Grid** |
| **Object storage** | **S3** | **GCS** | **Blob Storage** |
| **Relational DB** | RDS / Aurora | **Cloud SQL** / AlloyDB | **Azure SQL** / PostgreSQL flexible |
| **NoSQL wide-column** | DynamoDB | **Firestore** / Bigtable | Cosmos DB |
| **Warehouse / lake** | Redshift / **S3 + Glue** | **BigQuery** + GCS | **Synapse** / ADLS + Fabric |
| **Cache** | ElastiCache | Memorystore | Azure Cache for Redis |
| **Workflow orchestration** | Step Functions | **Workflows** / Composer (Airflow) | Logic Apps / Durable Functions |

### D3. Event-driven — “the same story, three names”

```mermaid
flowchart TB
  subgraph pattern["Event-driven pattern (all clouds)"]
    P1[Producer: API or service publishes fact]
    P2[Router / bus: filter route enrich]
    P3[Queue or stream: buffer replay]
    P4[Consumers: Lambda Run Functions scaling]
    P5[Dead letter + idempotency]
    P1 --> P2 --> P3 --> P4
    P3 -.-> P5
  end
```

| Role | AWS | GCP | Azure |
|------|-----|-----|-------|
| **Fact published** | SNS / EventBridge / Kinesis | Pub/Sub / Eventarc | Event Grid topic |
| **Routing rules** | EventBridge rules | Eventarc triggers | Event Grid subscriptions / filters |
| **Durable buffer** | SQS / Kinesis | Pub/Sub pull/push | Service Bus queues / Event Hubs |
| **Serverless consumer** | **Lambda** | **Cloud Functions** / Cloud Run | **Azure Functions** |
| **Orchestration** | Step Functions | Workflows | Durable Functions / Logic Apps |

**Interview line:** *“We standardize on **async integration**: API writes DB then **emits an event**; **router** fans out to **inventory**, **analytics**, and **AI** without synchronous coupling.”*

### D4. AI / LLM / GPU (JD favorites)

| Concern | AWS | GCP | Azure |
|---------|-----|-----|-------|
| **Managed LLM API** | **Bedrock** (Claude, Titan, etc.) | **Vertex AI** (Gemini, PaLM, endpoints) | **Azure OpenAI Service** |
| **Bring your own model** | SageMaker | Vertex AI custom training / endpoints | Azure ML |
| **GPU VMs / training** | **SageMaker** / EC2 GPU / **EKS GPU** | **Vertex** / GKE GPU / A3 VMs | **Azure ML compute** / AKS GPU / NC-series VMs |
| **Embeddings + vector DB** | Bedrock + OpenSearch / pgvector | Vertex + AlloyDB vector / Matching Engine | OpenAI embeddings + Cognitive Search / pgvector |
| **Private / VPC** | Bedrock VPC endpoints / PrivateLink | **Private Service Connect** | Private Link / VNet integration |

**OrderFlow use:** classify support tickets + suggest reply (Lambda/Functions + Bedrock/Vertex/Azure OpenAI); optional **GPU** node pool for heavier embedding batch on **EKS/GKE/AKS**.

### D5. Security, secrets, keys

| Concern | AWS | GCP | Azure |
|---------|-----|-----|-------|
| **Secrets** | Secrets Manager / SSM | **Secret Manager** | Key Vault |
| **KMS** | **KMS** | **Cloud KMS** | **Key Vault** keys |
| **IAM** | IAM + **IRSA** on EKS | IAM + **Workload Identity** on GKE | Managed Identity + **Workload ID** on AKS |
| **Perimeter** | SCPs + Security Groups + NACLs | Org policy + **VPC SC** + firewall | Policy + **Private Endpoint** + NSG |
| **Posture** | Security Hub / Config | **SCC** | Defender for Cloud |

### D6. Observability & SRE

| Concern | AWS | GCP | Azure |
|---------|-----|-----|-------|
| **Metrics** | CloudWatch | **Cloud Monitoring** | Monitor / AMW |
| **Logs** | CloudWatch Logs | **Cloud Logging** | Log Analytics |
| **Traces** | X-Ray | **Cloud Trace** | App Insights / OTel |
| **SLO / incident** | CloudWatch SLO / third-party | SLO in Monitoring + PagerDuty | App Insights + ITSM |

---

## Part E — “Setup end to end” checklist (repeat per cloud)

Use the **same phases**; only service names change.

```mermaid
flowchart TD
  S1[1 Tenant identity SSO billing]
  S2[2 Org structure OU Folder MgmtGroup]
  S3[3 Network VPC SharedVPC HubSpoke]
  S4[4 IAM roles groups guardrails]
  S5[5 Data plane DB cache storage]
  S6[6 Events bus pubsub grid]
  S7[7 Compute K8s serverless]
  S8[8 AI endpoints GPU optional]
  S9[9 Observability security scanning]
  S10[10 CI CD GitOps IaC]
  S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> S8 --> S9 --> S10
```

| Phase | Actions (agnostic) |
|-------|---------------------|
| **1** | Enterprise identity (Entra / Workspace / IAM Identity Center), billing account, break-glass |
| **2** | Create hierarchy: prod / nonprod / shared / sandbox; separate projects/subscriptions/accounts |
| **3** | VPC/VNet, subnets (public/private), **NAT**, DNS, peering or TGW/hub; **private endpoints** for PaaS |
| **4** | Groups → roles; CI OIDC to cloud; **no long-lived keys**; deny policies where supported |
| **5** | OLTP DB, cache, object store; backup & encryption defaults |
| **6** | Choose backbone: **Kafka vs native pub/sub**; DLQs; idempotent consumers |
| **7** | GKE/EKS/AKS for core; Lambda/Run/Functions for webhooks & fan-out |
| **8** | LLM via managed API; GPU only where latency/throughput/cost justify |
| **9** | Central logs, metrics, traces; SCC/Defender/Security Hub; WAF |
| **10** | Terraform (or equivalent), pipelines, GitOps optional (Argo/Flux) |

---

## Part F — One diagram: OrderFlow event flow (names per cloud)

```mermaid
sequenceDiagram
  participant Client
  participant Edge as Edge CDN WAF
  participant API as Order API K8s
  participant DB as OLTP DB
  participant Bus as EventBridge Eventarc EventGrid
  participant Q as Queue SQS PubSub ServiceBus
  participant Fn as Lambda Run Functions
  participant WH as Warehouse BigQuery Synapse
  participant LLM as Bedrock Vertex AzureOpenAI

  Client->>Edge: HTTPS
  Edge->>API: Route
  API->>DB: Commit order
  API->>Bus: OrderPlaced event
  Bus->>Q: fan-out
  Q->>Fn: consume
  Fn->>WH: load fact
  Q->>Fn: AI consumer
  Fn->>LLM: classify summarize
```

---

## Part G — What people ask “outside the JD” (map quickly)

| Topic | You answer with |
|-------|-------------------|
| **Multi-account vs projects** | AWS account = hard boundary; GCP project = lighter boundary + folders |
| **SCP vs org policy** | SCP ≈ org constraints + IAM denies in GCP; Azure Policy ≈ guardrails |
| **When Kafka vs native bus** | Kafka = replay, ordering, ecosystem; EventBridge/Eventarc/Event Grid = lower ops for cloud-native |
| **GPU** | Training vs inference; **batch vs real-time**; cost (Spot, autoscaling to zero with serverless inference where possible) |
| **Bedrock vs Vertex vs Azure OpenAI** | Same pattern: **model choice, VPC/private, IAM, prompt logging, guardrails** |
| **GitOps** | Same on EKS/GKE/AKS; Argo CD / Flux |

---

## Part H — File index (suggested next steps)

1. **Memorize** Part B (org) + Part D tables (mapping).  
2. **Whiteboard** Part C + Part F in <5 minutes.  
3. **Customize** OrderFlow → your real story (doTERRA: SAP, EKS, Apigee, Firebase, etc.).  
4. **Hands-on:** one **event** (order placed) → one **function** → one **warehouse row** in **each** cloud (tutorial-sized).

---

*Last updated: use for interview prep and JD crosswalk; not a substitute for your employer’s actual architecture.*
