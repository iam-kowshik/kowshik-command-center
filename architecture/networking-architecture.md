# Networking Architecture — VPC, Hub-Spoke, Private Connectivity

> **Anchored to:** LeaderTools (AWS VPC 3-AZ), GCP (Shared VPC + PSC for Apigee), Azure (Hub-Spoke for JD)

---

## 1. Concept Overview

Every cloud resource needs a network. Enterprise networking = **isolation** (prod ≠ dev), **private connectivity** (databases never on internet), **hybrid links** (on-prem to cloud), **DNS**, and **traffic inspection**.

---

## 2. Multi-Cloud Networking Mapping

| Component | AWS | GCP | Azure |
|-----------|-----|-----|-------|
| **Virtual network** | VPC (regional) | VPC (global, subnets regional) | VNet (regional) |
| **Subnets** | Public/Private/Isolated | Primary + secondary ranges | Subnet + NSG attached |
| **NAT** | NAT Gateway | Cloud NAT | NAT Gateway |
| **Internet gateway** | IGW (attached to VPC) | Implicit (public IP) | Public IP per resource |
| **Firewall (managed)** | Network Firewall | VPC Firewall Rules | Azure Firewall |
| **Security groups** | SGs (stateful, per ENI) | Firewall rules (VPC-level) | NSGs (stateful, per subnet/NIC) |
| **NACLs** | Stateless, subnet-level | — | — |
| **Private PaaS access** | PrivateLink / VPC Endpoints | Private Service Connect (PSC) | Private Endpoints |
| **Hub pattern** | Transit Gateway | Shared VPC | Hub VNet + vWAN |
| **VPC peering** | Point-to-point, non-transitive | Same | VNet Peering |
| **Dedicated link** | Direct Connect (1/10 Gbps) | Cloud Interconnect | ExpressRoute (50M–10G) |
| **VPN** | Site-to-Site VPN (IPsec) | Cloud VPN (IPsec) | VPN Gateway |
| **DNS (public)** | Route 53 | Cloud DNS | Azure DNS |
| **DNS (private)** | R53 private hosted zones | Cloud DNS private zones | Azure Private DNS zones |
| **DNS (hybrid)** | R53 Resolver endpoints | Cloud DNS forwarding | Azure DNS Private Resolver |
| **Load balancer (L7)** | ALB | Google HTTP(S) LB | Application Gateway / Front Door |
| **Load balancer (L4)** | NLB | Network LB | Azure LB |
| **WAF** | AWS WAF (on ALB/CF) | Cloud Armor (on GCLB) | Azure WAF (on Front Door/AG) |
| **DDoS** | Shield Standard + Advanced | Cloud Armor | DDoS Protection |
| **API perimeter** | — | VPC Service Controls | — |

---

## 3. AWS VPC — LeaderTools (3 AZs)

```
                    Internet
                       │
                 ┌─────┴─────┐
                 │    IGW     │
                 └─────┬─────┘
                       │
    ┌──────────────────┼──────────────────┐
    │            VPC 10.0.0.0/16          │
    │                                      │
    │  AZ-a            AZ-b            AZ-c│
    │  ┌──────────┐  ┌──────────┐  ┌──────────┐
    │  │Public    │  │Public    │  │Public    │
    │  │10.0.1/24│  │10.0.2/24│  │10.0.3/24│
    │  │ALB here │  │ALB (HA) │  │ALB (HA) │
    │  │SG: 443  │  │         │  │         │
    │  └────┬─────┘  └────┬─────┘  └────┬─────┘
    │       │NAT GW       │NAT GW       │NAT GW
    │  ┌────┴─────┐  ┌────┴─────┐  ┌────┴─────┐
    │  │Private   │  │Private   │  │Private   │
    │  │10.0.11/24│ │10.0.12/24│ │10.0.13/24│
    │  │EKS nodes│  │EKS nodes│  │EKS nodes│
    │  │SG: ALB→ │  │         │  │         │
    │  └────┬─────┘  └────┬─────┘  └────┬─────┘
    │       │              │              │
    │  ┌────┴─────┐  ┌────┴─────┐  ┌────┴─────┐
    │  │Isolated  │  │Isolated  │  │Isolated  │
    │  │10.0.21/24│ │10.0.22/24│ │10.0.23/24│
    │  │RDS (5432)│ │RDS stby  │  │         │
    │  │SG: nodes→│ │         │  │         │
    │  └──────────┘  └──────────┘  └──────────┘
    │                                      │
    │  VPC Endpoints: ECR, S3, STS         │
    └──────────────────────────────────────┘
```

**Security Group Chain:**
- ALB SG: allow 443 from 0.0.0.0/0
- Node SG: allow from ALB SG only (+ within cluster)
- RDS SG: allow 5432 from Node SG only
- No internet route for isolated subnets

---

## 4. GCP Networking (Your Platform)

