# Terraform Infrastructure as Code — Multi-Cloud Platform Engineering

> **Anchored to:** LeaderTools (EKS, eks.tf, eks-karpenter.tf, eks-argocd.tf) · GCP Platform (VPC, GKE, Composer, Secret Manager) · ITOPS (Account Factory for Terraform)

---

## 1. Concept Overview

Terraform is the **portable IaC lingua franca** — `aws`, `google`, `azurerm` providers talk to each cloud using the same HCL syntax. Everything from org governance to production workloads gets **declared in code**, reviewed in PRs, scanned for security, and applied through CI/CD pipelines.

### Where It Fits

```
▶▶▶ Terraform / IaC ◀◀◀   ← Provisions EVERY layer below
         ↓
      Networking (VPC, subnets, NAT)
         ↓
  Compute / Kubernetes (EKS, GKE, AKS)
         ↓
     Platform services (RDS, Pub/Sub, KMS)
         ↓
     Workload deployment (Helm, ArgoCD)
```

---

## 2. Architecture Diagram — CI/CD Pipeline

```
Developer writes .tf
     ↓
git push → MR / PR
     ↓
CI Pipeline (GitLab CI):
  ┌────────────────────────────────────────────┐
  │ 1. terraform fmt -check                     │
  │ 2. terraform validate                       │
  │ 3. tfsec / checkov scan (security)          │
  │ 4. tflint (linting)                         │
  │ 5. infracost (cost estimate)                │
  │ 6. terraform plan -var-file=env/prd/vars    │
  │    → plan saved as artifact                 │
  │    → plan diff posted as MR comment         │
  └────────────────────────────────────────────┘
     ↓
Manual approval (production)
     ↓
  terraform apply <saved-plan>
     ↓
Post-apply: curl health, kubectl get nodes
```

---

## 3. Multi-Cloud Mapping

| Concern | AWS | GCP | Azure |
|---------|-----|-----|-------|
| **Provider** | `aws` | `google` | `azurerm` |
| **State backend** | S3 + DynamoDB lock | GCS (built-in lock) | Storage Account blob lease |
| **CI identity** | OIDC → STS AssumeRole | OIDC → WIF → SA | OIDC → Entra federated cred |
| **VPC resource** | `aws_vpc` | `google_compute_network` | `azurerm_virtual_network` |
| **K8s cluster** | `aws_eks_cluster` | `google_container_cluster` | `azurerm_kubernetes_cluster` |
| **Database** | `aws_rds_cluster` | `google_sql_database_instance` | `azurerm_postgresql_flexible_server` |
| **Secrets** | `aws_secretsmanager_secret` | `google_secret_manager_secret` | `azurerm_key_vault_secret` |
| **IaC alternative** | CloudFormation / CDK | Deployment Manager / CFT | ARM / Bicep |

---

## 4. Module Design & Folder Structure

### Your Real Structure (LeaderTools)

```
terraform/
├── modules/
│   ├── vpc/              # AWS VPC or GCP network or Azure VNet
│   │   ├── main.tf       # Resources
│   │   ├── variables.tf  # Inputs (CIDR, AZ count, tags)
│   │   ├── outputs.tf    # VPC ID, subnet IDs, route table IDs
│   │   └── versions.tf   # Required providers + versions
│   ├── eks/              # EKS cluster + node groups + IRSA
│   ├── gke/              # GKE cluster + Workload Identity
│   ├── aks/              # AKS cluster + managed identity
│   ├── rds/              # RDS / Aurora
│   ├── helm-release/     # Wrapper for helm_release resource
│   └── iam-roles/        # CI deployer, app roles
├── foundation/           # Org, accounts, IAM baseline, KMS
├── platform/             # Networking, databases, queues, buckets
├── workloads/            # Helm releases (ArgoCD, ALB ingress, Karpenter)
├── environments/
│   ├── prd/
│   │   ├── backend.hcl         # Separate state key for production
│   │   └── variables.tfvars    # Large instances, 3+ replicas, multi-AZ
│   ├── qas/
│   │   ├── backend.hcl
│   │   └── variables.tfvars    # Small instances, fewer replicas
│   └── prf/
├── backend.tf
├── provider.tf
├── variables.tf          # Defaults (sane for dev)
├── outputs.tf
└── versions.tf
```

