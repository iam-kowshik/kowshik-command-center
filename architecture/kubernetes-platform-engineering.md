# Kubernetes Platform Engineering — EKS, GKE, AKS

> **Anchored to:** LeaderTools (EKS + Karpenter + ArgoCD + Argo Rollouts) · Power of 3 (Helm + HPA + PDB) · GCP (GKE + Workload Identity)

---

## 1. Concept Overview

Having a K8s cluster is step one. **Platform engineering** means: how teams deploy safely, how you control access, how you standardize packaging, how traffic enters, and how you observe what's running.

---

## 2. Multi-Cloud K8s Mapping

| Concern | AWS (EKS) | GCP (GKE) | Azure (AKS) |
|---------|-----------|-----------|-------------|
| **Provisioning** | `aws_eks_cluster` + managed node groups | `google_container_cluster` + node pools | `azurerm_kubernetes_cluster` |
| **CNI** | VPC CNI (pods get real VPC IPs) | VPC-native (alias IPs) | Azure CNI overlay |
| **Pod → Cloud IAM** | IRSA | Workload Identity | Workload Identity |
| **Node autoscaling** | Karpenter (~60s, EC2 Fleet) | Autopilot / NAP | Karpenter (preview) / KEDA |
| **Pod autoscaling** | HPA / VPA / KEDA | HPA / VPA / KEDA | HPA / VPA / KEDA (native) |
| **Ingress** | AWS LB Controller → ALB | GKE Ingress → Google LB | AGIC → App Gateway |
| **RBAC identity** | aws-auth ConfigMap → IAM roles | GCP IAM roles | Entra groups |
| **Block storage** | EBS CSI (gp3) | GCE PD CSI (pd-ssd) | Azure Disk CSI (managed-csi) |
| **File storage** | EFS CSI | Filestore CSI | Azure Files CSI |
| **Registry** | ECR | Artifact Registry | ACR |
| **Service mesh** | Istio / App Mesh | Istio / Anthos | Istio / OSM |

---

## 3. Karpenter Deep Dive (LeaderTools — ~35% Savings)

### How Karpenter Works

```
1. Watches for unschedulable pods (pending, no capacity)
     ↓
2. Evaluates pod requirements (CPU, memory, GPU, affinity, topology)
     ↓
3. Queries EC2 Fleet API for cheapest instance type
   from: m5, m6i, m6g, c6i, r6i — any family, any AZ
   preference: Spot first, On-Demand fallback
     ↓
4. Launches right-sized node (~60 seconds)
     ↓
5. Pods scheduled and running
     ↓
6. LATER: Consolidation — underutilized node?
   Drain pods, terminate node, bin-pack onto fewer nodes
```

### NodePool CRD

```yaml
apiVersion: karpenter.sh/v1beta1
kind: NodePool
metadata:
  name: default
spec:
  template:
    spec:
      requirements:
        - key: karpenter.k8s.aws/instance-family
          operator: In
          values: [m5, m6i, c6i, r6i]
        - key: karpenter.sh/capacity-type
          operator: In
          values: [spot, on-demand]
      nodeClassRef:
        name: default
  disruption:
    consolidationPolicy: WhenUnderutilized
    expireAfter: 720h
```

### Karpenter vs Cluster Autoscaler

| Aspect | Karpenter | Cluster Autoscaler |
|--------|-----------|-------------------|
| **Speed** | ~60s (direct EC2 Fleet) | 3-5 min (ASG scaling) |
| **Instance selection** | Auto-picks cheapest from broad fleet | Fixed to node group config |
| **Bin-packing** | Right-sizes to workload. Consolidates. | Over-provisions with fixed sizes |
| **Spot** | Built-in Spot-first strategy | Manual Spot ASG config |
| **Cost impact** | ~35% savings (LeaderTools) | Limited savings |
| **Multi-cloud** | AWS native, AKS preview | AWS, GCP, Azure |

---

## 4. RBAC