| Component | Your Usage |
|-----------|-----------|
| **VPC** | Global, single VPC for platform |
| **Subnets** | Primary + secondary ranges for GKE pod/service CIDRs |
| **Cloud NAT** | Managed NAT for GKE nodes (no public IPs) |
| **PSC** | Apigee connects to backend GKE via Private Service Connect |
| **Shared VPC** | Considered for multi-team isolation (host project owns VPC) |
| **VPC Service Controls** | API-level perimeter to protect BigQuery |

> "VPC with primary subnets + secondary ranges for GKE pods/services. Cloud NAT for outbound. Apigee connected to GKE via PSC — API traffic never traverses public internet."

---

## 5. Azure Hub-and-Spoke (For JD)

```
On-Prem ──ExpressRoute/VPN──► Hub VNet (Connectivity Sub)
                                │
                        ┌───────┼───────┐
                        │       │       │
                   Azure     VPN GW  Bastion
                   Firewall
                        │
           ┌────────────┼────────────┐
           │VNet Peering │VNet Peering│
      ┌────┴────┐  ┌────┴────┐  ┌────┴────┐
      │Spoke:   │  │Spoke:   │  │Mgmt:    │
      │Prod Sub │  │Dev Sub  │  │Log Anly │
      │AKS+AGIC │  │AKS      │  │Monitor  │
      │Priv EP  │  │         │  │         │
      └─────────┘  └─────────┘  └─────────┘

UDRs: all spoke egress → 0.0.0.0/0 → Azure Firewall
Private Endpoints: SQL, Key Vault, Storage — never public
```

---

## 6. Interview Q&As (10)

**Q1: Explain your VPC design.**
> "3 AZs, 3 tiers: public (ALB), private (EKS nodes via NAT), isolated (RDS, no internet). SG chain: ALB→nodes→RDS. VPC endpoints for ECR, S3, STS."

**Q2: Hub-and-spoke in Azure?**
> "Hub VNet: Firewall + VPN + ExpressRoute. Spoke VNets peered. UDRs force egress through firewall. PaaS uses Private Endpoints."

**Q3: PrivateLink vs VPC Peering?**
> "PrivateLink exposes a specific service via private IP (one-directional, secure). Peering connects entire VPCs (bidirectional, broader access). PrivateLink for PaaS services; peering for VPC-to-VPC."

**Q4: Why secondary ranges in GCP?**
> "GKE VPC-native mode uses alias IPs. Secondary ranges on subnets provide separate CIDR blocks for pod and service IPs, avoiding IP conflicts with node IPs."

**Q5: Transit Gateway vs VPC Peering?**
> "TGW is a hub — connects many VPCs + on-prem in a star topology, transitive routing. Peering is point-to-point, non-transitive. TGW scales better for multi-account."

**Q6: How do you secure EKS networking?**
> "Private API server. Nodes in private subnets. Ingress through ALB in public subnets. SGs restrict each hop. NetworkPolicies (Calico) for pod-level isolation."

**Q7: VPC Service Controls?**
> "GCP API-level perimeter. Even with valid credentials, API calls to BigQuery/GCS are blocked from outside the perimeter. Prevents data exfiltration."

**Q8: NAT Gateway vs Internet Gateway?**
> "IGW: allows bidirectional internet (public subnets). NAT GW: allows outbound only (private subnets reach internet for updates, but not reachable from internet)."

**Q9: How do you handle DNS across clouds?**
> "Each cloud has managed DNS. For hybrid: R53 Resolver endpoints (AWS), Cloud DNS forwarding (GCP), Azure DNS Private Resolver. Private zones linked to VPCs/VNets."

**Q10: Direct Connect vs VPN?**
> "Direct Connect: dedicated physical link, 1/10 Gbps, consistent latency, expensive. VPN: encrypted over internet, cheaper, more jitter. DC for production workloads, VPN for dev/backup."

---

## 7. Common Mistakes

1. **Databases in public subnets** — RDS/Cloud SQL should never have public IPs
2. **Overly permissive SGs** — 0.0.0.0/0 on anything except the ALB's port 443
3. **Single AZ** — no HA if AZ fails. Always 3 AZs for production.
4. **No NAT for private subnets** — pods can't pull images or reach APIs
5. **Forgetting VPC endpoints** — ECR pulls traverse NAT (costs $$). Use VPC endpoint.
6. **No NetworkPolicies** — K8s default allows all pod-to-pod traffic
7. **Using VPC peering when TGW is needed** — peering doesn't scale past ~10 VPCs
8. **Not using Private Endpoints for PaaS** — SQL/Key Vault on public internet is a security risk

---

*Your story: "LeaderTools VPC: 3 AZs, public/private/isolated. ALB SG→Node SG→RDS SG chain. VPC endpoints for ECR/S3. GCP: secondary ranges for GKE, Cloud NAT, PSC for Apigee. Azure JD: hub-spoke with Firewall, UDRs, Private Endpoints."*