**Foundation modules** → VPC, subnets, NAT, route tables, IAM roles, KMS keys  
**Platform modules** → EKS/GKE/AKS, RDS, ElastiCache, S3/GCS, queues  
**Workload modules** → Helm releases (ArgoCD, ALB ingress, Karpenter, metrics server)

---

## 5. Remote State Management

### AWS Backend (LeaderTools)
```hcl
terraform {
  backend "s3" {
    bucket         = "doterra-terraform-state"
    key            = "leadertools/prd/terraform.tfstate"
    region         = "us-east-1"
    dynamodb_table = "terraform-lock"
    encrypt        = true
  }
}
```

### GCP Backend
```hcl
terraform {
  backend "gcs" {
    bucket = "myorg-terraform-state"
    prefix = "gke-platform/prd"
  }
}
```

### Azure Backend
```hcl
terraform {
  backend "azurerm" {
    resource_group_name  = "terraform-state-rg"
    storage_account_name = "tfstateaccount"
    container_name       = "tfstate"
    key                  = "aks/prd/terraform.tfstate"
  }
}
```

**Rules:**
- State is **never committed to Git**
- Only CI writes state; developers run `plan` locally
- Separate state keys per environment (blast radius isolation)
- Encryption at rest (S3 SSE, GCS encryption, Storage Account encryption)

---

## 6. CI Identity — OIDC (No Long-Lived Keys)

| CI Platform → Cloud | How It Works |
|---------------------|-------------|
| **GitLab CI → AWS** | GitLab issues JWT → AWS STS `AssumeRoleWithWebIdentity` → short-lived credentials (15 min–12 hr) |
| **GitLab CI → GCP** | GitLab JWT → Workload Identity Federation pool trusts GitLab issuer → `google_service_account` token |
| **GitHub Actions → Azure** | GitHub OIDC token → Entra federated credential trusts GitHub issuer → `az login --federated-token` |

**Why this matters:** No access keys, no service account key files, no stored secrets. The credential exists only during the pipeline run.

---

## 7. Security Scanning

| Tool | What It Catches | When |
|------|----------------|------|
| **tfsec** | S3 without encryption, SG open to 0.0.0.0/0, RDS without Multi-AZ, IAM wildcard policies | Pre-plan in CI |
| **Checkov** | CIS benchmarks for Terraform, CloudFormation, K8s manifests, Dockerfiles | Pre-plan in CI |
| **tflint** | Deprecated syntax, invalid resource arguments, naming conventions | Pre-plan in CI |
| **OPA / Sentinel** | Custom policy: "no public S3 in prod OU", "all RDS must use KMS" | Pre-apply gate |
| **Infracost** | Cost estimate diff: "this change adds $450/month" | PR comment |

---

## 8. Drift Detection

```
Nightly cron pipeline:
  terraform init
  terraform plan -var-file=environments/prd/variables.tfvars
     ↓
  IF plan shows changes:
    → Someone made a manual console change
    → Alert to Slack #infra-drift
    → Create Jira ticket
    → Options: import or revert
  ELSE:
    → Clean. Log success.
```

**Fix:** SCP/org policy deny console access to production accounts. Culture: everything through code.

---

## 9. Real .gitlab-ci.yml Example

```yaml
stages:
  - validate
  - plan
  - apply

variables:
  TF_ROOT: terraform/
  ENV: prd

validate:
  stage: validate
  script:
    - cd ${TF_ROOT}
    - terraform fmt -check -recursive
    - terraform init -backend=false
    - terraform validate
    - tfsec .
    - checkov -d .

plan:
  stage: plan
  script:
    - cd ${TF_ROOT}
    - terraform init -backend-config=environments/${ENV}/backend.hcl
    - terraform plan -var-file=environments/${ENV}/variables.tfvars -out=tfplan
  artifacts:
    paths: [terraform/tfplan]

apply:
  stage: apply
  script:
    - cd ${TF_ROOT}
    - terraform init -backend-config=environments/${ENV}/backend.hcl
    - terraform apply tfplan
    - curl -sf https://api.example.com/health || exit 1
  when: manual
  only: [main]
```