| Who | K8s Role | Scope | How Mapped |
|-----|---------|-------|-----------|
| Platform team | `cluster-admin` | Cluster | EKS: IAM role → system:masters |
| App team A | Custom Role (pods, deployments, services, configmaps) | Namespace `team-a` | EKS: IAM role → custom group |
| CI deployer | Custom Role (update deployments, rollout status) | Target namespace | ServiceAccount |
| Read-only | Custom ClusterRole (get, list, watch) | Cluster | Dashboard/monitoring |

**Per cloud:**
- **EKS:** `aws-auth` ConfigMap (or EKS access entries API) maps IAM roles → K8s groups
- **GKE:** GCP IAM roles (`container.admin`, `container.developer`) → K8s access. Workload Identity for pod→GCP SA
- **AKS:** Entra groups → K8s ClusterRoleBindings. Azure RBAC for K8s (preview)

---

## 5. Helm

```bash
helm upgrade --install ranktracker ./charts/ranktracker \
  -n ranktracker \
  -f values/production.yaml \
  --set image.tag=${CI_COMMIT_SHA}
```

**LeaderTools:** Each microservice has a Helm chart. Production uses `values/production.yaml` with higher replicas, resource requests, and PDB.

**Power of 3:** Helm manages prod with PDB (min 2 replicas), HPA 3→20 on CPU, cert-manager annotations for TLS, readiness probes.

---

## 6. Ingress Controllers

| Cloud | Controller | What It Creates |
|-------|-----------|----------------|
| **EKS** | AWS LB Controller | Watches Ingress → creates ALB with target groups → routes to pods |
| **GKE** | GKE Ingress (default) | Creates Google HTTP(S) LB |
| **AKS** | AGIC | Syncs Ingress → Azure App Gateway |

**LeaderTools:** `eks-alb-ingress.tf` deploys AWS LB Controller via Helm. Annotation `kubernetes.io/ingress.class: alb` → ALB in public subnets, TLS via ACM.

---

## 7. GitOps with ArgoCD + Argo Rollouts

### ArgoCD Flow

```
Developer merges to main
     ↓
GitLab CI builds image → pushes to ECR → updates tag
     ↓
ArgoCD detects Git change (webhook)
     ↓
Compares desired (Git) vs live (cluster)
     ↓
Syncs: applies new manifests
```

### Argo Rollouts Canary (LeaderTools)

```
1. Rollouts creates ReplicaSet v2
2. Routes 10% traffic to v2 (90% to v1)
3. Analysis: Prometheus query for 5 minutes
   - p99 latency < 500ms?
   - error rate < 1%?
4a. ✅ Healthy → promote to 100%
4b. ❌ Degraded → auto-rollback to v1
```

**No kubectl from laptops. Everything through Git.**

---

## 8. Service Mesh (Istio)

| Feature | What | Interview Line |
|---------|------|---------------|
| **mTLS** | Pod-to-pod encrypted + mutual auth (SPIFFE) | "Zero-trust east-west without app changes" |
| **Traffic routing** | VirtualService: 90/10 canary, header-match | "Canary with Istio: 5% → 25% → 100%" |
| **Circuit breaking** | Eject unhealthy pods after N errors | "3 failures in 10s → eject 30s" |
| **Multi-cluster** | Shared root CA, east-west gateway | "EKS pod calls GKE pod, mTLS end-to-end" |

---

## 9. Interview Q&As (15)

**Q1: How does Karpenter work?**
> "Watches pending pods, evaluates requirements, queries EC2 Fleet for cheapest instance (m5/m6i/c6i, Spot preferred), launches in ~60s. Consolidates underutilized nodes. 35% savings in LeaderTools."

**Q2: EKS vs GKE vs AKS — how to choose?**
> "AWS-primary: EKS (VPC CNI, IRSA, Karpenter). GCP-primary: GKE (best managed K8s, Autopilot). Azure-primary: AKS (Entra integration, KEDA native). Multi-cloud: standardize on OSS tooling (OTel, ArgoCD, Istio)."