---

## 10. Interview Explanations

### 30-second
> "Everything is Terraform. Modules layered as foundation, platform, workloads. State in S3/GCS with locking. CI runs plan/apply with OIDC — no stored keys. tfsec and Checkov scan every MR."

### 90-second
> "I structure Terraform as foundation modules (VPC, IAM), platform modules (EKS, RDS, queues), and workload modules (Helm releases, ArgoCD). Each environment has its own `backend.hcl` and `variables.tfvars` — separate state keys for blast radius isolation. The GitLab CI pipeline runs fmt, validate, tfsec, Checkov, then plan. Plan output saved as artifact and posted as MR comment. Production requires manual approval before apply. CI uses OIDC — GitLab issues a JWT, AWS STS validates it, grants a short-lived role. No access keys anywhere."

### 3-minute
> "Let me walk through our real Terraform setup in LeaderTools. The codebase is in `leadertools/terraform/`. Foundation modules provision the VPC — 3 AZs, public subnets for the ALB, private subnets for EKS nodes, isolated subnets for RDS. The EKS module creates the cluster with managed node groups and IRSA for pod-level IAM. Separate Helm release modules deploy: ALB ingress controller (`eks-alb-ingress.tf`), ArgoCD (`eks-argocd.tf`), Argo Rollouts, Karpenter (`eks-karpenter.tf`), and metrics server. Each environment — prd, prf, qas — has its own backend.hcl pointing to a different state key in S3 with DynamoDB locking. Variables.tfvars overrides instance sizes, replica counts, and CIDR blocks. The CI pipeline runs on every MR: terraform fmt check, validate, tfsec for security misconfigurations, Checkov for CIS benchmarks, then terraform plan. The plan diff is posted as an MR comment so reviewers see exactly what changes. Production apply requires manual approval. CI authenticates via OIDC — the GitLab runner presents a JWT, AWS STS validates it against our OIDC provider, and grants the deployer role for 15 minutes. No stored access keys. For GCP, the same pattern: Terraform provisions VPC with secondary ranges for GKE, Cloud NAT, Secret Manager, Cloud Composer, and GKE clusters. State in GCS. OIDC via Workload Identity Federation. Nightly drift detection runs terraform plan on a schedule — any diff means someone made a console change, and we alert to Slack."

---

## 11. 15 Interview Q&As

**Q1: How do you structure Terraform for multi-environment?**
> "Foundation/platform/workload module layers. `environments/prd/variables.tfvars` overrides defaults. Separate state keys per environment. CI runs `plan -var-file=environments/<env>/variables.tfvars`."

**Q2: How do you prevent state corruption?**
> "Remote state with locking. S3 + DynamoDB for AWS. GCS built-in for GCP. Blob lease for Azure. Only CI applies. Developers plan locally but never apply directly."

**Q3: How do you handle drift?**
> "Nightly `terraform plan` in a cron pipeline. Diff = manual console change. Alert to Slack. Import or revert. Fix: SCP deny console access to production."

**Q4: tfsec vs Checkov?**
> "tfsec is Terraform-specific static analysis. Checkov is broader — Terraform, CloudFormation, K8s manifests, Dockerfiles, and checks against CIS benchmarks. We run both."

**Q5: How does OIDC work for CI?**
> "GitLab issues a JWT. AWS OIDC provider validates it. STS grants a short-lived IAM role. No stored keys. Same pattern for GCP (Workload Identity Federation) and Azure (Entra federated credential)."

**Q6: Workspaces vs directories for environments?**
> "Directories. Workspaces share backend config and can cause confusion. Separate directories with `backend.hcl` and `variables.tfvars` per environment give full isolation and clarity."

**Q7: How do you import existing resources?**
> "`terraform import <resource_address> <cloud_id>`. Then write the .tf to match. Or use `import` block (Terraform 1.5+) for declarative imports. Always plan after import to verify no diff."

**Q8: How do you handle module versioning?**
> "Modules in a registry or Git with tags. Teams pin versions: `source = \"git::...?ref=v2.3.1\"`. Upgrade deliberately via PR, not automatically."

**Q9: What's your plan/apply strategy for zero-downtime?**
> "Use `create_before_destroy` lifecycle for resources that can't be updated in-place. Blue-green for major changes. Always plan first, review, then apply. Argo Rollouts handles application-level zero-downtime."

**Q10: How do you handle secrets in Terraform?**
> "Never in .tf files or state. Use `aws_secretsmanager_secret` / `google_secret_manager_secret` to create the secret resource. Populate the value outside Terraform (CLI or separate pipeline). Reference via data sources."

**Q11: `moved` blocks vs `state mv`?**
> "`moved` blocks (Terraform 1.1+) are declarative — in code, reviewed in PR, applied by all team members. `state mv` is imperative, manual, error-prone. Always prefer `moved` blocks."

**Q12: How do you manage provider versions?**
> "`required_providers` in `versions.tf` with constraints: `version = \"~> 5.0\"`. Lock file (`.terraform.lock.hcl`) committed to Git ensures all team members use identical provider versions."

**Q13: How do you test Terraform modules?**
> "Terratest (Go) or terraform-compliance (Python). Create test infrastructure, validate outputs, destroy. Run in CI for module PRs. Also: `terraform plan` with known inputs as a smoke test."

**Q14: What's the blast radius of a bad apply?**
> "State isolation limits it. Separate state per environment means a bad prd apply doesn't touch qas. Separate state per service means a bad networking change doesn't affect database config. Plan review is the primary gate."

**Q15: How do you handle multi-cloud Terraform?**
> "Same module interface, different providers. A VPC module for AWS uses `aws_vpc`; for GCP, `google_compute_network`; for Azure, `azurerm_virtual_network`. The calling code passes cloud-specific variables. State backends are cloud-specific."

---

## 12. Common Mistakes

1. **Committing state to Git** — state contains secrets and should only live in remote backends
2. **No state locking** — concurrent applies corrupt state. Always use DynamoDB/blob lease
3. **Long-lived CI credentials** — use OIDC, not stored access keys
4. **Monolithic state** — one state file for everything means huge blast radius. Split by service and environment
5. **No security scanning** — deploying unscanned Terraform is deploying unreviewed infrastructure
6. **Manual console changes** — create drift that Terraform doesn't know about. Enforce IaC-only via SCPs
7. **Hardcoded values** — use variables and tfvars for environment-specific config
8. **No plan review** — applying without reviewing the plan is reckless in production
9. **Ignoring provider version locks** — different provider versions can produce different plans
10. **Overly generic modules** — modules with 50 boolean flags are harder to maintain than simple, focused ones

---

## 13. Best Practices

- **Layer modules:** foundation → platform → workloads
- **Isolate state:** per service, per environment
- **OIDC everywhere:** no stored credentials for CI
- **Scan in CI:** tfsec + Checkov before plan
- **Plan as artifact:** save and apply the exact plan that was reviewed
- **Drift detection:** nightly plan with alerting
- **Pin versions:** providers, modules, and Terraform itself
- **Document modules:** README with inputs/outputs table
- **Tag resources:** enforce via variables, validate via Tag Policies

---

## 14. Related Concepts

| Concept | Connection |
|---------|-----------|
| Cloud Governance | Terraform provisions OUs, SCPs, org policies, landing zones |
| Kubernetes | Terraform creates EKS/GKE/AKS, Helm releases deploy workloads |
| Networking | Terraform provisions VPCs, subnets, NAT, firewalls, peering |
| CI/CD | Terraform plan/apply lives in the same GitLab CI pipeline as app deploy |
| Security | tfsec/Checkov, OIDC identity, KMS/secrets provisioning |

---

*Your LeaderTools story: "In LeaderTools, the Terraform codebase provisions the entire EKS platform — VPC, cluster, Karpenter, ArgoCD, ALB ingress, metrics server. Three environments with separate state. GitLab CI runs plan with tfsec/Checkov on every MR. OIDC authentication. Manual approval for production. Nightly drift detection. No stored keys anywhere."*