**Q3: GitOps workflow?**
> "ArgoCD watches Git. CI builds → ECR → updates tag. ArgoCD syncs. Argo Rollouts: 10% canary, 5-min observe, auto-promote/rollback. No kubectl from laptops."

**Q4: What is IRSA?**
> "Maps K8s ServiceAccount → IAM role via OIDC. Pod gets projected token, STS validates. Least privilege at pod level. GKE: Workload Identity. AKS: Workload Identity."

**Q5: How do you handle secrets?**
> "External Secrets Operator syncs from Secrets Manager/Secret Manager/Key Vault into K8s Secrets. Both use workload identity. Never in env vars or ConfigMaps."

**Q6: NetworkPolicies?**
> "Default K8s allows all pod-to-pod traffic. We deploy deny-all default, then explicitly allow needed paths per namespace. Calico or Cilium for enforcement."

**Q7: HPA vs VPA vs KEDA?**
> "HPA: scale replicas on CPU/memory/custom metrics. VPA: adjust resource requests. KEDA: scale from 0 based on queue depth, HTTP rate, cron. Use HPA for most services, KEDA for event-driven consumers."

**Q8: How do you manage TLS?**
> "cert-manager with Let's Encrypt ClusterIssuer. Ingress annotation triggers auto-request, DNS-01 validation, renewal. Zero manual certificate rotation."

**Q9: Storage classes?**
> "EKS: gp3 (EBS CSI). GKE: premium-rwo (GCE PD CSI). AKS: managed-csi (Azure Disk). For shared: EFS/Filestore/Azure Files."

**Q10: PodDisruptionBudget?**
> "In Power of 3: PDB minAvailable=2. During node drain or rolling update, K8s won't evict below 2 running pods. Ensures availability during maintenance."

**Q11: How do you debug a failing deployment?**
> "`kubectl describe pod` for events. `kubectl logs` for app errors. `kubectl get events --sort-by=lastTimestamp`. Check Argo Rollouts status. Check ArgoCD sync status and diff."

**Q12: Cluster upgrades?**
> "EKS: upgrade control plane first, then node groups (Karpenter handles node replacement via drift). GKE: release channels auto-upgrade. AKS: `az aks upgrade`. Always test in QAS first."

**Q13: Admission controllers?**
> "OPA Gatekeeper or Kyverno. Policies: no privileged containers, approved registries only, require resource limits, require labels. Enforce (block) in prod, audit (warn) in dev."

**Q14: Multi-cluster?**
> "ArgoCD can manage multiple clusters from one instance. Istio multi-primary for cross-cluster mTLS. Terraform provisions each cluster independently."

**Q15: Cost optimization?**
> "Karpenter (bin-pack, Spot, consolidation). Right-size with VPA recommendations. HPA to scale down during low traffic. Namespace resource quotas. Review with kubecost or cloud cost tools."

---

## 10. Common Mistakes

1. **Shared node IAM role** — without IRSA/WI, every pod has same permissions
2. **No NetworkPolicies** — default allows all pod-to-pod traffic
3. **No PDB** — deployments disrupted during node maintenance
4. **kubectl from laptops** — bypasses GitOps, no audit trail
5. **Ignoring resource limits** — noisy neighbor, OOM kills, unfair scheduling
6. **No image scanning** — deploying known CVEs to production
7. **Hardcoded image tags** — use `${CI_COMMIT_SHA}`, not `latest`
8. **Cluster Autoscaler when Karpenter available** — slower, less efficient
9. **No readiness probes** — traffic sent to unready pods
10. **Monolithic namespace** — no isolation between teams

---

*Your story: "In LeaderTools, EKS with Karpenter dropped EC2 costs 35%. ArgoCD syncs from Git. Argo Rollouts runs canary — 10% traffic, 5-min observe, auto-promote or rollback. Helm charts per service. RBAC: platform team cluster-admin, app teams namespace-scoped. In Power of 3, Helm manages prod with PDB min 2, HPA 3→20, cert-manager TLS."*
